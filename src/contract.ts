import type { Entry, Hit } from './library'
import type { AIRequest } from './ai'

export type { Entry, Hit, AIRequest }
export type EntryPatch = Partial<Pick<Entry, 'title' | 'body' | 'group' | 'tags' | 'starred'>>
export interface Settings {
  lang: 'en' | 'zh'
  shortcut: string
  shortcutActive: boolean
  endpoint: string
  model: string
  hasKey: boolean
}
/** Omit key to keep it, send an empty string to remove it. */
export type SettingsPatch = Partial<Pick<Settings, 'lang' | 'shortcut' | 'endpoint' | 'model'> & { key: string }>

export interface Acorn {
  list(query?: string): Promise<Hit[]>
  get(id: string): Promise<Entry>
  create(text: string): Promise<Entry>
  update(id: string, patch: EntryPatch): Promise<Entry>
  remove(id: string): Promise<void>
  exportBackup(format: 'json' | 'md'): Promise<boolean>
  /** Resolves to the number added, or null when the dialog is dismissed. */
  importBackup(): Promise<number | null>
  copy(text: string): Promise<void>
  settings(): Promise<Settings>
  configure(patch: SettingsPatch): Promise<Settings>
  /** Omit key to reuse it at the exact saved URL. Pass '' to request without authentication. */
  listModels(endpoint: string, key?: string): Promise<string[]>
  ask(request: AIRequest): Promise<string>
  cancel(): Promise<void>
  showQuick(): Promise<void>
  hideQuick(): Promise<void>
  /** Only fires for changes originating in another window. */
  onRefresh(listener: () => void): () => void
  onShowQuick(listener: () => void): () => void
}

declare global {
  interface Window { acorn: Acorn }
}
