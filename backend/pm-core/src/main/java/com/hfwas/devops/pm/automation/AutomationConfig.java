package com.hfwas.devops.pm.automation;

import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import java.util.*;

public record AutomationConfig(String name, String description, List<String> types, String trigger,
                               String triggerField, String from, String to, String logic,
                               List<Condition> conditions, List<Action> actions) {
    public AutomationConfig {
        description = Objects.toString(description,"");
        triggerField = Objects.toString(triggerField,"");
        from = Objects.toString(from,"");
        to = Objects.toString(to,"");
    }
    public record Condition(String field, String op, String value) {
        public Condition { value=Objects.toString(value,""); }
    }
    public record Action(String type, String field, String value) {
        public Action { field=Objects.toString(field,""); value=Objects.toString(value,""); }
    }
    public static final Set<String> TRIGGERS = Set.of("created", "field", "status");
    public static final Set<String> OPS = Set.of("eq", "ne", "contains", "empty", "notempty");
    public static final Set<String> ACTIONS = Set.of("assign", "field", "transition", "notify");

    static void require(boolean valid, String message) {
        if (!valid) throw new BizException(ResultCode.BAD_REQUEST, message);
    }

    static boolean text(String value, int max, boolean required) {
        if (value == null) return !required;
        return (!required || value.codePoints().anyMatch(c -> !Character.isWhitespace(c) && !Character.isSpaceChar(c))) && value.codePointCount(0,value.length()) <= max
                && value.codePoints().noneMatch(c -> Character.isISOControl(c) || c == 0x202E || c == 0x202D);
    }

    public void validateShape(boolean publish) {
        require(text(name,80,true), "规则名称必填，最多80字符且不能含控制字符");
        require(text(description,500,false), "描述最多500字符且不能含控制字符");
        require(types != null && types.size() <= 50 && types.stream().allMatch(v -> text(v,64,true)),
                "事项类型无效");
        require(types.size() == new HashSet<>(types).size(), "事项类型不能重复");
        require(TRIGGERS.contains(Objects.toString(trigger,"")), "触发器无效");
        require(Set.of("AND","OR").contains(Objects.toString(logic,"")), "条件逻辑无效");
        require(text(triggerField,128,false) && text(from,64,false) && text(to,64,false), "触发参数无效");
        require(conditions != null && conditions.size() <= 20, "最多20个条件");
        for (Condition c : conditions) {
            require(c != null && text(c.field,128,true) && OPS.contains(Objects.toString(c.op,""))
                    && text(c.value,500,false), "条件无效");
            if (publish && !Set.of("empty","notempty").contains(c.op)) require(text(c.value,500,true),"条件值必填");
        }
        require(actions != null && actions.size() <= 5, "最多5个动作");
        for (Action a : actions) {
            require(a != null && ACTIONS.contains(Objects.toString(a.type,"")) && text(a.field,128,false)
                    && text(a.value,500,false), "动作无效");
            if (publish) {
                require(text(a.value,500,true), "动作值必填");
                if ("field".equals(a.type)) require(text(a.field,128,true),"动作字段必填");
            }
        }
        if (publish) {
            require(!types.isEmpty(), "至少选择一种事项类型");
            require(!actions.isEmpty(), "至少配置一个动作");
            if ("field".equals(trigger)) require(text(triggerField,128,true), "请选择关注字段");
            if ("status".equals(trigger)) require(text(to,64,true) && !Objects.equals(from,to), "目标状态必填且不能与来源相同");
        }
    }

    public boolean matchesEvent(String event, String type, Set<String> changed, Map<String,Object> snapshot) {
        if (!types.contains(type) || !trigger.equals(event)) return false;
        if ("field".equals(event)) return changed.contains(triggerField);
        if ("status".equals(event)) return (from == null || from.isBlank() || Objects.equals(from,snapshot.get("_from")))
                && Objects.equals(to,snapshot.get("status"));
        return true;
    }

    public boolean matchesConditions(Map<String,Object> snapshot) {
        if (conditions.isEmpty()) return true;
        return "AND".equals(logic) ? conditions.stream().allMatch(c -> matches(c,snapshot.get(c.field)))
                : conditions.stream().anyMatch(c -> matches(c,snapshot.get(c.field)));
    }

    private boolean matches(Condition c, Object actual) {
        boolean empty = actual == null || actual instanceof String s && s.isBlank()
                || actual instanceof Collection<?> values && values.isEmpty();
        String value = Objects.toString(actual,"");
        return switch(c.op) {
            case "empty" -> empty;
            case "notempty" -> !empty;
            case "eq" -> !empty && equalValue(actual,c.value);
            case "ne" -> empty || !equalValue(actual,c.value);
            case "contains" -> !empty && (actual instanceof Collection<?> values
                    ? values.stream().anyMatch(v -> equalValue(v,c.value)) : value.contains(c.value));
            default -> false;
        };
    }

    private static boolean equalValue(Object actual, String expected) {
        if (actual instanceof Number n) {
            try { return new java.math.BigDecimal(n.toString()).compareTo(new java.math.BigDecimal(expected)) == 0; }
            catch (NumberFormatException ignored) { return false; }
        }
        if (actual instanceof Collection<?> values) return values.stream().anyMatch(v -> equalValue(v,expected));
        return Objects.toString(actual,"").equals(expected);
    }
}
