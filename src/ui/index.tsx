import { useState, useEffect, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  X,
  Plus,
  Inbox,
  Star,
  LibraryBig,
  Folder,
  Settings2,
  DatabaseBackup,
  FileDown,
  Import,
  ArrowDownToLine,
  ChevronRight,
  Leaf,
  ShieldCheck,
  Tags,
  SearchX,
} from 'lucide-react'
import type { Entry, Settings, Hit, EntryPatch } from '../contract'
import { keys, api, message, Language, useT, Quick, Acorn, Mascot, Modal } from './parts'
import { Preferences } from './Preferences'
import { Studio } from './Studio'
import { Detail, Mark } from './Detail'
import './style.css'

const isQuick = location.search.includes('quick=1')
const today = (d: number) => new Date(d).toDateString() === new Date().toDateString()
function App() {
  const [s, settings] = useState<Settings>(),
    [error, fail] = useState('')
  useEffect(() => {
    const load = () =>
      api
        .settings()
        .then(settings)
        .catch((e) => fail(message(e)))
    void load()
    if (isQuick) return api.onRefresh(load)
  }, [])
  useEffect(() => {
    document.documentElement.lang = s?.lang === 'zh' ? 'zh-CN' : 'en'
  }, [s])
  if (!s) return error ? <div role="alert">{error}</div> : null
  return (
    <Language.Provider value={s.lang}>
      {isQuick ? <Quick s={s} /> : <Library s={s} settings={settings} />}
    </Language.Provider>
  )
}

function Library({ s, settings }: { s: Settings; settings: (s: Settings) => void }) {
  const t = useT(),
    search = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null)
  const [q, query] = useState(''),
    [all, load] = useState<Hit[]>([]),
    [hits, results] = useState<Hit[]>([])
  const [filter, scope] = useState('all'),
    [id, pick] = useState(''),
    [v, view] = useState<Entry>()
  const [prefs, setup] = useState(false),
    [modal, open] = useState(''),
    [toast, tell] = useState('')
  const [ver, refresh] = useState(0),
    [limit, more] = useState(60),
    [started, ready] = useState(false)
  const [error, fail] = useState(''),
    [pending, wait] = useState(false)
  const update = () => refresh((n) => n + 1)
  useEffect(
    () =>
      api.onRefresh(() => {
        const writing = document.querySelector<HTMLTextAreaElement>('.sheet textarea')?.value
        if (writing) {
          tell(
            t(
              'Saved to inbox. Finish this draft to see both.',
              '已放入收件箱。保存当前草稿后即可看到两条记录。'
            )
          )
          return
        }
        update()
        const editing =
          document.querySelector('dialog[open]') ||
          Array.from(document.querySelectorAll<HTMLTextAreaElement>('.inputs textarea')).some(
            (el) => el.value
          )
        if (editing && v) {
          pick(v.id)
          return
        }
        pick('')
        scope('all')
        query('')
        list.current?.scrollTo(0, 0)
      }),
    [v, s.lang]
  )
  useEffect(() => {
    let ignore = false
    api
      .list()
      .then((rows) => {
        if (!ignore) {
          load(rows)
          ready(true)
        }
      })
      .catch((e) => fail(message(e)))
    return () => {
      ignore = true
    }
  }, [ver])
  useEffect(() => {
    if (!q.trim()) return
    let ignore = false
    const timer = setTimeout(
      () =>
        api
          .list(q)
          .then((rows) => {
            if (!ignore) results(rows)
          })
          .catch((e) => fail(message(e))),
      45
    )
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [q, ver])
  const { folders, tags, favorites, inbox } = useMemo(() => {
    const folders = new Map<string, number>(),
      tags = new Map<string, number>()
    let favorites = 0,
      inbox = 0
    for (const item of all) {
      if (item.group) folders.set(item.group, (folders.get(item.group) || 0) + 1)
      else inbox++
      if (item.starred) favorites++
      for (const tag of item.tags) tags.set(tag, (tags.get(tag) || 0) + 1)
    }
    return { folders, tags, favorites, inbox }
  }, [all])
  const rows = useMemo(
    () =>
      (q.trim() ? hits : all).filter(
        (x) =>
          filter === 'all' ||
          (filter === 'inbox' && !x.group) ||
          (filter === 'fav' && x.starred) ||
          (filter === 'g:' + x.group && !!x.group) ||
          (filter.startsWith('t:') && x.tags.includes(filter.slice(2)))
      ),
    [all, hits, q, filter]
  )
  const current = rows.find((item) => item.id === id) ?? rows[0]
  useEffect(() => {
    let ignore = false
    if (current)
      api
        .get(current.id)
        .then((e) => {
          if (!ignore) view(e)
        })
        .catch((e) => {
          if (!ignore) tell(message(e))
        })
    else view(undefined)
    return () => {
      ignore = true
    }
  }, [current?.id, ver])
  useEffect(() => {
    more(60)
    list.current?.scrollTo(0, 0)
  }, [q, filter])
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => tell(''), 3200)
      return () => clearTimeout(timer)
    }
  }, [toast])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing || document.querySelector('dialog[open]')) return
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        search.current?.select()
        search.current?.focus()
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        void api.showQuick()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const jump = (f: string) => {
    scope(f)
    query('')
    pick('')
  }
  const names = [t('All prompts', '全部提示词'), t('Inbox', '收件箱'), t('Favorites', '收藏')]
  const heading =
    filter === 'all'
      ? names[0]
      : filter === 'inbox'
        ? names[1]
        : filter === 'fav'
          ? names[2]
          : filter.slice(2)
  const nav = (key: string, name: string, count: number, icon: React.ReactNode) => (
    <button key={key} className={filter === key ? 'selected' : ''} onClick={() => jump(key)}>
      {icon}
      <span>{name}</span>
      <small>{count}</small>
    </button>
  )
  async function act(p: EntryPatch) {
    if (!v) return
    const changed = await api.update(v.id, p)
    if (
      (p.group !== undefined && p.group !== v.group) ||
      (p.tags && filter.startsWith('t:') && !p.tags.includes(filter.slice(2))) ||
      (q && p.body !== undefined)
    ) {
      jump('all')
      pick(changed.id)
    }
    view(changed)
    update()
  }
  const quick = () => api.showQuick().catch((e) => tell(message(e)))
  async function backup(type: 'json' | 'md' | 'import') {
    wait(true)
    fail('')
    try {
      if (type === 'import') {
        const count = await api.importBackup()
        if (count !== null) {
          jump('all')
          update()
          tell(t('Added ' + count + ' prompts', '已导入 ' + count + ' 条提示词'))
          open('')
        }
      } else if (await api.exportBackup(type)) {
        tell(t('Export complete', '导出成功'))
        open('')
      }
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  const first = started && !all.length
  return (
    <main className={first ? 'first' : ''}>
      <aside>
        <div className="brand">
          <Acorn />
          {t('PromptAcorn', '橡果签')}
        </div>
        <button className="new" onClick={quick}>
          <Plus />
          {t('New prompt', '新建提示词')}
        </button>
        <div className="tree scroll">
          {nav('all', names[0], all.length, <LibraryBig />)}
          {nav('inbox', names[1], inbox, <Inbox />)}
          {nav('fav', names[2], favorites, <Star />)}
          {!!folders.size && (
            <>
              <h4>{t('Groups', '分组')}</h4>
              {Array.from(folders)
                .sort()
                .map(([g, n]) => nav('g:' + g, g, n, <Folder />))}
            </>
          )}
          {!!tags.size && (
            <details>
              <summary>
                <Tags />
                {t('Tags', '标签')}
                <ChevronRight />
              </summary>
              {Array.from(tags)
                .sort()
                .map(([g, n]) => nav('t:' + g, g, n, <span className="hash">#</span>))}
            </details>
          )}
        </div>
        <div className="grove">
          <svg viewBox="0 0 240 135" aria-hidden="true">
            <defs>
              <g id="oak">
                <path
                  d="M39 118Q42 77 17 47M37 91Q42 80 53 76M39 104Q30 93 17 93"
                  fill="none"
                  stroke="#78a781"
                  strokeWidth="2.2"
                />
                <path
                  d="M26 60Q7 57 10 34Q30 41 26 60M31 70Q23 51 39 45Q43 63 31 70M38 85Q38 64 62 63Q56 83 38 85"
                  fill="#6e9c75"
                />
                <path
                  d="M35 78Q13 84 8 64Q24 61 35 78M34 99Q15 104 9 88Q27 84 34 99M39 107Q48 89 66 94Q61 109 39 107"
                  fill="#4a815f"
                />
              </g>
            </defs>
            <use href="#oak" />
            <use href="#oak" transform="translate(240 11) scale(-1 .86)" />
            <g fill="#fbc978">
              <circle cx="45" cy="27" r="2" />
              <circle cx="185" cy="49" r="2" />
              <circle cx="212" cy="22" r="1.5" />
              <circle cx="51" cy="39" r="1.3" />
            </g>
          </svg>
          <Mascot />
        </div>
        <div className="utilities">
          <button
            onClick={() => {
              open('data')
              fail('')
            }}
          >
            <DatabaseBackup />
            {t('Import & export', '导入与导出')}
          </button>
          <button onClick={() => setup(true)}>
            <Settings2 />
            {t('Settings', '设置')}
          </button>
        </div>
      </aside>
      {first ? (
        <Welcome
          s={s}
          add={async (text) => {
            await api.create(text)
            jump('all')
            update()
          }}
        />
      ) : (
        <>
          <div className="collection">
            <header>
              <h2>{heading}</h2>
              <span>{rows.length}</span>
            </header>
            <div className="search">
              <Search />
              <input
                type="search"
                aria-label={t('Search', '搜索')}
                ref={search}
                value={q}
                onChange={(e) => {
                  query(e.target.value)
                  pick('')
                }}
                placeholder={t('Search your words…', '搜索你写过的原话…')}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Escape') query('')
                  if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
                  e.preventDefault()
                  const n = rows.indexOf(current) + (e.key === 'ArrowDown' ? 1 : -1)
                  if (rows[n]) {
                    more(Math.max(n + 1, limit))
                    pick(rows[n].id)
                    requestAnimationFrame(() =>
                      list.current?.children[n]?.scrollIntoView({ block: 'nearest' })
                    )
                  }
                }}
              />
              {q ? (
                <button className="icon" onClick={() => query('')} title={t('Clear', '清空')}>
                  <X />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </div>
            <div
              className="results scroll"
              ref={list}
              onScroll={(e) => {
                const n = e.currentTarget
                if (n.scrollTop + n.clientHeight > n.scrollHeight - 240 && limit < rows.length)
                  more(limit + 60)
              }}
            >
              {rows.slice(0, limit).map((item) => (
                <button
                  className={'result ' + (item === current ? 'active' : '')}
                  key={item.id}
                  onClick={() => pick(item.id)}
                >
                  <div>
                    <b>
                      <Mark q={q} text={item.title} />
                    </b>
                    {item.starred && <Star className="starred" />}
                  </div>
                  <p>
                    <Mark q={q} text={item.snippet || item.body} />
                  </p>
                  <div>
                    <small data-source={item.source}>
                      {item.source === 'original'
                        ? t('First thought', '来自原话')
                        : item.source === 'history'
                          ? t('Past version', '来自历史')
                          : item.group || names[1]}
                    </small>
                    <time>
                      {new Date(item.updated).toLocaleString(
                        t('en-US', 'zh-CN'),
                        today(item.updated)
                          ? { hour: 'numeric', minute: '2-digit' }
                          : { month: 'short', day: 'numeric' }
                      )}
                    </time>
                  </div>
                </button>
              ))}
              {!rows.length && started && (
                <div className="empty">
                  <SearchX />
                  {t('No prompts here', '没有匹配的提示词')}
                  <button onClick={() => jump('all')}>{t('Show all', '查看全部')}</button>
                </div>
              )}
            </div>
            <button
              className={'shortcut ' + (!s.shortcutActive ? 'warning' : '')}
              onClick={() => (s.shortcutActive ? quick() : setup(true))}
            >
              {s.shortcutActive ? (
                <>
                  {t('Capture', '随手记')}
                  {keys(s.shortcut)}
                </>
              ) : (
                t('Shortcut unavailable · change', '快捷键不可用，点击更换')
              )}
            </button>
          </div>
          {v && v.id === current?.id ? (
            <Detail
              key={v.id}
              entry={v}
              q={q}
              patch={act}
              notify={tell}
              groups={Array.from(folders.keys())}
              remove={async () => {
                await api.remove(v.id)
                jump('all')
                update()
                tell(t('Prompt deleted', '已删除'))
              }}
              refine={() => open('studio')}
            />
          ) : (
            <div className="empty">
              <Mascot />
              {error || t('Ready for your next idea', '等你下一个灵感')}
            </div>
          )}
        </>
      )}
      {modal === 'data' && (
        <Modal title={t('Import & export', '导入与导出')} close={() => open('')}>
          <section className="form">
            <p>
              {t(
                'JSON keeps your originals and version history. Markdown is a readable copy. Exports are plain text and never include your AI settings.',
                'JSON 备份包含原话和版本历史。Markdown 适合阅读。导出文件均为明文，不含 AI 设置。'
              )}
            </p>
            <button disabled={pending} onClick={() => backup('json')}>
              <ArrowDownToLine />
              {t('Back up library · JSON', '备份资料库 · JSON')}
            </button>
            <button disabled={pending} onClick={() => backup('md')}>
              <FileDown />
              {t('Export Markdown', '导出 Markdown')}
            </button>
            <button disabled={pending} onClick={() => backup('import')}>
              <Import />
              {t('Merge JSON backup', '合并 JSON 备份')}
            </button>
            <small>
              {t(
                'Matching entries are skipped. Conflicting versions are kept separately.',
                '跳过相同条目，冲突条目分别保留。'
              )}
            </small>
            {error && <div role="alert">{error}</div>}
          </section>
        </Modal>
      )}
      {modal === 'studio' && v && (
        <Studio
          entry={v}
          s={s}
          close={() => open('')}
          adopt={async (body) => {
            await act({ body })
            open('')
            tell(t('New version saved', '已采用新版本'))
          }}
          configure={() => setup(true)}
        />
      )}
      {prefs && (
        <Preferences
          settings={s}
          focusService={modal === 'studio'}
          done={(next) => {
            settings(next)
            setup(false)
          }}
          close={() => setup(false)}
        />
      )}
      {toast && <div role="status">{toast}</div>}
    </main>
  )
}
function Welcome({ s, add }: { s: Settings; add: (text: string) => Promise<void> }) {
  const t = useT(),
    [text, set] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const save = async () => {
    if (!text.trim() || busy) return
    wait(true)
    try {
      await add(text)
    } catch (e) {
      fail(message(e))
      wait(false)
    }
  }
  return (
    <section className="welcome">
      <Mascot />
      <h1>{t('What just came to mind?', '刚才想到什么了？')}</h1>
      <p>{t('Start with a few words. You can refine them later.', '先记下半句话，回头再慢慢打磨。')}</p>
      <div className="sheet">
        <textarea
          autoFocus
          placeholder={t('Write your first prompt…', '写下第一条提示词…')}
          aria-label={t('Your idea', '灵感')}
          value={text}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey && !e.nativeEvent.isComposing) void save()
          }}
        />
        <footer>
          <button
            className="text"
            disabled={!!text}
            onClick={() =>
              set(
                t('Turn meeting notes into tasks. Don’t guess the owner.', '把会议记录变成待办，别猜负责人。')
              )
            }
          >
            <Leaf />
            {t('Try an example', '试试示例')}
          </button>
          <button className="primary" disabled={!text.trim() || busy} onClick={save}>
            {t('Save to inbox', '存入收件箱')}
            {keys('Ctrl+Enter')}
          </button>
        </footer>
      </div>
      {error && <div role="alert">{error}</div>}
      <small>
        <ShieldCheck />
        {t('Stored locally', '本地保存')} ·{' '}
        {s.shortcutActive ? (
          <>
            {t('Quick capture', '随手记')} {keys(s.shortcut)}
          </>
        ) : (
          t('Change shortcut in Settings', '请在设置中更换快捷键')
        )}
      </small>
    </section>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
