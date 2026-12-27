package com.hfwas.devops.pm.global;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.field.mapper.FieldDefinitionMapper;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.service.FieldDefinitionService;
import com.hfwas.devops.pm.field.service.FieldLayoutService;
import com.hfwas.devops.pm.field.service.FieldOptionConfigHelper;
import com.hfwas.devops.pm.meta.ProjectIssueTypeService;
import com.hfwas.devops.pm.project.service.ProjectAccessGuard;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.model.StatusDefinitionVO;
import com.hfwas.devops.pm.workitem.model.TransitionVO;
import com.hfwas.devops.pm.workitem.service.StatusDefinitionService;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class ProjectBindingService {
    private final JdbcTemplate db;
    private final CurrentUserAccessor user;
    private final ProjectAccessGuard guard;
    private final ProjectIssueTypeService types;
    private final PmWorkItemMapper work;
    private final GlobalDefinitionService globals;
    private final FieldDefinitionService fields;
    private final FieldDefinitionMapper mapper;
    private final FieldLayoutService layouts;
    private final FieldOptionConfigHelper options;
    private final StatusDefinitionService flows;
    private final ObjectMapper json;

    public record Request(Long projectId, String typeCode, Long definitionId, String fromStatus, String toStatus) {}
    public record Candidate(String id, String name, String type, String description, List<String> options,
                            String unavailable) {}

    private static void require(boolean condition, String message) {
        if (!condition) throw new BizException(ResultCode.BAD_REQUEST, message);
    }

    private Long authorize(String kind, Request req, boolean write) {
        require("fields".equals(kind) || "statuses".equals(kind), "分类无效");
        Long project = req.projectId();
        if (project == null || req.typeCode() == null || req.typeCode().isBlank())
            throw new BizException(ResultCode.PROJECT_TYPE_CODE_REQUIRED);
        if (write && work.lockProject(project) == null) throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        Long tenant = guard.resolve(project).getTenantId();
        if (!tenant.equals(user.currentTenantId())) throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        Long uid = user.currentUserId();
        if (!user.isAdmin() && !Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM pm_project WHERE id=? AND create_by=?)
                    OR EXISTS(SELECT 1 FROM pm_project_member WHERE project_id=? AND user_id=? AND role IN ('admin','owner'))
                    OR EXISTS(SELECT 1 FROM sys_tenant_member WHERE tenant_id=? AND user_id=?
                        AND tenant_role='tenant_admin' AND status=1 AND del_flag=0)
                """, Boolean.class, project, uid, project, uid, tenant, uid))) {
            throw new BizException(ResultCode.FORBIDDEN, "请联系项目管理员绑定");
        }
        require(types.listForProject(project).stream().anyMatch(t -> req.typeCode().equals(t.getCode())), "项目未启用该事项类型");
        return tenant;
    }

    public List<Candidate> list(String kind, Request req) {
        Long tenant = authorize(kind, req, false);
        Map<String,String> current = new HashMap<>();
        Map<String, FieldDefinition> copies = new HashMap<>();
        if ("fields".equals(kind)) {
            for (var field : fields.listRawByProjectAndType(req.projectId(), null)) {
                if (field.getProjectId() == null || (field.getApplicableTypes() != null && field.getApplicableTypes().contains(req.typeCode()))) {
                    current.put(field.getFieldKey(), field.getFieldName());
                }
                if (field.getFieldKey().startsWith("global_")) copies.put(field.getFieldKey(), field);
            }
        } else {
            flows.getWorkflow(req.projectId(), req.typeCode()).getStatuses()
                    .forEach(s -> current.put(s.getStatusCode(), s.getStatusName()));
        }
        return candidates(tenant, kind, null).stream().map(c -> {
            String key = "global_" + c.id();
            var copy = copies.get(key);
            String name = copy == null ? c.name() : copy.getFieldName();
            String reason = current.containsKey(key) ? "已绑定"
                    : current.values().stream().anyMatch(n -> conflicts(n, name, c.name())) ? "同名冲突" : null;
            String description = copy == null ? c.description() : Objects.toString(copy.getConfig().get("description"), "");
            var choices = copy != null && c.type().endsWith("SELECT")
                    ? options.staticOptionsFromConfig(copy).stream().map(o -> o.get("label")).toList()
                    : c.options();
            return new Candidate(c.id(), name, c.type(), description, choices, reason);
        }).toList();
    }

    private static boolean conflicts(String existing, String snapshotName, String globalName) {
        return snapshotName.equalsIgnoreCase(existing) || globalName.equalsIgnoreCase(existing);
    }

    private List<Candidate> candidates(Long tenant, String kind, Long id) {
        String sql = """
                SELECT id,name,value_type,description,options_json FROM pm_global_definition
                WHERE tenant_id=? AND kind=?
                """;
        Object[] args = id == null ? new Object[]{tenant,kind} : new Object[]{tenant,kind,id};
        return db.query(sql + (id == null ? " ORDER BY id DESC" : " AND id=? FOR UPDATE"),
                (r, i) -> new Candidate(r.getString(1), r.getString(2), r.getString(3), r.getString(4),
                        globals.options(r.getString(5)), null), args);
    }

    @Transactional
    public void change(String kind, Request req, boolean bind) {
        Long tenant = authorize(kind, req, true);
        require(req.definitionId() != null && req.definitionId() > 0, "请选择全局定义");
        var def = candidates(tenant, kind, req.definitionId()).stream().findFirst()
                .orElseThrow(() -> new BizException(ResultCode.NOT_FOUND));
        String key = "global_" + def.id();
        if ("fields".equals(kind)) changeField(req, key, def, bind, tenant);
        else changeStatus(req, key, def, bind);
    }

    private void changeField(Request req, String key, Candidate def, boolean bind, Long tenant) {
        Long project = req.projectId();
        String type = req.typeCode();
        var current = fields.listRawByProjectAndType(project, type);
        var copy = mapper.selectOne(Wrappers.<FieldDefinition>lambdaQuery()
                .eq(FieldDefinition::getProjectId, project).eq(FieldDefinition::getFieldKey, key));
        var applicable = copy == null ? new ArrayList<String>() : new ArrayList<>(copy.getApplicableTypes());
        if (bind) {
            require(!applicable.contains(type), "字段已绑定");
            String name = copy == null ? def.name() : copy.getFieldName();
            require(current.stream().noneMatch(f -> conflicts(f.getFieldName(), name, def.name())), "字段同名冲突");
            applicable.add(type);
            if (copy == null) {
                copy = snapshot(project, key, def, tenant);
                copy.setApplicableTypes(applicable);
                mapper.insert(copy);
            } else {
                copy.setApplicableTypes(applicable);
                mapper.updateById(copy);
            }
            copy.setShowInCreate(true);
            copy.setShowInList(false);
            copy.setSearchable(false);
            layouts.applyNewField(project, type, copy, fields.listRawByProjectAndType(project, type));
        } else {
            require(copy != null && applicable.remove(type), "字段未绑定");
            require(!Boolean.TRUE.equals(db.queryForObject("""
                    SELECT EXISTS(SELECT 1 FROM pm_work_item WHERE project_id=? AND type_code=? AND del_flag=0
                    AND JSON_CONTAINS_PATH(custom_fields, 'one', ?))
                    """, Boolean.class, project, type, "$." + key)), "已有工作项填写该字段，请先处理已有数据");
            var states = flows.getWorkflow(project, type).getStatuses();
            require(!json.valueToTree(states).toString().contains("\"" + key + "\""), "工作流规则仍在引用该字段");
            layouts.removeFieldKey(project, type, key, current);
            if (applicable.isEmpty()) mapper.deleteById(copy.getId());
            else {
                copy.setApplicableTypes(applicable);
                mapper.updateById(copy);
            }
        }
    }

    private FieldDefinition snapshot(Long project, String key, Candidate def, Long tenant) {
        var field = new FieldDefinition();
        field.setProjectId(project);
        field.setScope("project");
        field.setFieldKey(key);
        field.setFieldName(def.name());
        field.setFieldType(switch (def.type()) {
            case "INTEGER", "DECIMAL" -> "NUMBER";
            case "MULTI_USER" -> "MULTI_SELECT";
            default -> def.type();
        });
        field.setRequiredFlag(0);
        field.setSystemFlag(0);
        field.setSortOrder(100);
        Map<String,Object> config = new HashMap<>();
        config.put("description", def.description());
        config.put("globalType", def.type());
        if ("MULTI_USER".equals(def.type())) {
            config.put("options", db.query("""
                    SELECT DISTINCT u.id,u.display_name FROM sys_tenant_member m JOIN sys_user u ON u.id=m.user_id
                    WHERE m.tenant_id=? AND m.status=1 AND m.del_flag=0 AND u.enabled=1 AND u.del_flag=0
                    ORDER BY u.id
                    """, (r,i) -> Map.of("value",r.getString(1),"label",r.getString(2)), tenant));
        } else if (!def.options().isEmpty()) {
            config.put("options", def.options().stream().map(v -> Map.of("value",v,"label",v)).toList());
        }
        field.setConfig(config);
        return field;
    }

    private void changeStatus(Request req, String key, Candidate def, boolean bind) {
        var states = new ArrayList<>(flows.getWorkflow(req.projectId(),req.typeCode()).getStatuses());
        if (bind) {
            require(states.stream().noneMatch(s -> key.equals(s.getStatusCode())), "状态已绑定");
            require(states.stream().noneMatch(s -> def.name().equalsIgnoreCase(s.getStatusName())), "状态同名冲突");
            var from = find(states,req.fromStatus());
            var to = find(states,req.toStatus());
            require(from != to, "请选择不同的前后状态");
            var added = new StatusDefinitionVO();
            added.setStatusCode(key);
            added.setStatusName(def.name());
            added.setIsInitial(0);
            added.setIsFinal("DONE".equals(def.type()) ? 1 : 0);
            added.setSortOrder(states.stream().map(StatusDefinitionVO::getSortOrder)
                    .filter(Objects::nonNull).max(Integer::compareTo).orElse(0)+1);
            added.setTransitions(List.of(edge(key + ":out:" + def.type(), to)));
            var edges = new ArrayList<>(from.getTransitions());
            edges.add(edge(key + ":in", added));
            from.setTransitions(edges);
            states.add(added);
        } else {
            var removed = find(states,key);
            for (var state : states) {
                var remaining = new ArrayList<TransitionVO>();
                for (var t : state.getTransitions()) {
                    boolean incoming = key.equals(t.getToStatus());
                    if (state != removed && !incoming) {
                        remaining.add(t);
                        continue;
                    }
                    boolean original = incoming ? (key + ":in").equals(t.getId()) : t.getId().startsWith(key + ":out:");
                    require(original || (t.isPaused() && !t.getId().startsWith("global_")), "该状态存在其他流转依赖，请先调整工作流");
                }
                state.setTransitions(remaining);
            }
            states.remove(removed);
            for (var state : states) {
                require(Integer.valueOf(1).equals(state.getIsFinal()) ||
                        state.getTransitions().stream().anyMatch(t -> !t.isPaused()), "解除后非终态将没有出口");
            }
        }
        flows.saveBindingWorkflow(req.projectId(),req.typeCode(),states);
    }

    private static StatusDefinitionVO find(List<StatusDefinitionVO> states, String code) {
        return states.stream().filter(s -> s.getStatusCode().equals(code)).findFirst()
                .orElseThrow(() -> new BizException(ResultCode.BAD_REQUEST, "请选择有效状态"));
    }

    private static TransitionVO edge(String id, StatusDefinitionVO target) {
        var edge = new TransitionVO();
        edge.setId(id);
        edge.setName("转到" + target.getStatusName());
        edge.setToStatus(target.getStatusCode());
        return edge;
    }
}
