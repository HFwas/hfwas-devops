package com.hfwas.devops.user.service;

import com.hfwas.devops.user.mapper.SysLoginLogMapper;
import com.hfwas.devops.user.entity.SysLoginLog;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;

class LoginLogServiceTest {
    @Test void recordsFailureWithoutPassword() {
        var mapper = mock(SysLoginLogMapper.class);
        var request = mock(jakarta.servlet.http.HttpServletRequest.class);
        new LoginLogService(mapper).record("login_fail", null, "alice", request);
        verify(mapper).insert(argThat((SysLoginLog log) -> "alice".equals(log.getUsername())
                && "login_failed".equals(log.getFailReason())));
    }
}
