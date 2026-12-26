import type { Settings } from '../contract'

export const providers = {
  ollama: { endpoint: 'http://localhost:11434/v1', models: [] },
  lmstudio: { endpoint: 'http://localhost:1234/v1', models: [] },
  openai: { endpoint: 'https://api.openai.com/v1', models: ['gpt-5.4-mini', 'gpt-5-mini'] },
  deepseek: {
    endpoint: 'https://api.deepseek.com/v1',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
  },
  qwen: {
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-plus', 'qwen4-max'],
  },
}

export type Provider = keyof typeof providers | 'none' | 'custom'
type Connection = Pick<Settings, 'endpoint' | 'model'>

export function identify({ endpoint, model }: Connection): Provider {
  if (!endpoint && !model) return 'none'
  const base = endpoint.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
  for (const [id, preset] of Object.entries(providers)) {
    if (preset.endpoint === base) return id as Provider
  }
  return 'custom'
}

export function needsKey(id: Provider) {
  return id === 'openai' || id === 'deepseek' || id === 'qwen'
}

// Selecting a preset never rewrites the original address or model on reopening.
export function connectionFor(id: Provider, saved: Connection): Connection {
  if (id === identify(saved)) return { endpoint: saved.endpoint, model: saved.model }
  if (id === 'none' || id === 'custom') return { endpoint: '', model: '' }
  const preset = providers[id]
  return { endpoint: preset.endpoint, model: preset.models[0] ?? '' }
}
