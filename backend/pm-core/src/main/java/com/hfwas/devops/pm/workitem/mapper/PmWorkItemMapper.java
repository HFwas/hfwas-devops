package com.hfwas.devops.pm.workitem.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

@Mapper
public interface PmWorkItemMapper extends BaseMapper<PmWorkItem> {

    @Select("SELECT id FROM pm_project WHERE id=#{id} AND del_flag=0 FOR UPDATE")
    Long lockProject(@Param("id") Long projectId);

    @Select("SELECT id FROM pm_project WHERE id=#{id} AND del_flag=0 FOR SHARE")
    Long readProject(@Param("id") Long projectId);

    @Select("SELECT COUNT(*) FROM pm_project p WHERE p.del_flag=0 AND NOT EXISTS "
            + "(SELECT 1 FROM pm_project_issue_type t WHERE t.project_id=p.id)")
    long countInheritingProjects();

    record StatusCount(String code, long total) {}

    @Select("SELECT status AS code, COUNT(*) AS total FROM pm_work_item "
            + "WHERE project_id=#{projectId} AND type_code=#{typeCode} AND del_flag=0 GROUP BY status")
    List<StatusCount> countByStatus(@Param("projectId") Long projectId, @Param("typeCode") String typeCode);

    // 包含逻辑删除的编号，避免重用历史编号。
    @Select("SELECT MAX(item_no) FROM pm_work_item WHERE project_id=#{projectId}")
    Integer maxAllocatedNumber(@Param("projectId") Long projectId);

    @Select("SELECT type_code AS typeCode, COUNT(*) AS cnt FROM pm_work_item " +
            "WHERE project_id = #{projectId} AND del_flag = 0 GROUP BY type_code")
    List<Map<String, Object>> countByType(@Param("projectId") Long projectId);
}
