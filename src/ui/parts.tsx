import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { X, ArrowUpRight, Leaf } from 'lucide-react'
import type { Settings } from '../contract'
import squirrel from '../../assets/icon.png'

export const api = window.acorn
export const Language = createContext<'en' | 'zh'>('en')
export function useT() {
  const lang = useContext(Language)
  return (en: string, zh: string) => (lang === 'zh' ? zh : en)
}
// Translate notifications at display time. An error from IPC is already localized
// and belongs only to the language in which the operation was started.
export function useNotice(duration?: number) {
  const lang = useContext(Language)
  const [notice, set] = useState<Partial<Record<Settings['lang'], string>>>()
  const text = notice?.[lang]
  useEffect(() => {
    if (notice && !text) set(undefined)
  }, [notice, text])
  useEffect(() => {
    if (!duration || !notice) return
    const timer = setTimeout(() => set(undefined), duration)
    return () => clearTimeout(timer)
  }, [notice, duration])
  function notify(en: string, zh?: string) {
    set(!en ? undefined : zh === undefined ? { [lang]: en } : { en, zh })
  }
  return [text ?? '', notify] as const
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
    [error, fail] = useNotice()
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
