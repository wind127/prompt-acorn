import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Check, ArrowUpRight, Leaf } from 'lucide-react'
import type { Settings } from '../contract'
import squirrel from '../../assets/icon.png'

export const api = window.acorn
export const Language = createContext<'en' | 'zh'>('en')
export function useT() {
  const lang = useContext(Language)
  return (en: string, zh: string) => (lang === 'zh' ? zh : en)
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e)
export function keys(s: string) {
  return (
    <span className="keys">
      {s
        .replace(/CommandOrControl|CmdOrCtrl|Control/g, 'Ctrl')
        .split('+')
        .map((k, i) => (
          <kbd key={i}>{k}</kbd>
        ))}
    </span>
  )
}
export function Mascot() {
  return <img className="squirrel" src={squirrel} alt="" draggable={false} />
}
export function Acorn() {
  return (
    <svg width="36" height="36" viewBox="0 0 40 42" fill="none" aria-hidden="true">
      <g transform="rotate(21 20 21)">
        <path d="M8 19h24v5c-.3 8-9 12-12 15-3-3-12-7-12-15z" fill="#FFAE51" />
        <path d="M13 23q0 4 4 7" stroke="#fff2bd" strokeWidth="2.7" strokeLinecap="round" />
        <path d="M4 17Q6 8 20 8t16 9q1 3-3 3H7q-4 0-3-3" fill="#F8883D" />
        <path d="M19 11Q19 5 23 2" stroke="#EDC079" strokeWidth="3" strokeLinecap="round" />
        <path d="M21 9Q26-1 37 2Q33 11 21 9" fill="#A7DDB0" />
      </g>
    </svg>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const t = useT(),
    ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector<HTMLElement>('[data-start]')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" aria-label={t('Close', '关闭')} onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function Quick({ s }: { s: Settings }) {
  const t = useT(),
    ref = useRef<HTMLTextAreaElement>(null)
  const [text, set] = useState(''),
    [saving, setSaving] = useState(false),
    [error, fail] = useState('')
  useEffect(
    () =>
      api.onShowQuick(() => {
        ref.current?.focus()
        fail('')
      }),
    []
  )
  async function save() {
    if (!text.trim() || saving) return
    setSaving(true)
    try {
      await api.create(text)
      set('')
      await api.hideQuick()
    } catch (e) {
      fail(message(e))
    } finally {
      setSaving(false)
    }
  }
  return (
    <div
      className="quick"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.repeat) return
        if (e.key === 'Escape' && !saving) void api.hideQuick()
        if (e.key === 'Enter' && e.ctrlKey) {
          e.preventDefault()
          void save()
        }
      }}
    >
      <header>
        <Acorn />
        <b>{t('Quick capture', '随手记')}</b>
        <span>{t('Inbox', '收件箱')}</span>
        <button className="icon" title="Esc" onClick={() => api.hideQuick()}>
          <X />
        </button>
      </header>
      <section>
        <textarea
          autoFocus
          ref={ref}
          value={text}
          readOnly={saving}
          onChange={(e) => set(e.target.value)}
          placeholder={t('What just came to mind?', '刚才想到什么了？')}
          aria-label={t('Your idea', '灵感')}
        />
        <Mascot />
      </section>
      <footer>
        <small>
          {error || (
            <>
              <Leaf />
              {t('Local only', '仅存本机')}
            </>
          )}
        </small>
        <button className="primary" disabled={!text.trim() || saving} onClick={save}>
          {t('Save', '保存')} {keys('Ctrl+Enter')}
          <ArrowUpRight />
        </button>
      </footer>
    </div>
  )
}
export function Preferences({
  settings: s,
  done,
  close,
}: {
  settings: Settings
  done: (s: Settings) => void
  close: () => void
}) {
  const t = useT()
  const [f, change] = useState({ ...s, key: '' }),
    [reset, setReset] = useState(false),
    [error, fail] = useState('')
  const save = async () => {
    const { endpoint, shortcut, lang, model, key } = f
    try {
      const next = await api.configure({
        endpoint,
        shortcut,
        lang,
        model,
        ...(reset || key || endpoint !== s.endpoint ? { key: reset ? '' : key } : {}),
      })
      done(next)
    } catch (e) {
      fail(message(e))
    }
  }
  return (
    <Modal title={t('Settings', '设置')} close={close}>
      <section className="form">
        <div className="pair">
          <label>
            {t('Language', '语言')}
            <select
              value={f.lang}
              onChange={(e) => change({ ...f, lang: e.target.value as Settings['lang'] })}
            >
              <option value="en">English</option>
              <option value="zh">简体中文</option>
            </select>
          </label>
          <label>
            {t('Global shortcut', '全局快捷键')}
            <input value={f.shortcut} onChange={(e) => change({ ...f, shortcut: e.target.value })} />
          </label>
        </div>
        <h3>
          {t('AI connection', 'AI 连接')} <small>{t('Optional', '可选')}</small>
        </h3>
        <p>
          {t(
            'Use a local model or an OpenAI-compatible service. Only requests you start are sent. Your provider may charge for usage.',
            '支持本地模型和 OpenAI 兼容服务。仅在你主动请求时发送，服务商可能收费。'
          )}
        </p>
        <label>
          {t('API base URL', '接口地址')}
          <input
            spellCheck={false}
            placeholder="http://localhost:11434/v1"
            value={f.endpoint}
            onChange={(e) => change({ ...f, endpoint: e.target.value, key: '' })}
          />
        </label>
        <label>
          {t('Model name', '模型名称')}
          <input
            placeholder="e.g. qwen3:8b"
            value={f.model}
            onChange={(e) => change({ ...f, model: e.target.value })}
          />
        </label>
        <label>
          {t('API key', 'API 密钥')}
          <input
            type="password"
            autoComplete="off"
            disabled={reset}
            value={f.key}
            placeholder={
              s.hasKey && s.endpoint === f.endpoint
                ? t('Key saved', '已保存密钥')
                : t('Optional for local models', '本地模型可留空')
            }
            onChange={(e) => change({ ...f, key: e.target.value })}
          />
        </label>
        {s.hasKey &&
          (s.endpoint !== f.endpoint ? (
            <p>{t('Changing the URL clears the previous key.', '更换地址会清除原密钥。')}</p>
          ) : (
            <label className="check">
              <input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} />
              {t('Remove saved key', '清除已保存密钥')}
            </label>
          ))}
        {error && <div role="alert">{error}</div>}
      </section>
      <footer>
        <button onClick={close}>{t('Cancel', '取消')}</button>
        <button className="primary" onClick={save}>
          <Check />
          {t('Save settings', '保存设置')}
        </button>
      </footer>
    </Modal>
  )
}
