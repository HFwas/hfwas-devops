package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.service.FieldDefinitionService;
import com.hfwas.devops.pm.project.service.ProjectService;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.model.AllowedTransitionsVO;
import com.hfwas.devops.pm.workitem.model.BatchFieldChangeVO;
import com.hfwas.devops.pm.workitem.model.TransitionOptionVO;
import com.hfwas.devops.pm.workitem.model.TransitionVO;
import com.hfwas.devops.pm.workitem.model.WorkItemFieldUpdateVO;
import com.hfwas.devops.pm.workitem.model.WorkItemPatchResult;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class WorkItemFieldUpdateService {

    private final PmWorkItemMapper workItemMapper;
    private final ProjectService projectService;
    private final FieldDefinitionService fieldDefinitionService;
    private final WorkItemWriteService writes;
    private final WorkItemFieldDisplayResolver displayResolver;
    private final WorkItemService workItemService;
    private final StatusDefinitionService statusDefinitionService;
    /**
     * 单字段更新：status 必须走工作流流转，其余字段走条件更新。
     */
    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public WorkItemFieldUpdateVO updateField(Long id, String field, Object value,
                                             Long expectedVersion, String transitionId) {
        if (StringUtils.isBlank(field)) {
            throw new BizException(ResultCode.BAD_REQUEST, "field 不能为空");
        }
        if (expectedVersion == null) {
            throw new BizException(ResultCode.BAD_REQUEST, "version 不能为空");
        }
        String fieldKey = field.trim();
        if ("status".equals(fieldKey)) {
            return updateStatus(id, value, expectedVersion, transitionId);
        }
        Map<String, Object> patch = new LinkedHashMap<>();
        patch.put(fieldKey, value);
        List<BatchFieldChangeVO> changes = applyPatch(id, patch, expectedVersion, null).getChanges();
        PmWorkItem item = workItemService.getById(id);
        WorkItemFieldUpdateVO vo = new WorkItemFieldUpdateVO();
        vo.setItem(item);
        vo.setFieldKey(fieldKey);
        if (!changes.isEmpty()) {
            BatchFieldChangeVO change = changes.get(0);
            vo.setOldValue(change.getOldValue());
            vo.setNewValue(change.getNewValue());
            FieldDefinition def = findDefinition(item, fieldKey);
            if (def != null) {
                vo.setOldLabel(displayResolver.toLabel(item, def, change.getOldValue()));
                vo.setNewLabel(displayResolver.toLabel(item, def, change.getNewValue()));
            }
        }
        return vo;
    }

    public WorkItemPatchResult applyPatch(Long id, Map<String, Object> patch, Long version, String batchId) {
        return writes.applyPatch(id, patch, version, batchId);
    }

    public WorkItemPatchResult previewPatch(Long id, Map<String, Object> patch, Long version) {
        return writes.previewPatch(id, patch, version);
    }

    private WorkItemFieldUpdateVO updateStatus(Long id, Object value, Long expectedVersion, String transitionId) {
        if (value == null || StringUtils.isBlank(String.valueOf(value))) {
            throw new BizException(ResultCode.STATUS_REQUIRED);
        }
        String targetStatus = String.valueOf(value).trim();
        PmWorkItem item = workItemMapper.selectById(id);
        if (item == null) {
            throw new BizException(ResultCode.WORK_ITEM_NOT_FOUND);
        }
        projectService.assertProjectAccess(item.getProjectId());
        if (item.getVersion() == null || !expectedVersion.equals(item.getVersion())) {
            throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
        }
        String resolvedTransitionId = StringUtils.trimToNull(transitionId);
        if (resolvedTransitionId == null) {
            AllowedTransitionsVO allowed = statusDefinitionService.allowedTransitions(
                    item.getProjectId(), item.getTypeCode(), item.getStatus(), id);
            List<TransitionOptionVO> candidates = allowed.getTransitions() == null ? List.of()
                    : allowed.getTransitions().stream()
                    .filter(t -> targetStatus.equals(t.getToStatus()))
                    .toList();
            if (candidates.isEmpty()) {
                throw new BizException(ResultCode.STATUS_TRANSITION_FORBIDDEN,
                        "当前状态不允许流转到 " + targetStatus);
            }
            if (candidates.size() > 1) {
                String ids = candidates.stream().map(TransitionOptionVO::getId).collect(Collectors.joining(", "));
                throw new BizException(ResultCode.STATUS_TRANSITION_FORBIDDEN,
                        "存在多个可达流转，请指定 transitionId: " + ids);
            }
            resolvedTransitionId = candidates.get(0).getId();
        } else {
            TransitionVO transition = statusDefinitionService.findTransition(
                    item.getProjectId(), item.getTypeCode(), item.getStatus(), resolvedTransitionId);
            if (!targetStatus.equals(transition.getToStatus())) {
                throw new BizException(ResultCode.STATUS_TRANSITION_FORBIDDEN,
                        "流转目标与目标状态不一致");
            }
        }
        String fromStatus = item.getStatus();
        workItemService.transitionWithVersion(id, resolvedTransitionId, null, expectedVersion);
        PmWorkItem updated = workItemService.getById(id);
        Map<String, String> labels = statusDefinitionService.statusLabelMap(
                updated.getProjectId(), updated.getTypeCode());
        WorkItemFieldUpdateVO vo = new WorkItemFieldUpdateVO();
        vo.setItem(updated);
        vo.setFieldKey("status");
        vo.setOldValue(fromStatus);
        vo.setNewValue(updated.getStatus());
        vo.setOldLabel(labels.getOrDefault(fromStatus, fromStatus));
        vo.setNewLabel(labels.getOrDefault(updated.getStatus(), updated.getStatus()));
        return vo;
    }

    private FieldDefinition findDefinition(PmWorkItem item, String fieldKey) {
        return fieldDefinitionService.listByProjectAndType(item.getProjectId(), item.getTypeCode())
                .stream()
                .filter(d -> fieldKey.equals(d.getFieldKey()))
                .findFirst()
                .orElse(null);
    }

}
