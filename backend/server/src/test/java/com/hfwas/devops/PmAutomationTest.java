package com.hfwas.devops;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hfwas.devops.pm.automation.AutomationWorker;
import com.hfwas.devops.pm.automation.AutomationExecution;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@Testcontainers
@SpringBootTest(properties={"AUTH_ADMIN_PASSWORD=test-local-only","pm.automation.poll-delay-ms=3600000"})
@AutoConfigureMockMvc
class PmAutomationTest {
    @Container @ServiceConnection static final MySQLContainer<?> DB=new MySQLContainer<>("mysql:8.0.40");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired AutomationWorker worker;
    @Autowired AutomationExecution execution;
    @Autowired org.springframework.security.crypto.password.PasswordEncoder passwords;
    private String token;

    @BeforeEach void login() throws Exception {
        var res=mvc.perform(post("/user/auth/login").contentType("application/json").content("{\"username\":\"admin\",\"password\":\"test-local-only\"}")).andReturn().getResponse();
        token="Bearer "+json.readTree(res.getContentAsByteArray()).at("/data/token").asText();
    }
    private JsonNode call(String path,Object data) throws Exception {
        var res=mvc.perform(post(path).header("Authorization",token).header("X-Tenant-Id","1").contentType("application/json").content(json.writeValueAsBytes(data))).andReturn().getResponse();
        return json.readTree(res.getContentAsByteArray());
    }
    private JsonNode ok(String path,Object data)throws Exception{
        var r=call(path,data);assertEquals(0,r.path("code").asInt(),r.toString());return r.path("data");
    }
    private JsonNode auto(String path,Object data)throws Exception{return ok("/pm/automation/"+path,data);}
    private String project()throws Exception {
        return ok("/pm/projects/save",Map.of("code","AUTO"+UUID.randomUUID().toString().replace("-","").substring(0,12),"name","自动化隔离项目")).asText();
    }
    private String item(String project,String title)throws Exception{
        return ok("/pm/work-items/save",Map.of("projectId",project,"typeCode","task","title",title,"priority","medium")).asText();
    }
    private Map<String,Object> cfg(String name,String trigger,List<Map<String,String>> conditions,List<Map<String,String>> actions){
        return new HashMap<>(Map.of("name",name,"description","测试","types",List.of("task"),"trigger",trigger,
                "triggerField","priority","from","open","to","in_progress","logic","AND","conditions",conditions,"actions",actions));
    }
    private Map<String,String> action(String type,String field,String value){return Map.of("type",type,"field",field,"value",value);}
    private String publish(String project,Map<String,Object> cfg)throws Exception{return auto("rules/publish",Map.of("projectId",project,"config",cfg)).asText();}
    private JsonNode rule(String project,String id)throws Exception{
        for(var r:auto("rules/page",Map.of("projectId",project,"status","all")).path("records"))if(id.equals(r.path("id").asText()))return r;
        throw new AssertionError("missing "+id);
    }
    private void change(String path,String project,String id,boolean enabled)throws Exception {
        auto(path,Map.of("projectId",project,"id",id,"version",rule(project,id).path("version").asText(),"enabled",enabled));
    }
    private String value(String item,String column){return db.queryForObject("SELECT "+column+" FROM pm_work_item WHERE id=?",String.class,item);}
    private List<JsonNode> runs(String project)throws Exception{
        var r=auto("runs/page",Map.of("projectId",project,"days",7)).path("records");
        var list=new ArrayList<JsonNode>();r.forEach(list::add);return list;
    }

    @Test void lifecycleSnapshotDisableAndNoReplay()throws Exception {
        String p=project();
        var first=cfg("优先级自动化","created",List.of(),List.of(action("field","priority","high"),action("transition","","in_progress")));
        first.remove("description");
        String id=auto("rules/save-draft",Map.of("projectId",p,"config",first)).asText();
        assertEquals("draft",rule(p,id).path("status").asText());
        String copied=auto("rules/copy",Map.of("projectId",p,"id",id)).asText();
        String copiedAgain=auto("rules/copy",Map.of("projectId",p,"id",id)).asText();
        assertNotEquals(rule(p,copied).path("name").asText(),rule(p,copiedAgain).path("name").asText());
        assertEquals("draft",rule(p,copied).path("status").asText());
        change("rules/archive",p,copied,false);change("rules/archive",p,copiedAgain,false);
        String before=item(p,"草稿期间");worker.poll();assertEquals("medium",value(before,"priority"));assertTrue(runs(p).isEmpty());
        auto("rules/publish",Map.of("projectId",p,"id",id,"version",rule(p,id).path("version").asText(),"config",first));
        String created=item(p,"发布之后");worker.poll();
        assertEquals("high",value(created,"priority"));assertEquals("in_progress",value(created,"status"));
        var run=runs(p).getFirst();assertEquals("success",run.path("status").asText());
        var detail=auto("runs/detail",Map.of("projectId",p,"id",run.path("id").asText()));
        assertEquals(2,detail.path("steps").size());
        assertEquals(1,detail.path("revision").asInt());
        var changed=cfg("草稿新名称","created",List.of(),List.of(action("field","priority","low")));
        auto("rules/save-draft",Map.of("projectId",p,"id",id,"version",rule(p,id).path("version").asText(),"config",changed));
        assertTrue(rule(p,id).path("hasDraftChanges").asBoolean());
        assertEquals("优先级自动化",rule(p,id).path("name").asText());
        assertEquals("草稿新名称",rule(p,id).path("config").path("name").asText());
        String old=item(p,"未发布草稿");worker.poll();assertEquals("high",value(old,"priority"));
        String queued=item(p,"已排队");
        change("rules/toggle",p,id,false);change("rules/toggle",p,id,true);worker.poll();assertEquals("medium",value(queued,"priority"));
        change("rules/toggle",p,id,false);
        String disabled=item(p,"停用期间");worker.poll();assertEquals("medium",value(disabled,"priority"));
        auto("rules/publish",Map.of("projectId",p,"id",id,"version",rule(p,id).path("version").asText(),"config",changed));
        assertEquals("disabled",rule(p,id).path("status").asText());
        assertEquals("草稿新名称",rule(p,id).path("name").asText());
        change("rules/toggle",p,id,true);
        String next=item(p,"新版本");worker.poll();assertEquals("low",value(next,"priority"));
        assertEquals("medium",value(disabled,"priority"));
        change("rules/toggle",p,id,false);change("rules/archive",p,id,false);assertEquals("archived",rule(p,id).path("status").asText());
        assertFalse(runs(p).isEmpty());
    }
    @Test void conditionsNoChainingTrialAndInvalidConfig()throws Exception {
        String p=project();
        var chain=cfg("不应被自动触发","field",List.of(),List.of(action("field","title","链式修改")));
        publish(p,chain);
        var c=cfg("匹配创建事件","created",List.of(Map.of("field","title","op","contains","value","命中")),List.of(action("field","priority","high")));
        // The config is passed through the HTTP JSON contract.
        publish(p,c);
        String a=item(p,"命中");worker.poll();assertEquals("high",value(a,"priority"));assertEquals("命中",value(a,"title"));
        String b=item(p,"不相符");worker.poll();assertEquals("medium",value(b,"priority"));
        assertEquals(2,runs(p).size());
        assertTrue(runs(p).stream().anyMatch(r->"skipped".equals(r.path("status").asText())));
        long count=runs(p).size();
        assertTrue(auto("rules/dry-run",Map.of("projectId",p,"itemId",a,"config",c)).path("matched").asBoolean());
        assertEquals(count,runs(p).size());
        assertNotEquals(0,call("/pm/automation/rules/publish",Map.of("projectId",p,"config",cfg(" ","created",List.of(),List.of(action("field","priority","high"))))).path("code").asInt());
        assertNotEquals(0,call("/pm/automation/rules/publish",Map.of("projectId",p,"config",cfg("错误字段","created",List.of(),List.of(action("field","project_id","100"))))).path("code").asInt());
        String other=project();
        assertNotEquals(0,call("/pm/automation/rules/dry-run",Map.of("projectId",other,"itemId",a,"config",c)).path("code").asInt());
    }
    @Test void partialFailureAndRetryDoesNotRepeatCommittedStep()throws Exception {
        String p=project();
        publish(p,cfg("两步","created",List.of(),List.of(action("field","priority","high"),action("field","title","后续"))));
        String item=item(p,"原始");
        var one=execution.claim();assertNotNull(one);execution.execute(one);
        assertEquals("high",value(item,"priority"));
        var two=execution.claim();assertNotNull(two);
        // Deterministically emulate a rolled-back transient step; no side effect has happened.
        execution.fail(two,true);
        var row=runs(p).getFirst();assertEquals("partial",row.path("status").asText());
        auto("runs/retry",Map.of("projectId",p,"id",row.path("id").asText()));worker.poll();
        assertEquals("后续",value(item,"title"));
        var detail=auto("runs/detail",Map.of("projectId",p,"id",row.path("id").asText()));
        assertEquals("success",detail.path("status").asText());
        assertEquals(3,detail.path("steps").size());
        assertEquals(1,detail.path("steps").get(0).path("attempt").asInt());
        assertNotEquals(0,call("/pm/automation/runs/retry",Map.of("projectId",p,"id",row.path("id").asText())).path("code").asInt());
    }

    @Test void fieldAndStatusTriggersAndStaleVersion()throws Exception {
        String p=project();
        publish(p,cfg("字段变化","field",List.of(),List.of(action("field","title","字段触发"))));
        publish(p,cfg("状态变化","status",List.of(),List.of(action("field","priority","high"))));
        String id=item(p,"初始");
        var response=mvc.perform(patch("/pm/work-items/"+id+"/fields").header("Authorization",token).header("X-Tenant-Id","1")
                .contentType("application/json").content("{\"field\":\"priority\",\"value\":\"low\",\"version\":0}")).andReturn().getResponse();
        assertEquals(0,json.readTree(response.getContentAsByteArray()).path("code").asInt());
        worker.poll();assertEquals("字段触发",value(id,"title"));assertEquals("low",value(id,"priority"));
        long version=Long.parseLong(value(id,"version"));
        ok("/pm/work-items/"+id+"/transition",Map.of("transitionId","task-open-in_progress","version",version));
        worker.poll();assertEquals("high",value(id,"priority"));assertEquals(2,runs(p).size());

        String p2=project();publish(p2,cfg("拒绝覆盖","created",List.of(),List.of(action("field","priority","high"))));
        String other=item(p2,"原始");
        var patch=mvc.perform(patch("/pm/work-items/"+other+"/fields").header("Authorization",token).header("X-Tenant-Id","1")
                .contentType("application/json").content("{\"field\":\"title\",\"value\":\"人工修改\",\"version\":0}")).andReturn().getResponse();
        assertEquals(0,json.readTree(patch.getContentAsByteArray()).path("code").asInt());
        worker.poll();assertEquals("medium",value(other,"priority"));assertEquals("人工修改",value(other,"title"));
        assertEquals("failed",runs(p2).getFirst().path("status").asText());
    }

    @Test void readonlyUserAndCrossProjectRuleId()throws Exception {
        String p=project(),other=project();
        String id=publish(p,cfg("只读校验","created",List.of(),List.of(action("field","priority","high"))));
        assertNotEquals(0,call("/pm/automation/rules/toggle",Map.of("projectId",other,"id",id,"version",rule(p,id).path("version").asText(),"enabled",false)).path("code").asInt());
        String username="readonly_auto_"+UUID.randomUUID().toString().substring(0,8);
        db.update("INSERT INTO sys_user(username,password,display_name,role,enabled,auth_source) VALUES (?,?,?,'user',1,'local')",
                username,passwords.encode("test-local-only"),"只读用户");
        Long uid=db.queryForObject("SELECT id FROM sys_user WHERE username=?",Long.class,username);
        db.update("INSERT INTO sys_tenant_member(tenant_id,user_id,tenant_role,status,del_flag) VALUES (1,?,'member',1,0)",uid);
        var res=mvc.perform(post("/user/auth/login").contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("username",username,"password","test-local-only")))).andReturn().getResponse();
        var login=json.readTree(res.getContentAsByteArray());assertEquals(0,login.path("code").asInt(),login.toString());
        token="Bearer "+login.at("/data/token").asText();
        assertFalse(auto("meta",Map.of("projectId",p)).path("writable").asBoolean());
        assertEquals(id,rule(p,id).path("id").asText());
        assertNotEquals(0,call("/pm/automation/rules/toggle",Map.of("projectId",p,"id",id,"version",rule(p,id).path("version").asText(),"enabled",false)).path("code").asInt());
        assertNotEquals(0,call("/pm/automation/rules/save-draft",Map.of("projectId",p,"config",cfg("无权","created",List.of(),List.of(action("field","priority","low"))))).path("code").asInt());
    }

    @Test void actualEffectRollbackAndLeaseRecovery() throws Exception {
        String p=project();publish(p,cfg("事务回滚","created",List.of(),List.of(action("field","priority","high"))));
        String id=item(p,"事务校验");
        var claim=execution.claim();assertNotNull(claim);
        assertNull(execution.claim(),"有效租约不能被第二个 worker 抢占");
        db.update("UPDATE pm_automation_run SET lease_until=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE id=?",claim.id());
        var recovered=execution.claim();assertNotNull(recovered);assertEquals(claim.id(),recovered.id());assertNotEquals(claim.token(),recovered.token());
        execution.execute(claim);assertEquals("medium",value(id,"priority"),"旧租约不得执行");
        db.execute("ALTER TABLE pm_automation_run_step ADD CONSTRAINT pm_auto_test_fail_step CHECK (run_id <> "+recovered.id()+" OR status <> 'success')");
        try {
            assertThrows(RuntimeException.class,()->execution.execute(recovered));
            assertEquals("medium",value(id,"priority"),"步骤写入异常必须回滚事项修改");
        } finally {db.execute("ALTER TABLE pm_automation_run_step DROP CHECK pm_auto_test_fail_step");}
        execution.fail(recovered,true);
        auto("runs/retry",Map.of("projectId",p,"id",Long.toString(recovered.id())));
        worker.poll();assertEquals("high",value(id,"priority"));assertEquals("success",runs(p).getFirst().path("status").asText());
    }

    @Test void explicitSiteNotificationOnlyAndRecovery() throws Exception {
        String p=project();
        db.update("INSERT INTO sys_notify_channel(channel,enabled) VALUES ('site',0) ON DUPLICATE KEY UPDATE enabled=0");
        try {
            // Ensure target is an active member independently of the admin bootstrap.
            db.update("INSERT INTO sys_user(username,display_name,role,enabled,auth_source) VALUES ('auto_notify_recipient','自动化通知测试','user',1,'local')");
            String uid=db.queryForObject("SELECT CAST(id AS CHAR) FROM sys_user WHERE username='auto_notify_recipient'",String.class);
            db.update("INSERT INTO sys_tenant_member(tenant_id,user_id,tenant_role,status,del_flag) VALUES (1,?,'member',1,0)",uid);
            publish(p,cfg("指派后通知","created",List.of(),List.of(action("assign","",uid),action("notify","","assignee"))));
            String item=item(p,"测试指派与通知");
            worker.poll();assertEquals(uid,value(item,"assignee_id"));var row=runs(p).getFirst();
            assertEquals("partial",row.path("status").asText());
            assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM sys_user_message WHERE user_id=?",Integer.class,uid));
            db.update("UPDATE sys_notify_channel SET enabled=1 WHERE channel='site'");
            auto("runs/retry",Map.of("projectId",p,"id",row.path("id").asText()));
            worker.poll();assertEquals("success",runs(p).getFirst().path("status").asText());
            assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM sys_user_message WHERE user_id=? AND biz_type='pm_automation_run'",Integer.class,uid));
            assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM sys_user_message WHERE user_id=? AND biz_type='work_item'",Integer.class,uid));
        } finally { db.update("UPDATE sys_notify_channel SET enabled=1 WHERE channel='site'"); }
    }
}
