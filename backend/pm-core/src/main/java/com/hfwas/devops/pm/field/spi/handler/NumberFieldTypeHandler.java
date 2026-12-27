package com.hfwas.devops.pm.field.spi.handler;

import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.model.FieldType;
import org.springframework.stereotype.Component;

@Component
public class NumberFieldTypeHandler extends AbstractFieldTypeHandler {
    @Override
    public FieldType type() {
        return FieldType.NUMBER;
    }

    @Override
    public String comparisonCastType() {
        return "DECIMAL(30,10)";
    }

    @Override
    public void validate(FieldDefinition definition, Object value) {
        if (definition.getRequiredFlag() != null && definition.getRequiredFlag() == 1) {
            requireNonNull(value, definition);
        }
    }

    @Override
    public Object normalize(FieldDefinition definition, Object raw) {
        if (raw == null) {
            return null;
        }
        if (definition.getConfig() != null && "INTEGER".equals(definition.getConfig().get("globalType"))) {
            var value = new java.math.BigDecimal(raw.toString());
            if (value.stripTrailingZeros().scale() > 0) throw new IllegalArgumentException("请填写整数");
            return value;
        }
        if (raw instanceof Number number) {
            return number;
        }
        return Double.valueOf(String.valueOf(raw));
    }
}
