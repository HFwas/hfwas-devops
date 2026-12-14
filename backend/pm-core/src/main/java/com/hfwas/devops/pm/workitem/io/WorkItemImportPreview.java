package com.hfwas.devops.pm.workitem.io;

import lombok.Data;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Data
public class WorkItemImportPreview {
    /** 按数据行绑定工作项版本，提交 UPSERT 时原样回传。 */
    private Map<Integer, String> rowRevisions = new java.util.LinkedHashMap<>();
    private int totalRows;
    private int validRows;
    private List<String> detectedHeaders = new ArrayList<>();
    private List<Map<String, String>> sampleRows = new ArrayList<>();
    private List<String> warnings = new ArrayList<>();
}
