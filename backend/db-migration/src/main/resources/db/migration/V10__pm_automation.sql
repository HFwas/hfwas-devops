-- Project-local automation: immutable published config and transactional event/run queue.
CREATE TABLE pm_automation_rule (
 id BIGINT NOT NULL PRIMARY KEY,
 tenant_id BIGINT NOT NULL,
 project_id BIGINT NOT NULL,
 name VARCHAR(80) NOT NULL,
 status VARCHAR(16) NOT NULL,
 draft_json MEDIUMTEXT NOT NULL,
 published_revision BIGINT NULL,
 generation BIGINT NOT NULL DEFAULT 0,
 version BIGINT NOT NULL DEFAULT 0,
 owner_id BIGINT NOT NULL,
 update_by BIGINT NOT NULL,
 create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY idx_pm_auto_rule_project (project_id,status,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE pm_automation_rule_revision (
 id BIGINT NOT NULL PRIMARY KEY,
 rule_id BIGINT NOT NULL,
 revision INT NOT NULL,
 config_json MEDIUMTEXT NOT NULL,
 publisher_id BIGINT NOT NULL,
 create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_pm_auto_revision (rule_id,revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE pm_automation_event (
 id BIGINT NOT NULL PRIMARY KEY,
 project_id BIGINT NOT NULL,
 item_id BIGINT NOT NULL,
 item_version BIGINT NOT NULL,
 event_type VARCHAR(16) NOT NULL,
 type_code VARCHAR(64) NOT NULL,
 snapshot_json MEDIUMTEXT NOT NULL,
 changed_json MEDIUMTEXT NOT NULL,
 actor_id BIGINT NULL,
 create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_pm_auto_event (item_id,item_version,event_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE pm_automation_run (
 id BIGINT NOT NULL PRIMARY KEY,
 project_id BIGINT NOT NULL,
 rule_id BIGINT NOT NULL,
 revision_id BIGINT NOT NULL,
 event_id BIGINT NOT NULL,
 generation BIGINT NOT NULL,
 status VARCHAR(16) NOT NULL,
 condition_status VARCHAR(16) NOT NULL DEFAULT 'pending',
 next_step INT NOT NULL DEFAULT 0,
 item_version BIGINT NOT NULL,
 attempts INT NOT NULL DEFAULT 0,
 claim_token VARCHAR(36) NULL,
 lease_until DATETIME NULL,
 retryable TINYINT NOT NULL DEFAULT 0,
 result VARCHAR(500) NULL,
 create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_pm_auto_run (event_id,rule_id),
 KEY idx_pm_auto_queue (status,lease_until,id),
 KEY idx_pm_auto_run_project (project_id,create_time,id),
 KEY idx_pm_auto_run_rule (rule_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE pm_automation_run_step (
 id BIGINT NOT NULL PRIMARY KEY,
 run_id BIGINT NOT NULL,
 step_no INT NOT NULL,
 attempt INT NOT NULL,
 action_type VARCHAR(16) NOT NULL,
 status VARCHAR(16) NOT NULL,
 result VARCHAR(500) NULL,
 duration_ms BIGINT NOT NULL DEFAULT 0,
 create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_pm_auto_step_attempt (run_id,step_no,attempt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
