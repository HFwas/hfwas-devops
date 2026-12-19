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
class LocalLoginTest {
    @Container @ServiceConnection
    static final MySQLContainer<?> DB = new MySQLContainer<>("mysql:8.0.40");
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test void loginRotateAndRevoke() throws Exception {
        String login = "/user/auth/login";
        mvc.perform(post(login).contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post(login).contentType("application/json").content("""
                {"username":"admin","password":"bad"}
                """)).andExpect(status().isUnauthorized());
        var response = mvc.perform(post(login).contentType("application/json").content("""
                {"username":"admin","password":"test-local-only"}
                """)).andExpect(status().isOk()).andReturn().getResponse();
        String auth = "Bearer " + json.readTree(response.getContentAsByteArray()).at("/data/token").asText();
        mvc.perform(get("/user/auth/me").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.username").value("admin"));
        db.update("INSERT INTO sys_tenant (id, code, name, status) VALUES (2, 'other', 'other', 1)");
        db.update("UPDATE sys_user SET role='user' WHERE username='admin'");
        mvc.perform(post("/user/auth/switch-tenant").header("Authorization", auth)
                .contentType("application/json").content("{\"tenantId\":2}"))
                .andExpect(jsonPath("$.code").value(11008));
        var rotated = mvc.perform(post("/user/auth/switch-tenant").header("Authorization", auth)
                .contentType("application/json").content("{\"tenantId\":1}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.token").isNotEmpty()).andReturn().getResponse();
        mvc.perform(get("/user/auth/me").header("Authorization", auth)).andExpect(status().isUnauthorized());
        String current = "Bearer " + json.readTree(rotated.getContentAsByteArray()).at("/data/token").asText();
        mvc.perform(post("/user/auth/logout").header("Authorization", current)).andExpect(status().isOk());
        mvc.perform(get("/user/auth/me").header("Authorization", current)).andExpect(status().isUnauthorized());
    }
}
