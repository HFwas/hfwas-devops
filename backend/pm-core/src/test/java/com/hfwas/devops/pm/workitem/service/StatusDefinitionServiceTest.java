package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.pm.workitem.model.*;
import com.hfwas.devops.pm.project.service.ProjectAccessGuard;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.entity.PmStatusDefinition;
import com.hfwas.devops.pm.workitem.mapper.PmStatusDefinitionMapper;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StatusDefinitionServiceTest {
    @Test
    void reloadSavedDirection() {
        var builder = new org.apache.ibatis.builder.MapperBuilderAssistant(
                new com.baomidou.mybatisplus.core.MybatisConfiguration(), "test");
        com.baomidou.mybatisplus.core.metadata.TableInfoHelper.initTableInfo(builder,
                com.hfwas.devops.pm.workitem.entity.PmWorkItem.class);
        var definitions = mock(PmStatusDefinitionMapper.class);
        var rows = new ArrayList<PmStatusDefinition>();
        when(definitions.selectList(any())).thenAnswer(call -> List.copyOf(rows));
        when(definitions.delete(any(com.baomidou.mybatisplus.core.conditions.Wrapper.class))).thenAnswer(call -> {
            rows.clear();
            return 1;
        });
        when(definitions.insert(any(PmStatusDefinition.class))).thenAnswer(call -> {
            rows.add(call.getArgument(0));
            return 1;
        });
        var service = new StatusDefinitionService(definitions, mock(PmWorkItemMapper.class), null, null, mock(ProjectAccessGuard.class));
        service.toggleDirection(1L, "task", "open", "closed", false);
        var edge = service.getWorkflow(1L, "task").getStatuses().getFirst().getTransitions().get(1);
        assertTrue(edge.isPaused());
        assertEquals(1, service.allowedTransitions(1L, "task", "open").getTransitions().size());
        assertThrows(IllegalArgumentException.class, () -> service.toggleDirection(1L, "task", "in_progress", "done", false));
        service.toggleDirection(1L, "task", "open", "closed", true);
        assertEquals("关闭", service.findTransition(1L, "task", "open", edge.getId()).getName());
        service.toggleDirection(1L, "task", "closed", "open", true);
        assertEquals(1, service.allowedTransitions(1L, "task", "closed").getTransitions().size());
    }

    @Test
    void toggleDirection() {
        var service = spy(new StatusDefinitionService(null, mock(PmWorkItemMapper.class), null, null, mock(ProjectAccessGuard.class)));
        var a = state("a", false);
        var b = state("b", true);
        var c = state("c", true);
        a.setIsInitial(1);
        var first = edge("first", "b");
        var second = edge("second", "b");
        a.setTransitions(List.of(first, second, edge("third", "c")));
        c.setTransitions(List.of(edge("back", "b")));
        var flow = new StatusWorkflowVO();
        flow.setStatuses(List.of(a,b,c));
        doReturn(flow).when(service).getWorkflow(1L, "task");
        doNothing().when(service).saveBindingWorkflow(anyLong(), anyString(), anyList());
        service.toggleDirection(1L,"task","a","b",false);
        assertTrue(first.isPaused() && second.isPaused());
        assertThrows(IllegalArgumentException.class, () -> service.resolveTransition(flow,"a","first"));
        assertThrows(IllegalArgumentException.class, () -> service.toggleDirection(1L,"task","a","a",true));
        assertThrows(IllegalArgumentException.class, () -> service.toggleDirection(1L,"task","a","c",false));
        a.getTransitions().get(2).setPaused(false);
        service.toggleDirection(1L,"task","a","b",true);
        assertSame(first, service.resolveTransition(flow,"a","first"));
        assertFalse(second.isPaused());
    }

    private StatusDefinitionVO state(String code, boolean terminal) {
        var state = new StatusDefinitionVO();
        state.setStatusCode(code);
        state.setStatusName(code);
        state.setIsFinal(terminal ? 1 : 0);
        state.setTransitions(List.of());
        return state;
    }

    private TransitionVO edge(String id, String to) {
        var edge = new TransitionVO();
        edge.setId(id);
        edge.setToStatus(to);
        return edge;
    }
}
