package com.hfwas.devops.pm.api.controller;

import com.hfwas.devops.common.core.base.BaseResult;
import com.hfwas.devops.pm.global.ProjectBindingService;
import com.hfwas.devops.pm.global.ProjectBindingService.Candidate;
import com.hfwas.devops.pm.global.ProjectBindingService.Request;
import com.hfwas.devops.user.operlog.annotation.OperLog;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/pm/project-bindings/{kind}")
@RequiredArgsConstructor
public class PmProjectBindingController {
    private final ProjectBindingService bindings;

    @PostMapping("/list")
    public BaseResult<List<Candidate>> list(@PathVariable String kind, @RequestBody Request input) {
        return BaseResult.ok(bindings.list(kind,input));
    }

    @PostMapping("/bind")
    @OperLog(module="pm", action="save", bizType="project_binding", summary="绑定全局定义")
    public BaseResult<Void> bind(@PathVariable String kind, @RequestBody Request input) {
        bindings.change(kind,input,true);
        return BaseResult.ok(null);
    }

    @PostMapping("/unbind")
    @OperLog(module="pm", action="delete", bizType="project_binding", summary="解除全局定义绑定")
    public BaseResult<Void> unbind(@PathVariable String kind, @RequestBody Request input) {
        bindings.change(kind,input,false);
        return BaseResult.ok(null);
    }
}
