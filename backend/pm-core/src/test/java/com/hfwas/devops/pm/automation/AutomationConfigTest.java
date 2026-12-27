package com.hfwas.devops.pm.automation;

import com.hfwas.devops.common.error.BizException;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class AutomationConfigTest {
    private AutomationConfig config(String name, String description, String logic,List<AutomationConfig.Condition> conditions) {
        return new AutomationConfig(name,description,List.of("task"),"created","","","",logic,conditions,
                List.of(new AutomationConfig.Action("field","priority","high")));
    }

    @Test void unicodeBoundariesAndLiteralStrings() {
        config("😀".repeat(80),"中文".repeat(250),"AND",List.of()).validateShape(true);
        config("<script>alert(1)</script> ' OR '1'='1","","AND",List.of()).validateShape(true);
        assertThrows(BizException.class,()->config("😀".repeat(81),"","AND",List.of()).validateShape(true));
        assertThrows(BizException.class,()->config(" \t\n","","AND",List.of()).validateShape(true));
        assertThrows(BizException.class,()->config("规则\u202e","","AND",List.of()).validateShape(true));
        assertThrows(BizException.class,()->config("规则","a".repeat(501),"AND",List.of()).validateShape(true));
    }

    @Test void conditionsAndOrCollectionNumericAndEmpty() {
        var c1=new AutomationConfig.Condition("priority","eq","high");
        var c2=new AutomationConfig.Condition("assignee_id","empty","");
        var c3=new AutomationConfig.Condition("points","eq","1.0");
        var c4=new AutomationConfig.Condition("tags","contains","a");
        var snapshot=Map.<String,Object>of("priority","high","points",1,"tags",List.of("a","b"));
        assertTrue(config("规则","","AND",List.of(c1,c2,c3,c4)).matchesConditions(snapshot));
        assertTrue(config("规则","","AND",List.of(new AutomationConfig.Condition("title","ne","abc"))).matchesConditions(snapshot));
        assertFalse(config("规则","","AND",List.of(c1,new AutomationConfig.Condition("title","eq","abc"))).matchesConditions(snapshot));
        assertTrue(config("规则","","OR",List.of(c1,new AutomationConfig.Condition("title","eq","abc"))).matchesConditions(snapshot));
        assertThrows(BizException.class,()->config("规则","","AND",List.of(new AutomationConfig.Condition("title","eval","x"))).validateShape(true));
    }

    @Test void eventMatchesScopeAndActualChange() {
        var cfg=new AutomationConfig("规则","",List.of("task"),"status","","open","in_progress","AND",List.of(),List.of(new AutomationConfig.Action("field","priority","high")));
        assertTrue(cfg.matchesEvent("status","task",Set.of("status"),Map.of("_from","open","status","in_progress")));
        assertFalse(cfg.matchesEvent("status","bug",Set.of("status"),Map.of("_from","open","status","in_progress")));
        assertFalse(cfg.matchesEvent("field","task",Set.of("status"),Map.of("_from","open","status","in_progress")));
    }
}
