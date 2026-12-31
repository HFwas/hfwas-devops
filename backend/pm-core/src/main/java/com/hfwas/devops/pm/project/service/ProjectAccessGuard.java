package com.hfwas.devops.pm.project.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.project.entity.PmProject;
import com.hfwas.devops.pm.project.mapper.PmProjectMapper;
import com.hfwas.devops.pm.project.model.ProjectAccessContextVO;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import com.hfwas.devops.user.context.UserContext;
import com.hfwas.devops.user.spi.TenantAccessValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Project-scoped access guard.
 *
 * <p>Deliberately depends only on mappers and user context so that module services
 * can guard their entry points without depending back on {@link ProjectService},
 * which would create a bean construction cycle.</p>
 */
@Component
@RequiredArgsConstructor
public class ProjectAccessGuard {

    private final PmProjectMapper projectMapper;
    private final CurrentUserAccessor currentUserAccessor;
    private final TenantAccessValidator tenantAccessValidator;

    /**
     * Resolves project tenant for deep links: does not require current tenant header to match.
     */
    public ProjectAccessContextVO resolve(Long projectId) {
        PmProject project = requireAccessible(projectMapper.selectById(projectId));
        ProjectAccessContextVO vo = new ProjectAccessContextVO();
        vo.setProjectId(project.getId());
        vo.setProjectName(project.getName());
        vo.setTenantId(project.getTenantId());
        return vo;
    }

    private PmProject requireAccessible(PmProject project) {
        if (project == null || project.getTenantId() == null) {
            throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        }
        UserContext ctx = currentUserAccessor.current()
                .orElseThrow(() -> new BizException(ResultCode.UNAUTHORIZED));
        tenantAccessValidator.assertAccess(ctx.getUserId(), ctx.getRole(), project.getTenantId());
        return project;
    }

    // Overview and writes require the selected tenant, unlike cross-tenant deep links.
    PmProject currentProject(Long projectId, boolean forUpdate) {
        PmProject project = requireAccessible(projectMapper.selectOne(Wrappers.<PmProject>lambdaQuery()
                .eq(PmProject::getId, projectId)
                .eq(PmProject::getTenantId, currentUserAccessor.currentTenantId())
                .last(forUpdate, "FOR UPDATE")));
        if (forUpdate && !canEdit(project)) {
            throw new BizException(ResultCode.FORBIDDEN, "无权编辑项目");
        }
        return project;
    }

    boolean canEdit(PmProject project) {
        Long userId = currentUserAccessor.currentUserId();
        return currentUserAccessor.isAdmin() || userId != null && (userId.equals(project.getCreateBy())
                || projectMapper.hasManagementRole(project.getId(), project.getTenantId(), userId));
    }

    /**
     * Guard for every project-scoped entry point. Uses the project's tenant and
     * the user's membership, so deep links from another selected tenant work.
     */
    public void assertAccess(Long projectId) {
        resolve(projectId);
    }
}
