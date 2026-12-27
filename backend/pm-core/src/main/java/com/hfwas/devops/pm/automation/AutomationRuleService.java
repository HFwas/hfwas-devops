package com.hfwas.devops.pm.automation;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.hfwas.devops.pm.field.SystemFieldRegistry;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.service.FieldDefinitionService;
import com.hfwas.devops.pm.meta.ProjectIssueTypeService;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.service.StatusDefinitionService;
import com.hfwas.devops.pm.workitem.service.WorkItemFieldApplicator;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import static com.hfwas.devops.pm.automation.AutomationConfig.require;

@Service
@RequiredArgsConstructor
public class AutomationRuleService {
    private final JdbcTemplate db;
    private final AutomationAccess access;
    private final AutomationJson json;
    private final ProjectIssueTypeService types;
    private final FieldDefinitionService fields;
    private final StatusDefinitionService workflow;
    private final WorkItemFieldApplicator applicator;
    private final PmWorkItemMapper items;

    public record Save(Long projectId, Long id, Long version, AutomationConfig config, Long ownerId) {}
    public record Change(Long projectId, Long id, Long version, Boolean enabled) {}
    public record Filter(Long projectId, Integer pageNo, Integer pageSize, String keyword,
                         String status, String trigger, String typeCode, Long ruleId, Integer days) {}
    public record Trial(Long projectId, Long itemId, AutomationConfig config) {}
    public record Page(List<Map<String,Object>> records, long total, int current, int size, boolean writable) {}
    public record Choice(String value,String label) {}
    public record Field(String key,String label,String type,boolean writable) {}
    public record TypeMeta(String code,String name,List<Field> fields,List<Choice> statuses) {}
    public record Meta(boolean writable,String currentUserId,List<TypeMeta> types,List<Choice> users) {}

    public Meta meta(Long projectId) {
        var scope = access.resolve(projectId,false);
        var data = types.listForProject(projectId).stream().map(t -> {
            var definitions = definitions(projectId,t.getCode()).values().stream()
                    .map(f -> new Field(f.getFieldKey(),f.getFieldName(),f.getFieldType(),writable(f))).toList();
            var states = workflow.getWorkflow(projectId,t.getCode()).getStatuses().stream()
                    .map(s -> new Choice(s.getStatusCode(),s.getStatusName())).toList();
            return new TypeMeta(t.getCode(),t.getName(),definitions,states);
        }).toList();
        var users = db.query("""
                SELECT DISTINCT u.id,u.display_name FROM sys_user u JOIN sys_tenant_member m ON u.id=m.user_id
                WHERE m.tenant_id=? AND m.status=1 AND m.del_flag=0 AND u.enabled=1 AND u.del_flag=0 ORDER BY u.display_name,u.id
                """,(rs,n)->new Choice(rs.getString(1),rs.getString(2)),scope.tenantId());
        return new Meta(scope.writable(),scope.userId().toString(),data,users);
    }

    private Map<String,FieldDefinition> definitions(Long projectId,String type) {
        var result = new LinkedHashMap<String,FieldDefinition>();
        for (var f : fields.listByProjectAndType(projectId,type)) {
            if (!"description".equals(f.getFieldKey()) && (!SystemFieldRegistry.reserved(f.getFieldKey())
                    || SystemFieldRegistry.LAYOUT.contains(f.getFieldKey()))) result.put(f.getFieldKey(),f);
        }
        return result;
    }

    private static boolean writable(FieldDefinition f) {
        return !Set.of("status","assignee_id","parent_id","reporter_id","sprint_id","description","type_code").contains(f.getFieldKey())
                && (!SystemFieldRegistry.reserved(f.getFieldKey()) || SystemFieldRegistry.MUTABLE.contains(f.getFieldKey()))
                && !Set.of("USER","MULTI_USER","MULTI_SELECT","MODULE","MARKDOWN").contains(f.getFieldType());
    }

    private void validate(Long project, Long tenant, AutomationConfig cfg, boolean publish) {
        require(cfg != null,"缺少规则配置");
        cfg.validateShape(publish);
        if (!publish) return;
        Set<String> enabled = new HashSet<>();
        types.listForProject(project).forEach(t -> enabled.add(t.getCode()));
        require(enabled.containsAll(cfg.types()),"存在未启用事项类型");
        for (String type : cfg.types()) {
            var defs = definitions(project,type);
            var states = workflow.statusLabelMap(project,type);
            if ("field".equals(cfg.trigger())) require(defs.containsKey(cfg.triggerField()),"关注字段未绑定到所有适用类型");
            if ("status".equals(cfg.trigger())) {
                require(states.containsKey(cfg.to()) && (cfg.from()==null || cfg.from().isBlank() || states.containsKey(cfg.from())), "触发状态不适用于所有事项类型");
            }
            for (var c : cfg.conditions()) {
                require(defs.containsKey(c.field()), "条件字段未绑定到所有适用类型");
                if ("contains".equals(c.op())) require(Set.of("TEXT","TEXTAREA","SELECT","MULTI_SELECT").contains(defs.get(c.field()).getFieldType()),"该字段不支持包含");
            }
            for (var a : cfg.actions()) {
                switch(a.type()) {
                    case "assign" -> access.recipient(tenant, parseId(a.value()));
                    case "notify" -> {
                        if (!Set.of("assignee","reporter").contains(a.value())) access.recipient(tenant,parseId(a.value()));
                    }
                    case "transition" -> require(states.containsKey(a.value()),"目标状态不适用于所有事项类型");
                    case "field" -> {
                        var def = defs.get(a.field());
                        require(def!=null && writable(def),"字段不可自动修改或未绑定");
                        if ("priority".equals(a.field())) require(Set.of("low","medium","high","critical").contains(a.value()),"优先级无效");
                        PmWorkItem sample = new PmWorkItem();
                        applicator.apply(sample,a.field(),a.value(),List.of(def));
                        if ("SELECT".equals(def.getFieldType()) && !Integer.valueOf(1).equals(def.getSystemFlag())) {
                            require(fields.resolveOptions(def).stream().anyMatch(o -> a.value().equals(o.getValue())), "选项无效");
                        }
                        if ("title".equals(a.field())) require(a.value().trim().length()<=255,"标题最多255字符");
                    }
                    default -> throw new IllegalStateException("未知动作");
                }
            }
        }
    }

    static long parseId(String value) {
        try { long id=Long.parseLong(value); if(id>0) return id; }
        catch (RuntimeException ignored) {}
        require(false,"用户 ID 无效"); return 0;
    }

    private Map<String,Object> rule(Long project,Long id,boolean lock) {
        require(id!=null,"规则 ID 必填");
        var rows = db.queryForList("SELECT * FROM pm_automation_rule WHERE project_id=? AND id=?"+(lock?" FOR UPDATE":""),project,id);
        require(!rows.isEmpty(),"规则不存在");
        return rows.get(0);
    }
    private void checkVersion(Map<String,Object> row,Long version) {
        require(version!=null && version.equals(number(row,"version")),"规则已被修改，请刷新");
        require(!"archived".equals(row.get("status")),"规则已归档");
    }

    static long number(Map<String,Object> row,String key) { Object value=row.get(key); return value instanceof Boolean b ? (b?1:0) : ((Number)value).longValue(); }

    @Transactional
    public String save(Save req,boolean publish) {
        var scope = access.resolve(req.projectId(),true);
        validate(req.projectId(),scope.tenantId(),req.config(),publish);
        if(req.ownerId()!=null && !req.ownerId().equals(scope.userId())) access.recipient(scope.tenantId(),req.ownerId());
        long id;
        Map<String,Object> row;
        String config = json.write(req.config());
        if (req.id()==null) {
            id=IdWorker.getId();
            db.update("""
                    INSERT INTO pm_automation_rule(id,tenant_id,project_id,name,status,draft_json,owner_id,update_by)
                    VALUES (?,?,?,?,'draft',?,?,?)
                    """,id,scope.tenantId(),req.projectId(),req.config().name().trim(),config,req.ownerId()==null?scope.userId():req.ownerId(),scope.userId());
            row=rule(req.projectId(),id,true);
        } else {
            id=req.id(); row=rule(req.projectId(),id,true);checkVersion(row,req.version());
        }
        if (publish) {
            int revision=db.queryForObject("SELECT COALESCE(MAX(revision),0)+1 FROM pm_automation_rule_revision WHERE rule_id=?",Integer.class,id);
            long revisionId=IdWorker.getId();
            db.update("INSERT INTO pm_automation_rule_revision(id,rule_id,revision,config_json,publisher_id) VALUES (?,?,?,?,?)",
                    revisionId,id,revision,config,scope.userId());
            String status="disabled".equals(row.get("status"))?"disabled":"enabled";
            db.update("""
                    UPDATE pm_automation_rule SET name=?,draft_json=?,published_revision=?,status=?,version=version+1,
                        owner_id=COALESCE(?,owner_id),update_by=?,update_time=UTC_TIMESTAMP() WHERE id=?
                    """,req.config().name().trim(),config,revisionId,status,req.ownerId(),scope.userId(),id);
        } else if (req.id()!=null) {
            db.update("UPDATE pm_automation_rule SET name=CASE WHEN published_revision IS NULL THEN ? ELSE name END,draft_json=?,version=version+1,owner_id=COALESCE(?,owner_id),update_by=?,update_time=UTC_TIMESTAMP() WHERE id=?",
                    req.config().name().trim(),config,req.ownerId(),scope.userId(),id);
        }
        return Long.toString(id);
    }

    @Transactional
    public void toggle(Change req) {
        var scope=access.resolve(req.projectId(),true);
        var row=rule(req.projectId(),req.id(),true); checkVersion(row,req.version());
        require(req.enabled()!=null && row.get("published_revision")!=null,"请先发布规则");
        String status=req.enabled()?"enabled":"disabled";
        if(req.enabled()) {
            String current=db.queryForObject("SELECT config_json FROM pm_automation_rule_revision WHERE id=?",String.class,row.get("published_revision"));
            validate(req.projectId(),scope.tenantId(),json.config(current),true);
        }
        if (!status.equals(row.get("status"))) db.update("""
                UPDATE pm_automation_rule SET status=?,generation=generation+1,version=version+1,update_by=?,update_time=UTC_TIMESTAMP() WHERE id=?
                """,status,scope.userId(),req.id());
    }

    @Transactional
    public String copy(Change req) {
        var scope=access.resolve(req.projectId(),true);
        var original=rule(req.projectId(),req.id(),true);
        var cfg=json.config((String)original.get("draft_json"));
        String prefix=cfg.name();
        String copyName=null;
        for(int n=1;n<=100;n++) {
            String suffix=n==1?"（副本）":"（副本 "+n+"）";
            int limit=80-suffix.codePointCount(0,suffix.length());
            String shortened=prefix.codePointCount(0,prefix.length())>limit
                    ? prefix.substring(0,prefix.offsetByCodePoints(0,limit)) : prefix;
            String candidate=shortened+suffix;
            if(Boolean.FALSE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM pm_automation_rule WHERE project_id=? AND name=?)",Boolean.class,req.projectId(),candidate))) {
                copyName=candidate;break;
            }
        }
        require(copyName!=null,"副本数量过多，请先归档或修改名称");
        var copy=new AutomationConfig(copyName,cfg.description(),cfg.types(),cfg.trigger(),cfg.triggerField(),cfg.from(),cfg.to(),
                cfg.logic(),cfg.conditions(),cfg.actions());
        long id=IdWorker.getId();
        db.update("INSERT INTO pm_automation_rule(id,tenant_id,project_id,name,status,draft_json,owner_id,update_by) VALUES (?,?,?,?,'draft',?,?,?)",
                id,scope.tenantId(),req.projectId(),copy.name(),json.write(copy),scope.userId(),scope.userId());
        return Long.toString(id);
    }

    @Transactional
    public void archive(Change req) {
        var scope=access.resolve(req.projectId(),true);
        var row=rule(req.projectId(),req.id(),true);checkVersion(row,req.version());
        require(!"enabled".equals(row.get("status")),"请先停用规则");
        db.update("UPDATE pm_automation_rule SET status='archived',generation=generation+1,version=version+1,update_by=?,update_time=UTC_TIMESTAMP() WHERE id=?",
                scope.userId(),req.id());
    }

    public Map<String,Object> trial(Trial req) {
        var scope=access.resolve(req.projectId(),true);
        validate(req.projectId(),scope.tenantId(),req.config(),true);
        var item=items.selectById(req.itemId());
        require(item!=null && req.projectId().equals(item.getProjectId()),"工作项不存在");
        boolean matched=req.config().types().contains(item.getTypeCode())
                && req.config().matchesConditions(AutomationEventCapture.snapshot(item));
        return Map.of("matched",matched,"actions",matched?req.config().actions():List.of(),
                "message","仅预览当前工作项的条件与动作，不模拟历史变化，不写入或通知");
    }

    public void validate(Save req) {
        var scope=access.resolve(req.projectId(),true);
        validate(req.projectId(),scope.tenantId(),req.config(),true);
    }

    private static int page(Filter f) { return Math.max(1,Math.min(100000,f.pageNo()==null?1:f.pageNo())); }
    private static int size(Filter f) { return Math.max(1,Math.min(100,f.pageSize()==null?10:f.pageSize())); }
    private static boolean present(String s) { return s!=null && !s.isBlank(); }

    public Page rules(Filter f) {
        var scope=access.resolve(f.projectId(),false);
        StringBuilder where=new StringBuilder(" WHERE r.project_id=?");
        List<Object> args=new ArrayList<>();args.add(f.projectId());
        if(present(f.keyword())) { require(f.keyword().length()<=80,"关键词过长");where.append(" AND LOCATE(?,r.name)>0");args.add(f.keyword().trim()); }
        if(present(f.status()) && !"all".equals(f.status())){where.append(" AND r.status=?");args.add(f.status());}
        else if(!"all".equals(f.status())) where.append(" AND r.status<>'archived'");
        if(present(f.trigger())){where.append(" AND JSON_UNQUOTE(JSON_EXTRACT(COALESCE(v.config_json,r.draft_json),'$.trigger'))=?");args.add(f.trigger());}
        if(present(f.typeCode())){where.append(" AND JSON_CONTAINS(JSON_EXTRACT(COALESCE(v.config_json,r.draft_json),'$.types'),JSON_QUOTE(?))");args.add(f.typeCode());}
        long total=db.queryForObject("SELECT COUNT(*) FROM pm_automation_rule r LEFT JOIN pm_automation_rule_revision v ON v.id=r.published_revision"+where,Long.class,args.toArray());
        args.add(size(f));args.add((page(f)-1)*size(f));
        var rows=db.queryForList("""
                SELECT CAST(r.id AS CHAR) id,r.name,r.status,r.draft_json,r.version,CAST(r.owner_id AS CHAR) ownerId,
                u.display_name ownerName,r.update_time updateTime,v.revision,v.config_json publishedConfig,
                (SELECT ar.status FROM pm_automation_run ar WHERE ar.rule_id=r.id ORDER BY ar.id DESC LIMIT 1) lastStatus,
                (SELECT ar.update_time FROM pm_automation_run ar WHERE ar.rule_id=r.id ORDER BY ar.id DESC LIMIT 1) lastTime
                FROM pm_automation_rule r LEFT JOIN pm_automation_rule_revision v ON v.id=r.published_revision
                LEFT JOIN sys_user u ON u.id=r.owner_id
                """+where+" ORDER BY r.update_time DESC,r.id DESC LIMIT ? OFFSET ?",args.toArray());
        for(var r:rows) {
            r.put("config",json.config((String)r.remove("draft_json")));
            Object published=r.get("publishedConfig");
            AutomationConfig online=published==null?null:json.config((String)published);
            r.put("publishedConfig",online);
            r.put("hasDraftChanges",online!=null && !online.equals(r.get("config")));
        }
        return new Page(rows,total,page(f),size(f),scope.writable());
    }

    private static final String RUN_SELECT="""
            SELECT CAST(ar.id AS CHAR) id,CAST(ar.rule_id AS CHAR) ruleId,CAST(e.item_id AS CHAR) itemId,
            JSON_UNQUOTE(JSON_EXTRACT(v.config_json,'$.name')) ruleName,v.revision,e.event_type triggerType,e.type_code typeCode,
            CAST(v.publisher_id AS CHAR) publisherId,u.display_name publisherName,CAST(e.actor_id AS CHAR) actorId,
            ar.status, ar.result, ar.retryable,ar.condition_status conditionStatus,ar.next_step nextStep,ar.attempts,
            CAST(ar.event_id AS CHAR) eventId,CONCAT(p.code,'-',wi.item_no) itemKey,
            ar.create_time createTime,ar.update_time updateTime,
            TIMESTAMPDIFF(MICROSECOND,ar.create_time,ar.update_time) DIV 1000 durationMs,
            (r.status='enabled' AND r.generation=ar.generation AND ar.retryable=1 AND ar.status IN ('failed','partial')) canRetry
            FROM pm_automation_run ar JOIN pm_automation_event e ON e.id=ar.event_id
            JOIN pm_automation_rule_revision v ON v.id=ar.revision_id JOIN pm_automation_rule r ON r.id=ar.rule_id
            LEFT JOIN sys_user u ON u.id=v.publisher_id
            LEFT JOIN pm_work_item wi ON wi.id=e.item_id AND wi.project_id=ar.project_id
            JOIN pm_project p ON p.id=ar.project_id
            """;

    public Page runs(Filter f) {
        var scope=access.resolve(f.projectId(),false);
        StringBuilder where=new StringBuilder(" WHERE ar.project_id=?");
        List<Object> args=new ArrayList<>();args.add(f.projectId());
        int days=f.days()==null?7:f.days();require(Set.of(7,30,90).contains(days),"日期范围无效");
        where.append(" AND ar.create_time>=DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)");args.add(days);
        if(f.ruleId()!=null){where.append(" AND ar.rule_id=?");args.add(f.ruleId());}
        if(present(f.status())){where.append(" AND ar.status=?");args.add(f.status());}
        if(present(f.trigger())){where.append(" AND e.event_type=?");args.add(f.trigger());}
        if(present(f.keyword())){
            require(f.keyword().length()<=80,"关键词过长");
            where.append(" AND (LOCATE(?,CONCAT('RUN-',CAST(ar.id AS CHAR)))>0 OR LOCATE(?,CAST(e.item_id AS CHAR))>0 OR LOCATE(?,JSON_UNQUOTE(JSON_EXTRACT(v.config_json,'$.name')))>0 OR LOCATE(?,CONCAT(p.code,'-',wi.item_no))>0)");
            args.add(f.keyword());args.add(f.keyword());args.add(f.keyword());args.add(f.keyword());
        }
        long total=db.queryForObject("SELECT COUNT(*) FROM ("+RUN_SELECT+where+") a",Long.class,args.toArray());
        args.add(size(f));args.add((page(f)-1)*size(f));
        return new Page(db.queryForList(RUN_SELECT+where+" ORDER BY ar.id DESC LIMIT ? OFFSET ?",args.toArray()),total,page(f),size(f),scope.writable());
    }

    public Map<String,Object> detail(Long project,Long id) {
        var scope=access.resolve(project,false);
        var rows=db.queryForList(RUN_SELECT+" WHERE ar.project_id=? AND ar.id=?",project,id);
        require(!rows.isEmpty(),"执行记录不存在");
        var row=rows.get(0);
        if(!scope.writable()) row.put("canRetry",false);
        row.put("steps",db.queryForList("""
                SELECT step_no stepNo,attempt,action_type actionType,status,result,duration_ms durationMs,create_time createTime
                FROM pm_automation_run_step WHERE run_id=? ORDER BY step_no,attempt
                """,id));
        var revision=db.queryForObject("""
                SELECT v.config_json FROM pm_automation_run ar JOIN pm_automation_rule_revision v ON ar.revision_id=v.id WHERE ar.id=?
                """,String.class,id);
        row.put("actionTypes",json.config(revision).actions().stream().map(AutomationConfig.Action::type).toList());
        return row;
    }

    @Transactional
    public void retry(Long project,Long id) {
        access.resolve(project,true);
        var rows=db.queryForList("SELECT * FROM pm_automation_run WHERE project_id=? AND id=? FOR UPDATE",project,id);
        require(!rows.isEmpty(),"执行记录不存在");
        var run=rows.get(0);var rule=rule(project,number(run,"rule_id"),true);
        require(Set.of("failed","partial").contains(run.get("status")) && number(run,"retryable")==1
                && "enabled".equals(rule.get("status")) && number(run,"generation")==number(rule,"generation"),"当前记录不可重试");
        db.update("UPDATE pm_automation_run SET status='queued',retryable=0,claim_token=NULL,lease_until=NULL,update_time=UTC_TIMESTAMP() WHERE id=?",id);
    }
}
