package com.hfwas.devops;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Testcontainers
@SpringBootTest(properties = "AUTH_ADMIN_PASSWORD=test-local-only")
@AutoConfigureMockMvc
class PmProjectBindingTest {
    @Container @ServiceConnection
    static final MySQLContainer<?> DB = new MySQLContainer<>("mysql:8.0.40");
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private String token;

    @org.junit.jupiter.api.BeforeEach
    void login() throws Exception {
        var login = mvc.perform(post("/user/auth/login").contentType("application/json")
                .content("{\"username\":\"admin\",\"password\":\"test-local-only\"}"))
                .andExpect(status().isOk()).andReturn().getResponse();
        token = "Bearer " + json.readTree(login.getContentAsByteArray()).at("/data/token").asText();
    }

    private com.fasterxml.jackson.databind.JsonNode call(String path, Object body, int code) throws Exception {
        var response = mvc.perform(post("/pm/" + path).header("Authorization", token)
                .contentType("application/json").content(json.writeValueAsBytes(body)))
                .andExpect(jsonPath("$.code").value(code)).andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray()).path("data");
    }

    private java.util.Map<String,Object> create(int project, String kind, String type) throws Exception {
        db.update("INSERT INTO pm_project(id,tenant_id,code,name) VALUES(?,1,?,?)",project,"P"+project,"绑定");
        var body = new java.util.HashMap<String,Object>();
        body.put("name","交付"+project);
        body.put("type",type);
        if (type.equals("SELECT")) body.put("options",java.util.List.of("内部","外部"));
        String id = call("global/"+kind+"/save",body,0).asText();
        return new java.util.HashMap<>(java.util.Map.of("projectId",project,"definitionId",id,"typeCode","task"));
    }

    private int refs(String kind, Object id) throws Exception {
        for (var row : call("global/"+kind+"/list",java.util.Map.of(),0))
            if (row.path("id").asText().equals(id)) {
                org.junit.jupiter.api.Assertions.assertTrue(row.path("refs").isIntegralNumber());
                return row.path("refs").asInt();
            }
        throw new AssertionError("找不到定义");
    }

    @Test void fields() throws Exception {
        String path = "project-bindings/fields/";
        var q = create(801,"fields","SELECT");
        var id = q.get("definitionId");
        call(path+"bind",q,0);
        call(path+"bind",q,10002);
        var row = call("fields/definitions/list",q,0).findParents("fieldKey").stream()
                .filter(f -> f.path("fieldKey").asText().equals("global_"+id)).findFirst().orElseThrow();
        org.junit.jupiter.api.Assertions.assertTrue(row.path("showInCreate").asBoolean());
        org.junit.jupiter.api.Assertions.assertFalse(row.path("showInList").asBoolean()||row.path("searchable").asBoolean());
        org.junit.jupiter.api.Assertions.assertEquals("内部",row.at("/config/options/0/value").asText());
        q.put("typeCode","bug");
        call(path+"bind",q,0);
        org.junit.jupiter.api.Assertions.assertEquals(2,refs("fields",id));
        call(path+"unbind",q,0);
        org.junit.jupiter.api.Assertions.assertEquals(1,refs("fields",id));
        q.put("typeCode","task");
        db.update("INSERT INTO pm_work_item(project_id,item_no,type_code,title,custom_fields) VALUES(801,1,'task','检查',JSON_OBJECT(?, '内部'))","global_"+id);
        call(path+"unbind",q,10002);
        db.update("DELETE FROM pm_work_item WHERE project_id=801");
        call(path+"unbind",q,0);
        org.junit.jupiter.api.Assertions.assertEquals(0,refs("fields",id));
    }

    @Test void snapshot() throws Exception {
        String path = "project-bindings/fields/";
        var q = create(804,"fields","SELECT");
        call(path+"bind",q,0);
        call("global/fields/save", java.util.Map.of("id", q.get("definitionId"), "type", "SELECT",
                "name","变更后","description","新描述","options",java.util.List.of("新值")),0);
        q.put("typeCode","bug");
        var candidate = call(path+"list",q,0).get(0);
        org.junit.jupiter.api.Assertions.assertEquals("交付804",candidate.path("name").asText());
        org.junit.jupiter.api.Assertions.assertEquals("",candidate.path("description").asText());
        org.junit.jupiter.api.Assertions.assertEquals("内部",candidate.at("/options/0").asText());
        db.update("""
                INSERT INTO pm_field_definition(id,project_id,field_key,field_name,field_type,applicable_types)
                VALUES(904,804,'delivery','交付804','TEXT',JSON_ARRAY('bug'))
                """);
        org.junit.jupiter.api.Assertions.assertEquals("同名冲突",call(path+"list",q,0).at("/0/unavailable").asText());
        call(path+"bind",q,10002);
    }

    @Test void statuses() throws Exception {
        String path = "project-bindings/statuses/";
        var q = create(802,"statuses","IN_PROGRESS");
        String key = "global_"+q.get("definitionId");
        q.put("fromStatus","open");
        q.put("toStatus","open");
        call(path+"bind",q,10002);
        q.put("toStatus","done");
        call(path+"bind",q,0);
        call("status/workflow/reset",q,10002);
        org.junit.jupiter.api.Assertions.assertEquals(1,refs("statuses",q.get("definitionId")));
        db.update("INSERT INTO pm_work_item(project_id,item_no,type_code,title,status) VALUES(802,1,'task','检查',?)",key);
        call(path+"unbind",q,10002);
        db.update("DELETE FROM pm_work_item WHERE project_id=802");
        q.put("fromStatus",key);
        q.put("toStatus","in_progress");
        q.put("enabled",true);
        call("status/workflow/toggle",q,0);
        call(path+"unbind",q,10002);
        q.put("enabled",false);
        call("status/workflow/toggle",q,0);
        call(path+"unbind",q,0);
        org.junit.jupiter.api.Assertions.assertEquals(0,refs("statuses",q.get("definitionId")));
        org.junit.jupiter.api.Assertions.assertEquals(4,call("status/workflow/get",q,0).path("statuses").size());
    }

    @Test void access() throws Exception {
        String path = "project-bindings/fields/";
        var q = create(803,"fields","TEXT");
        db.update("UPDATE pm_global_definition SET tenant_id=99 WHERE id=?",q.get("definitionId"));
        call(path+"bind",q,10003);
        q.put("typeCode","missing");
        call(path+"list",q,10002);
        q.put("typeCode","task");
        db.update("UPDATE sys_user SET role='user' WHERE username='admin'");
        db.update("UPDATE sys_tenant_member SET tenant_role='member' WHERE tenant_id=1");
        try {
            login();
            call(path+"list",q,11002);
            db.update("INSERT INTO pm_project_member(id,project_id,user_id,role) SELECT 504,803,id,'admin' FROM sys_user WHERE username='admin'");
            call(path+"list",q,0);
        } finally {
            db.update("UPDATE sys_user SET role='admin' WHERE username='admin'");
            db.update("UPDATE sys_tenant_member SET tenant_role='tenant_admin' WHERE tenant_id=1");
        }
    }
}
