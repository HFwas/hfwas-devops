package com.hfwas.devops.pm.field.spi.handler;

import com.hfwas.devops.pm.field.model.FieldType;
import org.springframework.stereotype.Component;

@Component
public class MultiSelectFieldTypeHandler extends SelectFieldTypeHandler {
    @Override
    public Object normalize(com.hfwas.devops.pm.field.model.FieldDefinition definition, Object raw) {
        if (raw == null) return null;
        if (!(raw instanceof java.util.Collection<?> values)) {
            throw new IllegalArgumentException("多选字段需要数组");
        }
        return values.stream().map(String::valueOf).distinct().toList();
    }

    @Override
    public FieldType type() {
        return FieldType.MULTI_SELECT;
    }
}
