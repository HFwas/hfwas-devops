package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.pm.field.SystemFieldRegistry;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@ExtendWith(MockitoExtension.class)
class WorkItemRequiredTest {
    @InjectMocks WorkItemWriteService writes;

    @Test
    void requiredSystemField() {
        var definitions = SystemFieldRegistry.definitions();
        definitions.stream().filter(f -> f.getFieldKey().equals("description")).findFirst()
                .orElseThrow().setRequiredFlag(1);
        var item = new PmWorkItem();
        item.setTitle("任务");
        assertThatThrownBy(() -> writes.validate(item, null, definitions)).isInstanceOf(BizException.class);
        writes.validate(item, new PmWorkItem(), definitions);
        item.setDescription("  ");
        assertThatThrownBy(() -> writes.validate(item, null, definitions)).isInstanceOf(BizException.class);
        item.setDescription("说明");
        writes.validate(item, null, definitions);
    }
}
