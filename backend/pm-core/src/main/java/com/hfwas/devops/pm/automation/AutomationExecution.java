package com.hfwas.devops.pm.automation;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.service.WorkItemFieldUpdateService;
import com.hfwas.devops.user.context.BackgroundActor;
import com.hfwas.devops.user.message.MessageCategories;
import com.hfwas.devops.user.message.model.SiteMessageCommand;
import com.hfwas.devops.user.message.spi.SiteMessagePublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import static com.hfwas.devops.pm.automation.AutomationRuleService.number;

@Service
@RequiredArgsConstructor
public class AutomationExecution {
    private final JdbcTemplate db;
    private final AutomationJson json;
    private final AutomationAccess access;
    private final BackgroundActor actor;
    private final PmWorkItemMapper items;
    private final WorkItemFieldUpdateService update;
    private final SiteMessagePublisher messages;

    public record Claim(long id,String token) {}
    public static class NotificationUnavailable extends RuntimeException {}

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Claim claim() {
        var rows=db.queryForList("""
                SELECT id FROM pm_automation_run
                WHERE status='queued' OR (status='running' AND lease_until<UTC_TIMESTAMP())
                ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
                """);
        if(rows.isEmpty()) return null;
        long id=number(rows.get(0),"id");
        String token=UUID.randomUUID().toString();
        db.update("UPDATE pm_automation_run SET status='running',claim_token=?,lease_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 60 SECOND),update_time=UTC_TIMESTAMP() WHERE id=?",token,id);
        return new Claim(id,token);
    }

    private Map<String,Object> claimed(Claim claim) {
        var rows=db.queryForList("SELECT * FROM pm_automation_run WHERE id=? FOR UPDATE",claim.id());
        if(rows.isEmpty() || !"running".equals(rows.get(0).get("status")) || !claim.token().equals(rows.get(0).get("claim_token"))) return null;
        return rows.get(0);
    }

    /** Rule admission and one action effect + successful step record share one transaction. */
    @Transactional(isolation=Isolation.READ_COMMITTED,timeout=30)
    public void execute(Claim claim) {
        var run=claimed(claim); if(run==null) return;
        int step=(int)number(run,"next_step");
        var rule=db.queryForMap("SELECT * FROM pm_automation_rule WHERE id=? FOR UPDATE",run.get("rule_id"));
        if(!"enabled".equals(rule.get("status")) || number(rule,"generation")!=number(run,"generation")) {
            finish(claim.id(),step>0?"partial":"skipped","规则已停用、归档或重新启用",false);
            return;
        }
        var revision=db.queryForMap("SELECT config_json,publisher_id FROM pm_automation_rule_revision WHERE id=? AND rule_id=?",run.get("revision_id"),run.get("rule_id"));
        var event=db.queryForMap("SELECT * FROM pm_automation_event WHERE id=? AND project_id=?",run.get("event_id"),run.get("project_id"));
        var cfg=json.config((String)revision.get("config_json"));
        if(step==0 && !cfg.matchesConditions(json.snapshot((String)event.get("snapshot_json")))) {
            db.update("UPDATE pm_automation_run SET condition_status='not_matched' WHERE id=?",claim.id());
            finish(claim.id(),"skipped","触发事件符合，条件未匹配",false);
            return;
        }
        if(step>=cfg.actions().size()) { finish(claim.id(),"success","所有动作已完成",false);return; }
        db.update("UPDATE pm_automation_run SET condition_status='matched' WHERE id=?",claim.id());
        long tenant=number(rule,"tenant_id"),project=number(run,"project_id"),itemId=number(event,"item_id");
        long expected=number(run,"item_version");
        long start=System.nanoTime();
        long[] itemVersion={expected};
        var action=cfg.actions().get(step);
        actor.runAs(number(revision,"publisher_id"),tenant,()->AutomationEventCapture.withoutChaining(()->{
            access.resolve(project,true);
            // Preserve PM lock order (project before work item), even when an action is a no-op.
            if(items.readProject(project)==null) throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
            var versions=db.queryForList("SELECT version FROM pm_work_item WHERE id=? AND project_id=? AND del_flag=0 FOR UPDATE",itemId,project);
            if(versions.isEmpty() || number(versions.get(0),"version")!=expected)
                throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
            var item=items.selectById(itemId);
            // Only use the triggering version, or the version produced by the previous successful step.
            if(item==null || !Objects.equals(item.getProjectId(),project) || !Objects.equals(item.getVersion(),expected))
                throw new BizException(ResultCode.WORK_ITEM_VERSION_CONFLICT);
            switch(action.type()) {
                case "assign" -> {
                    long recipient=AutomationRuleService.parseId(action.value());access.recipient(tenant,recipient);
                    itemVersion[0]=update.updateField(itemId,"assignee_id",recipient,expected,null).getItem().getVersion();
                }
                case "field" -> itemVersion[0]=update.updateField(itemId,action.field(),action.value(),expected,null).getItem().getVersion();
                case "transition" -> {
                    if(!Objects.equals(item.getStatus(),action.value())) {
                        itemVersion[0]=update.updateField(itemId,"status",action.value(),expected,null).getItem().getVersion();
                    }
                }
                case "notify" -> {
                    Long recipient=switch(action.value()) {
                        case "assignee" -> item.getAssigneeId();
                        case "reporter" -> item.getReporterId();
                        default -> AutomationRuleService.parseId(action.value());
                    };
                    access.recipient(tenant,recipient);
                    // Explicit automation notifications are restricted to in-site messages.
                    boolean sent=messages.sendToUserIfEnabled(recipient,SiteMessageCommand.builder().tenantId(tenant)
                            .category(MessageCategories.OPERATION).title("项目自动化通知")
                            .content("工作项 #"+itemId+" 已触发自动化规则。")
                            .bizType("pm_automation_run").bizId(Long.toString(claim.id()))
                            .linkUrl("/pm/projects/"+project+"/items/"+item.getTypeCode()+"?detail="+itemId)
                            .senderId(number(revision,"publisher_id")).senderName("项目自动化").build());
                    if(!sent) throw new NotificationUnavailable();
                }
                default -> throw new BizException(ResultCode.BAD_REQUEST,"不支持的自动化动作");
            }
        }));
        long duration=(System.nanoTime()-start)/1_000_000;
        record(claim.id(),step,action.type(),"success","动作已完成",duration);
        boolean done=step+1>=cfg.actions().size();
        db.update("""
                UPDATE pm_automation_run SET next_step=?,item_version=?,attempts=attempts+1,status=?,result=?,retryable=0,
                claim_token=NULL,lease_until=NULL,update_time=UTC_TIMESTAMP() WHERE id=?
                """,step+1,itemVersion[0],done?"success":"queued",done?"所有动作已完成":"等待下一个动作",claim.id());
    }

    /** Called only after the effect transaction rolled back. Never repeats a committed step. */
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void fail(Claim claim,boolean recoverable) {
        failWithReason(claim,recoverable,false);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void failWithReason(Claim claim,boolean recoverable,boolean notifyUnavailable) {
        var run=claimed(claim);if(run==null)return;
        int step=(int)number(run,"next_step");
        var cfg=json.config(db.queryForObject("SELECT config_json FROM pm_automation_rule_revision WHERE id=?",String.class,run.get("revision_id")));
        String type=step<cfg.actions().size()?cfg.actions().get(step).type():"unknown";
        String result=notifyUnavailable?"站内消息通道不可用，可重试":recoverable?"运行暂时失败，可重试":"数据版本、业务校验或执行权限不满足";
        String snapshot=db.queryForObject("SELECT snapshot_json FROM pm_automation_event WHERE id=?",String.class,run.get("event_id"));
        if(cfg.matchesConditions(json.snapshot(snapshot))) db.update("UPDATE pm_automation_run SET condition_status='matched' WHERE id=?",claim.id());
        int attempt=record(claim.id(),step,type,"failed",result,0);
        db.update("UPDATE pm_automation_run SET attempts=attempts+1 WHERE id=?",claim.id());
        finish(claim.id(),step>0?"partial":"failed",result,recoverable && attempt<3);
    }

    private int record(long id,int step,String type,String status,String result,long duration) {
        int attempt=db.queryForObject("SELECT COALESCE(MAX(attempt),0)+1 FROM pm_automation_run_step WHERE run_id=? AND step_no=?",Integer.class,id,step);
        db.update("""
                INSERT INTO pm_automation_run_step(id,run_id,step_no,attempt,action_type,status,result,duration_ms)
                VALUES (?,?,?,?,?,?,?,?)
                """,IdWorker.getId(),id,step,attempt,type,status,result,duration);
        return attempt;
    }

    private void finish(long id,String status,String result,boolean retryable) {
        db.update("""
                UPDATE pm_automation_run SET status=?,result=?,retryable=?,claim_token=NULL,lease_until=NULL,update_time=UTC_TIMESTAMP() WHERE id=?
                """,status,result,retryable?1:0,id);
    }
}
