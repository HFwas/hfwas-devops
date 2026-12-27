package com.hfwas.devops.pm.workitem.service;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.hfwas.devops.pm.field.engine.FieldValidator;
import com.hfwas.devops.pm.field.service.FieldDefinitionService;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.meta.PmMetaService;
import com.hfwas.devops.pm.project.service.ProjectService;
import com.hfwas.devops.pm.query.engine.QueryEngine;
import com.hfwas.devops.pm.query.model.QuerySpec;
import com.hfwas.devops.pm.query.model.ScrollRequest;
import com.hfwas.devops.pm.query.model.CursorPage;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.entity.PmWorkItemLink;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.model.TransitionVO;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class WorkItemService {

    private final PmWorkItemMapper workItemMapper;
    private final RelationService relations;
    private final FieldDefinitionService fieldDefinitionService;
    private final FieldValidator fieldValidator;
    private final WorkItemWriteService writes;
    private final QueryEngine queryEngine;
    private final WorkItemSequenceService sequenceService;
    private final WorkItemKeyEnricher keyEnricher;
    private final StatusDefinitionService statusDefinitionService;
    private final CurrentUserAccessor currentUserAccessor;
    private final WorkItemActivityService activityService;
    private final TransitionPostFunctionExecutor transitionPostFunctionExecutor;
    private final TransitionValidatorExecutor transitionValidatorExecutor;
    private final TransitionConditionEvaluator transitionConditionEvaluator;
    private final WorkItemFieldApplicator workItemFieldApplicator;
    private final PmMetaService metaService;
    private final ProjectService projectService;

    public CursorPage<PmWorkItem> scroll(ScrollRequest request, boolean board) {
        if (request.query() == null || request.query().getProjectId() == null || board != (request.status() != null)) {
            throw new IllegalArgumentException("项目或状态参数错误");
        }
        projectService.assertProjectAccess(request.query().getProjectId());
        var page = queryEngine.scroll(request);
        keyEnricher.enrich(page.records());
        return page;
    }

    public IPage<PmWorkItem> page(QuerySpec spec) {
        Long tenantId = currentUserAccessor.currentTenantId();
        if (spec.getProjectId() != null) {
            projectService.assertProjectAccess(spec.getProjectId());
        } else if (tenantId == null) {
            throw new BizException(ResultCode.TENANT_CONTEXT_MISSING);
        }
        IPage<PmWorkItem> page = queryEngine.execute(spec, tenantId);
        keyEnricher.enrich(page);
        return page;
    }

    public PmWorkItem getById(Long id) {
        PmWorkItem item = workItemMapper.selectById(id);
        if (item == null) {
            throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        }
        projectService.assertProjectAccess(item.getProjectId());
        keyEnricher.enrich(item);
        return item;
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Long save(PmWorkItem item) {
        Map<String, Object> fields = new java.util.LinkedHashMap<>();
        java.util.function.BiConsumer<String, Object> add = (key, value) -> {
            if (value != null) fields.put(key, value);
        };
        add.accept("title", item.getTitle());
        add.accept("description", item.getDescription());
        add.accept("priority", item.getPriority());
        add.accept("assignee_id", item.getAssigneeId());
        add.accept("reporter_id", item.getReporterId());
        add.accept("module_id", item.getModuleId());
        add.accept("sprint_id", item.getSprintId());
        add.accept("parent_id", item.getParentId());
        add.accept("end_time", item.getEndTime());
        return save(item, fields);
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Long save(PmWorkItem input, Map<String, Object> fields) {
        PmWorkItem before = input.getId() == null ? null : loadForWrite(input.getId(), input.getVersion());
        if (before != null) {
            if (input.getProjectId() != null && !input.getProjectId().equals(before.getProjectId())) {
                throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
            }
            WorkItemWriteService.requireVersion(input.getVersion());
            if (input.getTypeCode() != null && !input.getTypeCode().equals(before.getTypeCode())
                    || input.getStatus() != null && !input.getStatus().equals(before.getStatus())) {
                throw new BizException(ResultCode.BAD_REQUEST, "禁止直接更换类型或状态");
            }
        } else {
            if (input.getProjectId() == null) throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
            projectService.assertProjectAccess(input.getProjectId());
            if (fields.containsKey("parent_id")) workItemMapper.lockProject(input.getProjectId());
            else workItemMapper.readProject(input.getProjectId());
            metaService.assertTypeUsableInProject(input.getProjectId(), input.getTypeCode());
        }
        PmWorkItem item = before == null ? new PmWorkItem() : WorkItemWriteService.snapshot(before);
        if (before == null) {
            item.setProjectId(input.getProjectId());
            item.setTypeCode(input.getTypeCode());
            item.setStatus(statusDefinitionService.initialStatus(item.getProjectId(), item.getTypeCode()));
            if (input.getStatus() != null && !item.getStatus().equals(input.getStatus())) {
                throw new BizException(ResultCode.BAD_REQUEST, "创建时仅允许配置初态");
            }
        }
        var definitions = fieldDefinitionService.listByProjectAndType(item.getProjectId(), item.getTypeCode());
        WorkItemWriteService.checkCustom(input.getCustomFields(), definitions);
        fields.forEach((key, value) -> workItemFieldApplicator.apply(item, key, value, definitions));
        if (input.getCustomFields() != null) {
            input.getCustomFields().forEach((key, value) -> workItemFieldApplicator.apply(item, key, value, definitions));
        }
        if (before == null) {
            item.setCustomFields(fieldValidator.validateAndNormalize(item, definitions));
            writes.validate(item, null, definitions);
            item.setItemNo(sequenceService.nextItemNo(item.getProjectId()));
            item.setVersion(0L);
            workItemMapper.insert(item);
            activityService.recordCreate(item);
            writes.notifyAssigneeIfChanged(null, item);
        } else {
            writes.persist(before, item, definitions, null, false, Map.of());
        }

        return item.getId();
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public TransitionVO transitionWithVersion(Long id, String transitionId, Map<String, Object> fields,
                                              Long expectedVersion) {
        return runTransition(id, transitionId, fields, expectedVersion, null, false).action();
    }

    public record TransitionResult(TransitionVO action, Long version,
                                   List<com.hfwas.devops.pm.workitem.model.BatchFieldChangeVO> changes) {}

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public TransitionResult runTransition(Long id, String transitionId, Map<String, Object> fields,
                                          Long expectedVersion, String batchId, boolean preview) {
        if (!preview) WorkItemWriteService.requireVersion(expectedVersion);
        if (StringUtils.isBlank(transitionId)) throw new IllegalArgumentException("transitionId 不能为空");
        var before = loadForWrite(id, expectedVersion);
        var item = WorkItemWriteService.snapshot(before);
        if (!preview) workItemMapper.readProject(item.getProjectId());
        var workflow = statusDefinitionService.getWorkflow(item.getProjectId(), item.getTypeCode());
        var transition = statusDefinitionService.resolveTransition(workflow, before.getStatus(), transitionId);
        transitionConditionEvaluator.assertMatches(before, transition.getConditions());
        var definitions = fieldDefinitionService.listByProjectAndType(item.getProjectId(), item.getTypeCode());
        if (fields != null) {
            fields.forEach((key, value) -> workItemFieldApplicator.apply(item, key, value, definitions));
        }
        transitionValidatorExecutor.validate(item, transition.getValidators(), definitions);
        item.setStatus(transition.getToStatus());
        keyEnricher.enrich(item);
        Map<String, String> labels = new HashMap<>();
        workflow.getStatuses().forEach(st -> labels.put(st.getStatusCode(), st.getStatusName()));
        var messages = transitionPostFunctionExecutor.plan(item, before.getStatus(), transition, definitions, labels);
        transitionValidatorExecutor.validate(item, transition.getValidators(), definitions);
        if (preview) {
            writes.validate(item, before, definitions);
        } else {
            writes.persist(before, item, definitions, batchId, true, labels);
            if (!com.hfwas.devops.pm.automation.AutomationEventCapture.isExecuting()) messages.forEach(AfterCommit::send);
        }
        var changes = new WorkItemChangeDetector().detect(before, item, definitions).stream()
                .map(c -> new com.hfwas.devops.pm.workitem.model.BatchFieldChangeVO(
                        c.getFieldKey(), c.getOldValue(), c.getNewValue())).toList();
        return new TransitionResult(transition, preview ? before.getVersion() : item.getVersion(), changes);
    }

    private PmWorkItem loadForWrite(Long id, Long expectedVersion) {
        PmWorkItem item = workItemMapper.selectById(id);
        if (item == null) {
            throw new BizException(ResultCode.WORK_ITEM_NOT_FOUND);
        }
        projectService.assertProjectAccess(item.getProjectId());
        if (expectedVersion != null && !expectedVersion.equals(item.getVersion())) {
            throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
        }
        return item;
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void delete(Long id, Long version) {
        WorkItemWriteService.requireVersion(version);
        PmWorkItem item = loadForWrite(id, version);
        workItemMapper.lockProject(item.getProjectId());
        if (workItemMapper.selectOne(Wrappers.<PmWorkItem>lambdaQuery().select(PmWorkItem::getId)
                .eq(PmWorkItem::getParentId, id).last("LIMIT 1 FOR UPDATE")) != null) {
            throw new BizException(ResultCode.BAD_REQUEST, "请先处理子事项");
        }
        int count = workItemMapper.update(null, new UpdateWrapper<PmWorkItem>()
                .eq("id", id).eq("project_id", item.getProjectId()).eq("version", version)
                .set("del_flag", 1).set("version", version + 1)
                .set("update_by", currentUserAccessor.currentUserId()).setSql("update_time=UTC_TIMESTAMP()"));
        if (count != 1) throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
        activityService.recordDelete(item);
    }

    public Long addLink(Long sourceId, Long targetId, String linkType) {
        return relations.add(sourceId, targetId, linkType);
    }

    public List<PmWorkItemLink> listLinks(Long workItemId) {
        return relations.list(workItemId);
    }

    public Map<String, Long> boardCounts(Long projectId, String typeCode) {
        projectService.assertProjectAccess(projectId);
        if (typeCode == null || typeCode.isBlank()) throw new IllegalArgumentException("请选择工作项类型");
        Map<String, Long> counts = new HashMap<>();
        for (var row : workItemMapper.countByStatus(projectId, typeCode)) {
            if (row.code() != null && !row.code().isBlank()) counts.put(row.code(), row.total());
        }
        return counts;
    }

    public List<PmWorkItem> listByStatus(Long projectId, String typeCode, String status) {
        projectService.assertProjectAccess(projectId);
        return listByStatusInternal(projectId, typeCode, status);
    }

    /** Board entry: caller has already asserted project access once. */
    public List<PmWorkItem> listByStatusForBoard(Long projectId, String typeCode, String status) {
        return listByStatusInternal(projectId, typeCode, status);
    }

    private List<PmWorkItem> listByStatusInternal(Long projectId, String typeCode, String status) {
        List<PmWorkItem> items = workItemMapper.selectList(Wrappers.<PmWorkItem>lambdaQuery()
                .eq(PmWorkItem::getProjectId, projectId)
                .eq(PmWorkItem::getTypeCode, typeCode)
                .eq(PmWorkItem::getStatus, status)
                .orderByDesc(PmWorkItem::getUpdateTime, PmWorkItem::getId).last("LIMIT 50"));
        keyEnricher.enrich(items);
        return items;
    }

}
