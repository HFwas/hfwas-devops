package com.hfwas.devops.config;

import com.hfwas.devops.user.entity.SysUser;
import com.hfwas.devops.user.security.AuthUserPrincipal;
import com.hfwas.devops.user.mapper.SysUserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class LocalJwtAuthConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final SysUserMapper users;

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        SysUser user = users.selectById(Long.valueOf(jwt.getSubject()));
        if (user == null || !Integer.valueOf(1).equals(user.getEnabled())) {
            throw new DisabledException("用户已停用");
        }
        AuthUserPrincipal principal = new AuthUserPrincipal(user, jwt.hasClaim("tenant_id") ? Long.valueOf(jwt.getClaimAsString("tenant_id")) : null, jwt.getId());
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }

}
