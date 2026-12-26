import { contextBridge, ipcRenderer } from 'electron'
import type { Acorn } from './contract'

async function call<T>(method: keyof Acorn, ...args: unknown[]): Promise<T> {
  const result = await ipcRenderer.invoke('acorn:request', method, ...args)
  if (!result.ok) throw new Error(result.error)
  return result.value
}

function listen(channel: string, callback: () => void) {
  const listener = () => callback()
  ipcRenderer.on(channel, listener)
  return () => { ipcRenderer.removeListener(channel, listener) }
}

// The page never receives an IPC primitive, Electron event object, or secret.
const api: Acorn = {
  list: query => call('list', query),
  get: id => call('get', id),
  create: text => call('create', text),
  update: (id, patch) => call('update', id, patch),
  remove: id => call('remove', id),
  exportBackup: format => call('exportBackup', format),
  importBackup: () => call('importBackup'),
  copy: text => call('copy', text),
  settings: () => call('settings'),
  configure: patch => call('configure', patch),
  listModels: (endpoint, key) => call('listModels', endpoint, key),
  ask: request => call('ask', request),
  cancel: () => call('cancel'),
  showQuick: () => call('showQuick'),
  hideQuick: () => call('hideQuick'),
  onRefresh: callback => listen('acorn:refresh', callback),
  onShowQuick: callback => listen('acorn:quick', callback)
}
contextBridge.exposeInMainWorld('acorn', api)
