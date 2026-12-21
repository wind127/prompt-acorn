import test from 'node:test'
import assert from 'node:assert/strict'
import { rememberFocus } from '../src/focus'

function fakeWindows() {
  const activations: number[] = []
  const state = { foreground: 417, owner: 26, shown: true }
  const api = {
    current: () => state.foreground,
    thread: (handle: number) => handle === 417 ? state.owner : 301,
    visible: (handle: number) => handle === 417 && state.shown,
    activate: (handle: number) => { activations.push(handle) }
  }
  return { activations, state, api }
}

test('return to the original opaque handle, never to the quick window', () => {
  const { activations, state, api } = fakeWindows()
  const restore = rememberFocus(null, api)
  state.foreground = 914
  restore?.()
  assert.deepEqual(activations, [417])
})

test('a destroyed, hidden or reassigned return target is left alone', () => {
  for (const change of [{ owner: 0 }, { shown: false }, { owner: 44 }]) {
    const { activations, state, api } = fakeWindows()
    const restore = rememberFocus(null, api)
    Object.assign(state, change)
    restore?.()
    assert.deepEqual(activations, [])
  }
})

test('a transition without a foreground target never activates another application', () => {
  const { activations, state, api } = fakeWindows()
  state.foreground = 0
  const restore = rememberFocus(null, api)
  state.foreground = 417
  assert.equal(restore, undefined)
  assert.deepEqual(activations, [])
})
