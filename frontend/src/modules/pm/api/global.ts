import { post } from '@/shared/api/request'

export type Dictionary = 'fields' | 'statuses'

export interface DefinitionInput {
  id?: string
  name: string
  type: string
  description: string
  options: string[]
}

export interface Definition extends DefinitionInput {
  id: string
  refs: number
  system: boolean
  author: string | null
  date: string | null
}

export const globalApi = {
  list: (kind: Dictionary) => post<Definition[]>(`/pm/global/${kind}/list`, {}),
  save: (kind: Dictionary, input: DefinitionInput) => post<string>(`/pm/global/${kind}/save`, input),
  remove: (kind: Dictionary, id: string) => post<void>(`/pm/global/${kind}/delete`, { id }),
}

export interface BindingScope {
  projectId: string
  typeCode: string
}
export interface BindingCandidate extends DefinitionInput {
  id: string
  unavailable: string | null
}
export const projectBindings = {
  list: (kind: Dictionary, scope: BindingScope) =>
    post<BindingCandidate[]>(`/pm/project-bindings/${kind}/list`, scope),
  change: (kind: Dictionary, action: 'bind' | 'unbind', input: BindingScope & {
    definitionId: string
    fromStatus?: string
    toStatus?: string
  }) => post<void>(`/pm/project-bindings/${kind}/${action}`, input),
}
