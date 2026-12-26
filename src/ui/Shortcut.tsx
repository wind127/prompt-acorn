import { useRef, useState } from 'react'
import { useT } from './parts'
import './shortcut.css'

const presets = ['Ctrl+Alt+Space', 'Ctrl+Shift+Space', 'Ctrl+Alt+K', 'Ctrl+Alt+N']
const modifiers = ['Ctrl', 'Alt', 'Shift', 'Super']
const keys = [
  'Space',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  ...Array.from({ length: 24 }, (_, i) => `F${i + 1}`),
]

export function Shortcut({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useT()
  const [custom, setCustom] = useState(false)
  const lastCustom = useRef(presets.includes(value) ? undefined : value)
  const parts = value.split('+')
  const key = parts.pop()!

  function choose(next: string) {
    if (custom) lastCustom.current = value
    setCustom(next === 'custom')
    onChange(next === 'custom' ? (lastCustom.current ?? value) : next)
  }

  return (
    <>
      <label>
        {t('Global shortcut', '全局快捷键')}
        <select name="shortcut" value={custom ? 'custom' : value} onChange={(e) => choose(e.target.value)}>
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {preset.replaceAll('+', ' + ')}
            </option>
          ))}
          {!custom && !presets.includes(value) && (
            <option value={value}>{value.replace('Super', 'Win').replaceAll('+', ' + ')}</option>
          )}
          <option value="custom">{t('Custom…', '自定义…')}</option>
        </select>
      </label>
      {custom && (
        <div className="shortcut-custom" role="group" aria-label={t('Custom shortcut', '自定义快捷键')}>
          {modifiers.map((mod) => (
            <label key={mod} className="check">
              <input
                type="checkbox"
                checked={parts.includes(mod)}
                disabled={parts.length === 1 && parts[0] === mod}
                onChange={(e) => {
                  const selected = modifiers.filter((m) => (m === mod ? e.target.checked : parts.includes(m)))
                  onChange([...selected, key].join('+'))
                }}
              />
              {mod === 'Super' ? 'Win' : mod}
            </label>
          ))}
          <span aria-hidden="true">+</span>
          <select
            aria-label={t('Shortcut key', '快捷键主键')}
            value={key}
            onChange={(e) => onChange([...parts, e.target.value].join('+'))}
          >
            {keys.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      )}
    </>
  )
}
