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
class PmWorkflowToggleTest {
    @Container @ServiceConnection
    static final MySQLContainer<?> DB = new MySQLContainer<>("mysql:8.0.40");
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test void persistsDirection() throws Exception {
        db.update("INSERT INTO pm_project (id, tenant_id, code, name) VALUES (901, 1, 'FLOW', 'Flow')");
        var login = mvc.perform(post("/user/auth/login").contentType("application/json").content("""
                {"username":"admin","password":"test-local-only"}
                """)).andExpect(status().isOk()).andReturn().getResponse();
        String auth = "Bearer " + json.readTree(login.getContentAsByteArray()).at("/data/token").asText();
        String base = "/pm/status/workflow/";
        String direction = """
                {"projectId":"901","typeCode":"task","fromStatus":"open","toStatus":"closed","enabled":false}
                """;
        mvc.perform(post(base + "toggle").header("Authorization", auth).contentType("application/json")
                .content(direction.replace("901", "902"))).andExpect(status().isForbidden());
        mvc.perform(post(base + "toggle").header("Authorization", auth).contentType("application/json")
                .content(direction.replace("closed", "open"))).andExpect(jsonPath("$.code").value(10002));
        for (boolean enabled : new boolean[]{false, true}) {
            mvc.perform(post(base + "toggle").header("Authorization", auth).contentType("application/json")
                    .content(direction.replace("false", String.valueOf(enabled))))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(0));
            mvc.perform(post(base + "get").header("Authorization", auth).contentType("application/json")
                    .content("{\"projectId\":901,\"typeCode\":\"task\"}"))
                    .andExpect(jsonPath("$.data.statuses[0].transitions[1].id").value("task-open-closed"))
                    .andExpect(jsonPath("$.data.statuses[0].transitions[1].paused").value(!enabled));
            mvc.perform(post(base + "allowed").header("Authorization", auth).contentType("application/json")
                    .content("{\"projectId\":901,\"typeCode\":\"task\",\"fromStatus\":\"open\"}"))
                    .andExpect(jsonPath("$.data.transitions.length()").value(enabled ? 2 : 1));
        }
    }
}
