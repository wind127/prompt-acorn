import { useState } from 'react'
import {
  Star,
  Copy,
  History,
  Pencil,
  Trash2,
  Sparkles,
  Sprout,
  Folder,
  Inbox,
  Check,
  Braces,
  RotateCcw,
} from 'lucide-react'
import { api, useT, Modal, message } from './parts'
import { pieces, tokens, fill, splitTags } from './text'
import type { Entry, EntryPatch } from '../contract'
export function Mark({ text, q }: { text: string; q: string }) {
  return <>{pieces(text, q).map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s))}</>
}
export function Detail({
  entry: v,
  q,
  patch,
  remove,
  groups,
  refine,
  notify,
}: {
  entry: Entry
  q: string
  patch: (p: EntryPatch) => Promise<void>
  remove: () => Promise<void>
  groups: string[]
  refine: () => void
  notify: (en: string, zh?: string) => void
}) {
  const t = useT()
  const [dialog, open] = useState(''),
    [fields, set] = useState<Record<string, string>>({})
  const [draft, change] = useState({ ...v, tags: v.tags.join(', ') }),
    [err, fail] = useState('')
  const [copied, copy] = useState(false)
  const names = tokens(v.body)
  const ready = names.every((k) => Object.hasOwn(fields, k) && fields[k].trim())
  const close = () => {
    open('')
    fail('')
  }
  async function save(p: EntryPatch) {
    try {
      await patch(p)
      close()
    } catch (e) {
      fail(message(e))
    }
  }
  async function copyText(text: string, rawTemplate = false) {
    try {
      await api.copy(text)
      if (rawTemplate) {
        notify('Template copied with placeholders', '已复制含变量的模板')
        return
      }
      copy(true)
      setTimeout(() => copy(false), 1500)
    } catch (e) {
      notify(message(e))
    }
  }
  const saveDraft = () =>
    save({
      title: draft.title.trim(),
      body: draft.body,
      group: draft.group.trim(),
      tags: splitTags(draft.tags),
    })
  return (
    <article className="reading">
      <header className="bar">
        <span className="crumb">
          {v.group ? <Folder /> : <Inbox />}
          {v.group || t('Inbox', '收件箱')}
        </span>
        <div className="space" />
        <button
          className={'icon ' + (v.starred ? 'starred' : '')}
          title={t('Favorite', '收藏')}
          aria-pressed={v.starred}
          onClick={() => patch({ starred: !v.starred }).catch((e) => notify(message(e)))}
        >
          <Star />
        </button>
        <button className="icon" title={t('Version history', '版本历史')} onClick={() => open('history')}>
          <History />
        </button>
        <button
          className="icon"
          title={t('Edit', '编辑')}
          onClick={() => {
            change({ ...v, tags: v.tags.join(', ') })
            open('edit')
          }}
        >
          <Pencil />
        </button>
        <span className="bar-divider" aria-hidden="true" />
        <button className="icon delete" title={t('Delete', '删除')} onClick={() => open('delete')}>
          <Trash2 />
        </button>
      </header>
      <div className="page scroll">
        <div className="page-inner">
          <h1>
            <Mark text={v.title} q={q} />
          </h1>
          <div className="meta">
            {v.tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
            <span>
              {t('Version ', '版本 ')}
              {v.versions.length + 1}
            </span>
            <span>
              {new Date(v.updated).toLocaleDateString(t('en-US', 'zh-CN'), {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>
          {v.original !== v.body && (
            <section className="original">
              <b>
                <Sprout />
                {t('First thought', '最初的想法')}
              </b>
              <p>
                <Mark text={v.original} q={q} />
              </p>
            </section>
          )}
          <section className="template">
            <h3>{t('Prompt', '提示词')}</h3>
            <p>
              {v.body
                .split(/({{[^{}\r\n]+}})/g)
                .map((part, i) => (i % 2 ? <code key={i}>{part}</code> : <Mark text={part} key={i} q={q} />))}
            </p>
          </section>
          {!!names.length && (
            <section className="inputs">
              <h3>
                <Braces />
                {t('Fill in variables', '填写变量')}
              </h3>
              {names.map((k) => (
                <label key={k}>
                  {k}
                  <textarea
                    rows={3}
                    data-testid="variable"
                    value={Object.hasOwn(fields, k) ? fields[k] : ''}
                    onChange={(e) => set({ ...fields, [k]: e.target.value })}
                    placeholder={t('Paste or type here…', '在此粘贴或输入…')}
                  />
                </label>
              ))}
              <small>
                {t('Used for this copy only. Your template stays unchanged.', '只用于本次复制，不写入模板。')}
              </small>
            </section>
          )}
        </div>
      </div>
      <footer>
        <button className="soft" onClick={refine}>
          <Sparkles />
          {t('Refine', '优化')}
        </button>
        <div className="space" />
        {names.length > 0 && (
          <button className="text" onClick={() => copyText(v.body, true)}>
            {t('Copy template', '复制模板')}
          </button>
        )}
        <button
          className="primary"
          data-testid="copy"
          disabled={!ready}
          onClick={() => copyText(fill(v.body, fields))}
        >
          {copied ? (
            <>
              <Check />
              {t('Copied', '已复制')}
            </>
          ) : (
            <>
              <Copy />
              {t('Copy prompt', '复制提示词')}
            </>
          )}
        </button>
      </footer>
      {dialog === 'edit' && (
        <Modal title={t('Edit prompt', '编辑提示词')} close={close}>
          <section
            className="form"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.ctrlKey && !e.nativeEvent.isComposing && draft.body.trim())
                void saveDraft()
            }}
          >
            <label>
              {t('Title', '标题')}
              <input
                data-start
                value={draft.title}
                onChange={(e) => change({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              {t('Prompt', '提示词')}
              <textarea
                rows={7}
                value={draft.body}
                onChange={(e) => change({ ...draft, body: e.target.value })}
              />
            </label>
            <small>
              {t(
                'Wrap a variable in {{double braces}}. Your first thought is always kept.',
                '用 {{双花括号}} 标记变量。始终保留最初的原话。'
              )}
            </small>
            <div className="pair">
              <label>
                {t('Group', '分组')}
                <input
                  list="folders"
                  placeholder={t('Inbox', '收件箱')}
                  value={draft.group}
                  onChange={(e) => change({ ...draft, group: e.target.value })}
                />
                <datalist id="folders">
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </datalist>
              </label>
              <label>
                {t('Tags', '标签')}
                <input
                  value={draft.tags}
                  onChange={(e) => change({ ...draft, tags: e.target.value })}
                  placeholder={t('Separate with commas', '用逗号分隔')}
                />
              </label>
            </div>
            {err && <div role="alert">{err}</div>}
          </section>
          <footer>
            <button onClick={close}>{t('Cancel', '取消')}</button>
            <button disabled={!draft.body.trim()} className="primary" onClick={saveDraft}>
              {t('Save changes', '保存修改')}
            </button>
          </footer>
        </Modal>
      )}
      {dialog === 'history' && (
        <Modal title={t('Version history', '版本历史')} close={close}>
          <section className="form">
            {[{ body: v.body, at: v.updated }, ...v.versions].map((rev, i) => (
              <div className="rev" key={i}>
                <header>
                  <b>v{v.versions.length + 1 - i}</b>
                  <small>{new Date(rev.at).toLocaleString(t('en-US', 'zh-CN'))}</small>
                  {i ? (
                    <button onClick={() => save({ body: rev.body })}>
                      <RotateCcw />
                      {t('Restore', '恢复')}
                    </button>
                  ) : (
                    <b>{t('Current', '当前')}</b>
                  )}
                </header>
                <p>
                  <Mark text={rev.body} q={q} />
                </p>
              </div>
            ))}
            {err && <div role="alert">{err}</div>}
          </section>
        </Modal>
      )}
      {dialog === 'delete' && (
        <Modal title={t('Delete this prompt?', '删除这条提示词？')} close={close}>
          <section className="form">
            <b>{v.title}</b>
            <p>
              {t(
                'The original and all versions will be permanently removed.',
                '原稿和所有历史版本都将永久删除。'
              )}
            </p>
            {err && <div role="alert">{err}</div>}
          </section>
          <footer>
            <button data-start onClick={close}>
              {t('Cancel', '取消')}
            </button>
            <button className="danger" onClick={() => remove().catch((e) => fail(message(e)))}>
              {t('Delete permanently', '永久删除')}
            </button>
          </footer>
        </Modal>
      )}
    </article>
  )
}
