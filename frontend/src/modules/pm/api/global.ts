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
