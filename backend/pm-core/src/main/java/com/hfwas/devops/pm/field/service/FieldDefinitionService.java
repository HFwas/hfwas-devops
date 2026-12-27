package com.hfwas.devops.pm.field.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.hfwas.devops.common.error.BizException;
import com.hfwas.devops.common.error.ResultCode;
import com.hfwas.devops.pm.common.IdUtils;
import com.hfwas.devops.pm.field.SystemFieldRegistry;
import com.hfwas.devops.pm.field.mapper.FieldDefinitionMapper;
import com.hfwas.devops.pm.field.mapper.FieldOptionMapper;
import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.field.model.FieldOption;
import com.hfwas.devops.pm.field.model.FieldOptionSource;
import com.hfwas.devops.pm.field.model.FieldRemoteOptionsConfig;
import com.hfwas.devops.pm.field.model.RemoteOptionFetchResult;
import com.hfwas.devops.pm.field.model.ResolvedFieldOption;
import com.hfwas.devops.pm.field.model.TypeFieldLayoutConfig;
import com.hfwas.devops.pm.project.service.ProjectService;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import com.hfwas.devops.pm.workitem.mapper.PmWorkItemMapper;
import org.springframework.transaction.annotation.Isolation;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class FieldDefinitionService {
    private final FieldDefinitionMapper fieldDefinitionMapper;
    private final FieldOptionMapper fieldOptionMapper;
    private final FieldLayoutService fieldLayoutService;
    private final FieldOptionRemoteService fieldOptionRemoteService;
    private final FieldOptionConfigHelper fieldOptionConfigHelper;
    private final ProjectService projectService;
    private final CurrentUserAccessor currentUserAccessor;

    private final PmWorkItemMapper workItemMapper;

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void toggle(Long projectId, String typeCode, String key, String property, Boolean enabled) {
        if (projectId == null || StringUtils.isBlank(typeCode)) throw new BizException(ResultCode.PROJECT_TYPE_CODE_REQUIRED);
        projectService.assertProjectAccess(projectId);
        boolean list = "showInList".equals(property);
        boolean search = "searchable".equals(property);
        if (enabled == null || StringUtils.isBlank(key)
                || (!list && !search && Set.of("title", "type_code", "update_time").contains(key))) {
            throw new IllegalArgumentException("字段不可配置或缺少开关值");
        }
        workItemMapper.lockProject(projectId);
        var fields = listRawByProjectAndType(projectId, typeCode);
        var layout = fieldLayoutService.resolveLayout(projectId, typeCode, fields);
        fieldLayoutService.applyLayout(fields, layout);
        var field = fields.stream().filter(f -> key.equals(f.getFieldKey())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("当前类型不存在该字段"));
        boolean required = Integer.valueOf(1).equals(field.getRequiredFlag());
        var visible = layout.getCreateFields();
        if (list || search) {
            var keys = list ? layout.getListFields() : layout.getSearchFields();
            if (enabled && !keys.contains(key)) keys.add(key);
            if (!enabled) keys.removeIf(key::equals);
        } else if ("required".equals(property)) {
            layout.getRequiredOverrides().put(key, enabled);
            if ((enabled || required) && !visible.contains(key)) visible.add(key);
        } else if ("showInCreate".equals(property)) {
            if (!enabled && required) throw new IllegalArgumentException("必填字段不能隐藏");
            if (enabled && !visible.contains(key)) visible.add(key);
            if (!enabled) visible.removeIf(key::equals);
        } else {
            throw new IllegalArgumentException("未知字段开关");
        }
        fieldLayoutService.saveLayout(projectId, typeCode, layout);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void saveDefault(Long projectId, String typeCode, String key, Object value) {
        if (projectId == null || StringUtils.isBlank(typeCode)) throw new BizException(ResultCode.PROJECT_TYPE_CODE_REQUIRED);
        projectService.assertProjectAccess(projectId);
        if (StringUtils.isBlank(key) || Set.of("status", "type_code", "update_time").contains(key)) {
            throw new IllegalArgumentException("字段不支持默认值");
        }
        workItemMapper.lockProject(projectId);
        var fields = listRawByProjectAndType(projectId, typeCode);
        var field = fields.stream().filter(f -> key.equals(f.getFieldKey())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("当前类型不存在该字段"));
        var layout = fieldLayoutService.resolveLayout(projectId, typeCode, fields);
        if (value == null) layout.getDefaultValues().remove(key);
        else layout.getDefaultValues().put(key, validateDefault(field, value));
        fieldLayoutService.saveLayout(projectId, typeCode, layout);
    }

    private Object validateDefault(FieldDefinition field, Object raw) {
        String type = field.getFieldType();
        if ("MULTI_SELECT".equals(type)) {
            if (!(raw instanceof List<?> values) || values.isEmpty()) throw new IllegalArgumentException("请选择默认选项");
            var allowed = resolveOptions(field).stream().map(ResolvedFieldOption::getValue).toList();
            if (!allowed.containsAll(values)) throw new IllegalArgumentException("无效默认选项");
            return values.stream().distinct().toList();
        }
        if (!(raw instanceof String text) || text.isBlank() || text.length() > 255) {
            throw new IllegalArgumentException("默认值长度须为 1 至 255");
        }
        String value = text.trim();
        try {
            boolean valid = switch (type) {
                case "SELECT", "STATUS" -> resolveOptions(field).stream().anyMatch(o -> value.equals(o.getValue()));
                case "PRIORITY" -> Set.of("low", "medium", "high", "critical").contains(value);
                case "BOOLEAN" -> Set.of("true", "false").contains(value);
                case "USER", "MODULE" -> Long.parseLong(value) > 0;
                case "NUMBER" -> field.getConfig() != null && "INTEGER".equals(field.getConfig().get("globalType"))
                        ? new java.math.BigDecimal(value).stripTrailingZeros().scale() <= 0
                        : Set.of("parent_id", "sprint_id").contains(field.getFieldKey())
                        ? Long.parseLong(value) > 0 : Double.isFinite(new java.math.BigDecimal(value).doubleValue());
                case "DATE" -> java.time.LocalDate.parse(value) != null;
                case "DATETIME" -> java.time.LocalDateTime.parse(value) != null;
                default -> true;
            };
            if (valid) return value;
        } catch (NumberFormatException | java.time.format.DateTimeParseException invalid) {
            throw new IllegalArgumentException("默认值格式错误");
        }
        throw new IllegalArgumentException("无效默认值");
    }

    public List<FieldDefinition> listByProjectAndType(Long projectId, String typeCode) {
        if (projectId == null) {
            // Tenant-wide work-item page: custom fields are project-scoped, so only system fields apply.
            return listRawByProjectAndType(null, typeCode);
        }
        projectService.assertProjectAccess(projectId);
        List<FieldDefinition> merged = listRawByProjectAndType(projectId, typeCode);
        TypeFieldLayoutConfig layout = fieldLayoutService.resolveLayout(projectId, typeCode, merged);
        fieldLayoutService.applyLayout(merged, layout);
        return merged;
    }

    public List<FieldDefinition> listRawByProjectAndType(Long projectId, String typeCode) {
        List<FieldDefinition> systemFields = SystemFieldRegistry.definitions();
        if (projectId == null) return systemFields;
        List<FieldDefinition> custom = fieldDefinitionMapper.selectList(
                Wrappers.<FieldDefinition>lambdaQuery()
                        .eq(FieldDefinition::getProjectId, projectId)
                        .eq(FieldDefinition::getDelFlag, 0)
                        .orderByAsc(FieldDefinition::getSortOrder)
        );
        List<FieldDefinition> merged = new ArrayList<>(systemFields);
        for (FieldDefinition def : custom) {
            if (appliesToType(def, typeCode)) {
                merged.add(def);
            }
        }
        merged.sort(Comparator.comparingInt(d -> d.getSortOrder() == null ? 0 : d.getSortOrder()));
        return merged;
    }

    private boolean appliesToType(FieldDefinition def, String typeCode) {
        if (typeCode == null) {
            return true;
        }
        if (def.getApplicableTypes() == null || def.getApplicableTypes().isEmpty()) {
            return def.getProjectId() == null;
        }
        return def.getApplicableTypes().contains(typeCode);
    }

    @Transactional
    public Long save(FieldDefinition definition, List<FieldOption> options) {
        rejectGlobalKey(definition.getFieldKey());
        if (definition.getId() == null) {
            if (definition.getProjectId() == null) {
                throw new BizException(ResultCode.PROJECT_ACCESS_DENIED, "禁止新建全局字段");
            }
            projectService.assertProjectAccess(definition.getProjectId());
        } else {
            FieldDefinition old = fieldDefinitionMapper.selectById(definition.getId());
            if (old == null) {
                throw new BizException(ResultCode.FIELD_NOT_FOUND);
            }
            if (old.getProjectId() == null) {
                if (!currentUserAccessor.isAdmin()) {
                    throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
                }
            } else {
                projectService.assertProjectAccess(old.getProjectId());
                if (definition.getProjectId() != null
                        && !definition.getProjectId().equals(old.getProjectId())) {
                    throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
                }
            }
            if (!java.util.Objects.equals(old.getFieldKey(), definition.getFieldKey())) {
                throw new IllegalArgumentException("字段编码不可修改");
            }
            definition.setSystemFlag(old.getSystemFlag());
            definition.setProjectId(old.getProjectId());
        }
        if (StringUtils.isBlank(definition.getFieldKey()) || StringUtils.isBlank(definition.getFieldName())) {
            throw new IllegalArgumentException("字段编码和名称不能为空");
        }
        try {
            com.hfwas.devops.pm.query.engine.JsonSqlDialect.validateFieldKey(definition.getFieldKey());
        } catch (IllegalArgumentException e) {
            throw new BizException(ResultCode.BAD_REQUEST, e.getMessage());
        }
        if (definition.getProjectId() != null
                && (definition.getApplicableTypes() == null || definition.getApplicableTypes().isEmpty())) {
            throw new IllegalArgumentException("项目字段必须指定适用的事项类型");
        }
        if (definition.getId() == null) {
            definition.setSystemFlag(0);
            String key = definition.getFieldKey();
            if (SystemFieldRegistry.reserved(key)
                    || fieldDefinitionMapper.exists(Wrappers.<FieldDefinition>lambdaQuery()
                            .eq(FieldDefinition::getFieldKey, key)
                            .and(q -> q.isNull(FieldDefinition::getProjectId)
                                    .or().eq(FieldDefinition::getProjectId, definition.getProjectId())))) {
                throw new IllegalArgumentException("字段编码已存在或为系统保留字段");
            }
        }
        fieldOptionConfigHelper.validateSelectOptions(definition, options);
        if (FieldOptionConfigHelper.isSelectType(definition.getFieldType())
                && FieldOptionSource.REMOTE.equals(fieldOptionConfigHelper.optionSource(definition))) {
            options = null;
        }
        if (definition.getId() == null) {
            fieldDefinitionMapper.insert(definition);
            if (definition.getShowInCreate() != null || definition.getShowInList() != null
                    || definition.getSearchable() != null) {
                for (String type : definition.getApplicableTypes()) {
                    Long projectId = definition.getProjectId();
                    fieldLayoutService.applyNewField(projectId, type, definition, listRawByProjectAndType(projectId, type));
                }
            }
        } else {
            fieldDefinitionMapper.updateById(definition);
            fieldOptionMapper.delete(Wrappers.<FieldOption>lambdaQuery().eq(FieldOption::getFieldId, definition.getId()));
        }
        fieldOptionRemoteService.invalidateCache(definition.getId());
        if (options != null) {
            for (FieldOption option : options) {
                option.setFieldId(definition.getId());
                fieldOptionMapper.insert(option);
            }
        }
        return definition.getId();
    }

    public List<FieldOption> listOptions(Long fieldId) {
        getById(fieldId);
        return fieldOptionMapper.selectList(Wrappers.<FieldOption>lambdaQuery()
                .eq(FieldOption::getFieldId, fieldId)
                .orderByAsc(FieldOption::getSortOrder));
    }

    public List<ResolvedFieldOption> resolveOptions(Long fieldId) {
        return resolveOptions(getById(fieldId));
    }

    public List<ResolvedFieldOption> resolveOptions(FieldDefinition def) {
        if (!FieldOptionConfigHelper.isSelectType(def.getFieldType())) {
            return List.of();
        }
        if (FieldOptionSource.REMOTE.equals(fieldOptionConfigHelper.optionSource(def))) {
            FieldRemoteOptionsConfig remote = fieldOptionConfigHelper.remoteConfig(def);
            RemoteOptionFetchResult result = fieldOptionRemoteService.fetch(remote, def.getId());
            if (!result.isSuccess()) {
                throw new IllegalStateException(StringUtils.defaultIfBlank(result.getMessage(), "远程选项加载失败"));
            }
            return result.getOptions() != null ? result.getOptions() : List.of();
        }
        List<FieldOption> dbOptions = listOptions(def.getId());
        if (!dbOptions.isEmpty()) {
            return dbOptions.stream()
                    .filter(o -> StringUtils.isNotBlank(o.getOptionKey()) && StringUtils.isNotBlank(o.getOptionLabel()))
                    .map(o -> new ResolvedFieldOption(o.getOptionKey(), o.getOptionLabel()))
                    .toList();
        }
        List<Map<String, String>> cfgOptions = fieldOptionConfigHelper.staticOptionsFromConfig(def);
        List<ResolvedFieldOption> resolved = new ArrayList<>();
        for (Map<String, String> item : cfgOptions) {
            String value = item.get("value");
            String label = item.get("label");
            if (StringUtils.isNotBlank(value) && StringUtils.isNotBlank(label)) {
                resolved.add(new ResolvedFieldOption(value, label));
            }
        }
        return resolved;
    }

    public RemoteOptionFetchResult previewRemoteOptions(FieldRemoteOptionsConfig config) {
        return fieldOptionRemoteService.fetch(config, null);
    }

    public List<FieldDefinition> listCatalogByProject(Long projectId) {
        projectService.assertProjectAccess(projectId);
        List<FieldDefinition> system = SystemFieldRegistry.definitions();
        List<FieldDefinition> custom = fieldDefinitionMapper.selectList(
                Wrappers.<FieldDefinition>lambdaQuery()
                        .isNotNull(FieldDefinition::getProjectId)
                        .eq(FieldDefinition::getDelFlag, 0)
                        .orderByAsc(FieldDefinition::getSortOrder)
        );
        List<FieldDefinition> catalog = new ArrayList<>(system);
        for (FieldDefinition def : custom) {
            if (!IdUtils.sameId(def.getProjectId(), projectId)) {
                continue;
            }
            if (StringUtils.isNotBlank(def.getFieldKey()) && StringUtils.isNotBlank(def.getFieldName())) {
                catalog.add(def);
            }
        }
        return catalog;
    }

    public FieldDefinition getById(Long id) {
        FieldDefinition def = fieldDefinitionMapper.selectById(id);
        if (def == null) {
            throw new BizException(ResultCode.FIELD_NOT_FOUND);
        }
        if (def.getProjectId() != null) {
            projectService.assertProjectAccess(def.getProjectId());
        }
        return def;
    }

    @Transactional
    public void deleteField(Long id) {
        FieldDefinition def = fieldDefinitionMapper.selectById(id);
        if (def == null) {
            throw new BizException(ResultCode.FIELD_NOT_FOUND);
        }
        rejectGlobalKey(def.getFieldKey());
        if (def.getProjectId() == null) {
            if (!currentUserAccessor.isAdmin()) {
                throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
            }
        } else {
            projectService.assertProjectAccess(def.getProjectId());
        }
        if (def.getSystemFlag() != null && def.getSystemFlag() == 1) {
            throw new IllegalArgumentException("系统字段不可删除");
        }
        fieldOptionMapper.delete(Wrappers.<FieldOption>lambdaQuery().eq(FieldOption::getFieldId, id));
        fieldOptionRemoteService.invalidateCache(id);
        fieldDefinitionMapper.deleteById(id);
    }

    @Transactional
    public void removeFromType(Long projectId, Long fieldId, String typeCode) {
        if (projectId == null || StringUtils.isBlank(typeCode)) throw new BizException(ResultCode.PROJECT_TYPE_CODE_REQUIRED);
        if (fieldId == null) throw new IllegalArgumentException("fieldId 不能为空");
        projectService.assertProjectAccess(projectId);
        FieldDefinition def = fieldDefinitionMapper.selectById(fieldId);
        if (def == null) {
            throw new BizException(ResultCode.FIELD_NOT_FOUND);
        }
        rejectGlobalKey(def.getFieldKey());
        if (def.getProjectId() == null) {
            // 全局字段只读兼容，不允许任何角色修改绑定。
            throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        }
        if (!def.getProjectId().equals(projectId)) {
            throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        }
        if (def.getSystemFlag() != null && def.getSystemFlag() == 1) {
            throw new IllegalArgumentException("系统字段不可修改绑定");
        }
        List<FieldDefinition> currentFields = listRawByProjectAndType(projectId, typeCode);
        boolean bound = currentFields.stream().anyMatch(f ->
                Objects.equals(f.getId(), fieldId)
                        || (def.getFieldKey() != null && def.getFieldKey().equals(f.getFieldKey())));
        if (!bound) {
            throw new IllegalArgumentException("该字段未绑定到当前事项类型");
        }
        // A project field with no bindings remains available for reuse, including its options.
        List<String> updated = new ArrayList<>(def.getApplicableTypes());
        updated.removeIf(typeCode::equals);
        def.setApplicableTypes(updated);
        fieldDefinitionMapper.updateById(def);
        fieldLayoutService.removeFieldKey(projectId, typeCode, def.getFieldKey(), currentFields);
    }

    @Transactional
    public void addToType(Long projectId, Long fieldId, String typeCode) {
        if (projectId == null || StringUtils.isBlank(typeCode)) throw new BizException(ResultCode.PROJECT_TYPE_CODE_REQUIRED);
        if (fieldId == null) throw new IllegalArgumentException("fieldId 不能为空");
        projectService.assertProjectAccess(projectId);
        FieldDefinition def = fieldDefinitionMapper.selectById(fieldId);
        if (def == null) {
            throw new BizException(ResultCode.FIELD_NOT_FOUND);
        }
        rejectGlobalKey(def.getFieldKey());
        if (def.getSystemFlag() != null && def.getSystemFlag() == 1) {
            throw new IllegalArgumentException("系统字段不可修改绑定");
        }
        if (def.getProjectId() == null) {
            // 全局字段只读兼容，不允许任何角色修改绑定。
            throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        }
        if (!def.getProjectId().equals(projectId)) {
            throw new BizException(ResultCode.PROJECT_ACCESS_DENIED);
        }
        List<String> types = def.getApplicableTypes();
        if (types == null) {
            types = new ArrayList<>();
        } else {
            types = new ArrayList<>(types);
        }
        if (!types.contains(typeCode)) {
            types.add(typeCode);
            def.setApplicableTypes(types);
            fieldDefinitionMapper.updateById(def);
        }
        List<FieldDefinition> fields = listRawByProjectAndType(projectId, typeCode);
        if (fields.stream().noneMatch(f -> def.getFieldKey().equals(f.getFieldKey()))) {
            fields = new ArrayList<>(fields);
            fields.add(def);
        }
        fieldLayoutService.ensureFieldKey(projectId, typeCode, def.getFieldKey(), fields);
    }

    private static boolean isGlobalKey(String key) {
        return key != null && key.matches("(?i)global_[0-9]+");
    }

    private static void rejectGlobalKey(String key) {
        if (isGlobalKey(key)) throw new BizException(ResultCode.BAD_REQUEST, "请通过全局字段绑定入口维护");
    }

    public List<FieldDefinition> listAvailableForType(Long projectId, String typeCode) {
        projectService.assertProjectAccess(projectId);
        List<FieldDefinition> catalog = listCatalogByProject(projectId);
        List<FieldDefinition> current = listRawByProjectAndType(projectId, typeCode);
        Set<String> currentKeys = current.stream()
                .map(FieldDefinition::getFieldKey)
                .filter(StringUtils::isNotBlank)
                .collect(java.util.stream.Collectors.toSet());
        List<FieldDefinition> available = new ArrayList<>();
        for (FieldDefinition def : catalog) {
            if (def.getSystemFlag() != null && def.getSystemFlag() == 1) {
                continue;
            }
            if (def.getId() == null) {
                continue;
            }
            if (isGlobalKey(def.getFieldKey()) || currentKeys.contains(def.getFieldKey())) {
                continue;
            }
            available.add(def);
        }
        return available;
    }
}
