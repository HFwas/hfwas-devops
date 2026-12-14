package com.hfwas.devops.pm.workitem.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.hfwas.devops.pm.workitem.entity.PmWorkItemLink;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PmWorkItemLinkMapper extends BaseMapper<PmWorkItemLink> {
    @org.apache.ibatis.annotations.Select("""
        SELECT l.* FROM pm_work_item_link l
        JOIN pm_work_item w ON w.id=IF(l.source_id=#{id},l.target_id,l.source_id) AND w.del_flag=0
        JOIN pm_project p ON p.id=w.project_id AND p.del_flag=0 AND p.tenant_id=#{tenant}
        WHERE l.source_id=#{id} OR l.target_id=#{id}
        ORDER BY l.id DESC
        """)
    java.util.List<PmWorkItemLink> visible(@org.apache.ibatis.annotations.Param("id") Long id,
                                            @org.apache.ibatis.annotations.Param("tenant") Long tenant);
}
