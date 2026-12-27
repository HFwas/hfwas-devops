package com.hfwas.devops.user.security;

import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.user.context.BackgroundActor;
import com.hfwas.devops.user.mapper.SysUserMapper;
import com.hfwas.devops.user.spi.TenantAccessValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SecurityBackgroundActor implements BackgroundActor {
    private final SysUserMapper users;
    private final TenantAccessValidator tenants;

    @Override
    public void runAs(Long id, Long tenantId, Runnable task) {
        var user = users.selectById(id);
        if (user == null || !Integer.valueOf(1).equals(user.getEnabled())) {
            throw new BizException(ResultCode.FORBIDDEN);
        }
        tenants.assertAccess(id, user.getRole(), tenantId);
        var previous = SecurityContextHolder.getContext();
        var context = SecurityContextHolder.createEmptyContext();
        var principal = new AuthUserPrincipal(user, tenantId);
        context.setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        try {
            SecurityContextHolder.setContext(context);
            task.run();
        } finally {
            SecurityContextHolder.setContext(previous);
        }
    }
}
