package com.hfwas.devops.pm.field;

import com.hfwas.devops.pm.field.model.*;
import com.hfwas.devops.pm.field.service.*;
import com.hfwas.devops.pm.meta.PmWorkItemTypeMapper;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class SystemFieldRegistryTest {
    private static final List<String> KEYS = List.of("title", "description", "status", "priority",
            "assignee_id", "module_id", "type_code", "end_time", "reporter_id", "parent_id", "sprint_id");

    @Test
    void roundTripLayout() {
        var fields = mock(FieldDefinitionService.class);
        var layouts = mock(FieldLayoutService.class);
        var service = new FieldSchemeService(fields, layouts, null, mock(PmWorkItemTypeMapper.class));
        var layout = new TypeFieldLayoutConfig();
        layout.setListFields(KEYS);
        layout.setSearchFields(KEYS);
        layout.setCreateFields(KEYS);
        when(layouts.resolveLayout(eq(1L), eq("task"), anyList())).thenReturn(layout);
        var payload = service.exportTypeScheme(1L, "task");
        var keys = new ArrayList<>(KEYS);
        keys.addAll(List.of("unknown", "title", "version"));
        payload.getLayout().setListFields(keys);
        service.importTypeScheme(1L, "task", payload, FieldSchemeImportMode.MERGE);
        var saved = ArgumentCaptor.forClass(TypeFieldLayoutConfig.class);
        verify(layouts).saveLayout(eq(1L), eq("task"), saved.capture());
        assertThat(saved.getValue().getListFields()).isEqualTo(KEYS);
        assertThat(saved.getValue().getSearchFields()).isEqualTo(KEYS);
        assertThat(saved.getValue().getCreateFields()).isEqualTo(KEYS);
    }

    @Test
    void capabilities() {
        assertThat(SystemFieldRegistry.LAYOUT).containsExactlyElementsOf(KEYS);
        var filters = new ArrayList<>(KEYS);
        filters.addAll(List.of("project_id", "item_no", "create_time", "update_time"));
        assertThat(SystemFieldRegistry.FILTERABLE).containsExactlyInAnyOrderElementsOf(filters);
        filters.remove("description");
        filters.add("id");
        assertThat(SystemFieldRegistry.SORTABLE).containsExactlyInAnyOrderElementsOf(filters);
        assertThat(SystemFieldRegistry.POST_SETTABLE).containsExactlyInAnyOrder(
                "priority", "assignee_id", "reporter_id", "module_id");
        assertThat(SystemFieldRegistry.MUTABLE).containsExactlyInAnyOrder(
                "title", "description", "priority", "assignee_id", "reporter_id",
                "module_id", "parent_id", "sprint_id", "end_time");
        SystemFieldRegistry.definitions().getFirst().setFieldName("修改");
        assertThat(SystemFieldRegistry.definitions().getFirst().getFieldName()).isEqualTo("标题");
        var item = new PmWorkItem();
        SystemFieldRegistry.write(item, "reporter_id", "42");
        assertThat(SystemFieldRegistry.read(item, "reporter_id")).isEqualTo(42L);
        SystemFieldRegistry.write(item, "reporter_id", null);
        assertThat(item.getReporterId()).isNull();
        for (String key : List.of("status", "unknown", "version")) {
            assertThatIllegalArgumentException().isThrownBy(() -> SystemFieldRegistry.write(item, key, "x"));
        }
    }
}
