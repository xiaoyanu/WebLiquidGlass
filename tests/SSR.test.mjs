import test from 'node:test'
import assert from 'node:assert/strict'

test('server import of ESM and JSX types has no browser side effects', async () => {
  const api = await import('liquid-glass-elements/react')
  assert.equal(typeof api.defineLiquidGlass, 'function')
  api.defineLiquidGlass()
  assert.equal(globalThis.customElements, undefined)
})
