package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.pm.workitem.entity.PmProjectSequence;
import com.hfwas.devops.pm.workitem.mapper.PmProjectSequenceMapper;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class WorkItemSequenceService {

    private final PmProjectSequenceMapper sequenceMapper;
    private final PmWorkItemMapper workItemMapper;

    @Transactional
    public int nextItemNo(Long projectId) {
        PmProjectSequence sequence = sequenceMapper.selectForUpdate(projectId);
        if (sequence == null) {
            int start = resolveStartItemNo(projectId);
            sequence = new PmProjectSequence();
            sequence.setProjectId(projectId);
            sequence.setNextItemNo(start);
            try {
                sequenceMapper.insert(sequence);
            } catch (org.springframework.dao.DuplicateKeyException duplicate) {
                // Another transaction created the row first; lock and continue with it.
                sequence = sequenceMapper.selectForUpdate(projectId);
            }
        }
        int itemNo = sequence.getNextItemNo();
        sequence.setNextItemNo(Math.incrementExact(itemNo));
        sequenceMapper.updateById(sequence);
        return itemNo;
    }

    public void syncSequence(Long projectId) {
        int next = resolveStartItemNo(projectId);
        PmProjectSequence sequence = sequenceMapper.selectById(projectId);
        if (sequence == null) {
            sequence = new PmProjectSequence();
            sequence.setProjectId(projectId);
            sequence.setNextItemNo(next);
            sequenceMapper.insert(sequence);
        } else if (sequence.getNextItemNo() < next) {
            sequence.setNextItemNo(next);
            sequenceMapper.updateById(sequence);
        }
    }

    private int resolveStartItemNo(Long projectId) {
        Integer max = workItemMapper.maxAllocatedNumber(projectId);
        return max == null ? 1 : Math.incrementExact(max);
    }
}
