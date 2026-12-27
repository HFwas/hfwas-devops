package com.hfwas.devops.pm.automation;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import java.util.*;

@Component
@RequiredArgsConstructor
class AutomationJson {
    private final ObjectMapper mapper;
    String write(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (Exception e) { throw new IllegalStateException("自动化数据序列化失败", e); }
    }
    AutomationConfig config(String value) {
        try { return mapper.readValue(value, AutomationConfig.class); }
        catch (Exception e) { throw new IllegalStateException("自动化配置损坏",e); }
    }
    Map<String,Object> snapshot(String value) {
        try { return mapper.readValue(value,new TypeReference<>() {}); }
        catch (Exception e) { throw new IllegalStateException("自动化事件损坏",e); }
    }
}
