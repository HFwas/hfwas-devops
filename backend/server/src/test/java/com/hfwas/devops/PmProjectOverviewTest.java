package com.hfwas.devops;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Testcontainers
@SpringBootTest(properties = "AUTH_ADMIN_PASSWORD=test-local-only")
@AutoConfigureMockMvc
class PmProjectOverviewTest {
    private static final String SAVE = "/pm/projects/save";
    @Container @ServiceConnection
    static final MySQLContainer<?> DB = new MySQLContainer<>("mysql:8.0.40");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;

    private String token;

    @BeforeEach
    void loginAdmin() throws Exception {
        token = login("admin");
    }

    private String login(String username) throws Exception {
        var response = mvc.perform(post("/user/auth/login").contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("username", username, "password", "test-local-only"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(0)).andReturn().getResponse();
        return "Bearer " + json.readTree(response.getContentAsByteArray()).at("/data/token").asText();
    }

    private JsonNode request(MockHttpServletRequestBuilder request, int http, int code) throws Exception {
        var response = mvc.perform(request.header("Authorization", token))
                .andExpect(status().is(http)).andExpect(jsonPath("$.code").value(code))
                .andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray());
    }

    private MockHttpServletRequestBuilder submit(String url, Object body) throws Exception {
        return post(url).contentType("application/json").content(json.writeValueAsBytes(body));
    }

    private String create(String code) throws Exception {
        var project = Map.of("code", code, "name", "概览测试", "createBy", "999",
                "settings", Map.of("theme", "blue", "overview", Map.of("status", "completed")));
        JsonNode id = request(submit(SAVE, project), 200, 0).get("data");
        assertTrue(id.isTextual());
        return id.asText();
    }

    private String path(String id) {
        return "/pm/projects/" + id + "/overview";
    }

    private JsonNode overview(String id) throws Exception {
        return request(get(path(id)), 200, 0).get("data");
    }

    private void update(String id, Object body) throws Exception {
        assertTrue(request(submit(path(id), body), 200, 0).get("data").isNull());
    }

    @Test
    void persistsOverview() throws Exception {
        String id = create("META");
        JsonNode original = overview(id);
        assertEquals("planned", original.get("status").asText());
        assertEquals("", original.get("announcement").asText());
        assertEquals("管理员", original.get("creatorName").asText());
        assertTrue(original.get("writable").asBoolean());
        assertTrue(original.get("createTime").asText().endsWith("Z"));
        assertEquals("1", original.get("tenantId").textValue());
        assertEquals(id, original.get("id").textValue());

        update(id, Map.of("name", "  已修改  ", "description", "详情", "status", "active"));
        var edited = overview(id);
        assertEquals("已修改", edited.get("name").asText());
        assertEquals("详情", edited.get("description").asText());
        assertEquals("active", edited.get("status").asText());
        assertTrue(edited.get("activities").findValuesAsText("summary").contains("更新了项目概览"));

        update(id, Map.of("status", "completed"));
        assertEquals("completed", overview(id).get("status").asText());
        update(id, Map.of("announcement", "<公告>\n第二行"));
        assertEquals("<公告>\n第二行", overview(id).get("announcement").asText());
        request(submit(SAVE, Map.of("id", id, "name", "新名称", "code", "META", "createBy", "222",
                "settings", Map.of("flag", true, "overview", Map.of("announcement", "覆盖")))), 200, 0);
        JsonNode project = request(get("/pm/projects/" + id), 200, 0).get("data");
        assertEquals("blue", project.at("/settings/theme").asText());
        assertTrue(project.at("/settings/flag").asBoolean());
        assertEquals("新名称", project.get("name").asText());
        assertEquals("详情", project.get("description").asText());
        var preserved = overview(id);
        assertEquals("管理员", preserved.get("creatorName").asText());
        assertEquals("completed", preserved.get("status").asText());
        assertEquals("<公告>\n第二行", preserved.get("announcement").asText());

        update(id, Map.of("announcement", ""));
        assertEquals("", overview(id).get("announcement").asText());
        assertEquals("completed", overview(id).get("status").asText());
    }

    @Test
    void aggregatesProjectData() throws Exception {
        String id = create("DATA");
        String other = create("OTHER");
        db.update("""
                INSERT INTO pm_status_definition(id,project_id,type_code,status_code,status_name,is_initial,is_final)
                VALUES(1001,?,'task','archived','归档',0,1)
                """, id);
        db.update("""
                INSERT INTO pm_work_item(id,project_id,item_no,type_code,title,status,end_time,del_flag) VALUES
                (101,?,1,'requirement','需求','open','2000-01-01',0),
                (102,?,2,'requirement','需求','in_progress','2000-01-01',0),
                (103,?,3,'requirement','需求','done','2000-01-01',0),
                (104,?,4,'bug','缺陷','open',NULL,0),
                (105,?,5,'bug','缺陷','in_progress','2000-01-01',0),
                (106,?,6,'bug','缺陷','closed','2000-01-01',0),
                (107,?,7,'task','任务','open','2100-01-01',0),
                (108,?,8,'task','任务','archived','2000-01-01',0),
                (109,?,9,'task','已删','open','2000-01-01',1),
                (110,?,1,'task','其他项目','open','2000-01-01',0)
                """, id,id,id,id,id,id,id,id,id,other);
        db.update("""
                INSERT INTO sys_oper_log(module,biz_type,biz_id,action,status,summary,request_ip,create_time) VALUES
                ('pm','project',?,'save','success','修改项目','10.0.0.1','2101-02-01'),
                ('pm','project',?,'save','fail','失败记录','10.0.0.2','2101-03-01'),
                ('pm','project',?,'save','success','其他项目','10.0.0.3','2101-03-01')
                """, id,id,other);
        db.update("""
                INSERT INTO pm_work_item_activity(id,work_item_id,event_type,actor_name,create_time)
                VALUES(300,109,'CREATE','已删','2101-03-01'),(301,110,'CREATE','其他项目','2101-03-01')
                """);
        db.update("""
                INSERT INTO pm_work_item_activity(id,work_item_id,event_type,actor_id,actor_name,field_name,new_value,create_time)
                WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<105)
                SELECT n,102,'FIELD_CHANGE',123,'张三','状态','原始值','2101-01-01' FROM seq
                """);

        var data = overview(id);
        assertEquals(json.valueToTree(Map.of(
                "requirement", Map.of("count", 1, "overdue", 1),
                "bug", Map.of("count", 2, "overdue", 1),
                "task", Map.of("count", 1, "overdue", 0))), data.get("metrics"));
        var events = data.get("activities");
        assertEquals(100, events.size());
        assertEquals("修改项目", events.at("/0/summary").textValue());
        assertTrue(events.at("/0/itemId").isNull());
        assertEquals("123", events.at("/1/actorId").textValue());
        assertEquals("102", events.at("/1/itemId").textValue());
        assertEquals("DATA-2", events.at("/1/itemKey").textValue());
        assertEquals("需求", events.at("/1/itemTitle").textValue());
        for (int i = 1; i < 100; i++) assertEquals("item-" + (106 - i), events.get(i).get("id").textValue());
        assertFalse(events.toString().contains("10.0.0."));
        assertFalse(events.toString().contains("原始值"));
    }

    @Test
    void enforcesAccess() throws Exception {
        String id = create("ROLES");
        var patch = Map.of("status", "active");
        var legacy = Map.of("id", id, "name", "编辑", "code", "ROLES", "createBy", "777");
        mvc.perform(get(path(id))).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value(11001));
        mvc.perform(submit(path(id), patch)).andExpect(status().isUnauthorized());
        db.update("INSERT INTO sys_tenant(id,code,name) VALUES(2,'other','其他租户')");
        request(get(path(id)).header("X-Tenant-Id", "2"), 403, 20002);
        request(submit(path(id), patch).header("X-Tenant-Id", "2"), 403, 20002);
        request(submit(SAVE, legacy).header("X-Tenant-Id", "2"), 403, 20002);
        request(get(path("1234")), 403, 20002);

        db.update("""
                INSERT INTO sys_user(id,username,password,display_name,auth_source)
                SELECT 777,'reader',password,'普通成员','local' FROM sys_user WHERE username='admin'
                """);
        db.update("INSERT INTO sys_tenant_member(tenant_id,user_id,tenant_role) VALUES(1,777,'member')");
        token = login("reader");
        assertFalse(overview(id).get("writable").asBoolean());
        request(submit(path(id), patch), 403, 11002);
        request(submit(SAVE, legacy), 403, 11002);
        assertEquals("planned", overview(id).get("status").asText());
        String own = create("OWN");
        assertEquals("普通成员", overview(own).get("creatorName").textValue());
        update(own, patch);
        db.update("INSERT INTO pm_project_member(id,project_id,user_id,role) VALUES(444,?,777,'owner')", id);
        update(id, patch);
        db.update("UPDATE pm_project_member SET role='admin' WHERE id=444");
        request(submit(SAVE, legacy), 200, 0);
        db.update("UPDATE pm_project_member SET role='member' WHERE id=444");
        request(submit(path(id), patch), 403, 11002);
        db.update("UPDATE sys_tenant_member SET tenant_role='tenant_admin' WHERE user_id=777");
        assertTrue(overview(id).get("writable").asBoolean());
        update(id, Map.of("announcement", "租户管理员可编辑"));
    }

    @Test
    void validatesUpdates() throws Exception {
        String id = create("CHECKS");
        request(get(path("bad")), 400, 20005);
        request(submit(path("0"), Map.of("status", "active")), 400, 20005);
        String name = "项".repeat(128);
        String text = "😀".repeat(1000);
        update(id, Map.of("name", name, "description", text, "status", "active"));
        update(id, Map.of("announcement", text));
        JsonNode saved = overview(id);
        assertEquals(name, saved.get("name").asText());
        assertEquals(text, saved.get("announcement").asText());
        for (var input : List.of(
                Map.of("name", "  ", "description", "", "status", "active"),
                Map.of("name", name + "一", "description", "", "status", "active"),
                Map.of("name", "名称", "description", text + "一", "status", "active"),
                Map.of("announcement", text + "一"), Map.of("status", "unknown"),
                Map.of("name", "缺字段"), Map.of("announcement", "通知", "status", "active"),
                Map.of("announcement", 123), Map.of("createBy", "123"), Map.of())) {
            var error = request(submit(path(id), input), 200, 10002);
            assertFalse(error.get("msg").asText().isBlank());
            assertEquals(saved, overview(id));
        }
    }
}
