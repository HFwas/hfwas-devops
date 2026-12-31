package com.hfwas.devops.pm.project.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.project.entity.PmProject;
import com.hfwas.devops.pm.project.mapper.PmProjectMapper;
import com.hfwas.devops.pm.project.model.ProjectOverview;
import com.hfwas.devops.pm.project.model.ProjectOverview.Activity;
import com.hfwas.devops.pm.project.model.ProjectOverview.Metric;
import com.hfwas.devops.user.spi.UserDisplayNameResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ProjectOverviewService {
    private static final Set<String> STATUSES = Set.of("planned", "active", "completed");
    private final ProjectAccessGuard access;
    private final PmProjectMapper projects;
    private final UserDisplayNameResolver users;
    private final JdbcTemplate db;

    @Transactional(readOnly = true)
    public ProjectOverview get(Long id) {
        PmProject project = access.currentProject(id, false);
        var config = overview(project);
        return new ProjectOverview(id, project.getTenantId(), project.getCode(), project.getName(),
                project.getDescription(), utc(project.getCreateTime()), users.resolve(project.getCreateBy()),
                config.getOrDefault("status", "planned"), config.getOrDefault("announcement", ""),
                access.canEdit(project), metrics(id), activities(project));
    }

    @Transactional
    public void update(Long id, JsonNode body) {
        // Lock before reading settings so a concurrent announcement cannot erase a status change.
        PmProject project = access.currentProject(id, true);
        boolean profile = body.size() == 3 && body.path("name").isTextual()
                && body.path("description").isTextual() && body.path("status").isTextual();
        boolean statusOnly = body.size() == 1 && body.path("status").isTextual();
        boolean announcement = body.size() == 1 && body.path("announcement").isTextual();
        if (!profile && !statusOnly && !announcement) {
            throw new BizException(ResultCode.BAD_REQUEST, "请单独提交项目资料、状态或公告");
        }

        PmProject update = new PmProject();
        update.setId(id);
        if (profile) {
            String name = body.get("name").textValue().strip();
            if (name.isEmpty() || name.length() > 128) {
                throw new BizException(ResultCode.BAD_REQUEST, "项目名称须为 1–128 个字符");
            }
            String description = body.get("description").textValue();
            if (description.length() > 2000) {
                throw new BizException(ResultCode.BAD_REQUEST, "项目描述不能超过 2000 个字符");
            }
            update.setName(name);
            update.setDescription(description);
        }

        var config = overview(project);
        if (announcement) {
            String text = body.get("announcement").textValue();
            if (text.length() > 2000) {
                throw new BizException(ResultCode.BAD_REQUEST, "公告不能超过 2000 个字符");
            }
            config.put("announcement", text);
        } else {
            String status = body.get("status").textValue();
            if (!STATUSES.contains(status)) throw new BizException(ResultCode.BAD_REQUEST, "项目状态无效");
            config.put("status", status);
        }
        Map<String, Object> settings = new LinkedHashMap<>();
        if (project.getSettings() != null) settings.putAll(project.getSettings());
        settings.put("overview", config);
        update.setSettings(settings);
        projects.updateById(update);
    }

    private static Map<String, String> overview(PmProject project) {
        Map<String, String> result = new LinkedHashMap<>();
        if (project.getSettings() != null && project.getSettings().get("overview") instanceof Map<?, ?> values) {
            for (String key : List.of("status", "announcement")) {
                if (values.get(key) instanceof String value) result.put(key, value);
            }
        }
        return result;
    }

    private Map<String, Metric> metrics(Long id) {
        Map<String, Metric> result = new LinkedHashMap<>();
        for (String type : List.of("requirement", "bug", "task")) result.put(type, new Metric(0, 0));
        // A project-specific workflow replaces the entire default workflow for that type.
        db.query("""
                WITH totals AS (
                    SELECT type_code, status, COUNT(*) AS amount,
                           COUNT(CASE WHEN end_time < UTC_TIMESTAMP() THEN 1 END) AS overdue
                    FROM pm_work_item
                    WHERE project_id=? AND del_flag=0 AND type_code IN ('requirement','bug','task')
                      AND status NOT IN ('done','closed')
                    GROUP BY type_code, status
                )
                SELECT t.type_code, SUM(t.amount), SUM(t.overdue)
                FROM totals t
                WHERE NOT EXISTS (
                    SELECT 1 FROM pm_status_definition s
                    WHERE s.type_code=t.type_code AND s.status_code=t.status
                      AND (s.is_final=1 OR (t.type_code='requirement' AND s.is_initial=1))
                      AND (s.project_id=? OR (s.project_id IS NULL AND NOT EXISTS (
                          SELECT 1 FROM pm_status_definition p WHERE p.project_id=? AND p.type_code=t.type_code
                      )))
                )
                GROUP BY t.type_code
                """, rs -> {
            result.put(rs.getString(1), new Metric(rs.getInt(2), rs.getInt(3)));
        }, id, id, id);
        return result;
    }

    private List<Activity> activities(PmProject project) {
        // Keep the two source ids separate. The combined result exposes no request or field payloads.
        return db.query("""
                (SELECT id, user_id AS actor_id, COALESCE(NULLIF(display_name,''), username, '系统') AS actor_name,
                        create_time, summary, NULL AS item_id, NULL AS item_key, NULL AS item_title
                 FROM sys_oper_log
                 WHERE module='pm' AND biz_type='project' AND biz_id=? AND status='success'
                 ORDER BY create_time DESC, id DESC LIMIT 100)
                UNION ALL
                (SELECT a.id, a.actor_id, a.actor_name, a.create_time,
                        CASE a.event_type
                          WHEN 'CREATE' THEN '创建了工作项'
                          WHEN 'FIELD_CHANGE' THEN CONCAT('更新了', COALESCE(a.field_name, '工作项'))
                          WHEN 'LINK_ADD' THEN '添加了关联'
                          ELSE '更新了工作项' END,
                        w.id AS item_id, CONCAT(UPPER(?), '-', w.item_no), w.title
                 FROM pm_work_item_activity a JOIN pm_work_item w ON w.id=a.work_item_id
                 WHERE w.project_id=? AND w.del_flag=0
                 ORDER BY a.create_time DESC, a.id DESC LIMIT 100)
                ORDER BY create_time DESC, id DESC, item_id DESC LIMIT 100
                """, (rs, index) -> {
            Long item = rs.getObject("item_id", Long.class);
            String id = (item == null ? "project-" : "item-") + rs.getString("id");
            return new Activity(id, rs.getObject("actor_id", Long.class), rs.getString("actor_name"),
                    utc(rs.getObject("create_time", LocalDateTime.class)), rs.getString("summary"),
                    item, rs.getString("item_key"), rs.getString("item_title"));
        }, project.getId().toString(), project.getCode(), project.getId());
    }

    private static Instant utc(LocalDateTime value) {
        return value == null ? null : value.toInstant(ZoneOffset.UTC);
    }
}
