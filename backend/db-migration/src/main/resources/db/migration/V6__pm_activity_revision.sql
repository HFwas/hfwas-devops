-- 旧记录不推测历史版本或请求来源
ALTER TABLE pm_work_item_activity
    ADD COLUMN item_version BIGINT NULL COMMENT '变更后工作项版本',
    ADD COLUMN action_code VARCHAR(64) NULL COMMENT '操作类别',
    ADD COLUMN request_key VARCHAR(96) NULL COMMENT '链路标识';
