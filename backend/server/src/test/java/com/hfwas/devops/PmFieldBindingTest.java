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
class PmFieldBindingTest {
    @Container @ServiceConnection
    static final MySQLContainer<?> DB = new MySQLContainer<>("mysql:8.0.40");
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test void fieldLifecycle() throws Exception {
        db.update("INSERT INTO pm_project (id, tenant_id, code, name) VALUES (901, 1, 'FLOW', 'Flow')");
        var login = mvc.perform(post("/user/auth/login").contentType("application/json").content("""
                {"username":"admin","password":"test-local-only"}
                """)).andExpect(status().isOk()).andReturn().getResponse();
        String auth = "Bearer " + json.readTree(login.getContentAsByteArray()).at("/data/token").asText();
        String definition = """
                {"definition":{"projectId":"901","fieldName":"验收说明","fieldKey":"acceptance","fieldType":"TEXT",
                "applicableTypes":["task"],"showInList":true,"showInCreate":false,"searchable":true}}
                """;
        var result = call(auth, "save", definition).andExpect(jsonPath("$.code").value(0)).andReturn();
        String id = json.readTree(result.getResponse().getContentAsByteArray()).at("/data").asText();
        call(auth, "save", definition).andExpect(jsonPath("$.code").value(10002));
        String task = "{\"projectId\":901,\"typeCode\":\"task\",\"fieldId\":\"" + id + "\"}";
        String bug = task.replace("task", "bug");
        String key = "$.data[?(@.fieldKey == 'acceptance')]";
        call(auth, "list", task).andExpect(jsonPath(key + ".showInList").value(org.hamcrest.Matchers.contains(true)))
                .andExpect(jsonPath(key + ".showInCreate").value(org.hamcrest.Matchers.contains(false)))
                .andExpect(jsonPath(key + ".searchable").value(org.hamcrest.Matchers.contains(true)));
        call(auth, "add-to-type", bug.replace(":901,", ":902,")).andExpect(status().isForbidden());
        call(auth, "add-to-type", bug).andExpect(jsonPath("$.code").value(0));
        String defaults = """
                {"projectId":901,"typeCode":"task","fieldKey":"acceptance","value":"交付"}
                """;
        setDefault(auth, defaults, 0);
        setDefault(auth, defaults.replace("acceptance", "status"), 10002);
        String priority = defaults.replace("acceptance", "priority");
        setDefault(auth, priority, 10002);
        setDefault(auth, priority.replace("交付", "medium"), 0);
        call(auth, "list", task).andExpect(jsonPath(key + ".defaultValue").value(org.hamcrest.Matchers.contains("交付")))
                .andExpect(jsonPath("$.data[?(@.fieldKey == 'priority')].defaultValue").value(org.hamcrest.Matchers.contains("medium")));
        call(auth, "list", bug).andExpect(jsonPath(key + ".defaultValue").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem("交付"))));
        setDefault(auth, defaults.replace("\"交付\"", "null"), 0);
        call(auth, "list", task).andExpect(jsonPath(key + ".defaultValue").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem("交付"))));
        setDefault(auth, defaults, 0);
        String toggle = """
                {"projectId":901,"typeCode":"task","fieldKey":"acceptance","property":"required","enabled":true}
                """;
        String hide = toggle.replace("required", "showInCreate").replace("true", "false");
        for (String property : java.util.List.of("showInList", "searchable")) {
            String off = toggle.replace("required", property).replace("true", "false");
            toggle(auth, off, 0);
            toggle(auth, off.replace("acceptance", "title"), 0);
            call(auth, "list", task)
                    .andExpect(jsonPath(key + "." + property).value(org.hamcrest.Matchers.contains(false)))
                    .andExpect(jsonPath("$.data[?(@.fieldKey == 'title')]." + property).value(org.hamcrest.Matchers.contains(false)))
                    .andExpect(jsonPath(key + ".showInCreate").value(org.hamcrest.Matchers.contains(false)));
            call(auth, "list", bug).andExpect(jsonPath("$.data[?(@.fieldKey == 'title')]." + property)
                    .value(org.hamcrest.Matchers.contains(true)));
            toggle(auth, off.replace("false", "true"), 0);
            call(auth, "list", task).andExpect(jsonPath(key + "." + property).value(org.hamcrest.Matchers.contains(true)));
        }
        toggle(auth, toggle.replace("required", "unknown"), 10002);
        toggle(auth, toggle, 0);
        call(auth, "list", task).andExpect(jsonPath(key + ".requiredFlag").value(org.hamcrest.Matchers.contains(1)))
                .andExpect(jsonPath(key + ".showInCreate").value(org.hamcrest.Matchers.contains(true)));
        call(auth, "list", bug).andExpect(jsonPath(key + ".requiredFlag").value(org.hamcrest.Matchers.contains(0)));
        toggle(auth, hide, 10002);
        toggle(auth, toggle.replace("true", "false"), 0);
        call(auth, "list", task).andExpect(jsonPath(key + ".showInCreate").value(org.hamcrest.Matchers.contains(true)));
        toggle(auth, hide, 0);
        call(auth, "list", task).andExpect(jsonPath(key + ".showInCreate").value(org.hamcrest.Matchers.contains(false)));
        toggle(auth, toggle.replace("acceptance", "title"), 10002);
        call(auth, "remove-from-type", task).andExpect(jsonPath("$.code").value(0));
        call(auth, "list", task).andExpect(jsonPath(key).isEmpty());
        call(auth, "list", bug).andExpect(jsonPath(key).isNotEmpty());
        call(auth, "remove-from-type", bug).andExpect(jsonPath("$.code").value(0));
        call(auth, "available", task).andExpect(jsonPath(key).isNotEmpty());
        call(auth, "add-to-type", task).andExpect(jsonPath("$.code").value(0));
        call(auth, "list", task).andExpect(jsonPath(key).isNotEmpty())
                .andExpect(jsonPath(key + ".defaultValue").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem("交付"))));
    }

    private void setDefault(String auth, String body, int code) throws Exception {
        mvc.perform(post("/pm/fields/layout/default-value").header("Authorization", auth)
                .contentType("application/json").content(body)).andExpect(jsonPath("$.code").value(code));
    }

    private void toggle(String auth, String body, int code) throws Exception {
        mvc.perform(post("/pm/fields/layout/toggle").header("Authorization", auth)
                .contentType("application/json").content(body)).andExpect(jsonPath("$.code").value(code));
    }

    private org.springframework.test.web.servlet.ResultActions call(String auth, String path, String body) throws Exception {
        return mvc.perform(post("/pm/fields/definitions/" + path).header("Authorization", auth)
                .contentType("application/json").content(body));
    }
}
