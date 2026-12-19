ALTER TABLE sys_user ALTER COLUMN auth_source SET DEFAULT 'local';
ALTER TABLE sys_login_log DROP INDEX uk_sys_login_log_kc_event_id, DROP COLUMN kc_event_id, DROP COLUMN kc_user_id;
CREATE TABLE sys_auth_session (
    id VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX idx_session_expiry (expires_at),
    INDEX idx_session_user (user_id)
);
