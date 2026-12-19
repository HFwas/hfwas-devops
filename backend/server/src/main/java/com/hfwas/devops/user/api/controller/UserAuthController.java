package com.hfwas.devops.user.api.controller;

import com.hfwas.devops.common.core.base.BaseResult;
import com.hfwas.devops.user.model.SwitchTenantRequest;
import com.hfwas.devops.user.model.TenantOptionVO;
import com.hfwas.devops.user.model.UserProfile;
import com.hfwas.devops.user.operlog.annotation.OperLog;
import com.hfwas.devops.user.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import com.hfwas.devops.config.LocalSessions;
import com.hfwas.devops.user.service.LoginLogService;
import com.hfwas.devops.user.service.TenantMemberService;
import com.hfwas.devops.user.mapper.SysUserMapper;
import com.hfwas.devops.user.entity.SysUser;
import com.hfwas.devops.common.error.ResultCode;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import com.hfwas.devops.user.security.AuthUserPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/user/auth")
@RequiredArgsConstructor
public class UserAuthController {

    private final AuthService authService;

    private final SysUserMapper users;
    private final PasswordEncoder passwords;
    private final LocalSessions sessions;
    private final LoginLogService logs;
    private final TenantMemberService members;

    public record Credentials(String username, String password) {}
    public record LoginResult(String token) {}
    public record TenantResult(String token, UserProfile profile) {}

    @PostMapping("/login")
    public BaseResult<LoginResult> login(@RequestBody Credentials body, HttpServletRequest request,
                                         jakarta.servlet.http.HttpServletResponse response) {
        if (body.username() == null || body.username().isBlank() || body.username().length() > 100
                || body.password() == null || body.password().isBlank()) {
            response.setStatus(400);
            return BaseResult.failed(ResultCode.BAD_REQUEST, "请填写账号和密码");
        }
        String name = body.username().trim();
        SysUser user = users.selectOne(Wrappers.<SysUser>lambdaQuery().eq(SysUser::getUsername, name));
        if (user == null || !"local".equals(user.getAuthSource()) || !Integer.valueOf(1).equals(user.getEnabled())
                || user.getPassword() == null || !passwords.matches(body.password(), user.getPassword())) {
            logs.record(LoginLogService.ACTION_LOGIN_FAIL, user, name, request);
            response.setStatus(401);
            return BaseResult.failed(ResultCode.UNAUTHORIZED, "账号或密码错误，请重试");
        }
        var tenants = members.listEnabledTenantsByUser(user.getId());
        Long tenant = tenants.isEmpty() ? null : tenants.getFirst().getId();
        logs.record(LoginLogService.ACTION_LOGIN_SUCCESS, user, name, request);
        return BaseResult.ok(new LoginResult(sessions.issue(user, tenant)));
    }

    @PostMapping("/logout")
    public BaseResult<Void> logout(Authentication auth, HttpServletRequest request) {
        AuthUserPrincipal principal = (AuthUserPrincipal) auth.getPrincipal();
        sessions.revoke(principal.getSessionId());
        SysUser user = principal.getUser();
        logs.record(LoginLogService.ACTION_LOGOUT, user, user.getUsername(), request);
        return BaseResult.ok();
    }

    @GetMapping("/me")
    public BaseResult<UserProfile> me() {
        return BaseResult.ok(authService.me());
    }

    @GetMapping("/my-tenants")
    public BaseResult<List<TenantOptionVO>> myTenants() {
        return BaseResult.ok(authService.listMyTenants());
    }

    @OperLog(module = "user", action = "switch_tenant", bizType = "tenant", summary = "切换租户")
    @PostMapping("/switch-tenant")
    @Transactional
    public BaseResult<TenantResult> switchTenant(@RequestBody SwitchTenantRequest request, Authentication auth) {
        UserProfile profile = authService.switchTenant(request);
        AuthUserPrincipal principal = (AuthUserPrincipal) auth.getPrincipal();
        sessions.revoke(principal.getSessionId());
        SysUser user = principal.getUser();
        return BaseResult.ok(new TenantResult(sessions.issue(user, profile.getTenantId()), profile));
    }
}
