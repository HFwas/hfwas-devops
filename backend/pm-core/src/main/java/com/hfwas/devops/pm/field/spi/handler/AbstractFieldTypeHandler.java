package com.hfwas.devops.pm.field.spi.handler;

import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.spi.FieldTypeHandler;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Component;


@Component
public abstract class AbstractFieldTypeHandler implements FieldTypeHandler {

    protected void requireNonNull(Object value, FieldDefinition definition) {
        if (value == null || (value instanceof String s && StringUtils.isBlank(s))) {
            throw new IllegalArgumentException(definition.getFieldName() + " 不能为空");
        }
    }

}
