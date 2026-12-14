-- 项目列表、按类型状态拉取看板卡片。一次 DDL 构建两个二级索引。
ALTER TABLE pm_work_item
    ADD INDEX ix_pm_project_created (project_id, del_flag, create_time, id),
    ADD INDEX ix_pm_board_updated (project_id, type_code, del_flag, status, update_time, id),
    ALGORITHM=INPLACE, LOCK=NONE;
