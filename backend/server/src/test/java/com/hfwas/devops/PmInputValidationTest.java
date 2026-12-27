package com.hfwas.devops;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 绕开前端的真实 Controller + MySQL 校验；只在独立 Testcontainers DB 执行。 */
@Testcontainers
@SpringBootTest(properties = "AUTH_ADMIN_PASSWORD=test-local-only")
@AutoConfigureMockMvc
class PmInputValidationTest {
    @Container @ServiceConnection
    static final MySQLContainer<?> DB = new MySQLContainer<>("mysql:8.0.40");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    private String auth;

    @BeforeEach void login() throws Exception {
        var response = mvc.perform(post("/user/auth/login").contentType("application/json")
                .content("{\"username\":\"admin\",\"password\":\"test-local-only\"}"))
                .andExpect(status().isOk()).andReturn().getResponse();
        auth = "Bearer " + json.readTree(response.getContentAsByteArray()).at("/data/token").asText();
    }

    private JsonNode call(String path, Object body) throws Exception {
        var response = mvc.perform(post(path).header("Authorization", auth)
                .contentType("application/json").content(json.writeValueAsBytes(body)))
                .andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray());
    }

    private JsonNode saveProject(String code, String name) throws Exception {
        return call("/pm/projects/save", Map.of("code",code,"name",name,"description","测试"));
    }

    private long project() throws Exception {
        var result = saveProject("E2E"+UUID.randomUUID().toString().replace("-","").substring(0,12),"隔离项目");
        assertEquals(0,result.path("code").asInt(),result.toString());
        return result.path("data").asLong();
    }

    private JsonNode workItem(long id, String title) throws Exception {
        return call("/pm/work-items/save", Map.of("projectId",id,"typeCode","task","title",title));
    }

    private JsonNode field(long id, String key, String name) throws Exception {
        return call("/pm/fields/definitions/save", Map.of("definition",Map.of(
                "projectId",id,"fieldName",name,"fieldKey",key,"fieldType","TEXT","applicableTypes",List.of("task"))));
    }

    @Test void projectRequiredDuplicateAndColumnWidths() throws Exception {
        String code="P"+"A".repeat(63), name="中".repeat(128);
        assertEquals(0,saveProject(code,name).path("code").asInt());
        assertAll(
            () -> assertNotEquals(0,saveProject(" ","名称").path("code").asInt()),
            () -> assertNotEquals(0,saveProject("BLANKNAME","\t\n").path("code").asInt()),
            () -> assertNotEquals(0,saveProject(code,"重复").path("code").asInt()),
            () -> assertNotEquals(0,saveProject("B".repeat(65),"越界").path("code").asInt()),
            () -> assertNotEquals(0,saveProject("OVERNAME","中".repeat(129)).path("code").asInt())
        );
    }

    @Test void projectIdentifierRecommendedRule() throws Exception {
        // 待统一产品规则：字母开头，字母数字及下划线。预期拒绝无效项目编号。
        assertAll(
            () -> assertNotEquals(0,saveProject("Ab/空 格@?","非法编码").path("code").asInt(),"项目编码不应接受分隔符、空格等"),
            () -> assertNotEquals(0,saveProject("1ABC","非法开头").path("code").asInt(),"项目编号搜索语法要求字母开头")
        );
    }

    @Test void textLiteralPersistenceAndSearch() throws Exception {
        String name="O'Reilly ' OR 'a'='a <b>验收</b> 中文 😀";
        var saved=saveProject("LITERAL",name);
        assertEquals(0,saved.path("code").asInt());
        long id=saved.path("data").asLong();
        assertEquals(name,db.queryForObject("SELECT name FROM pm_project WHERE id=?",String.class,id));
        var list=call("/pm/projects/page",Map.of("pageNo",1,"pageSize",10,"keyword",name));
        assertEquals(0,list.path("code").asInt());
        assertEquals(1,list.at("/data/records").size());
        assertEquals(name,list.at("/data/records/0/name").asText());
    }

    @Test void workItemTitleBypass() throws Exception {
        long id=project();
        assertAll(
            () -> assertNotEquals(0,workItem(id,"\t\n").path("code").asInt()),
            () -> assertNotEquals(0,workItem(id,"中".repeat(256)).path("code").asInt()),
            () -> assertEquals(0,workItem(id,"中".repeat(255)).path("code").asInt()),
            () -> assertEquals(0,workItem(id,"中").path("code").asInt())
        );
    }

    @Test void customFieldCodeMatchesFrontend() throws Exception {
        long id=project();
        assertAll(
            () -> assertEquals(0,field(id,"a".repeat(64),"边界合法").path("code").asInt()),
            () -> assertNotEquals(0,field(id,"b".repeat(65),"越界").path("code").asInt()),
            () -> assertNotEquals(0,field(id,"1key","数字开头").path("code").asInt()),
            () -> assertNotEquals(0,field(id,"bad-key","特殊字符").path("code").asInt()),
            () -> assertNotEquals(0,field(id,"BadKey","大写字母").path("code").asInt(),"前端编码规则为小写"),
            () -> assertNotEquals(0,field(id,"_key","下划线开头").path("code").asInt(),"前端编码须小写字母开头")
        );
    }

    @Test void globalDictionaryBypass() throws Exception {
        for (String kind : List.of("fields","statuses")) {
            String path="/pm/global/"+kind+"/save", type=kind.equals("fields")?"TEXT":"TODO";
            assertAll(
                () -> assertNotEquals(0,call(path,Map.of("name","\t\n","type",type)).path("code").asInt()),
                () -> assertNotEquals(0,call(path,Map.of("name","名".repeat(41),"type",type)).path("code").asInt()),
                () -> assertNotEquals(0,call(path,Map.of("name","越界描述","type",type,"description","描".repeat(201))).path("code").asInt()),
                () -> assertEquals(0,call(path,Map.of("name","名".repeat(40),"type",type,"description","描".repeat(200))).path("code").asInt()),
                () -> assertNotEquals(0,call(path,Map.of("name","名".repeat(40),"type",type)).path("code").asInt())
            );
        }
        assertNotEquals(0,call("/pm/global/fields/save",Map.of("name","重复选项","type","SELECT","options",List.of("甲"," 甲"))).path("code").asInt());
    }
}
