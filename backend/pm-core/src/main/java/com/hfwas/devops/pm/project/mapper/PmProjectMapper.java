package com.hfwas.devops.pm.project.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.hfwas.devops.pm.project.entity.PmProject;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface PmProjectMapper extends BaseMapper<PmProject> {
    @org.apache.ibatis.annotations.Insert("INSERT INTO pm_project_sequence(project_id,next_item_no) VALUES(#{id},1)")
    int initializeSequence(@org.apache.ibatis.annotations.Param("id") Long id);

    @Select("""
            SELECT EXISTS(SELECT 1 FROM pm_project_member
                          WHERE project_id=#{projectId} AND user_id=#{userId} AND role IN ('admin','owner'))
                OR EXISTS(SELECT 1 FROM sys_tenant_member
                          WHERE tenant_id=#{tenantId} AND user_id=#{userId} AND tenant_role='tenant_admin'
                            AND status=1 AND del_flag=0)
            """)
    boolean hasManagementRole(@Param("projectId") Long projectId, @Param("tenantId") Long tenantId,
                              @Param("userId") Long userId);
}
