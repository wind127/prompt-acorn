import { useRef, useState, useMemo } from 'react'
import { diffWordsWithSpace } from 'diff'
import { Sparkles, Columns2, LockKeyhole, Play, Check, Settings2, X, SquarePen, FileDiff } from 'lucide-react'
import type { Settings, Entry } from '../contract'
import { identify, needsKey } from './providers'
import { api, useT, Modal, message } from './parts'
import { tokens, fill } from './text'

export function Studio({
  entry,
  s,
  close,
  adopt,
  configure,
}: {
  entry: Entry
  s: Settings
  close: () => void
  adopt: (text: string) => Promise<void>
  configure: () => void
}) {
  const t = useT(),
    source = useRef<HTMLTextAreaElement>(null)
  const [goal, setGoal] = useState(''),
    [locked, lock] = useState(''),
    [candidate, edit] = useState('')
  const [mode, tab] = useState<'edit' | 'test'>('edit'),
    [busy, wait] = useState(false),
    [err, fail] = useState('')
  const [sample, type] = useState(''),
    [results, show] = useState<string[]>([])
  const [changes, toggle] = useState(false)
  const diff = useMemo(
    () => (changes && candidate ? diffWordsWithSpace(entry.body, candidate, { timeout: 60 }) : undefined),
    [changes, candidate, entry.body]
  )
  const ready = s.model && s.endpoint && (s.hasKey || !needsKey(identify(s)))
  const reset = () => {
    show([])
    fail('')
  }
  const keep = () => {
    const area = source.current!
    const value = area.value.slice(area.selectionStart, area.selectionEnd).trim()
    if (!value)
      return fail(t('Select the words to keep in the left pane first.', '请先在左侧选中要保留的原文。'))
    lock(value)
    fail('')
  }
  const missing =
    !!(locked && !candidate.includes(locked)) ||
    tokens(entry.body).some((k) => !tokens(candidate).includes(k))
  const allowed = candidate.trim() && !missing && candidate !== entry.body && !busy
  // Map one sample to the first input of each prompt, or append it as source material.
  const testPrompt = (text: string) => {
    const names = tokens(text)
    return names.length
      ? fill(text, Object.fromEntries(names.map((n) => [n, sample])))
      : text + '\n\n' + sample
  }
  const multiple = [entry.body, candidate].some((text) => tokens(text).length > 1)
  const [fields, setFields] = useState<Record<string, string>>({})
  const names = [...new Set([...tokens(entry.body), ...tokens(candidate)])]
  const pair = [entry.body, candidate].map((text) => {
    if (!multiple) return testPrompt(text)
    const extra = names
      .filter((k) => !tokens(text).includes(k))
      .map((k) => k + '\n' + (Object.hasOwn(fields, k) ? fields[k] : ''))
    return [fill(text, fields), ...extra].join('\n\n')
  })
  const cancelled = useRef(false)
  async function request() {
    reset()
    toggle(false)
    if (!ready) return configure()
    wait(true)
    cancelled.current = false
    try {
      if (mode === 'edit') {
        const next = await api.ask({ kind: 'refine', lang: s.lang, text: entry.body, locked, goal })
        if (!cancelled.current) edit(next)
      } else {
        const out = []
        for (const text of pair) {
          if (cancelled.current) return
          out.push(await api.ask({ kind: 'run', text, lang: s.lang }))
          if (!cancelled.current) show([...out])
        }
      }
    } catch (e) {
      if (!cancelled.current) fail(message(e))
    } finally {
      wait(false)
    }
  }
  const stop = () => {
    cancelled.current = true
    void api.cancel()
  }
  const end = () => {
    if (busy) stop()
    close()
  }
  return (
    <Modal title={t('Refine your prompt', '打磨提示词')} close={end} wide>
      <section className="form studio">
        <nav>
          <div className="tabs">
            <button
              className={mode === 'edit' ? 'active' : ''}
              disabled={busy}
              onClick={() => {
                tab('edit')
                fail('')
              }}
            >
              <SquarePen />
              {t('Edit & refine', '编辑优化')}
            </button>
            <button
              className={mode === 'test' ? 'active' : ''}
              disabled={!candidate.trim() || busy}
              onClick={() => {
                tab('test')
                fail('')
              }}
            >
              <Columns2 />
              {t('Compare results', '效果对比')}
            </button>
          </div>
          {mode === 'edit' && candidate && (
            <button
              className={'diff-toggle ' + (changes ? 'active' : '')}
              aria-pressed={changes}
              disabled={busy}
              onClick={() => toggle(!changes)}
            >
              <FileDiff />
              {t('Changes', '查看改动')}
            </button>
          )}
        </nav>
        {mode === 'edit' ? (
          <>
            {changes && (
              <div className="differences">
                {diff
                  ? diff.map((part, i) =>
                      part.removed || part.added
                        ? part.value
                            .split(/(\n)/)
                            .map((seg, j) =>
                              !seg || /^\s+$/.test(seg) ? (
                                seg
                              ) : part.removed ? (
                                <del key={`${i}-${j}`}>{seg}</del>
                              ) : (
                                <ins key={`${i}-${j}`}>{seg}</ins>
                              )
                            )
                        : locked && part.value.includes(locked)
                          ? part.value.split(locked).map((chunk, j, arr) => (
                              <span key={`${i}-${j}`}>
                                {chunk}
                                {j < arr.length - 1 && <span className="diff-locked">{locked}</span>}
                              </span>
                            ))
                          : part.value
                    )
                  : t('Long draft. See both versions below.', '内容较长，请查看下方两版原文。')}
              </div>
            )}
            <div className="pair">
              <label>
                {t('Current prompt', '常用版本')}
                <textarea ref={source} value={entry.body} readOnly />
              </label>
              <label>
                {t('New version', '建议版本')}
                <textarea
                  data-testid="candidate"
                  value={candidate}
                  disabled={busy}
                  onChange={(e) => {
                    edit(e.target.value)
                    reset()
                  }}
                  placeholder={t(
                    'Write a new version or generate one with AI.',
                    '在这里手动改写，或让 AI 生成建议。'
                  )}
                />
              </label>
            </div>
            <div className="lock-row">
              {locked ? (
                <button className="locked" onClick={() => lock('')} disabled={busy}>
                  <span className="lock-badge">
                    <LockKeyhole />
                    {t('Locked', '已锁定')}
                  </span>
                  <span className="lock-phrase">{locked}</span>
                  <X className="lock-clear" />
                </button>
              ) : (
                <button
                  className="lock-action"
                  onMouseDown={(e) => e.preventDefault()}
                  disabled={busy}
                  onClick={keep}
                >
                  <LockKeyhole />
                  {t('Keep selected wording', '锁定选中的原话')}
                </button>
              )}
            </div>
            <label>
              {t('What should change?', '希望如何改进？')}
              <input
                value={goal}
                disabled={busy}
                placeholder={t(
                  'Try “Separate proposals from decisions. Keep all dates.”',
                  '例如「区分提议和决定，保留所有日期」'
                )}
                onChange={(e) => setGoal(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            {multiple ? (
              names.map((k) => (
                <label key={k}>
                  {k}
                  <textarea
                    className="sample"
                    disabled={busy}
                    value={Object.hasOwn(fields, k) ? fields[k] : ''}
                    onChange={(e) => {
                      setFields({ ...fields, [k]: e.target.value })
                      reset()
                    }}
                  />
                </label>
              ))
            ) : (
              <label>
                {t('Sample for both versions', '两版共用的测试材料')}
                <textarea
                  className="sample"
                  value={sample}
                  disabled={busy}
                  onChange={(e) => {
                    type(e.target.value)
                    reset()
                  }}
                />
              </label>
            )}
            <div className="pair">
              {pair.map((text, i) => (
                <section key={i}>
                  <b>{i ? t('New result', '建议版结果') : t('Current result', '常用版结果')}</b>
                  <div className="output">{results[i] || t('Waiting for a test run', '尚未试跑')}</div>
                  <details>
                    <summary>{t('Preview request', '查看将发送的内容')}</summary>
                    <p>{text}</p>
                  </details>
                </section>
              ))}
            </div>
          </>
        )}
        {candidate && missing && (
          <div role="alert">
            {t(
              'Restore the locked wording and existing variables before saving.',
              '采纳前请恢复锁定原话和原有变量。'
            )}
          </div>
        )}
        {candidate === entry.body && (
          <p>{t('No changes suggested. Try a more specific goal.', '未建议改动，可以尝试更具体的目标。')}</p>
        )}
        {err && <div role="alert">{err}</div>}
        <p className="provider">
          {ready ? (
            <>
              {t('Experimental. Check facts and exceptions.', '实验功能，请核对事实和例外。')}{' '}
              {mode === 'edit'
                ? t('Sends the prompt, selection and goal to', '将发送常用版本、锁定文字和目标至')
                : t('Sends both prompts with sample inputs to', '将发送两版提示词及测试材料至')}{' '}
              <b>{s.model}</b> · {s.endpoint}
            </>
          ) : (
            t(
              'Manual editing is available offline. Connect a model for suggestions and test runs.',
              '可离线手动改写。配置模型后可生成建议和试跑。'
            )
          )}
        </p>
      </section>
      <footer>
        <button onClick={end}>{t('Close', '关闭')}</button>
        <div className="space" />
        {busy ? (
          <button onClick={stop}>{t('Stop generation', '停止生成')}</button>
        ) : (
          <button
            className="soft"
            onClick={request}
            disabled={
              !!ready &&
              mode === 'test' &&
              (multiple ? names.some((k) => !Object.hasOwn(fields, k) || !fields[k].trim()) : !sample.trim())
            }
          >
            {!ready ? (
              <>
                <Settings2 />
                {t('Connect AI', '配置模型')}
              </>
            ) : mode === 'test' ? (
              <>
                <Play />
                {t('Run both', '试跑两版')}
              </>
            ) : (
              <>
                <Sparkles />
                {t('Generate', '生成建议')}
              </>
            )}
          </button>
        )}
        <button
          className="primary"
          disabled={!allowed}
          onClick={() => adopt(candidate).catch((e) => fail(message(e)))}
        >
          <Check />
          {t('Use new version', '采用新版')}
        </button>
      </footer>
    </Modal>
  )
}
