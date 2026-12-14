package com.hfwas.devops.pm.workitem.io;

import com.hfwas.devops.pm.query.engine.QueryEngine;
import com.hfwas.devops.pm.query.model.QuerySpec;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.project.service.ProjectService;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import org.junit.jupiter.api.Test;
import java.util.Collections;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class WorkItemExportTest {
    @Test
    void oversizedAndEmptySelectionNeverProducePartialExcel() {
        var registry = mock(WorkItemIoFieldRegistry.class);
        var mapper = mock(PmWorkItemMapper.class);
        var engine = mock(QueryEngine.class);
        var user = mock(CurrentUserAccessor.class);
        var io = new WorkItemImportExportService(registry, null, null, mapper, null, engine,
                null, mock(ProjectService.class), user);
        var spec = new QuerySpec();
        spec.setProjectId(90L);
        when(engine.exportIds(eq(spec), any(), eq(10001))).thenReturn(Collections.nCopies(10001, 1L));
        assertThatThrownBy(() -> io.exportExcel(1L, "bug", null, spec, null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("10000");
        assertThat(spec.getProjectId()).isEqualTo(1L);
        assertThatThrownBy(() -> io.exportExcel(1L, "bug", List.of(), spec, null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("请选择");
        verifyNoInteractions(mapper);
    }
}
