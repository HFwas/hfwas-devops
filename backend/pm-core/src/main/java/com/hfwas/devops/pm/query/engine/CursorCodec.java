package com.hfwas.devops.pm.query.engine;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hfwas.devops.pm.query.model.ScrollRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.UUID;

@Component
public class CursorCodec {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final String fallback = UUID.randomUUID().toString();
    @Value("${pm.cursor.secret:}")
    private String secret;

    public record Position(LocalDateTime time, long id) {}

    String encode(ScrollRequest request, Position position) {
        String body = position.time() + "," + position.id();
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            String key = secret == null || secret.isBlank() ? fallback : secret;
            mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update(JSON.writeValueAsBytes(new Object[]{request.query(), request.status()}));
            return body + "," + Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("无法签发游标", e);
        }
    }

    Position decode(ScrollRequest request) {
        String token = request.cursor();
        if (token == null) return null;
        if (token.length() < 128) {
            String[] parts = token.split(",", -1);
            if (parts.length == 3) {
                try {
                    Position pos = new Position("null".equals(parts[0]) ? null : LocalDateTime.parse(parts[0]),
                            Long.parseLong(parts[1]));
                    if (MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8),
                            encode(request, pos).getBytes(StandardCharsets.UTF_8))) return pos;
                } catch (java.time.DateTimeException | NumberFormatException badFormat) {
                    throw new IllegalArgumentException("游标格式错误");
                }
            }
        }
        throw new IllegalArgumentException("游标失效，请重新查询");
    }
}
