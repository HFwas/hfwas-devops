package com.hfwas.devops.pm.project.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.hfwas.devops.pm.project.entity.PmProject;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PmProjectMapper extends BaseMapper<PmProject> {
    @org.apache.ibatis.annotations.Insert("INSERT INTO pm_project_sequence(project_id,next_item_no) VALUES(#{id},1)")
    int initializeSequence(@org.apache.ibatis.annotations.Param("id") Long id);
}
