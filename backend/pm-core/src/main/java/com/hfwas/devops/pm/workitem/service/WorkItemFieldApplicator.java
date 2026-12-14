package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.pm.field.SystemFieldRegistry;
import com.hfwas.devops.pm.field.engine.FieldTypeRegistry;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class WorkItemFieldApplicator {
    private final FieldTypeRegistry fieldTypeRegistry;

    public void apply(PmWorkItem item, String fieldKey, Object rawValue, List<FieldDefinition> definitions) {
        if (item == null || StringUtils.isBlank(fieldKey)) {
            return;
        }
        String key = fieldKey.trim();
        FieldDefinition def = findDefinition(definitions, key);
        if (def != null && def.getSystemFlag() != null && def.getSystemFlag() == 1) {
            SystemFieldRegistry.write(item, key, rawValue);
            return;
        }
        Map<String, Object> custom = item.getCustomFields() != null
                ? new HashMap<>(item.getCustomFields()) : new HashMap<>();
        if (def != null) {
            var handler = fieldTypeRegistry.get(def.getFieldType());
            handler.validate(def, rawValue);
            Object normalized = handler.normalize(def, rawValue);
            if (normalized == null) {
                custom.remove(key);
            } else {
                custom.put(key, normalized);
            }
        } else {
            throw new com.hfwas.devops.common.error.BizException(
                    com.hfwas.devops.common.error.ResultCode.FIELD_UNKNOWN, "未知字段 " + key);
        }
        item.setCustomFields(custom);
    }

    private FieldDefinition findDefinition(List<FieldDefinition> definitions, String fieldKey) {
        if (definitions == null) {
            return null;
        }
        return definitions.stream()
                .filter(def -> fieldKey.equals(def.getFieldKey()))
                .findFirst()
                .orElse(null);
    }
}
