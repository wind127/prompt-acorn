import type { BrowserWindow } from 'electron'

type WindowsFocus = {
  current(): number
  thread(handle: number): number
  visible(handle: number): boolean
  activate(handle: number): void
}

/**
 * Capture a return target only when quick capture opens. Keep the opaque handle
 * in memory for this invocation; no window title, text or process name is read.
 */
function loadWindowsFocus(): WindowsFocus | undefined {
  if (process.platform !== 'win32') return
  try {
    const ffi = require('koffi') as typeof import('koffi')
    const user = ffi.load('user32.dll')
    const current = user.func('uintptr_t __stdcall GetForegroundWindow()')
    const thread = user.func('uint32_t __stdcall GetWindowThreadProcessId(uintptr_t hwnd, void *unused)')
    const visible = user.func('int __stdcall IsWindowVisible(uintptr_t hwnd)')
    const activate = user.func('int __stdcall SetForegroundWindow(uintptr_t hwnd)')
    return {
      current: () => current(),
      thread: handle => thread(handle, null),
      visible: handle => Boolean(visible(handle)),
      activate: handle => activate(handle)
    }
  } catch {
    // Missing or unsupported native module. Let Windows choose the next window.
    return
  }
}

const windows = loadWindowsFocus()

export function rememberFocus(source: BrowserWindow | null, native = windows) {
  if (source) {
    return () => {
      if (!source.isDestroyed() && source.isVisible() && !source.isMinimized()) source.focus()
    }
  }
  if (!native) return
  const target = native.current()
  const owner = target && native.thread(target)
  if (!owner) return
  return () => {
    // A window can disappear or its handle can be re-used while composing.
    if (native.visible(target) && native.thread(target) === owner) native.activate(target)
  }
}
