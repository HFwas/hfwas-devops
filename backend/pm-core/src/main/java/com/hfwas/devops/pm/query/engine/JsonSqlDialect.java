package com.hfwas.devops.pm.query.engine;


import java.util.regex.Pattern;

/**
 * MySQL JSON 字段 SQL 片段（custom_fields 存 TEXT JSON）。
 * 字段 key 必须经过白名单格式校验，禁止拼入任意标识符。
 */
public final class JsonSqlDialect {

    private static final Pattern FIELD_KEY_PATTERN = Pattern.compile("^[A-Za-z_][A-Za-z0-9_]{0,63}$");

    private JsonSqlDialect() {
    }

    public static void validateFieldKey(String fieldKey) {
        if (fieldKey == null || !FIELD_KEY_PATTERN.matcher(fieldKey).matches()) {
            throw new IllegalArgumentException("非法自定义字段编码: " + fieldKey);
        }
    }

    /** 仅生成可信列和路径表达式。值一律由 Wrapper 绑定。 */
    public static String expression(String key, String castType) {
        validateFieldKey(key);
        String raw = "JSON_EXTRACT(custom_fields, '$." + key + "')";
        String value = "CASE WHEN JSON_VALID(custom_fields) THEN CASE WHEN JSON_TYPE(" + raw
                + ") <> 'NULL' THEN JSON_UNQUOTE(" + raw + ") END END";
        if (castType == null) return value;
        String valid = switch (castType) {
            case "DECIMAL(30,10)" -> "^-?[0-9]+([.][0-9]+)?$";
            case "DATE" -> "^[0-9]{4}-[0-9]{2}-[0-9]{2}$";
            case "DATETIME" -> "^[0-9]{4}-[0-9]{2}-[0-9]{2}([ T][0-9]{2}:[0-9]{2}(:[0-9]{2})?)?$";
            default -> throw new IllegalArgumentException("未知比较类型");
        };
        return "CASE WHEN (" + value + ") REGEXP '" + valid + "' THEN CAST((" + value + ") AS " + castType + ") END";
    }
}
