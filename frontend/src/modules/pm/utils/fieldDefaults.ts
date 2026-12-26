import type { FieldDefault, FieldDefinition, ResolvedFieldOption } from '../types'

export type Values = Record<string, FieldDefault>
export type Choices = Record<string, ResolvedFieldOption[] | undefined>
export function filled(value?: FieldDefault | null) {
  return Array.isArray(value) ? value.length > 0 : Boolean(value?.trim())
}

export function prefill(fields: FieldDefinition[], choices: Choices, edits: Values): Values {
  const values: Values = {}
  for (const field of fields) {
    const { fieldKey: key, defaultValue: value } = field
    if (value == null || ['status', 'update_time', 'type_code'].includes(key)) continue
    const options = choices[key]
    if (options && ![value].flat().every((v) => options.some((o) => o.value === v))) continue
    values[key] = value
  }
  return { ...values, ...edits }
}

const descriptions: Record<string, string> = {
  title: '简要概括工作项内容',
  status: '当前所处的工作流阶段',
  assignee_id: '负责推进此事项的成员',
  priority: '处理事项的优先顺序',
  module_id: '事项所属的功能模块',
  end_time: '计划完成的最晚时间',
  description: '详细说明背景、目标和验收标准',
  reporter_id: '提出或报告该事项的成员',
  parent_id: '当前工作项的上级事项',
  sprint_id: '工作项所属的迭代',
  type_code: '当前工作项的分类',
  update_time: '系统记录的最后修改时间',
}
export function fieldDescription(field: FieldDefinition) {
  const text = field.config?.description
  return (typeof text === 'string' && text.trim()) || (field.systemFlag && descriptions[field.fieldKey]) || '—'
}
