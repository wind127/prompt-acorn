import { useRef, useState } from 'react'
import { Check, List, Pencil, RefreshCw } from 'lucide-react'
import type { Settings } from '../contract'
import { api, message, Modal, useT } from './parts'
import { connectionFor, identify, needsKey, providers, type Provider } from './providers'
import { Shortcut } from './Shortcut'

export function Preferences({
  settings: s,
  focusService,
  done,
  close,
}: {
  settings: Settings
  focusService: boolean
  done: (s: Settings) => void
  close: () => void
}) {
  const t = useT()
  const [lang, setLang] = useState(s.lang)
  const [shortcut, setShortcut] = useState(s.shortcut)
  const [provider, setProvider] = useState(() => identify(s))
  const [endpoint, setEndpoint] = useState(s.endpoint)
  const [model, setModel] = useState(s.model)
  const [key, setKey] = useState('')
  const [remove, setRemove] = useState(false)
  const [models, setModels] = useState<string[]>()
  const [manual, setManual] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, fail] = useState('')
  const request = useRef(0)

  const preset = provider === 'none' || provider === 'custom' ? undefined : providers[provider]
  const local = provider === 'ollama' || provider === 'lmstudio'
  const sameAddress = endpoint === s.endpoint
  const savedKey = sameAddress && s.hasKey
  const secret = remove ? '' : key.trim() || (sameAddress ? undefined : '')
  const missingKey = needsKey(identify({ endpoint, model })) && !secret && (!savedKey || remove)
  const options = models ?? preset?.models ?? []
  const showList = !manual && (options.length > 0 || (model && model === s.model && sameAddress))

  function resetLookup() {
    request.current++
    setLoading(false)
    setModels(undefined)
    fail('')
  }

  function switchProvider(id: Provider) {
    resetLookup()
    setManual(false)
    setProvider(id)
    const next = connectionFor(id, s)
    setEndpoint(next.endpoint)
    setModel(next.model)
    setKey('')
    setRemove(false)
  }

  async function loadModels() {
    const attempt = ++request.current
    setLoading(true)
    fail('')
    try {
      const ids = await api.listModels(endpoint, secret)
      if (attempt !== request.current) return
      if (!ids.length) {
        fail(t('No models found. Enter a model name or try again.', '没有找到模型，请手动填写或重试。'))
        return
      }
      setModels(ids)
      setManual(false)
      // Don't overwrite a saved choice or a hand-typed model with a provider's first result.
      if (!model || (!manual && !sameAddress && model === preset?.models[0] && !ids.includes(model))) {
        setModel(ids.length === 1 ? ids[0] : '')
      }
    } catch (e) {
      if (attempt === request.current) fail(message(e))
    } finally {
      if (attempt === request.current) setLoading(false)
    }
  }

  async function save() {
    const changed = !sameAddress || model !== s.model || provider !== identify(s)
    if (changed && provider !== 'none') {
      if (!endpoint.trim()) return fail(t('Enter the API base URL.', '请填写接口地址。'))
      if (missingKey && !remove) return fail(t('Enter your API key.', '请填写 API 密钥。'))
      if (!model.trim()) return fail(t('Choose or enter a model.', '请选择或填写模型名称。'))
    }
    setSaving(true)
    try {
      done(
        await api.configure({
          lang,
          shortcut,
          endpoint,
          model,
          ...(secret === undefined ? {} : { key: secret }),
        })
      )
    } catch (e) {
      fail(message(e))
      setSaving(false)
    }
  }

  const keyField = (
    <div className="key-field">
      <div className="field-heading">
        <label htmlFor="api-key">{t('API key', 'API 密钥')}</label>
        {savedKey && (
          <label className="check">
            <input
              type="checkbox"
              checked={remove}
              onChange={(e) => {
                resetLookup()
                setRemove(e.target.checked)
              }}
            />
            {t('Remove saved key', '清除已保存密钥')}
          </label>
        )}
      </div>
      <input
        id="api-key"
        type="password"
        autoComplete="off"
        disabled={remove}
        value={key}
        placeholder={
          savedKey
            ? t('Key saved', '已保存密钥')
            : preset && !local
              ? t('Paste your API key', '粘贴 API 密钥')
              : t('Optional', '可留空')
        }
        onChange={(e) => {
          resetLookup()
          setKey(e.target.value)
        }}
      />
    </div>
  )

  return (
    <Modal title={t('Settings', '设置')} close={() => !saving && close()}>
      <section className="form preferences">
        <div className="pair">
          <label>
            {t('Language', '语言')}
            <select value={lang} onChange={(e) => setLang(e.target.value as Settings['lang'])}>
              <option value="en">English</option>
              <option value="zh">简体中文</option>
            </select>
          </label>
          <Shortcut value={shortcut} onChange={setShortcut} />
        </div>
        <div className="service-field">
          <div className="field-heading">
            <label htmlFor="service">{t('AI service', 'AI 服务')}</label>
            {preset && (
              <button
                className="text endpoint"
                title={t('Edit connection', '编辑连接')}
                onClick={() => {
                  setProvider('custom')
                  fail('')
                }}
              >
                <span>{endpoint}</span> <Pencil />
              </button>
            )}
          </div>
          <select
            id="service"
            data-start={focusService || undefined}
            value={provider}
            onChange={(e) => switchProvider(e.target.value as Provider)}
          >
            <option value="none">{t('Off', '不使用 AI')}</option>
            <optgroup label={t('On this PC', '本机')}>
              <option value="ollama">Ollama</option>
              <option value="lmstudio">LM Studio</option>
            </optgroup>
            <optgroup label={t('Cloud', '云端')}>
              <option value="openai">OpenAI</option>
              <option value="deepseek">DeepSeek</option>
              <option value="qwen">{t('Qwen (Beijing)', '通义千问（北京）')}</option>
            </optgroup>
            <option value="custom">{t('Custom (OpenAI-compatible)', '自定义（OpenAI 兼容）')}</option>
          </select>
        </div>
        {provider === 'custom' && (
          <label>
            {t('API base URL', '接口地址')}
            <input
              spellCheck={false}
              value={endpoint}
              placeholder="https://example.com/v1"
              onChange={(e) => {
                resetLookup()
                const address = e.target.value.trim()
                if (address === endpoint) return
                setEndpoint(address)
                setModel(address === s.endpoint ? s.model : '')
                setManual(false)
                setKey('')
                setRemove(false)
              }}
            />
          </label>
        )}
        {provider !== 'none' && (
          <>
            {(!local || savedKey || key) && keyField}
            <div className="model-field">
              <label htmlFor="model">{t('Model', '模型')}</label>
              <div className="model-controls">
                {showList ? (
                  <select
                    id="model"
                    value={model}
                    disabled={loading}
                    onChange={(e) => {
                      if (e.target.value === ' ') setManual(true)
                      else setModel(e.target.value)
                      fail('')
                    }}
                  >
                    {!model && (
                      <option disabled value="">
                        {t('Choose a model', '请选择模型')}
                      </option>
                    )}
                    {model && !options.includes(model) && <option>{model}</option>}
                    {options.map((id) => (
                      <option key={id}>{id}</option>
                    ))}
                    <option value=" ">{t('Enter manually…', '手动填写…')}</option>
                  </select>
                ) : (
                  <input
                    id="model"
                    autoFocus={manual}
                    disabled={loading}
                    value={model}
                    spellCheck={false}
                    placeholder={t('Load models or enter a name', '获取模型或手动填写名称')}
                    onChange={(e) => {
                      setManual(true)
                      setModel(e.target.value)
                      fail('')
                    }}
                  />
                )}
                {manual && options.length > 0 && (
                  <button
                    className="icon"
                    aria-label={t('Choose from list', '从列表选择')}
                    title={t('Choose from list', '从列表选择')}
                    onClick={() => setManual(false)}
                  >
                    <List />
                  </button>
                )}
                <button
                  className="soft"
                  disabled={loading || !endpoint.trim() || missingKey}
                  onClick={loadModels}
                >
                  <RefreshCw />
                  {loading
                    ? t('Loading…', '获取中…')
                    : models
                      ? t('Refresh', '刷新列表')
                      : t('Load models', '获取模型')}
                </button>
              </div>
            </div>
          </>
        )}
        {provider === 'none' && (s.endpoint || s.model) ? (
          <p>{t('Saving will clear the AI connection and its key.', '保存后会清除原来的 AI 配置和密钥。')}</p>
        ) : (
          s.hasKey &&
          !sameAddress && (
            <p>{t('Saving this change removes the previous key.', '保存后会清除原来的密钥。')}</p>
          )
        )}
        {error && <div role="alert">{error}</div>}
        {provider !== 'none' && !local && (
          <small>
            {t(
              'Only requests you start are sent. Usage fees may apply.',
              '仅在你主动请求时连接服务，服务商可能收费。'
            )}
          </small>
        )}
      </section>
      <footer>
        <button disabled={saving} onClick={close}>
          {t('Cancel', '取消')}
        </button>
        <button className="primary" disabled={saving || loading} onClick={save}>
          <Check />
          {t('Save settings', '保存设置')}
        </button>
      </footer>
    </Modal>
  )
}
