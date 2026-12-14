package com.hfwas.devops.pm.workitem.service;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.service.FieldDefinitionService;
import com.hfwas.devops.pm.project.service.ProjectService;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.model.BatchFieldChangeVO;
import com.hfwas.devops.pm.workitem.model.WorkItemPatchResult;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import com.hfwas.devops.pm.project.service.ProjectAccessGuard;
import com.hfwas.devops.user.message.MessageCategories;
import com.hfwas.devops.user.message.model.SiteMessageCommand;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class WorkItemWriteService {

    private static final Set<String> SYSTEM_MUTABLE_FIELDS = Set.of(
            "title", "description", "priority", "assignee_id", "reporter_id",
            "parent_id", "module_id", "sprint_id", "end_time");
    private static final Set<String> PROTECTED_FIELDS = Set.of(
            "id", "project_id", "item_no", "type_code", "status", "version", "custom_fields", "del_flag",
            "create_by", "create_time", "update_by", "update_time");

    private final PmWorkItemMapper workItemMapper;
    private final ProjectService projectService;
    private final FieldDefinitionService fieldDefinitionService;
    private final WorkItemFieldApplicator fieldApplicator;
    private final WorkItemActivityService activityService;
    private final CurrentUserAccessor currentUserAccessor;
    private final WorkItemNotifications notifications;
    private final ProjectAccessGuard guard;
    private static final ObjectMapper JSON = new ObjectMapper();

    /**
     * 批量字段更新核心：合并自定义字段、条件更新并记录活动；batchId 为空时生成新批次。
     */
    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public WorkItemPatchResult applyPatch(Long id, Map<String, Object> patch,
                                          Long expectedVersion, String batchId) {
        requireVersion(expectedVersion);
        Prepared prepared = prepare(id, patch, expectedVersion);
        long version = persist(prepared.before, prepared.item, prepared.definitions, batchId, false, Map.of());
        return new WorkItemPatchResult(prepared.changes, version);
    }

    long persist(PmWorkItem before, PmWorkItem item, List<FieldDefinition> definitions, String batchId, boolean transition, Map<String, String> labels) {
        validate(item, before, definitions);
        UpdateWrapper<PmWorkItem> wrapper = new UpdateWrapper<>();
        boolean changed = false;
        for (String column : SYSTEM_MUTABLE_FIELDS) {
            Object value = readSystemValue(item, column);
            if (!java.util.Objects.equals(readSystemValue(before, column), value)) {
                wrapper.set(column, value);
                changed = true;
            }
        }
        if (!java.util.Objects.equals(before.getCustomFields(), item.getCustomFields())) {
            wrapper.set("custom_fields", toJson(item.getCustomFields()));
            changed = true;
        }
        if (transition) {
            wrapper.set("status", item.getStatus());
        } else if (!changed) {
            return before.getVersion();
        }
        item.setVersion(before.getVersion() + 1);
        wrapper.eq("id", before.getId()).eq("project_id", before.getProjectId())
                .eq("version", before.getVersion()).eq("del_flag", 0)
                .set("version", item.getVersion())
                .set("update_by", currentUserAccessor.currentUserId())
                .set("update_time", LocalDateTime.now(java.time.ZoneOffset.UTC));
        if (workItemMapper.update(null, wrapper) != 1) {
            throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
        }
        String group = StringUtils.defaultIfBlank(batchId, UUID.randomUUID().toString());
        if (transition) activityService.recordChanges(before, item, definitions, group, labels);
        else {
            activityService.recordChanges(before, item, definitions, group);
            notifyAssigneeIfChanged(before, item);
        }
        return item.getVersion();
    }

    static void requireVersion(Long version) {
        if (version == null || version < 0) {
            throw new BizException(ResultCode.BAD_REQUEST, "请提供有效 version");
        }
    }

    void validate(PmWorkItem item, PmWorkItem before, List<FieldDefinition> definitions) {
        if (StringUtils.isBlank(item.getTitle()) || item.getTitle().trim().length() > 255) {
            throw new BizException(ResultCode.TITLE_REQUIRED, "标题长度必须为 1 到 255");
        }
        item.setTitle(item.getTitle().trim());
        if (before == null || !java.util.Objects.equals(item.getParentId(), before.getParentId())) {
            assertParentValid(item, item.getParentId());
        }
        for (FieldDefinition def : definitions) {
            if (Integer.valueOf(1).equals(def.getSystemFlag())) continue;
            String key = def.getFieldKey();
            Object value = item.getCustomFields() == null ? null : item.getCustomFields().get(key);
            if (Integer.valueOf(1).equals(def.getRequiredFlag()) && (value == null
                    || value instanceof String str && str.isBlank()
                    || value instanceof java.util.Collection<?> list && list.isEmpty())) {
                throw new BizException(ResultCode.BAD_REQUEST, "必填字段 " + key);
            }
            if (value != null && ("SELECT".equals(def.getFieldType()) || "MULTI_SELECT".equals(def.getFieldType()))
                    && (before == null || before.getCustomFields() == null
                    || !java.util.Objects.equals(before.getCustomFields().get(key), value))) {
                var options = fieldDefinitionService.resolveOptions(def).stream().map(o -> o.getValue()).collect(Collectors.toSet());
                var values = value instanceof java.util.Collection<?> list ? list : List.of(value);
                if (!values.stream().allMatch(v -> options.contains(String.valueOf(v)))) {
                    throw new BizException(ResultCode.BAD_REQUEST, "无效选项 " + key);
                }
            }
        }
    }

    /**
     * dry-run：完整校验字段与版本，不写库、不记活动。
     */
    public WorkItemPatchResult previewPatch(Long id, Map<String, Object> patch, Long expectedVersion) {
        Prepared prepared = prepare(id, patch, expectedVersion);
        validate(prepared.item, prepared.before, prepared.definitions);
        return new WorkItemPatchResult(prepared.changes, prepared.currentVersion);
    }

    private Prepared prepare(Long id, Map<String, Object> patch, Long expectedVersion) {
        if (patch == null || patch.isEmpty()) {
            throw new BizException(ResultCode.BAD_REQUEST, "至少提供一个字段");
        }
        PmWorkItem item = workItemMapper.selectById(id);
        if (item == null) {
            throw new BizException(ResultCode.WORK_ITEM_NOT_FOUND);
        }
        projectService.assertProjectAccess(item.getProjectId());
        long currentVersion = item.getVersion() == null ? 0L : item.getVersion();
        if (expectedVersion != null && expectedVersion != currentVersion) {
            throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
        }
        List<FieldDefinition> definitions = fieldDefinitionService.listByProjectAndType(
                item.getProjectId(), item.getTypeCode());
        PmWorkItem before = snapshot(item);
        List<BatchFieldChangeVO> changes = new ArrayList<>();
        for (Map.Entry<String, Object> entry : patch.entrySet()) {
            String fieldKey = entry.getKey() == null ? null : entry.getKey().trim();
            if (StringUtils.isBlank(fieldKey) || PROTECTED_FIELDS.contains(fieldKey)) {
                throw new BizException(ResultCode.FIELD_UNKNOWN, "字段不可修改: " + fieldKey);
            }
            Object oldValue = readValue(before, fieldKey, definitions);
            boolean custom = !SYSTEM_MUTABLE_FIELDS.contains(fieldKey);
            if (custom) {
                FieldDefinition def = findCustomDefinition(definitions, fieldKey);
                if (def == null) {
                    throw new BizException(ResultCode.FIELD_UNKNOWN, "未知字段: " + fieldKey);
                }
            }
            fieldApplicator.apply(item, fieldKey, entry.getValue(), definitions);
            if ("title".equals(fieldKey) && StringUtils.isBlank(item.getTitle())) {
                throw new BizException(ResultCode.TITLE_REQUIRED);
            }
            Object newValue = readValue(item, fieldKey, definitions);
            if (!java.util.Objects.equals(oldValue, newValue)) {
                changes.add(new BatchFieldChangeVO(fieldKey, oldValue, newValue));
            }
        }
        Prepared prepared = new Prepared();
        prepared.item = item;
        prepared.before = before;
        prepared.definitions = definitions;
        prepared.changes = changes;
        prepared.currentVersion = currentVersion;
        return prepared;
    }

    private Object readValue(PmWorkItem item, String fieldKey, List<FieldDefinition> definitions) {
        if (SYSTEM_MUTABLE_FIELDS.contains(fieldKey)) {
            return readSystemValue(item, fieldKey);
        }
        FieldDefinition def = findCustomDefinition(definitions, fieldKey);
        if (def == null || item.getCustomFields() == null) {
            return null;
        }
        return item.getCustomFields().get(fieldKey);
    }

    private Object readSystemValue(PmWorkItem item, String fieldKey) {
        return switch (fieldKey) {
            case "title" -> item.getTitle();
            case "description" -> item.getDescription();
            case "priority" -> item.getPriority();
            case "assignee_id" -> item.getAssigneeId();
            case "reporter_id" -> item.getReporterId();
            case "parent_id" -> item.getParentId();
            case "module_id" -> item.getModuleId();
            case "sprint_id" -> item.getSprintId();
            case "end_time" -> item.getEndTime();
            default -> null;
        };
    }

    private FieldDefinition findCustomDefinition(List<FieldDefinition> definitions, String fieldKey) {
        if (definitions == null) {
            return null;
        }
        return definitions.stream()
                .filter(d -> fieldKey.equals(d.getFieldKey()))
                .filter(d -> d.getSystemFlag() == null || d.getSystemFlag() == 0)
                .findFirst()
                .orElse(null);
    }

    private void assertParentValid(PmWorkItem item, Long parentId) {
        if (parentId == null) {
            return;
        }
        workItemMapper.lockProject(item.getProjectId());
        if (parentId.equals(item.getId())) {
            throw new BizException(ResultCode.BAD_REQUEST, "父事项不能是自身");
        }
        Long cursor = parentId;
        int guard = 0;
        while (cursor != null && guard++ < 100) {
            PmWorkItem parent = workItemMapper.selectOne(com.baomidou.mybatisplus.core.toolkit.Wrappers
                    .<PmWorkItem>lambdaQuery().select(PmWorkItem::getId, PmWorkItem::getProjectId, PmWorkItem::getParentId)
                    .eq(PmWorkItem::getId, cursor).eq(PmWorkItem::getProjectId, item.getProjectId()).last("FOR SHARE"));
            if (parent == null || !item.getProjectId().equals(parent.getProjectId())) {
                throw new BizException(ResultCode.BAD_REQUEST, "父事项不存在或不属于当前项目");
            }
            if (cursor.equals(item.getId())) {
                throw new BizException(ResultCode.BAD_REQUEST, "父子关系不能形成环");
            }
            cursor = parent.getParentId();
        }
        if (cursor != null) throw new BizException(ResultCode.BAD_REQUEST, "父子关系超过 100 层");
    }

    static PmWorkItem snapshot(PmWorkItem item) {
        PmWorkItem copy = new PmWorkItem();
        org.springframework.beans.BeanUtils.copyProperties(item, copy);
        if (item.getCustomFields() != null) {
            copy.setCustomFields(JSON.convertValue(item.getCustomFields(),
                    new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {}));
        }
        return copy;
    }

    static void checkCustom(Map<String, Object> values, List<FieldDefinition> definitions) {
        if (values == null) return;
        for (String key : values.keySet()) {
            if (key == null || SYSTEM_MUTABLE_FIELDS.contains(key) || PROTECTED_FIELDS.contains(key)
                    || definitions.stream().noneMatch(d -> key.equals(d.getFieldKey())
                    && !Integer.valueOf(1).equals(d.getSystemFlag()))) {
                throw new BizException(ResultCode.FIELD_UNKNOWN, "未知字段 " + key);
            }
        }
    }

    private String toJson(Map<String, Object> customFields) {
        try {
            return JSON.writeValueAsString(customFields == null ? Map.of() : customFields);
        } catch (JsonProcessingException e) {
            throw new BizException(ResultCode.BAD_REQUEST, "自定义字段序列化失败");
        }
    }

    private static final class Prepared {
        private PmWorkItem item;
        private PmWorkItem before;
        private List<FieldDefinition> definitions;
        private List<BatchFieldChangeVO> changes;
        private long currentVersion;
    }
    void notifyAssigneeIfChanged(PmWorkItem old, PmWorkItem item) {
        if (item.getAssigneeId() == null || (old != null && item.getAssigneeId().equals(old.getAssigneeId()))) {
            return;
        }
        Long currentUserId = currentUserAccessor.currentUserId();
        if (item.getAssigneeId().equals(currentUserId)) {
            return;
        }
        Long recipient = item.getAssigneeId();
        SiteMessageCommand command = SiteMessageCommand.builder()
                .category(MessageCategories.OPERATION)
                .title("工作项已分配给您")
                .content("工作项「" + (item.getTitle() != null ? item.getTitle() : "#" + item.getId()) + "」已分配给您。")
                .tenantId(guard.resolve(item.getProjectId()).getTenantId())
                .bizType("work_item")
                .bizId(String.valueOf(item.getId()))
                .linkUrl("/pm/projects/" + item.getProjectId() + "/items/" + item.getId() + "?type=" + item.getTypeCode())
                .senderId(currentUserId)
                .senderName(currentUserAccessor.currentDisplayName())
                .build();
        AfterCommit.send(() -> notifications.deliver(recipient, command));
    }

}
