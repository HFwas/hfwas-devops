package com.hfwas.devops.pm.api.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import lombok.Getter;
import lombok.Setter;
import java.util.LinkedHashMap;
import java.util.Map;

/** 仅收业务字段，保留显式 null 与未提交之间的差异。 */
@Getter
@Setter
public class WorkItemSaveDto {
    private Long id;
    private Long projectId;
    private Long version;
    private String typeCode;
    private String status;
    private Map<String, Object> customFields;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private final Map<String, Object> changes = new LinkedHashMap<>();

    @JsonAnySetter
    public void accept(String key, Object value) {
        String column = switch (key) {
            case "title", "description", "priority" -> key;
            case "assigneeId" -> "assignee_id";
            case "reporterId" -> "reporter_id";
            case "parentId" -> "parent_id";
            case "moduleId" -> "module_id";
            case "sprintId" -> "sprint_id";
            case "endTime" -> "end_time";
            default -> throw new IllegalArgumentException("字段不可写 " + key);
        };
        changes.put(column, value);
    }

    public PmWorkItem input() {
        PmWorkItem item = new PmWorkItem();
        item.setId(id);
        item.setProjectId(projectId);
        item.setTypeCode(typeCode);
        item.setStatus(status);
        item.setVersion(version);
        item.setCustomFields(customFields);
        return item;
    }
}
