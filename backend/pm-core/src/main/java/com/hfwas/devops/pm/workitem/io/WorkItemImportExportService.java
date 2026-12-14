package com.hfwas.devops.pm.workitem.io;

import com.alibaba.excel.EasyExcel;
import com.alibaba.excel.context.AnalysisContext;
import com.alibaba.excel.event.AnalysisEventListener;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.project.entity.PmProject;
import com.hfwas.devops.pm.project.mapper.PmProjectMapper;
import com.hfwas.devops.pm.project.service.ProjectService;
import com.hfwas.devops.pm.query.engine.QueryEngine;
import com.hfwas.devops.pm.query.model.QuerySpec;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import com.hfwas.devops.pm.workitem.service.WorkItemKeyEnricher;
import com.hfwas.devops.pm.workitem.service.WorkItemService;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class WorkItemImportExportService {

    private static final int MAX_EXPORT_ROWS = 10_000;
    private static final int MAX_IMPORT_ROWS = 5_000;
    private static final String DATA_SHEET = "数据";
    private static final String META_SHEET = "字段映射";

    private final WorkItemIoFieldRegistry fieldRegistry;
    private final WorkItemIoValueCodec valueCodec;
    private final WorkItemService workItemService;
    private final PmWorkItemMapper workItemMapper;
    private final WorkItemKeyEnricher keyEnricher;
    private final QueryEngine queryEngine;
    private final PmProjectMapper projectMapper;
    private final ProjectService projectService;
    private final CurrentUserAccessor currentUserAccessor;

    public List<WorkItemIoColumn> listColumns(Long projectId, String typeCode) {
        validateScope(projectId, typeCode);
        return fieldRegistry.listColumns(projectId, typeCode);
    }

    @Transactional(readOnly = true, timeout = 60, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public byte[] exportExcel(Long projectId, String typeCode, List<String> ids, QuerySpec querySpec,
                              List<String> fieldKeys) {
        validateScope(projectId, typeCode);
        List<WorkItemIoColumn> allColumns = fieldRegistry.listColumns(projectId, typeCode);
        List<WorkItemIoColumn> columns = resolveExportColumns(allColumns, fieldKeys);
        List<Long> ordered = exportIds(projectId, typeCode, ids, querySpec);
        Map<String, FieldDefinition> defMap = fieldRegistry.fieldDefinitionMap(projectId, typeCode);
        return writeWorkbook(columns, (writer, sheet) -> {
            long bytes = 0;
            writer.write(List.of(), sheet);
            for (int start = 0; start < ordered.size(); start += 200) {
                List<Long> batch = ordered.subList(start, Math.min(start + 200, ordered.size()));
                var items = workItemMapper.selectList(Wrappers.<PmWorkItem>lambdaQuery()
                        .eq(PmWorkItem::getProjectId, projectId)
                        .eq(PmWorkItem::getTypeCode, typeCode)
                        .in(PmWorkItem::getId, batch));
                if (items.size() != batch.size()) {
                    throw new IllegalArgumentException("选择的工作项不存在或不在当前范围内");
                }
                keyEnricher.enrich(items);
                var index = items.stream().collect(Collectors.toMap(PmWorkItem::getId, item -> item));
                List<List<Object>> rows = new ArrayList<>();
                for (Long id : batch) {
                    List<Object> row = new ArrayList<>();
                    for (var column : columns) {
                        Object value = valueCodec.exportValue(index.get(id), column, defMap.get(column.getFieldKey()));
                        String text = Objects.toString(value, "");
                        bytes += text.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
                        if (text.length() > 32767 || bytes > 32L * 1024 * 1024) {
                            throw new IllegalArgumentException("导出内容过大，请缩小范围或减少字段");
                        }
                        row.add(value);
                    }
                    rows.add(row);
                }
                writer.write(rows, sheet);
            }
        });
    }

    public byte[] exportImportTemplate(Long projectId, String typeCode, List<String> fieldKeys) {
        validateScope(projectId, typeCode);
        List<WorkItemIoColumn> columns = resolveImportColumns(fieldRegistry.listColumns(projectId, typeCode), fieldKeys);
        List<List<Object>> sampleRow = List.of(columns.stream().map(c -> (Object) "").toList());
        return writeWorkbook(columns, (writer, sheet) -> writer.write(sampleRow, sheet));
    }

    public String importTemplateFilename(Long projectId, String typeCode) {
        PmProject project = projectMapper.selectById(projectId);
        String code = project != null && StringUtils.isNotBlank(project.getCode()) ? project.getCode() : "project";
        return code + "-" + typeCode + "-import-template.xlsx";
    }

    private byte[] writeWorkbook(List<WorkItemIoColumn> columns, java.util.function.BiConsumer<
            com.alibaba.excel.ExcelWriter, com.alibaba.excel.write.metadata.WriteSheet> writeData) {
        if (columns.isEmpty()) {
            throw new IllegalArgumentException("没有可用字段");
        }
        List<List<String>> head = columns.stream().map(c -> List.of(c.getFieldName())).toList();

        List<List<String>> metaHead = List.of(
                List.of("列序号"), List.of("字段编码"), List.of("字段名称"));
        List<List<Object>> metaRows = new ArrayList<>();
        for (int i = 0; i < columns.size(); i++) {
            WorkItemIoColumn col = columns.get(i);
            metaRows.add(List.of(String.valueOf(i), col.getFieldKey(), col.getFieldName()));
        }

        try (ByteArrayOutputStream out = new ByteArrayOutputStream();
             var writer = EasyExcel.write(out).build()) {
            var dataSheet = EasyExcel.writerSheet(0, DATA_SHEET).head(head).build();
            writeData.accept(writer, dataSheet);
            var metaSheet = EasyExcel.writerSheet(1, META_SHEET).head(metaHead).build();
            writer.write(metaRows, metaSheet);
            writer.finish();
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("生成 Excel 失败", e);
        }
    }

    public WorkItemImportPreview previewImport(Long projectId, String typeCode, byte[] fileBytes) {
        validateScope(projectId, typeCode);
        ParsedSheet parsed = parseSheet(fileBytes);
        WorkItemImportPreview preview = new WorkItemImportPreview();
        preview.setTotalRows(parsed.dataRows.size());
        preview.setDetectedHeaders(parsed.headers);
        ColumnMapping mapping = buildColumnMapping(projectId, typeCode, parsed);
        preview.getWarnings().addAll(mapping.warnings);

        String fingerprint = fingerprint(fileBytes);
        int valid = 0;
        for (int i = 0; i < parsed.dataRows.size(); i++) {
            Map<String, String> rowMap = toRowMap(parsed.dataRows.get(i), mapping);
            String itemKey = rowMap.get(WorkItemIoFieldRegistry.ITEM_KEY);
            if (StringUtils.isNotBlank(itemKey)) {
                PmWorkItem existing = findByItemKey(projectId, typeCode, itemKey);
                if (existing != null) {
                    preview.getRowRevisions().put(i + 2, revision(existing, i + 2, fingerprint));
                }
            }
            if (StringUtils.isNotBlank(rowMap.get("title")) || StringUtils.isNotBlank(rowMap.get("itemKey"))) {
                valid++;
            }
            if (preview.getSampleRows().size() < 5) {
                preview.getSampleRows().add(rowMap);
            }
        }
        preview.setValidRows(valid);
        return preview;
    }

    private static String fingerprint(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String revision(PmWorkItem item, int row, String fingerprint) {
        return fingerprint((item.getId() + "/" + item.getVersion() + "/" + row + "/" + fingerprint)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    // 每行经 WorkItemService 代理独立提交，避免单行失败导致整表 rollback-only。
    public WorkItemImportResult importExcel(Long projectId, String typeCode, byte[] fileBytes,
                                            WorkItemImportMode mode, List<String> fieldKeys, Map<Integer, String> revisions) {
        validateScope(projectId, typeCode);
        ParsedSheet parsed = parseSheet(fileBytes);
        if (parsed.dataRows.isEmpty()) {
            throw new IllegalArgumentException("Excel 中没有数据行");
        }
        ColumnMapping mapping = buildColumnMapping(projectId, typeCode, parsed);
        ColumnMapping buildKeyMapping = mapping;
        if (fieldKeys != null && !fieldKeys.isEmpty()) {
            mapping = mapping.filterFields(new LinkedHashSet<>(fieldKeys));
        }
        Map<String, FieldDefinition> defMap = fieldRegistry.fieldDefinitionMap(projectId, typeCode);
        Map<String, WorkItemIoColumn> columnMap = fieldRegistry.columnMap(projectId, typeCode);

        WorkItemImportResult result = new WorkItemImportResult();
        result.getWarnings().addAll(mapping.warnings);
        String fingerprint = fingerprint(fileBytes);
        int limit = parsed.dataRows.size();

        for (int i = 0; i < limit; i++) {
            Map<String, String> raw = toRowMap(parsed.dataRows.get(i), mapping);
            String key = toRowMap(parsed.dataRows.get(i), buildKeyMapping).get(WorkItemIoFieldRegistry.ITEM_KEY);
            if (StringUtils.isNotBlank(key)) raw.put(WorkItemIoFieldRegistry.ITEM_KEY, key);
            if (raw.values().stream().allMatch(StringUtils::isBlank)) {
                result.setSkipped(result.getSkipped() + 1);
                continue;
            }
            try {
                boolean updated = importOneRow(projectId, typeCode, mode, raw, columnMap, defMap,
                        i + 2, fingerprint, revisions);
                if (updated) {
                    result.setUpdated(result.getUpdated() + 1);
                } else {
                    result.setCreated(result.getCreated() + 1);
                }
            } catch (Exception e) {
                result.setFailed(result.getFailed() + 1);
                result.getErrors().add("第 " + (i + 2) + " 行: " + e.getMessage());
            }
        }
        return result;
    }

    public String exportFilename(Long projectId, String typeCode) {
        PmProject project = projectMapper.selectById(projectId);
        String code = project != null && StringUtils.isNotBlank(project.getCode()) ? project.getCode() : "project";
        return code + "-" + typeCode + "-export.xlsx";
    }

    private boolean importOneRow(Long projectId, String typeCode, WorkItemImportMode mode,
                                 Map<String, String> raw, Map<String, WorkItemIoColumn> columnMap,
                                 Map<String, FieldDefinition> defMap, int row, String fingerprint,
                                 Map<Integer, String> revisions) {
        String itemKey = raw.get(WorkItemIoFieldRegistry.ITEM_KEY);
        PmWorkItem item = null;
        if (mode == WorkItemImportMode.UPSERT && StringUtils.isNotBlank(itemKey)) {
            item = findByItemKey(projectId, typeCode, itemKey.trim());
            if (item == null || revisions == null || !revision(item, row, fingerprint).equals(revisions.get(row))) {
                throw new IllegalArgumentException("事项不存在、文件或版本已变化，请重新预览");
            }
            item.setCustomFields(null);
        }
        boolean isUpdate = item != null;
        if (item == null) {
            item = new PmWorkItem();
            item.setProjectId(projectId);
            item.setTypeCode(typeCode);
        }
        for (Map.Entry<String, String> entry : raw.entrySet()) {
            String fieldKey = entry.getKey();
            if (WorkItemIoFieldRegistry.ITEM_KEY.equals(fieldKey)) {
                continue;
            }
            WorkItemIoColumn column = columnMap.get(fieldKey);
            if (column == null || !column.isImportable()) {
                continue;
            }
            FieldDefinition def = defMap.get(fieldKey);
            Object value = valueCodec.importValue(entry.getValue(), column, def, projectId, typeCode);
            valueCodec.applyValue(item, column, def, value);
        }
        if (StringUtils.isBlank(item.getTitle())) {
            throw new IllegalArgumentException("标题不能为空");
        }
        workItemService.save(item);
        return isUpdate;
    }

    private PmWorkItem findByItemKey(Long projectId, String typeCode, String itemKey) {
        Integer itemNo = parseItemNo(itemKey);
        if (itemNo == null) {
            return null;
        }
        PmWorkItem item = workItemMapper.selectOne(Wrappers.<PmWorkItem>lambdaQuery()
                .eq(PmWorkItem::getProjectId, projectId)
                .eq(PmWorkItem::getTypeCode, typeCode)
                .eq(PmWorkItem::getItemNo, itemNo)
                .last("LIMIT 1"));
        if (item != null) {
            keyEnricher.enrich(item);
            if (!itemKey.equalsIgnoreCase(item.getItemKey())) return null;
        }
        return item;
    }

    private Integer parseItemNo(String itemKey) {
        if (StringUtils.isBlank(itemKey)) {
            return null;
        }
        int idx = itemKey.lastIndexOf('-');
        if (idx < 0 || idx >= itemKey.length() - 1) {
            return null;
        }
        try {
            return Integer.parseInt(itemKey.substring(idx + 1).trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private List<Long> exportIds(Long projectId, String typeCode, List<String> ids, QuerySpec querySpec) {
        List<Long> ordered;
        if (ids != null) {
            if (ids.isEmpty() || ids.stream().anyMatch(StringUtils::isBlank)) {
                throw new IllegalArgumentException("请选择有效的工作项");
            }
            ordered = ids.stream().map(String::trim).map(Long::valueOf).distinct().toList();
        } else {
            QuerySpec spec = querySpec != null ? querySpec : new QuerySpec();
            spec.setProjectId(projectId);
            spec.setTypeCode(typeCode);
            ordered = queryEngine.exportIds(spec, currentUserAccessor.currentTenantId(), MAX_EXPORT_ROWS + 1);
        }
        if (ordered.size() > MAX_EXPORT_ROWS) {
            throw new IllegalArgumentException("导出数据超过 " + MAX_EXPORT_ROWS + " 条，请缩小筛选范围");
        }
        return ordered;
    }

    private List<WorkItemIoColumn> resolveExportColumns(List<WorkItemIoColumn> all, List<String> fieldKeys) {
        if (fieldKeys == null || fieldKeys.isEmpty()) {
            return all.stream().filter(WorkItemIoColumn::isDefaultSelected).toList();
        }
        Map<String, WorkItemIoColumn> map = all.stream()
                .collect(Collectors.toMap(WorkItemIoColumn::getFieldKey, c -> c, (a, b) -> a, LinkedHashMap::new));
        List<WorkItemIoColumn> selected = new ArrayList<>();
        for (String key : fieldKeys) {
            WorkItemIoColumn col = map.get(key);
            if (col == null || !col.isExportable()) {
                throw new IllegalArgumentException("不可用的字段 " + key);
            }
            selected.add(col);
        }
        if (selected.isEmpty()) {
            throw new IllegalArgumentException("请至少选择一个导出字段");
        }
        return selected;
    }

    private List<WorkItemIoColumn> resolveImportColumns(List<WorkItemIoColumn> all, List<String> fieldKeys) {
        List<WorkItemIoColumn> importable = all.stream().filter(WorkItemIoColumn::isImportable).toList();
        if (fieldKeys == null || fieldKeys.isEmpty()) {
            return importable.stream().filter(c -> !WorkItemIoFieldRegistry.ITEM_KEY.equals(c.getFieldKey())).toList();
        }
        Map<String, WorkItemIoColumn> map = all.stream()
                .collect(Collectors.toMap(WorkItemIoColumn::getFieldKey, c -> c, (a, b) -> a, LinkedHashMap::new));
        List<WorkItemIoColumn> selected = new ArrayList<>();
        for (String key : fieldKeys) {
            WorkItemIoColumn col = map.get(key);
            if (col == null || !col.isImportable()) {
                throw new IllegalArgumentException("不可用的字段 " + key);
            }
            selected.add(col);
        }
        if (selected.isEmpty()) {
            throw new IllegalArgumentException("请至少选择一个导入字段");
        }
        return selected;
    }

    private ColumnMapping buildColumnMapping(Long projectId, String typeCode, ParsedSheet parsed) {
        Map<String, WorkItemIoColumn> columnsByKey = fieldRegistry.columnMap(projectId, typeCode);
        Map<String, WorkItemIoColumn> columnsByName = columnsByKey.values().stream()
                .collect(Collectors.toMap(WorkItemIoColumn::getFieldName, c -> c, (a, b) -> a));

        List<String> warnings = new ArrayList<>();
        List<String> fieldKeys = new ArrayList<>();

        if (!parsed.metaFieldKeys.isEmpty()) {
            for (String key : parsed.metaFieldKeys) {
                if (columnsByKey.containsKey(key) && columnsByKey.get(key).isImportable()) {
                    fieldKeys.add(key);
                } else {
                    fieldKeys.add(null);
                    warnings.add("忽略未知或禁用字段编码: " + key);
                }
            }
        } else {
            for (String header : parsed.headers) {
                if (StringUtils.isBlank(header)) {
                    fieldKeys.add(null);
                    continue;
                }
                WorkItemIoColumn byName = columnsByName.get(header.trim());
                WorkItemIoColumn byKey = columnsByKey.get(header.trim());
                WorkItemIoColumn col = byName != null ? byName : byKey;
                if (col != null && col.isImportable()) {
                    fieldKeys.add(col.getFieldKey());
                } else {
                    warnings.add("无法识别列: " + header);
                    fieldKeys.add(null);
                }
            }
        }
        return new ColumnMapping(fieldKeys, warnings);
    }

    private Map<String, String> toRowMap(List<String> row, ColumnMapping mapping) {
        Map<String, String> map = new LinkedHashMap<>();
        for (int i = 0; i < mapping.fieldKeys.size(); i++) {
            String key = mapping.fieldKeys.get(i);
            if (key == null) {
                continue;
            }
            String val = i < row.size() && row.get(i) != null ? row.get(i).trim() : "";
            map.put(key, val);
        }
        return map;
    }

    private ParsedSheet parseSheet(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new IllegalArgumentException("请上传 Excel 文件");
        }
        ParsedSheet parsed = new ParsedSheet();
        readDataSheet(bytes, parsed);
        readMetaSheet(bytes, parsed);
        return parsed;
    }

    private void readDataSheet(byte[] bytes, ParsedSheet parsed) {
        EasyExcel.read(new java.io.ByteArrayInputStream(bytes), new AnalysisEventListener<Map<Integer, String>>() {
            @Override
            public void invokeHeadMap(Map<Integer, String> headMap, AnalysisContext context) {
                parsed.headers = java.util.stream.IntStream.rangeClosed(0, headMap.keySet().stream()
                                .mapToInt(Integer::intValue).max().orElse(-1))
                        .mapToObj(index -> StringUtils.trimToEmpty(headMap.get(index)))
                        .toList();
            }

            @Override
            public void invoke(Map<Integer, String> data, AnalysisContext context) {
                List<String> row = java.util.stream.IntStream.rangeClosed(0, data.keySet().stream()
                                .mapToInt(Integer::intValue).max().orElse(-1))
                        .mapToObj(index -> StringUtils.trimToEmpty(data.get(index)))
                        .toList();
                if (row.stream().anyMatch(StringUtils::isNotBlank)) {
                    if (parsed.dataRows.size() >= MAX_IMPORT_ROWS) {
                        throw new IllegalArgumentException("最多导入 " + MAX_IMPORT_ROWS + " 行");
                    }
                    parsed.dataRows.add(row);
                }
            }

            @Override
            public void doAfterAllAnalysed(AnalysisContext context) {
            }
        }).sheet(0).headRowNumber(1).doRead();
    }

    private void readMetaSheet(byte[] bytes, ParsedSheet parsed) {
        try {
            EasyExcel.read(new java.io.ByteArrayInputStream(bytes), new AnalysisEventListener<Map<Integer, String>>() {
                @Override
                public void invoke(Map<Integer, String> data, AnalysisContext context) {
                    String fieldKey = data.get(1);
                    if (StringUtils.isNotBlank(fieldKey)) {
                        parsed.metaFieldKeys.add(fieldKey.trim());
                    }
                }

                @Override
                public void doAfterAllAnalysed(AnalysisContext context) {
                }
            }).sheet(META_SHEET).headRowNumber(1).doRead();
        } catch (Exception ignored) {
            // meta sheet optional for files edited externally
        }
    }

    private void validateScope(Long projectId, String typeCode) {
        if (projectId == null || StringUtils.isBlank(typeCode)) {
            throw new IllegalArgumentException("projectId 与 typeCode 不能为空");
        }
        projectService.assertProjectAccess(projectId);
    }

    private static class ParsedSheet {
        List<String> headers = new ArrayList<>();
        List<String> metaFieldKeys = new ArrayList<>();
        List<List<String>> dataRows = new ArrayList<>();
    }

    private record ColumnMapping(List<String> fieldKeys, List<String> warnings) {
        ColumnMapping filterFields(Set<String> allowed) {
            List<String> filtered = fieldKeys.stream()
                    .map(k -> k != null && allowed.contains(k) ? k : null)
                    .toList();
            return new ColumnMapping(filtered, warnings);
        }
    }
}
