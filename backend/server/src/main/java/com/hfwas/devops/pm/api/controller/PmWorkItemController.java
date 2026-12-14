package com.hfwas.devops.pm.api.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.hfwas.devops.common.core.base.BaseResult;
import com.hfwas.devops.pm.api.dto.WorkItemSaveDto;
import com.hfwas.devops.pm.api.dto.WorkItemFieldUpdateDto;
import com.hfwas.devops.pm.api.dto.WorkItemLinkDto;
import com.hfwas.devops.pm.api.dto.WorkItemTransitionDto;
import com.hfwas.devops.pm.query.model.QuerySpec;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.entity.PmWorkItemLink;
import com.hfwas.devops.pm.workitem.model.WorkItemFieldUpdateVO;
import com.hfwas.devops.pm.workitem.service.WorkItemFieldUpdateService;
import com.hfwas.devops.pm.workitem.service.WorkItemService;
import com.hfwas.devops.user.operlog.annotation.OperLog;
import com.hfwas.devops.pm.query.model.CursorPage;
import com.hfwas.devops.pm.query.model.ScrollRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/pm/work-items")
@RequiredArgsConstructor
public class PmWorkItemController {

    private final WorkItemService workItemService;
    private final WorkItemFieldUpdateService fieldUpdateService;

    @PostMapping("/scroll")
    public BaseResult<CursorPage<PmWorkItem>> scroll(@RequestBody ScrollRequest request) {
        return BaseResult.ok(workItemService.scroll(request, false));
    }

    @PostMapping("/page")
    public BaseResult<IPage<PmWorkItem>> page(@RequestBody QuerySpec spec) {
        return BaseResult.ok(workItemService.page(spec));
    }

    @OperLog(module = "pm", action = "save", bizType = "work_item", summary = "保存工作项", bizId = "#result.data")
    @PostMapping("/save")
    public BaseResult<Long> save(@RequestBody WorkItemSaveDto item) {
        return BaseResult.ok(workItemService.save(item.input(), item.getChanges()));
    }

    @GetMapping("/{id}")
    public BaseResult<PmWorkItem> getById(@PathVariable Long id) {
        return BaseResult.ok(workItemService.getById(id));
    }

    @OperLog(module = "pm", action = "delete", bizType = "work_item", summary = "删除工作项", bizId = "#id")
    @PostMapping("/delete")
    public BaseResult<Void> delete(@RequestParam("id") Long id, @RequestParam("version") Long version) {
        workItemService.delete(id, version);
        return BaseResult.ok();
    }

    @OperLog(module = "pm", action = "update", bizType = "work_item", summary = "更新工作项字段", bizId = "#id")
    @PatchMapping("/{id}/fields")
    public BaseResult<WorkItemFieldUpdateVO> updateField(@PathVariable Long id,
                                                         @RequestBody WorkItemFieldUpdateDto dto) {
        return BaseResult.ok(fieldUpdateService.updateField(
                id, dto.getField(), dto.getValue(), dto.getVersion(), dto.getTransitionId()));
    }

    @OperLog(module = "pm", action = "transition", bizType = "work_item", summary = "工作项状态流转", bizId = "#id")
    @PostMapping("/{id}/transition")
    public BaseResult<Void> transition(@PathVariable Long id, @RequestBody WorkItemTransitionDto dto) {
        workItemService.transitionWithVersion(id, dto.getTransitionId(), dto.getFields(), dto.getVersion());
        return BaseResult.ok();
    }

    @OperLog(module = "pm", action = "save", bizType = "work_item_link", summary = "创建工作项关联", bizId = "#result.data")
    @PostMapping("/links/save")
    public BaseResult<Long> addLink(@RequestBody WorkItemLinkDto dto) {
        return BaseResult.ok(workItemService.addLink(dto.getSourceId(), dto.getTargetId(), dto.getLinkType()));
    }

    @GetMapping("/{id}/links")
    public BaseResult<List<PmWorkItemLink>> listLinks(@PathVariable Long id) {
        return BaseResult.ok(workItemService.listLinks(id));
    }
}
