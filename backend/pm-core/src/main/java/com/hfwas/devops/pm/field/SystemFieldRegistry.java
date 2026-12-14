package com.hfwas.devops.pm.field;

import com.hfwas.devops.pm.common.PmDateTimeUtils;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;

import java.util.*;
import java.util.function.BiConsumer;
import java.util.function.Function;

import static com.hfwas.devops.pm.field.SystemFieldRegistry.Capability.*;

/** 系统字段编码同时是可信物理列名。技术列不生成布局定义，普通写入默认关闭。 */
public final class SystemFieldRegistry {
    private SystemFieldRegistry() {}

    enum Capability { FILTER, SORT, BATCH, POST }

    private record Field(String key, String label, String type, Function<PmWorkItem, Object> reader,
                         BiConsumer<PmWorkItem, Object> writer, Set<Capability> capabilities) {
        Field(String key, String label, String type, Function<PmWorkItem, Object> reader,
              BiConsumer<PmWorkItem, Object> writer, Capability... capabilities) {
            this(key, label, type, reader, writer, Set.of(capabilities));
        }
    }

    private static final Map<String, Field> FIELDS;
    public static final Set<String> LAYOUT;
    public static final Set<String> FILTERABLE;
    public static final Set<String> SORTABLE;
    public static final Set<String> MUTABLE;
    public static final Set<String> POST_SETTABLE;

    static {
        Map<String, Field> fields = new LinkedHashMap<>();
        for (Field field : List.of(
                new Field("title", "标题", "TEXT", PmWorkItem::getTitle,
                        (i, v) -> i.setTitle(v == null ? null : v.toString().trim()), FILTER, SORT),
                new Field("description", "描述", "MARKDOWN", PmWorkItem::getDescription,
                        (i, v) -> i.setDescription(Objects.toString(v, null)), FILTER),
                new Field("status", "状态", "STATUS", PmWorkItem::getStatus, null, FILTER, SORT),
                new Field("priority", "优先级", "PRIORITY", PmWorkItem::getPriority,
                        (i, v) -> i.setPriority(Objects.toString(v, null)), FILTER, SORT, BATCH, POST),
                new Field("assignee_id", "负责人", "USER", PmWorkItem::getAssigneeId,
                        (i, v) -> i.setAssigneeId(toLong(v)), FILTER, SORT, BATCH, POST),
                new Field("module_id", "功能模块", "MODULE", PmWorkItem::getModuleId,
                        (i, v) -> i.setModuleId(toLong(v)), FILTER, SORT, BATCH, POST),
                new Field("type_code", "类型", "SELECT", PmWorkItem::getTypeCode, null, FILTER, SORT),
                new Field("end_time", "截止时间", "DATETIME", PmWorkItem::getEndTime,
                        (i, v) -> i.setEndTime(PmDateTimeUtils.parseDateTime(v)), FILTER, SORT, BATCH),
                new Field("reporter_id", "报告人", "USER", PmWorkItem::getReporterId,
                        (i, v) -> i.setReporterId(toLong(v)), FILTER, SORT, POST),
                new Field("parent_id", "父事项", "NUMBER", PmWorkItem::getParentId,
                        (i, v) -> i.setParentId(toLong(v)), FILTER, SORT),
                new Field("sprint_id", "迭代", "NUMBER", PmWorkItem::getSprintId,
                        (i, v) -> i.setSprintId(toLong(v)), FILTER, SORT),
                technical("id", PmWorkItem::getId, SORT),
                technical("project_id", PmWorkItem::getProjectId, FILTER, SORT),
                technical("item_no", PmWorkItem::getItemNo, FILTER, SORT),
                technical("create_time", PmWorkItem::getCreateTime, FILTER, SORT),
                technical("update_time", PmWorkItem::getUpdateTime, FILTER, SORT),
                technical("version", PmWorkItem::getVersion),
                technical("custom_fields", PmWorkItem::getCustomFields),
                technical("del_flag", PmWorkItem::getDelFlag),
                technical("create_by", PmWorkItem::getCreateBy),
                technical("update_by", PmWorkItem::getUpdateBy))) {
            if (fields.put(field.key(), field) != null) throw new IllegalStateException(field.key());
        }
        FIELDS = Collections.unmodifiableMap(fields);
        LAYOUT = keys(f -> f.label() != null);
        FILTERABLE = keys(f -> f.capabilities().contains(FILTER));
        SORTABLE = keys(f -> f.capabilities().contains(SORT));
        MUTABLE = keys(f -> f.writer() != null);
        POST_SETTABLE = keys(f -> f.capabilities().contains(POST));
    }

    private static Field technical(String key, Function<PmWorkItem, Object> reader, Capability... capabilities) {
        return new Field(key, null, null, reader, null, capabilities);
    }

    private static Set<String> keys(java.util.function.Predicate<Field> predicate) {
        Set<String> result = new LinkedHashSet<>();
        FIELDS.values().stream().filter(predicate).map(Field::key).forEach(result::add);
        return Collections.unmodifiableSet(result);
    }

    public static boolean reserved(String key) {
        return key != null && FIELDS.containsKey(key.toLowerCase(Locale.ROOT));
    }

    /** 布局服务会修改返回对象，每次按注册顺序创建独立副本。 */
    public static List<FieldDefinition> definitions() {
        List<FieldDefinition> result = new ArrayList<>();
        for (String key : LAYOUT) {
            Field field = FIELDS.get(key);
            FieldDefinition def = new FieldDefinition();
            def.setFieldKey(key);
            def.setFieldName(field.label());
            def.setFieldType(field.type());
            def.setSortOrder(result.size() + 1);
            def.setSystemFlag(1);
            def.setScope("system");
            def.setBatchEditable(field.capabilities().contains(BATCH) ? 1 : 0);
            def.setBatchOrder(def.getSortOrder());
            result.add(def);
        }
        return result;
    }

    public static Object read(PmWorkItem item, String key) {
        Field field = FIELDS.get(key);
        if (field == null) throw new IllegalArgumentException("未知系统字段 " + key);
        return field.reader().apply(item);
    }

    public static void write(PmWorkItem item, String key, Object value) {
        Field field = FIELDS.get(key);
        if (field == null || field.writer() == null) throw new IllegalArgumentException("字段不可写 " + key);
        field.writer().accept(item, value);
    }

    private static Long toLong(Object value) {
        if (value == null) return null;
        if (value instanceof Number number) return number.longValue();
        String text = value.toString().trim();
        return text.isEmpty() ? null : Long.parseLong(text);
    }
}
