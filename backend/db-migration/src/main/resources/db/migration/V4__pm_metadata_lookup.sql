ALTER TABLE pm_field_definition ADD INDEX ix_pm_field_scope (project_id,del_flag,sort_order,id), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE pm_status_definition ADD INDEX ix_pm_flow_scope (project_id,type_code,sort_order,id), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE pm_work_item_link ADD INDEX ix_pm_link_from (source_id,target_id), ADD INDEX ix_pm_link_to (target_id,source_id), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE pm_field_option ADD INDEX ix_pm_option_order (field_id,sort_order,id), ALGORITHM=INPLACE, LOCK=NONE;
