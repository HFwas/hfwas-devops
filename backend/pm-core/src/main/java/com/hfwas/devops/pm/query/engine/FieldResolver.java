package com.hfwas.devops.pm.query.engine;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.field.engine.FieldTypeRegistry;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.query.model.*;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Component;

import java.util.*;

@Component
@RequiredArgsConstructor
public class FieldResolver {

    private static final Set<String> SYSTEM_FIELDS = Set.of(
            "title", "description", "status", "type_code", "priority", "assignee_id", "reporter_id",
            "parent_id", "project_id", "item_no", "create_time", "update_time", "sprint_id", "module_id",
            "end_time"
    );

    private static final Map<String, String> COLUMN_MAP = Map.ofEntries(
            Map.entry("description", "description"),
            Map.entry("type_code", "type_code"),
            Map.entry("assignee_id", "assignee_id"),
            Map.entry("reporter_id", "reporter_id"),
            Map.entry("parent_id", "parent_id"),
            Map.entry("project_id", "project_id"),
            Map.entry("item_no", "item_no"),
            Map.entry("sprint_id", "sprint_id"),
            Map.entry("module_id", "module_id"),
            Map.entry("create_time", "create_time"),
            Map.entry("update_time", "update_time"),
            Map.entry("end_time", "end_time")
    );

    private final FieldTypeRegistry fieldTypeRegistry;

    public void applyCondition(QueryWrapper<PmWorkItem> wrapper,
                               QueryCondition condition,
                               Map<String, FieldDefinition> customFieldMap) {
        if (condition == null || StringUtils.isBlank(condition.getField()) || condition.getOperator() == null) {
            throw new IllegalArgumentException("缺少查询字段或操作符");
        }
        String field = condition.getField();
        var op = condition.getOperator();
        var raw = condition.getValue();
        if (op != QueryOperator.IS_NULL && op != QueryOperator.IS_NOT_NULL && raw == null) {
            throw new IllegalArgumentException("缺少查询值");
        }
        if (op == QueryOperator.BETWEEN && (!(raw instanceof Collection<?> pair) || pair.size() != 2)) {
            throw new IllegalArgumentException("区间需要两个值");
        }
        if (raw instanceof Collection<?> || op == QueryOperator.IN || op == QueryOperator.NOT_IN) {
            int size = toCollection(raw).size();
            if (size < 1 || size > 100) throw new IllegalArgumentException("集合条件仅支持 1 到 100 个值");
        }
        if (field.startsWith("custom.")) {
            String key = field.substring("custom.".length());
            try {
                JsonSqlDialect.validateFieldKey(key);
            } catch (IllegalArgumentException e) {
                throw new BizException(ResultCode.FIELD_UNKNOWN, e.getMessage());
            }
            FieldDefinition def = customFieldMap.get(key);
            if (def == null) {
                throw new BizException(ResultCode.FIELD_UNKNOWN, "Unknown custom field: " + key);
            }
            var handler = fieldTypeRegistry.get(def.getFieldType());
            String cast = handler.comparisonCastType();
            if (cast == null && EnumSet.of(QueryOperator.GT, QueryOperator.GTE, QueryOperator.LT,
                    QueryOperator.LTE, QueryOperator.BETWEEN).contains(op)) {
                throw new IllegalArgumentException("字段不支持范围比较");
            }
            String column = JsonSqlDialect.expression(key, cast);
            Object value = raw instanceof Collection<?> values
                    ? values.stream().map(v -> typedValue(cast, v)).toList() : typedValue(cast, raw);
            if ("MULTI_SELECT".equals(def.getFieldType()) && (op == QueryOperator.EQ || op == QueryOperator.NE
                    || op == QueryOperator.IN || op == QueryOperator.NOT_IN)) {
                String array = "CASE WHEN JSON_VALID(custom_fields) THEN CASE WHEN JSON_TYPE(JSON_EXTRACT("
                        + "custom_fields, '$." + key + "')) = 'ARRAY' THEN JSON_EXTRACT(custom_fields, '$." + key + "') END END";
                boolean exclude = op == QueryOperator.NE || op == QueryOperator.NOT_IN;
                wrapper.and(group -> {
                    for (Object option : toCollection(value)) {
                        if (!exclude) group.or();
                        group.apply("JSON_CONTAINS((" + array + "), JSON_QUOTE({0})) = " + (exclude ? "0" : "1"), option);
                    }
                });
            } else {
                applyBound(wrapper, column, op, value);
            }
            return;
        }
        if (!SYSTEM_FIELDS.contains(field)) {
            throw new IllegalArgumentException("Unknown system field: " + field);
        }
        applySystemCondition(wrapper, field, condition);
    }

    private void applySystemCondition(QueryWrapper<PmWorkItem> wrapper, String field, QueryCondition condition) {
        String column = COLUMN_MAP.getOrDefault(field, field);
        QueryOperator op = condition.getOperator();
        Object value = "end_time".equals(field) ? normalizeTemporal(condition.getValue()) : condition.getValue();
        applyBound(wrapper, column, op, value);
    }

    String sortExpression(FieldDefinition field) {
        return JsonSqlDialect.expression(field.getFieldKey(), fieldTypeRegistry.get(field.getFieldType()).comparisonCastType());
    }

    private Object typedValue(String cast, Object value) {
        if (value == null) return null;
        if ("DECIMAL(30,10)".equals(cast)) return new java.math.BigDecimal(value.toString());
        if ("DATE".equals(cast)) return java.time.LocalDate.parse(value.toString());
        if ("DATETIME".equals(cast)) return com.hfwas.devops.pm.common.PmDateTimeUtils.parseDateTime(value);
        return value.toString();
    }

    private void applyBound(QueryWrapper<PmWorkItem> wrapper, String column, QueryOperator op, Object value) {
        switch (op) {
            case EQ -> wrapper.eq(column, value);
            case NE -> wrapper.ne(column, value);
            case GT -> wrapper.gt(column, value);
            case GTE -> wrapper.ge(column, value);
            case LT -> wrapper.lt(column, value);
            case LTE -> wrapper.le(column, value);
            case LIKE -> wrapper.like(column, value);
            case NOT_LIKE -> wrapper.notLike(column, value);
            case IN -> wrapper.in(column, toCollection(value));
            case NOT_IN -> wrapper.notIn(column, toCollection(value));
            case IS_NULL -> wrapper.isNull(column);
            case IS_NOT_NULL -> wrapper.isNotNull(column);
            case BETWEEN -> {
                if (value instanceof Collection<?> c) {
                    List<?> list = new ArrayList<>(c);
                    if (list.size() >= 2) {
                        wrapper.between(column, list.get(0), list.get(1));
                    }
                }
            }
            default -> throw new IllegalArgumentException("Unsupported operator: " + op);
        }
    }

    private Object normalizeTemporal(Object value) {
        if (value instanceof Collection<?> collection) {
            return collection.stream().map(this::normalizeTemporalSingle).toList();
        }
        return normalizeTemporalSingle(value);
    }

    private Object normalizeTemporalSingle(Object value) {
        if (!(value instanceof String text)) {
            return value;
        }
        try {
            return com.hfwas.devops.pm.common.PmDateTimeUtils.formatDateTime(
                    com.hfwas.devops.pm.common.PmDateTimeUtils.parseDateTime(text));
        } catch (RuntimeException ignored) {
            return text;
        }
    }

    private Collection<?> toCollection(Object value) {
        if (value instanceof Collection<?> collection) {
            return collection;
        }
        if (value instanceof Object[] array) {
            return Arrays.asList(array);
        }
        return List.of(value);
    }

    public void applyGroup(QueryWrapper<PmWorkItem> wrapper,
                           QueryConditionGroup group,
                           Map<String, FieldDefinition> customFieldMap) {
        if (group == null) {
            return;
        }
        wrapper.and(w -> {
            boolean first = true;
            for (QueryCondition condition : group.getConditions()) {
                if (first) {
                    applyCondition(w, condition, customFieldMap);
                    first = false;
                } else if (group.getLogic() == QueryLogic.OR) {
                    w.or(sub -> applyCondition(sub, condition, customFieldMap));
                } else {
                    applyCondition(w, condition, customFieldMap);
                }
            }
            for (QueryConditionGroup nested : group.getGroups()) {
                if (group.getLogic() == QueryLogic.OR) {
                    w.or(sub -> applyGroup(sub, nested, customFieldMap));
                } else {
                    applyGroup(w, nested, customFieldMap);
                }
            }
        });
    }
}
