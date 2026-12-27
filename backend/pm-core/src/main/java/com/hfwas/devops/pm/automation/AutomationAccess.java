package com.hfwas.devops.pm.automation;

import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.project.service.ProjectAccessGuard;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AutomationAccess {
    private final ProjectAccessGuard guard;
    private final CurrentUserAccessor user;
    private final JdbcTemplate db;

    public record Scope(Long tenantId, Long userId, boolean writable) {}

    public Scope resolve(Long projectId, boolean write) {
        if (projectId == null) throw new BizException(ResultCode.BAD_REQUEST,"项目不能为空");
        Long tenant = guard.resolve(projectId).getTenantId();
        Long uid = user.currentUserId();
        if (!tenant.equals(user.currentTenantId())) throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        boolean writable = user.isAdmin() || Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM pm_project WHERE id=? AND create_by=?)
                    OR EXISTS(SELECT 1 FROM pm_project_member WHERE project_id=? AND user_id=? AND role IN ('admin','owner'))
                    OR EXISTS(SELECT 1 FROM sys_tenant_member WHERE tenant_id=? AND user_id=?
                        AND tenant_role='tenant_admin' AND status=1 AND del_flag=0)
                """, Boolean.class, projectId,uid,projectId,uid,tenant,uid));
        if (write && !writable) throw new BizException(ResultCode.FORBIDDEN,"无权管理自动化规则");
        return new Scope(tenant,uid,writable);
    }

    public void recipient(Long tenantId, Long id) {
        if (id == null || !Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM sys_user u JOIN sys_tenant_member m ON m.user_id=u.id
                 WHERE u.id=? AND u.enabled=1 AND u.del_flag=0 AND m.tenant_id=? AND m.status=1 AND m.del_flag=0)
                """, Boolean.class,id,tenantId))) {
            throw new BizException(ResultCode.BAD_REQUEST,"目标用户不是启用的租户成员");
        }
    }
}
