package com.hfwas.devops.pm.query.engine;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.service.FieldDefinitionService;
import com.hfwas.devops.pm.query.model.*;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class QueryEngine {

    private final PmWorkItemMapper workItemMapper;
    private final FieldDefinitionService fieldDefinitionService;
    private final FieldResolver fieldResolver;
    private final CursorCodec cursorCodec;

    public CursorPage<PmWorkItem> scroll(ScrollRequest request) {
        QuerySpec spec = request.query();
        boolean board = request.status() != null;
        if (spec.getProjectId() == null || spec.getSort() != null && !spec.getSort().isEmpty()
                || board && (StringUtils.isBlank(spec.getTypeCode()) || request.status().isBlank())) {
            throw new IllegalArgumentException("请指定项目，按默认时间排序，看板需提供类型和状态");
        }
        int limit = request.limit() == null ? 50 : request.limit();
        if (limit < 1 || limit > 100) throw new IllegalArgumentException("limit 必须为 1 到 100");
        String time = board ? "update_time" : "create_time";
        var wrapper = buildWrapper(spec, null, board).select("id", "project_id", "item_no", "type_code",
                "title", "status", "priority", "assignee_id", "version", "create_time", "update_time");
        if (board) wrapper.eq("status", request.status());
        var pos = cursorCodec.decode(request);
        if (pos != null) {
            if (pos.time() == null) wrapper.isNull(time).lt("id", pos.id());
            else wrapper.and(w -> w.lt(time, pos.time())
                    .or(t -> t.eq(time, pos.time()).lt("id", pos.id())).or().isNull(time));
        }
        List<PmWorkItem> rows = workItemMapper.selectPage(new Page<PmWorkItem>(1, limit + 1, false), wrapper).getRecords();
        if (rows.size() <= limit) return new CursorPage<>(rows, false, null);
        var last = rows.get(limit - 1);
        String next = cursorCodec.encode(request, new CursorCodec.Position(
                board ? last.getUpdateTime() : last.getCreateTime(), last.getId()));
        return new CursorPage<>(rows.subList(0, limit), true, next);
    }

    private static final Set<String> SYSTEM_SORT_FIELDS = Set.of(
            "id", "item_no", "title", "status", "priority", "assignee_id", "reporter_id",
            "project_id", "type_code", "create_time", "update_time", "module_id",
            "sprint_id", "parent_id", "end_time"
    );

    public IPage<PmWorkItem> execute(QuerySpec spec, Long tenantId) {
        QueryWrapper<PmWorkItem> wrapper = buildWrapper(spec, tenantId);
        return workItemMapper.selectPage(new Page<>(spec.resolvePageNo(), spec.resolvePageSize()), wrapper);
    }

    /** 内部有界查询，独立于普通列表的分页上限。 */
    public List<Long> exportIds(QuerySpec spec, Long tenantId, int limit) {
        QueryWrapper<PmWorkItem> wrapper = buildWrapper(spec, tenantId).select("id");
        return workItemMapper.selectPage(new Page<PmWorkItem>(1, limit, false), wrapper)
                .getRecords().stream().map(PmWorkItem::getId).toList();
    }

    private QueryWrapper<PmWorkItem> buildWrapper(QuerySpec spec, Long tenantId) {
        return buildWrapper(spec, tenantId, false);
    }

    private QueryWrapper<PmWorkItem> buildWrapper(QuerySpec spec, Long tenantId, boolean board) {
        var conditions = new java.util.ArrayList<QueryCondition>();
        collect(spec.getConditions(), spec.getGroups(), conditions, 0);
        if (spec.getSort() != null && spec.getSort().size() > 2) throw new IllegalArgumentException("最多两个排序字段");
        boolean custom = conditions.stream().anyMatch(c -> c != null && StringUtils.startsWith(c.getField(), "custom."))
                || spec.getSort() != null && spec.getSort().stream().anyMatch(s -> StringUtils.startsWith(s.getField(), "custom."));
        Map<String, FieldDefinition> customFieldMap = custom
                ? loadCustomFields(spec.getProjectId(), spec.getTypeCode()) : Map.of();
        QueryWrapper<PmWorkItem> wrapper = new QueryWrapper<>();
        if (spec.getProjectId() != null) {
            // Caller has already asserted access to this project (deep-link friendly).
            wrapper.eq("project_id", spec.getProjectId());
        } else {
            if (tenantId == null) {
                throw new BizException(ResultCode.TENANT_CONTEXT_MISSING);
            }
            wrapper.apply(
                    "project_id IN (SELECT id FROM pm_project WHERE tenant_id = {0} AND del_flag = 0)",
                    tenantId);
        }
        if (StringUtils.isNotBlank(spec.getTypeCode())) {
            wrapper.eq("type_code", spec.getTypeCode());
        }
        applyConditions(wrapper, spec, customFieldMap);
        if (board) wrapper.orderByDesc("update_time");
        else applySort(wrapper, spec.getSort(), customFieldMap);
        return wrapper.orderByDesc("id");
    }

    /** 项目/类型等基础过滤始终 AND；顶层 conditions 与 groups 按 spec.logic 组合。 */
    private void applyConditions(QueryWrapper<PmWorkItem> wrapper, QuerySpec spec,
                                 Map<String, FieldDefinition> customFieldMap) {
        List<QueryCondition> conditions = spec.getConditions() != null ? spec.getConditions() : List.of();
        List<QueryConditionGroup> groups = spec.getGroups() != null ? spec.getGroups() : List.of();
        if (conditions.isEmpty() && groups.isEmpty()) {
            return;
        }
        if (spec.getLogic() != QueryLogic.OR) {
            for (QueryCondition condition : conditions) {
                fieldResolver.applyCondition(wrapper, condition, customFieldMap);
            }
            for (QueryConditionGroup group : groups) {
                fieldResolver.applyGroup(wrapper, group, customFieldMap);
            }
            return;
        }
        wrapper.and(w -> {
            boolean first = true;
            for (QueryCondition condition : conditions) {
                if (first) {
                    fieldResolver.applyCondition(w, condition, customFieldMap);
                    first = false;
                } else {
                    w.or(sub -> fieldResolver.applyCondition(sub, condition, customFieldMap));
                }
            }
            for (QueryConditionGroup group : groups) {
                if (first) {
                    fieldResolver.applyGroup(w, group, customFieldMap);
                    first = false;
                } else {
                    w.or(sub -> fieldResolver.applyGroup(sub, group, customFieldMap));
                }
            }
        });
    }

    private void collect(List<QueryCondition> conditions, List<QueryConditionGroup> groups,
                         List<QueryCondition> all, int depth) {
        if (depth > 3 || groups != null && groups.size() > 20) throw new IllegalArgumentException("查询分组过多或过深");
        if (conditions != null) all.addAll(conditions);
        if (all.size() > 20) throw new IllegalArgumentException("筛选条件最多 20 个");
        if (groups != null) for (var group : groups) {
            if (group == null || group.getConditions() == null || group.getGroups() == null
                    || group.getConditions().isEmpty() && group.getGroups().isEmpty()) {
                throw new IllegalArgumentException("空查询组");
            }
            collect(group.getConditions(), group.getGroups(), all, depth + 1);
        }
    }

    private Map<String, FieldDefinition> loadCustomFields(Long projectId, String typeCode) {
        List<FieldDefinition> definitions = fieldDefinitionService.listRawByProjectAndType(projectId, typeCode);
        Map<String, FieldDefinition> map = new LinkedHashMap<>();
        for (FieldDefinition def : definitions) {
            if (def.getSystemFlag() == null || def.getSystemFlag() == 0) {
                map.put(def.getFieldKey(), def);
            }
        }
        return map;
    }

    private void applySort(QueryWrapper<PmWorkItem> wrapper, List<SortSpec> sortList,
                           Map<String, FieldDefinition> customFieldMap) {
        if (sortList == null || sortList.isEmpty()) {
            wrapper.orderByDesc("create_time");
            return;
        }
        for (SortSpec sort : sortList) {
            String field = sort.getField();
            if (StringUtils.isBlank(field)) {
                continue;
            }
            boolean asc = "ASC".equalsIgnoreCase(sort.getOrder());
            if (field.startsWith("custom.")) {
                String key = field.substring("custom.".length());
                JsonSqlDialect.validateFieldKey(key);
                if (!customFieldMap.containsKey(key)) {
                    throw new BizException(ResultCode.BAD_REQUEST, "不支持的自定义排序字段: " + key);
                }
                wrapper.orderBy(true, asc, fieldResolver.sortExpression(customFieldMap.get(key)));
            } else if (SYSTEM_SORT_FIELDS.contains(field)) {
                wrapper.orderBy(true, asc, field);
            } else {
                throw new BizException(ResultCode.BAD_REQUEST, "不支持的排序字段: " + field);
            }
        }
    }
}
