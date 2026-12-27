import { post } from '@/shared/api/request'

export type Choice = { value: string; label: string }
export type RuleCondition = { field: string; op: string; value: string }
export type RuleAction = { type: string; field: string; value: string }
export type RuleConfig = {
  name: string; description: string; types: string[]; trigger: string; triggerField: string
  from: string; to: string; logic: string; conditions: RuleCondition[]; actions: RuleAction[]
}
export type Rule = {
  id: string; name: string; status: string; config: RuleConfig; publishedConfig?: RuleConfig | null; version: number | string
  ownerId: string; ownerName: string; updateTime: string; revision: number | null
  hasDraftChanges: boolean; lastStatus?: string; lastTime?: string
}
export type Step = { stepNo: number; attempt: number; actionType: string; status: string; result: string; durationMs: number; createTime: string }
export type Run = {
  id: string; ruleId: string; itemId: string; itemKey?: string; eventId?: string; conditionStatus?: string; ruleName: string; revision: number
  triggerType: string; typeCode: string; publisherId: string; publisherName: string
  actorId: string | null; status: string; result: string | null; nextStep: number
  attempts: number; canRetry: boolean | number; durationMs: number; createTime: string; updateTime: string
  actionTypes?: string[]; steps?: Step[]
}
export type FieldMeta = { key: string; label: string; type: string; writable: boolean }
export type TypeMeta = { code: string; name: string; fields: FieldMeta[]; statuses: Choice[] }
export type Meta = { writable: boolean; currentUserId: string; types: TypeMeta[]; users: Choice[] }
export type Page<T> = { records: T[]; total: number | string; size: number; current: number; writable: boolean }
export type Filter = { projectId: string; pageNo?: number; pageSize?: number; keyword?: string; status?: string; trigger?: string; typeCode?: string; ruleId?: string; days?: number }
export type SaveRule = { projectId: string; id?: string; version?: number | string; config: RuleConfig; ownerId?: string }
type Change = { projectId: string; id: string; version?: number | string; enabled?: boolean }
type Scope = { projectId: string; id: string }
export const automationApi = {
  meta: (projectId: string) => post<Meta>('/pm/automation/meta', { projectId }),
  rules: (filter: Filter) => post<Page<Rule>>('/pm/automation/rules/page', filter),
  runs: (filter: Filter) => post<Page<Run>>('/pm/automation/runs/page', filter),
  draft: (data: SaveRule) => post<string>('/pm/automation/rules/save-draft', data),
  validate: (data: SaveRule) => post<void>('/pm/automation/rules/validate', data),
  publish: (data: SaveRule) => post<string>('/pm/automation/rules/publish', data),
  toggle: (data: Change) => post<void>('/pm/automation/rules/toggle', data),
  archive: (data: Change) => post<void>('/pm/automation/rules/archive', data),
  copy: (data: Change) => post<string>('/pm/automation/rules/copy', data),
  trial: (data: { projectId: string; itemId: string; config: RuleConfig }) =>
    post<{ matched: boolean; actions: RuleAction[]; message: string }>('/pm/automation/rules/dry-run', data),
  detail: (data: Scope) => post<Run>('/pm/automation/runs/detail', data),
  retry: (data: Scope) => post<void>('/pm/automation/runs/retry', data),
}
export const triggerLabels: Record<string, string> = { created: '工作项创建', field: '字段变化', status: '状态变化' }
export const actionLabels: Record<string, string> = { assign: '指派负责人', field: '设置字段', transition: '流转状态', notify: '发送通知' }
export const ruleStatuses: Record<string, string> = { enabled: '已启用', disabled: '已停用', draft: '草稿', archived: '已归档' }
export const runStatuses: Record<string, string> = { queued: '排队中', running: '运行中', success: '成功', skipped: '已跳过', failed: '失败', partial: '部分成功' }
export const choices = (labels: Record<string,string>): Choice[] => Object.entries(labels).map(([value,label]) => ({ value,label }))
