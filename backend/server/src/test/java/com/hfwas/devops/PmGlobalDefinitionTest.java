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
class PmGlobalDefinitionTest {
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
        var response = mvc.perform(post("/pm/global/" + path).header("Authorization", token)
                .contentType("application/json").content(json.writeValueAsBytes(body)))
                .andExpect(jsonPath("$.code").value(code)).andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray()).path("data");
    }

    @Test void lifecycle() throws Exception {
        db.update("INSERT INTO pm_project(id,tenant_id,code,name) VALUES(902,1,'CAT','目录')");
        for (String kind : java.util.List.of("fields/", "statuses/")) {
            boolean field = kind.startsWith("fields");
            var body = new java.util.HashMap<String,Object>();
            body.put("name","发布核对");
            body.put("type",field ? "SELECT" : "TODO");
            if (field) body.put("options",java.util.List.of("通过","退回"));
            String id = call(kind+"save",body,0).asText();
            call(kind+"save",body,10004);
            body.put("id",id);
            body.put("type",field ? "MULTI_SELECT" : "DONE");
            call(kind+"save",body,10002);
            body.put("type",field ? "SELECT" : "TODO");
            body.put("name","发布检查");
            call(kind+"save",body,0);
            if (field) db.update("""
                    INSERT INTO pm_field_definition(id,project_id,field_key,field_name,field_type,applicable_types)
                    VALUES(991,902,?,'发布检查','SELECT','["task"]')
                    ""","global_"+id);
            else db.update("""
                    INSERT INTO pm_status_definition(id,project_id,type_code,status_code,status_name)
                    VALUES(992,902,'task',?,'发布检查')
                    ""","global_"+id);
            var rows = call(kind+"list",java.util.Map.of(),0);
            org.junit.jupiter.api.Assertions.assertEquals("发布检查",rows.get(0).path("name").asText());
            org.junit.jupiter.api.Assertions.assertEquals(1,rows.get(0).path("refs").asInt());
            if (field) org.junit.jupiter.api.Assertions.assertEquals("退回",rows.at("/0/options/1").asText());
            var target = java.util.Map.of("id",id);
            call(kind+"delete",target,10005);
            db.update(field ? "DELETE FROM pm_field_definition WHERE id=991" : "DELETE FROM pm_status_definition WHERE id=992");
            call(kind+"delete",target,0);
            call(kind+"delete",target,10003);
        }
    }

    @Test void guards() throws Exception {
        mvc.perform(post("/pm/global/fields/list")).andExpect(status().isUnauthorized());
        for (String name : java.util.List.of("  ","名".repeat(41)))
            call("fields/save",java.util.Map.of("name",name,"type","TEXT"),10002);
        call("fields/save",java.util.Map.of("name","备选","type","SELECT","options",java.util.List.of("甲"," 甲")),10002);
        call("fields/save",java.util.Map.of("name","标题","type","TEXT"),10004);
        call("fields/delete",java.util.Map.of("id","system:title"),11002);
        var id = call("fields/save",java.util.Map.of("name","名".repeat(40),"type","TEXT"),0).asText();
        db.update("UPDATE pm_global_definition SET tenant_id=99 WHERE id=?",id);
        call("fields/delete",java.util.Map.of("id",id),10003);
        org.junit.jupiter.api.Assertions.assertFalse(call("fields/list",java.util.Map.of(),0).toString().contains(id));
    }

    @Test void tenantRoles() throws Exception {
        mvc.perform(post("/pm/global/fields/list").header("Authorization",token).header("X-Tenant-Id","invalid"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(11006));
        db.update("UPDATE sys_user SET role='user' WHERE username='admin'");
        db.update("UPDATE sys_tenant_member SET tenant_role='member' WHERE tenant_id=1");
        try {
            login();
            mvc.perform(post("/pm/global/fields/list").header("Authorization",token))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(11002));
            db.update("UPDATE sys_tenant_member SET tenant_role='tenant_admin' WHERE tenant_id=1");
            call("statuses/list",java.util.Map.of(),0);
            String id = call("statuses/save",java.util.Map.of("name","租户复核","type","TODO"),0).asText();
            call("statuses/delete",java.util.Map.of("id",id),0);
        } finally {
            db.update("UPDATE sys_user SET role='admin' WHERE username='admin'");
        }
    }
}
