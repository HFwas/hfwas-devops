package com.hfwas.devops.pm.field.spi;

import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.model.FieldType;

public interface FieldTypeHandler {
    FieldType type();

    void validate(FieldDefinition definition, Object value);

    Object normalize(FieldDefinition definition, Object raw);

    default boolean supportsQuery() {
        return true;
    }

    default String comparisonCastType() {
        return null;
    }
}
