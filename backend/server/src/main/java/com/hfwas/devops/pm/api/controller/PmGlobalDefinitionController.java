package com.hfwas.devops.pm.api.controller;

import com.hfwas.devops.common.core.base.BaseResult;
import com.hfwas.devops.pm.global.GlobalDefinitionService;
import com.hfwas.devops.pm.global.GlobalDefinitionService.Definition;
import com.hfwas.devops.pm.global.GlobalDefinitionService.Input;
import com.hfwas.devops.user.operlog.annotation.OperLog;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/pm/global/{kind}")
@RequiredArgsConstructor
public class PmGlobalDefinitionController {
    private final GlobalDefinitionService service;

    public record Delete(String id) {}

    @PostMapping("/list")
    public BaseResult<List<Definition>> list(@PathVariable String kind) {
        return BaseResult.ok(service.list(kind));
    }

    @PostMapping("/save")
    @OperLog(module="pm", action="save", bizType="global_definition", summary="保存全局工作项定义")
    public BaseResult<String> save(@PathVariable String kind, @RequestBody Input input) {
        return BaseResult.ok(service.save(kind, input));
    }

    @PostMapping("/delete")
    @OperLog(module="pm", action="delete", bizType="global_definition", summary="删除全局工作项定义")
    public BaseResult<Void> delete(@PathVariable String kind, @RequestBody Delete input) {
        service.delete(kind, input.id());
        return BaseResult.ok(null);
    }
}
