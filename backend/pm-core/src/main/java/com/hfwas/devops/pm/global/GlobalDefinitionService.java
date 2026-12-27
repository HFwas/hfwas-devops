package com.hfwas.devops.pm.global;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.field.SystemFieldRegistry;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class GlobalDefinitionService {
    private static final Set<String> FIELDS = Set.of("TEXT","TEXTAREA","SELECT","MULTI_SELECT",
            "INTEGER","DECIMAL","DATE","USER","MULTI_USER");
    private static final Set<String> STAGES = Set.of("TODO","IN_PROGRESS","DONE");
    private final CurrentUserAccessor user;
    private final JdbcTemplate db;
    private final ObjectMapper json;

    public record Input(String id, String name, String type, List<String> options, String description) {}
    public record Definition(String id, String name, String type, List<String> options, String description,
                             boolean system, String author, String date, long refs) {}

    private long tenant(String kind) {
        Long tenant = user.currentTenantId();
        if (tenant == null) throw new BizException(ResultCode.TENANT_CONTEXT_MISSING);
        if (!user.isAdmin() && !Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM sys_tenant_member
                WHERE tenant_id=? AND user_id=? AND tenant_role='tenant_admin' AND status=1 AND del_flag=0)
                """, Boolean.class, tenant, user.currentUserId()))) {
            throw new BizException(ResultCode.FORBIDDEN);
        }
        check("fields".equals(kind) || "statuses".equals(kind), "无效的字典分类");
        return tenant;
    }

    private static void check(boolean valid, String message) {
        if (!valid) throw new BizException(ResultCode.BAD_REQUEST, message);
    }

    private List<Definition> builtins(String kind, long tenant) {
        if ("fields".equals(kind)) {
            Long count = db.queryForObject("""
                    SELECT COUNT(*) FROM pm_project_issue_type t JOIN pm_project p ON p.id=t.project_id
                    WHERE p.tenant_id=? AND p.del_flag=0
                    """, Long.class, tenant);
            return SystemFieldRegistry.definitions().stream().map(f -> new Definition(
                    "system:"+f.getFieldKey(), f.getFieldName(), f.getFieldType(), List.of(),
                    f.getFieldName(), true, "系统管理员", null, count)).toList();
        }
        return db.query("""
                SELECT MIN(s.id) AS id, s.status_name, MAX(s.is_initial) AS initial_flag,
                       MAX(s.is_final OR s.status_code='done') AS finished,
                       COUNT(DISTINCT s.type_code) AS refs
                FROM pm_status_definition s WHERE s.project_id IS NULL
                GROUP BY s.status_name ORDER BY MIN(s.sort_order), MIN(s.id)
                """, (r, i) -> new Definition("system:"+r.getString("id"), r.getString("status_name"),
                r.getBoolean("initial_flag") ? "TODO" : r.getBoolean("finished") ? "DONE" : "IN_PROGRESS",
                List.of(), "默认工作流", true, "系统管理员", null, r.getLong("refs")));
    }

    // Project definitions refer to a stable code. A display-name match alone is never a binding.
    private Map<String,Long> references(String kind, long tenant) {
        String sql = "fields".equals(kind) ? """
                SELECT f.field_key, SUM(GREATEST(1, JSON_LENGTH(f.applicable_types)))
                FROM pm_field_definition f JOIN pm_project p ON p.id=f.project_id
                WHERE p.tenant_id=? AND p.del_flag=0 AND f.del_flag=0 AND LEFT(f.field_key,7)='global_'
                GROUP BY f.field_key
                """ : """
                SELECT s.status_code, COUNT(DISTINCT s.project_id,s.type_code)
                FROM pm_status_definition s JOIN pm_project p ON p.id=s.project_id
                WHERE p.tenant_id=? AND p.del_flag=0 AND LEFT(s.status_code,7)='global_'
                GROUP BY s.status_code
                """;
        Map<String,Long> refs = new HashMap<>();
        db.query(sql, r -> { refs.put(r.getString(1).substring(7), r.getLong(2)); }, tenant);
        return refs;
    }

    public List<Definition> list(String kind) {
        long tenant = tenant(kind);
        var refs = references(kind, tenant);
        var rows = new ArrayList<>(db.query("""
                SELECT d.*,u.display_name FROM pm_global_definition d LEFT JOIN sys_user u ON u.id=d.create_by
                WHERE d.tenant_id=? AND d.kind=? ORDER BY d.id DESC
                """, (r, i) -> new Definition(r.getString("id"), r.getString("name"), r.getString("value_type"),
                options(r.getString("options_json")), r.getString("description"), false,
                r.getString("display_name"), r.getDate("create_time").toString(), refs.getOrDefault(r.getString("id"),0L)),
                tenant, kind));
        rows.addAll(builtins(kind, tenant));
        return rows;
    }

    private List<String> options(String value) {
        try {
            return json.readValue(value, new TypeReference<>() {});
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("无法读取字段选项", ex);
        }
    }

    private long lock(long tenant, String kind, String id) {
        if (id != null && id.startsWith("system:")) throw new BizException(ResultCode.FORBIDDEN, "系统项只读");
        long key;
        try {
            key = Long.parseLong(id);
        } catch (NumberFormatException e) {
            throw new BizException(ResultCode.BAD_REQUEST,"无效的定义 ID");
        }
        check(key > 0 && Long.toString(key).equals(id), "无效的定义 ID");
        return db.queryForList("""
                SELECT id FROM pm_global_definition WHERE tenant_id=? AND kind=? AND id=? FOR UPDATE
                """, Long.class, tenant, kind, key).stream().findFirst()
                .orElseThrow(() -> new BizException(ResultCode.NOT_FOUND));
    }

    @Transactional
    public String save(String kind, Input input) {
        long tenant = tenant(kind);
        String name = Objects.toString(input.name(),"").strip();
        String description = Objects.toString(input.description(),"").strip();
        check(!name.isEmpty() && name.length() <= 40, "名称必须为 1 至 40 个字符");
        check(description.length() <= 200, "描述不能超过 200 个字符");
        String type = input.type();
        check(type != null && ("fields".equals(kind) ? FIELDS : STAGES).contains(type), "无效的字段类型或状态阶段");
        var options = new LinkedHashSet<String>();
        for (String option : input.options() == null ? List.<String>of() : input.options()) {
            check(option != null && !option.isBlank() && options.add(option.strip()), "请填写不重复的列表选项");
        }
        check(type.endsWith("SELECT") == !options.isEmpty(), "列表字段必须提供选项，其他类型不能设置选项");
        if (builtins(kind, tenant).stream().anyMatch(v -> v.name().equalsIgnoreCase(name)))
            throw new BizException(ResultCode.DUPLICATE, "名称已存在");
        try {
            String data = json.writeValueAsString(options);
            if (input.id() == null) {
                long id = IdWorker.getId();
                db.update("""
                        INSERT INTO pm_global_definition
                        (id,tenant_id,kind,name,value_type,options_json,description,create_by,create_time)
                        VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP())
                        """, id, tenant, kind, name, type, data, description, user.currentUserId());
                return Long.toString(id);
            }
            long id = lock(tenant, kind, input.id());
            check(type.equals(db.queryForObject("SELECT value_type FROM pm_global_definition WHERE id=? AND tenant_id=?",
                    String.class, id, tenant)), "不能修改字段类型或状态阶段");
            db.update("UPDATE pm_global_definition SET name=?,options_json=?,description=? WHERE tenant_id=? AND kind=? AND id=?",
                    name, data, description, tenant, kind, id);
            return input.id();
        } catch (DuplicateKeyException e) {
            throw new BizException(ResultCode.DUPLICATE, "名称已存在");
        } catch (JsonProcessingException e) {
            throw new BizException(ResultCode.BAD_REQUEST, "选项格式错误");
        }
    }

    @Transactional
    public void delete(String kind, String id) {
        long tenant = tenant(kind);
        long key = lock(tenant, kind, id);
        if (references(kind, tenant).containsKey(id))
            throw new BizException(ResultCode.OPERATION_FAILED, "已有引用，无法删除");
        db.update("DELETE FROM pm_global_definition WHERE tenant_id=? AND kind=? AND id=?", tenant, kind, key);
    }
}
