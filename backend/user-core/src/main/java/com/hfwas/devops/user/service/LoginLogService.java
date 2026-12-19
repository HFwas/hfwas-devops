package com.hfwas.devops.user.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.hfwas.devops.user.context.UserContext;
import com.hfwas.devops.user.context.UserContextHolder;
import com.hfwas.devops.user.entity.SysLoginLog;
import com.hfwas.devops.user.entity.SysUser;
import com.hfwas.devops.user.mapper.SysLoginLogMapper;
import com.hfwas.devops.user.model.LoginLogPageRequest;
import com.hfwas.devops.user.model.LoginLogVO;
import com.hfwas.devops.user.util.ClientIpResolver;
import com.hfwas.devops.user.util.UserAgentUtils;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class LoginLogService {

    public static final String ACTION_LOGIN_SUCCESS = "login_success";
    public static final String ACTION_LOGIN_FAIL = "login_fail";
    public static final String ACTION_LOGOUT = "logout";

    private final SysLoginLogMapper loginLogMapper;
    public void record(String action, SysUser user, String username, jakarta.servlet.http.HttpServletRequest request) {
        SysLoginLog log = new SysLoginLog();
        if (user != null) {
            log.setUserId(user.getId());
            log.setDisplayName(user.getDisplayName());
        }
        log.setUsername(StringUtils.left(username, 100));
        log.setAction(action);
        log.setLoginIp(ClientIpResolver.resolve(request));
        String agent = request.getHeader("User-Agent");
        log.setUserAgent(UserAgentUtils.trim(agent));
        log.setClientInfo(agent == null ? "-" : UserAgentUtils.simplify(agent));
        log.setFailReason(ACTION_LOGIN_FAIL.equals(action) ? "login_failed" : null);
        log.setCreateTime(java.time.LocalDateTime.now(java.time.ZoneOffset.UTC));
        loginLogMapper.insert(log);
    }

    public IPage<LoginLogVO> page(LoginLogPageRequest request) {
        requireAdmin();
        int pageNo = request.resolvePageNo();
        int pageSize = request.resolvePageSize();
        String keyword = StringUtils.trimToEmpty(request.getKeyword());
        String action = StringUtils.defaultIfBlank(request.getAction(), "all");

        Page<SysLoginLog> page = loginLogMapper.selectPage(new Page<>(pageNo, pageSize),
                Wrappers.<SysLoginLog>lambdaQuery()
                        .and(StringUtils.isNotBlank(keyword), w -> w
                                .like(SysLoginLog::getUsername, keyword)
                                .or().like(SysLoginLog::getDisplayName, keyword))
                        .eq(!"all".equalsIgnoreCase(action), SysLoginLog::getAction, action)
                        .orderByDesc(SysLoginLog::getCreateTime));
        return page.convert(this::toVo);
    }

    private LoginLogVO toVo(SysLoginLog log) {
        LoginLogVO vo = new LoginLogVO();
        vo.setId(log.getId());
        vo.setUserId(log.getUserId());
        vo.setUsername(log.getUsername());
        vo.setDisplayName(log.getDisplayName());
        vo.setAction(log.getAction());
        vo.setLoginIp(ClientIpResolver.normalize(StringUtils.defaultIfBlank(log.getLoginIp(), "-")));
        vo.setClientInfo(log.getClientInfo());
        vo.setUserAgent(log.getUserAgent());
        vo.setFailReason(log.getFailReason());
        vo.setCreateTime(log.getCreateTime());
        return vo;
    }

    private void requireAdmin() {
        UserContext ctx = UserContextHolder.require();
        if (!"admin".equalsIgnoreCase(ctx.getRole())) {
            throw new IllegalArgumentException("需要管理员权限");
        }
    }
}
