CREATE TABLE pm_global_definition (
    id BIGINT NOT NULL,
    tenant_id BIGINT NOT NULL,
    kind VARCHAR(16) NOT NULL,
    name VARCHAR(40) NOT NULL,
    value_type VARCHAR(24) NOT NULL,
    options_json MEDIUMTEXT NOT NULL,
    description VARCHAR(200) NOT NULL DEFAULT '',
    create_by BIGINT NOT NULL,
    create_time DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_pm_global_name (tenant_id, kind, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
