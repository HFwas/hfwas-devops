package com.hfwas.devops.pm.automation;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.hfwas.devops.pm.field.SystemFieldRegistry;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

/** Enqueues in the same transaction as the source work item/activity. */
@Component
@RequiredArgsConstructor
public class AutomationEventCapture {
    private final JdbcTemplate db;
    private final AutomationJson json;
    private final CurrentUserAccessor user;
    private static final ThreadLocal<Boolean> EXECUTING = new ThreadLocal<>();

    public static boolean isExecuting() { return Boolean.TRUE.equals(EXECUTING.get()); }

    static void withoutChaining(Runnable action) {
        try { EXECUTING.set(true); action.run(); }
        finally { EXECUTING.remove(); }
    }

    public static Map<String,Object> snapshot(PmWorkItem item) {
        Map<String,Object> values = new LinkedHashMap<>();
        if (item.getCustomFields() != null) values.putAll(item.getCustomFields());
        for (String field : SystemFieldRegistry.LAYOUT) {
            if ("description".equals(field)) continue;
            Object val = SystemFieldRegistry.read(item,field);
            values.put(field, val instanceof Long || val instanceof java.time.temporal.TemporalAccessor ? val.toString() : val);
        }
        return values;
    }

    @Transactional(propagation=Propagation.MANDATORY)
    public void capture(PmWorkItem oldItem, PmWorkItem item, Set<String> changes) {
        if (Boolean.TRUE.equals(EXECUTING.get())) return;
        var live = db.queryForList("""
                SELECT r.id,r.generation,r.published_revision,v.config_json FROM pm_automation_rule r
                JOIN pm_automation_rule_revision v ON v.id=r.published_revision
                WHERE r.project_id=? AND r.status='enabled' ORDER BY r.id
                """,item.getProjectId());
        if (live.isEmpty()) return;
        var snapshot = snapshot(item);
        if (oldItem != null) snapshot.put("_from",oldItem.getStatus());
        List<String> events = oldItem == null ? List.of("created") :
                changes.contains("status") ? List.of("field","status") : List.of("field");
        for (String event : events) {
            var matching = live.stream().filter(row -> json.config((String)row.get("config_json"))
                    .matchesEvent(event,item.getTypeCode(),changes,snapshot)).toList();
            if (matching.isEmpty()) continue;
            // Retain only fields referenced by matching rules. Do not retain free-form work item bodies.
            Map<String,Object> retained = new LinkedHashMap<>();
            for (var row : matching) {
                var config = json.config((String)row.get("config_json"));
                for (var condition : config.conditions()) retained.put(condition.field(),snapshot.get(condition.field()));
            }
            long eventId = IdWorker.getId();
            db.update("""
                    INSERT INTO pm_automation_event(id,project_id,item_id,item_version,event_type,type_code,snapshot_json,changed_json,actor_id)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    """,eventId,item.getProjectId(),item.getId(),item.getVersion(),event,item.getTypeCode(),
                    json.write(retained),json.write(changes),user.currentUserId());
            for (var row : matching) {
                db.update("""
                        INSERT INTO pm_automation_run(id,project_id,rule_id,revision_id,event_id,generation,status,item_version)
                        VALUES (?,?,?,?,?,?,'queued',?)
                        """,IdWorker.getId(),item.getProjectId(),row.get("id"),row.get("published_revision"),eventId,
                        row.get("generation"),item.getVersion());
            }
        }
    }
}
