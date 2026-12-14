package com.hfwas.devops.pm.workitem.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.project.service.ProjectAccessGuard;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.entity.PmWorkItemLink;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemLinkMapper;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class RelationService {
    private final PmWorkItemMapper items;
    private final PmWorkItemLinkMapper links;
    private final ProjectAccessGuard guard;
    private final WorkItemActivityService activity;

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Long add(Long from, Long to, String rawType) {
        if (from == null || to == null || from.equals(to) || rawType == null || rawType.isBlank() || rawType.length() > 255) {
            throw new IllegalArgumentException("关联端点或类型无效");
        }
        String type = rawType.trim();
        // 固定锁序，反向并发请求不能同时通过重复检查。
        var pair = items.selectList(Wrappers.<PmWorkItem>lambdaQuery()
                .select(PmWorkItem::getId, PmWorkItem::getProjectId)
                .in(PmWorkItem::getId, from, to).orderByAsc(PmWorkItem::getId).last("FOR UPDATE"));
        if (pair.size() != 2) throw new BizException(ResultCode.WORK_ITEM_NOT_FOUND);
        var a = guard.resolve(pair.getFirst().getProjectId());
        var b = guard.resolve(pair.getLast().getProjectId());
        if (!Objects.equals(a.getTenantId(), b.getTenantId())) throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        boolean symmetric = Set.of("related", "relates", "relates_to").contains(type.toLowerCase(java.util.Locale.ROOT));
        var query = Wrappers.<PmWorkItemLink>lambdaQuery().eq(PmWorkItemLink::getLinkType, type)
                .and(w -> w.eq(PmWorkItemLink::getSourceId, from).eq(PmWorkItemLink::getTargetId, to)
                        .or(symmetric, r -> r.eq(PmWorkItemLink::getSourceId, to).eq(PmWorkItemLink::getTargetId, from)));
        if (links.exists(query)) throw new IllegalArgumentException("关联已存在");
        var link = new PmWorkItemLink();
        link.setSourceId(symmetric ? Math.min(from, to) : from);
        link.setTargetId(symmetric ? Math.max(from, to) : to);
        link.setLinkType(type);
        links.insert(link);
        activity.recordLinkAdd(from, to, type);
        return link.getId();
    }

    public List<PmWorkItemLink> list(Long id) {
        var item = items.selectById(id);
        if (item == null) throw new BizException(ResultCode.WORK_ITEM_NOT_FOUND);
        var scope = guard.resolve(item.getProjectId());
        return links.visible(id, scope.getTenantId());
    }
}
