import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { endpointFor, type AIConfig } from './ai'
import type { Settings, SettingsPatch } from './contract'

type Values = AIConfig & Pick<Settings, 'lang' | 'shortcut'>
type Language = Settings['lang']
export interface Vault {
  seal(value: string): Promise<string>
  open(value: string): Promise<string>
}

const modifiers = ['Ctrl', 'Alt', 'Shift', 'Super']
export function normalizeShortcut(text: string, lang: Language): string {
  const invalid = new Error(lang === 'zh' ? '请使用组合键，例如 Ctrl+Alt+Space。' : 'Use a shortcut such as Ctrl+Alt+Space.')
  const parts = text.split('+').map(item => item.trim().toUpperCase())
  const key = parts.pop()!
  if (!/^(?:[A-Z0-9]|SPACE|F(?:[1-9]|1[0-9]|2[0-4]))$/.test(key) || !parts.length) throw invalid
  const normalized = parts.map(part => ({ CONTROL: 'CTRL', WIN: 'SUPER' }[part] ?? part))
  const selected = modifiers.filter(modifier => normalized.includes(modifier.toUpperCase()))
  if (selected.length !== parts.length) throw invalid
  return [...selected, key === 'SPACE' ? 'Space' : key].join('+')
}

function merge(previous: Values, patch: SettingsPatch): Values {
  function invalid(): never {
    throw new Error(previous.lang === 'zh' ? '请检查设置。' : 'Check your settings.')
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) invalid()
  const fields = ['lang', 'shortcut', 'endpoint', 'model', 'key']
  for (const [name, value] of Object.entries(patch)) {
    if (!fields.includes(name) || typeof value !== 'string' ||
        value.length > 16_384 || /[\u0000-\u001f\u007f]/.test(value)) invalid()
  }
  // The UI stays in the current language until the whole update succeeds.
  const lang = patch.lang ?? previous.lang
  if (lang !== 'en' && lang !== 'zh') invalid()
  const shortcut = normalizeShortcut(patch.shortcut ?? previous.shortcut, previous.lang)
  const endpoint = (patch.endpoint ?? previous.endpoint).trim()
  const model = (patch.model ?? previous.model).trim()
  const key = (patch.key ?? previous.key).trim()
  const target = endpoint ? endpointFor(endpoint, previous.lang) : ''
  if (previous.key && patch.key === undefined && target !== endpointFor(previous.endpoint, previous.lang)) {
    throw new Error(previous.lang === 'zh' ? '更换接口时请重新输入密钥或清除旧密钥。'
      : 'Re-enter or clear your API key when changing endpoints.')
  }
  if (key && !endpoint) invalid()
  return { lang, shortcut, endpoint, model, key }
}

/** Write beside the destination. A failed write leaves the previous file intact. */
export function writeAtomic(path: string, text: string) {
  const staging = path + '.' + randomUUID() + '.tmp'
  writeFileSync(staging, text, { flag: 'wx', mode: 0o600, flush: true })
  renameSync(staging, path)
}

export class Preferences {
  private values: Values
  private updating = false
  private unreadable = false

  constructor(private file: string, private vault: Vault, lang: Language) {
    this.values = { lang, shortcut: 'Ctrl+Alt+Space', endpoint: '', model: '', key: '' }
  }

  async load() {
    if (!existsSync(this.file)) return
    try {
      const { lang, shortcut, ai } = JSON.parse(readFileSync(this.file, 'utf8'))
      this.values = merge(this.values, { lang, shortcut })
      if (ai !== undefined) {
        const { endpoint, model, key } = JSON.parse(await this.vault.open(ai))
        this.values = merge(this.values, { endpoint, model, key })
      }
    } catch {
      // A keyring can be temporarily unavailable. Keep the library usable, but
      // never silently overwrite a credential that couldn't be recovered.
      this.unreadable = true
    }
  }

  publicSettings(shortcutActive: boolean): Settings {
    const { lang, shortcut, endpoint, model, key } = this.values
    return { lang, shortcut, shortcutActive, endpoint, model, hasKey: Boolean(key) }
  }

  get lang() { return this.values.lang }
  get shortcut() { return this.values.shortcut }
  get ai(): AIConfig {
    const { endpoint, model, key } = this.values
    return { endpoint, model, key }
  }

  async save(patch: SettingsPatch, bind: (key: string) => boolean, unbind: (key: string) => void) {
    if (this.updating) throw new Error(this.lang === 'zh' ? '正在保存，请稍后再试。' : 'Already saving settings. Try again.')
    if (this.unreadable && patch.key === undefined) {
      throw new Error(this.lang === 'zh' ? '无法读取保存的设置。请重启，或手动清除并重设密钥。'
        : 'Settings could not be read. Restart or explicitly clear and reset the key.')
    }
    const next = merge(this.values, patch)
    const { lang, shortcut, model, endpoint, key } = next
    this.updating = true
    try {
      let ai: string | undefined
      if (model || endpoint || key) {
        try {
          ai = await this.vault.seal(JSON.stringify({ endpoint, model, key }))
        } catch {
          throw new Error(this.lang === 'zh' ? '系统加密服务不可用，设置未保存。'
            : 'System encryption unavailable. Settings were not saved.')
        }
      }
      const changed = shortcut !== this.shortcut
      if (changed && !bind(shortcut)) {
        throw new Error(this.lang === 'zh' ? '快捷键已占用，请选择其他组合。'
          : 'That shortcut is unavailable. Choose another combination.')
      }
      try {
        writeAtomic(this.file, JSON.stringify({ lang, shortcut, ai }))
      } catch {
        if (changed) unbind(shortcut)
        throw new Error(this.lang === 'zh' ? '无法写入设置，请检查存储空间或权限。'
          : 'Cannot write settings. Check storage and permissions.')
      }
      if (changed) unbind(this.shortcut)
      this.values = next
      this.unreadable = false
    } finally {
      this.updating = false
    }
  }
}
