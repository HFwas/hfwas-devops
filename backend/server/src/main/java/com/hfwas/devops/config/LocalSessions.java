package com.hfwas.devops.config;

import com.hfwas.devops.user.entity.SysUser;
import com.hfwas.devops.user.mapper.SysUserMapper;
import com.hfwas.devops.user.service.TenantMemberService;
import com.hfwas.devops.user.service.TenantService;
import com.hfwas.devops.user.spi.TenantAccessValidator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

@Service
public class LocalSessions {
    private final JdbcTemplate db;
    private final JwtEncoder encoder;
    private final JwtDecoder decoder;

    public LocalSessions(JdbcTemplate db, @Value("${AUTH_JWT_SECRET:}") String secret) {
        this.db = db;
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length == 0) {
            bytes = new byte[32];
            new java.security.SecureRandom().nextBytes(bytes);
        }
        if (bytes.length < 32) throw new IllegalArgumentException("AUTH_JWT_SECRET 至少 32 字节");
        var key = new SecretKeySpec(bytes, "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        decoder = NimbusJwtDecoder.withSecretKey(key).build();
    }

    @Bean
    JwtDecoder localDecoder(SysUserMapper users, TenantAccessValidator access) {
        return token -> {
            Jwt jwt = decoder.decode(token);
            Long id = Long.valueOf(jwt.getSubject());
            if (!Boolean.TRUE.equals(db.queryForObject(
                    "SELECT EXISTS(SELECT 1 FROM sys_auth_session WHERE id=? AND user_id=? AND expires_at>UTC_TIMESTAMP())",
                    Boolean.class, jwt.getId(), id))) throw new BadJwtException("登录已失效");
            SysUser user = users.selectById(id);
            if (user == null || !Integer.valueOf(1).equals(user.getEnabled())) throw new BadJwtException("登录已失效");
            if (jwt.hasClaim("tenant_id")) {
                try {
                    access.assertAccess(id, user.getRole(), Long.valueOf(jwt.getClaimAsString("tenant_id")));
                } catch (IllegalArgumentException | com.hfwas.devops.common.error.BizException e) {
                    throw new BadJwtException("租户访问已失效");
                }
            }
            return jwt;
        };
    }

    public String issue(SysUser user, Long tenant) {
        var now = Instant.now();
        var id = UUID.randomUUID().toString();
        var claims = JwtClaimsSet.builder().id(id).subject(user.getId().toString())
                .issuedAt(now).expiresAt(now.plusSeconds(3600)).claim("preferred_username", user.getUsername());
        if (tenant != null) claims.claim("tenant_id", tenant.toString());
        var token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims.build()));
        db.update("DELETE FROM sys_auth_session WHERE expires_at<=UTC_TIMESTAMP()");
        db.update("INSERT INTO sys_auth_session VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR))", id, user.getId());
        return token.getTokenValue();
    }

    public void revoke(String sessionId) {
        if (db.update("DELETE FROM sys_auth_session WHERE id=?", sessionId) != 1)
            throw new IllegalArgumentException("登录已失效");
    }

    @Bean
    ApplicationRunner bootstrapAdmin(@Value("${AUTH_ADMIN_PASSWORD:}") String password, SysUserMapper users,
                                     PasswordEncoder encoder, TenantMemberService members,
                                     org.springframework.transaction.support.TransactionTemplate transaction) {
        return args -> transaction.executeWithoutResult(status -> {
            if (password.isBlank() || users.selectCount(Wrappers.<SysUser>lambdaQuery()) > 0) return;
            SysUser admin = new SysUser();
            admin.setUsername("admin");
            admin.setDisplayName("管理员");
            admin.setRole("admin");
            admin.setAuthSource("local");
            admin.setEnabled(1);
            admin.setPassword(encoder.encode(password));
            users.insert(admin);
            members.ensureMember(TenantService.DEFAULT_TENANT_ID, admin.getId(), "tenant_admin");
        });
    }
}
