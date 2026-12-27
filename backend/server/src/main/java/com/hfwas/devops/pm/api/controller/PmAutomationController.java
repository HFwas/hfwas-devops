package com.hfwas.devops.pm.api.controller;

import com.hfwas.devops.common.core.base.BaseResult;
import com.hfwas.devops.pm.automation.AutomationRuleService;
import com.hfwas.devops.pm.automation.AutomationRuleService.*;
import com.hfwas.devops.user.operlog.annotation.OperLog;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/pm/automation")
@RequiredArgsConstructor
public class PmAutomationController {
    private final AutomationRuleService automation;
    public record Scope(Long projectId,Long id) {}
    @PostMapping("/meta")
    public BaseResult<Meta> meta(@RequestBody Scope req) {return BaseResult.ok(automation.meta(req.projectId()));}
    @PostMapping("/rules/page")
    public BaseResult<Page> rules(@RequestBody Filter f) {return BaseResult.ok(automation.rules(f));}
    @PostMapping("/rules/save-draft")
    @OperLog(module="pm",action="save",bizType="automation_rule",summary="保存自动化草稿")
    public BaseResult<String> draft(@RequestBody Save req) {return BaseResult.ok(automation.save(req,false));}
    @PostMapping("/rules/publish")
    @OperLog(module="pm",action="save",bizType="automation_rule",summary="发布自动化规则")
    public BaseResult<String> publish(@RequestBody Save req) {return BaseResult.ok(automation.save(req,true));}
    @PostMapping("/rules/validate")
    public BaseResult<Void> validate(@RequestBody Save req) {automation.validate(req);return BaseResult.ok(null);}
    @PostMapping("/rules/toggle")
    @OperLog(module="pm",action="save",bizType="automation_rule",summary="启停自动化规则")
    public BaseResult<Void> toggle(@RequestBody Change req) {automation.toggle(req);return BaseResult.ok(null);}
    @PostMapping("/rules/copy")
    @OperLog(module="pm",action="save",bizType="automation_rule",summary="复制自动化规则")
    public BaseResult<String> copy(@RequestBody Change req) {return BaseResult.ok(automation.copy(req));}
    @PostMapping("/rules/archive")
    @OperLog(module="pm",action="delete",bizType="automation_rule",summary="归档自动化规则")
    public BaseResult<Void> archive(@RequestBody Change req) {automation.archive(req);return BaseResult.ok(null);}
    @PostMapping("/rules/dry-run")
    public BaseResult<Map<String,Object>> trial(@RequestBody Trial req) {return BaseResult.ok(automation.trial(req));}
    @PostMapping("/runs/page")
    public BaseResult<Page> runs(@RequestBody Filter f) {return BaseResult.ok(automation.runs(f));}
    @PostMapping("/runs/detail")
    public BaseResult<Map<String,Object>> detail(@RequestBody Scope req) {return BaseResult.ok(automation.detail(req.projectId(),req.id()));}
    @PostMapping("/runs/retry")
    @OperLog(module="pm",action="save",bizType="automation_run",summary="重试自动化运行")
    public BaseResult<Void> retry(@RequestBody Scope req) {automation.retry(req.projectId(),req.id());return BaseResult.ok(null);}
}
