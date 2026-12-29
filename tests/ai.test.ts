import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, RequestListener } from 'node:http'
import { ask, endpointFor, listModels, modelMessages, validateSuggestion } from '../src/ai'
import type { AIConfig, AIRequest } from '../src/ai'
import { trials, renderTrial, usableSlots } from '../eval/ai-trials'

const original: AIRequest = {
  kind: 'refine',
  lang: 'zh',
  text: '从{{记录}}列待办，别猜负责人。',
  locked: '别猜负责人',
  goal: '按时限排序',
}
const run: AIRequest = { kind: 'run', text: 'Write a greeting for Ada.', lang: 'en' }
const signal = () => new AbortController().signal

async function local(handler: RequestListener) {
  const server = createServer(handler).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const config: AIConfig = {
    endpoint: 'http://127.0.0.1:' + address.port,
    model: 'test-model',
    key: 'dummy-key',
  }
  return {
    config,
    close() {
      server.close()
      server.closeAllConnections()
    },
  }
}

test('endpoint normalization allows OpenAI-compatible prefixes and loopback HTTP', () => {
  assert.equal(endpointFor('https://example.com'), 'https://example.com/v1/chat/completions')
  assert.equal(
    endpointFor('https://example.com/gateway/v1/'),
    'https://example.com/gateway/v1/chat/completions'
  )
  assert.equal(
    endpointFor('https://example.com/api/chat/completions/'),
    'https://example.com/api/chat/completions'
  )
  assert.equal(endpointFor('http://localhost:11434/v1'), 'http://localhost:11434/v1/chat/completions')
  assert.equal(endpointFor('http://[::1]:8080'), 'http://[::1]:8080/v1/chat/completions')
  for (const url of [
    'file:///tmp',
    'http://localhost.example.com',
    'http://192.168.0.1',
    'https://user:secret@localhost',
    'https://localhost?key=abc',
    'https://localhost/#secret',
    'https://exa mple.org',
    'not a URL',
  ])
    assert.throws(() => endpointFor(url), /HTTPS/)
})

test('model discovery sends only GET and uses saved credentials only at the exact saved address', async (t) => {
  const requests: unknown[] = []
  const { config, close } = await local(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push([req.method, req.url, req.headers.authorization, body])
    res.end(
      JSON.stringify({
        data: [
          { id: 'qwen3:8b', other: 'metadata' },
          { id: '示例模型' },
          { id: ' qwen3:8b ' },
          null,
          {},
          { id: 3 },
          { id: ' ' },
          { id: 'bad\nname' },
          { id: req.headers.authorization },
        ],
      })
    )
  })
  t.after(close)
  const base = config.endpoint
  const lookup = (endpoint: string, key?: string) => listModels(config, endpoint, key, 'en', signal())
  for (const ids of [
    await lookup(base),
    await lookup(base, ''),
    await lookup(base + '/'),
    await lookup(base + '/proxy/v1/'),
    await lookup(base + '/proxy/v1/chat/completions', ' new-key '),
  ])
    assert.deepEqual(ids, ['qwen3:8b', '示例模型'])
  await assert.rejects(lookup('http://192.168.0.1'), /HTTPS/)
  await assert.rejects(lookup(base, 'bad\nkey'), /Access denied/)
  assert.deepEqual(requests, [
    ['GET', '/v1/models', 'Bearer dummy-key', ''],
    ['GET', '/v1/models', undefined, ''],
    ['GET', '/v1/models', undefined, ''],
    ['GET', '/proxy/v1/models', undefined, ''],
    ['GET', '/proxy/v1/models', 'Bearer new-key', ''],
  ])
})

test('model discovery rejects redirects and unsafe replies without exposing service diagnostics', async (t) => {
  const replies: [number, string][] = [
    [307, 'secret'],
    [401, 'secret'],
    [404, 'secret'],
    [200, 'secret'],
    [200, '{"data":"secret"}'],
    [200, 'x'.repeat(2_000_001)],
    [200, JSON.stringify({ data: Array.from({ length: 2001 }, (_, i) => ({ id: String(i) })) })],
    [200, '{"data":[]}'],
  ]
  const { config, close } = await local((_, res) => {
    const [code, body] = replies.shift()!
    res.writeHead(code, { Location: '/other' })
    res.end(body)
  })
  t.after(close)
  const lookup = () => listModels(config, config.endpoint, undefined, 'zh', signal())
  for (const reason of [/跳转/, /密钥/, /模型列表/, /模型列表/, /模型列表/, /过长/, /模型列表/]) {
    await assert.rejects(lookup(), (err) => {
      assert(err instanceof Error)
      assert.match(err.message, reason)
      assert.doesNotMatch(err.message, /secret|dummy-key/)
      return true
    })
  }
  assert.deepEqual(await lookup(), [])
})

test('model discovery can be cancelled and times out after ten seconds', async (t) => {
  const timeout = new AbortController()
  const { config, close } = await local((_, res) => {
    res.write('{"data":')
    setImmediate(() => timeout.abort())
  })
  t.after(close)
  const lookup = (s: AbortSignal) => listModels(config, config.endpoint, undefined, 'en', s)
  await assert.rejects(lookup(AbortSignal.abort('secret')), { message: 'Request cancelled.' })
  let duration = 0
  t.mock.method(AbortSignal, 'timeout', (ms: number) => {
    duration = ms
    return timeout.signal
  })
  await assert.rejects(lookup(signal()), /10 seconds/)
  assert.equal(duration, 10_000)
})

test('refine sends exactly the selected text, lock and goal to the configured model', async (t) => {
  let body = '',
    auth = '',
    path = ''
  const suggestion = '从{{记录}}提取待办并按时限排序。别猜负责人。'
  const { config, close } = await local(async (req, res) => {
    path = req.url || ''
    auth = req.headers.authorization || ''
    for await (const chunk of req) body += chunk
    const raw = Buffer.from(
      JSON.stringify({ choices: [{ message: { content: suggestion }, finish_reason: 'stop' }] })
    )
    const split = raw.indexOf('从') + 1
    res.write(raw.subarray(0, split))
    res.end(raw.subarray(split))
  })
  t.after(close)
  assert.equal(await ask(config, original, signal()), suggestion)
  assert.equal(path, '/v1/chat/completions')
  assert.equal(auth, 'Bearer dummy-key')
  const payload = JSON.parse(body)
  assert.equal(payload.model, 'test-model')
  assert.equal(payload.stream, false)
  assert.equal(payload.messages.length, 2)
  assert.equal(payload.messages[0].role, 'system')
  assert.deepEqual(JSON.parse(payload.messages[1].content), {
    draft: original.text,
    locked: original.locked,
    goal: original.goal,
  })
  assert(!body.includes(config.key))
})

test('trial requests have no hidden editor instructions, key, or altered whitespace', async (t) => {
  let body = '',
    auth: string | undefined
  const { config, close } = await local(async (req, res) => {
    auth = req.headers.authorization
    for await (const chunk of req) body += chunk
    res.end(JSON.stringify({ choices: [{ message: { content: '  Hello, Ada.\n' } }] }))
  })
  t.after(close)
  assert.equal(await ask({ ...config, key: '' }, run, signal()), '  Hello, Ada.\n')
  assert.deepEqual(JSON.parse(body).messages, [{ role: 'user', content: run.text }])
  assert.equal(auth, undefined)
})

test('missing configuration, input and invalid locks fail before transport', async () => {
  await assert.rejects(ask({ model: '', key: '', endpoint: '' }, run, signal()), /model name/)
  assert.throws(() => modelMessages({ ...run, text: '  ' }), /Enter a prompt/)
  assert.throws(() => modelMessages({ ...original, locked: '不存在' }), /检查选中/)
  assert.throws(() => validateSuggestion(original, '{{记录}}'), /锁定/)
  assert.throws(() => validateSuggestion(original, '别猜负责人 {{材料}}'), /变量/)
  assert.throws(
    () => validateSuggestion({ ...original, text: original.text + '{{day}}' }, original.text),
    /变量/
  )
})

test('balanced benchmark with one independent, goal-matched idea cohort', () => {
  assert.equal(new Set(trials.map((c) => c.request.text)).size, 100)
  for (const [set, count] of [
    ['dev', 40],
    ['holdout', 20],
    ['fresh', 20],
    ['ideas', 20],
  ] as const) {
    const rows = trials.filter((c) => c.set === set)
    assert.equal(rows.length, count)
    assert.equal(rows.filter((c) => c.request.lang === 'zh').length, count / 2)
    for (const area of ['office', 'code', 'research', 'writing']) {
      assert.equal(rows.filter((c) => c.area === area).length, count / 4)
    }
    for (const row of rows) {
      const { request, sample } = row
      assert.equal(request.text.match(/{{[^{}\r\n]+}}/g)?.length ?? 0, set === 'ideas' ? 0 : 1)
      assert.equal(modelMessages(request).length, 2)
      assert(renderTrial(row).includes(sample))
      if ('goal' in request) {
        assert(typeof request.goal === 'string' && request.goal.trim())
        assert(renderTrial(row).includes(request.goal))
        assert.equal(renderTrial(row, 'Q\n{{sample}}'), 'Q\n' + sample)
        assert(usableSlots(row, '{{data}}'))
        assert(!usableSlots(row, '{{first}} {{second}}'))
        assert(!usableSlots(row, 'no slot'))
      }
    }
  }
})

test('provider failures are localized and never echo provider diagnostics', async (t) => {
  const { config, close } = await local((req, res) => {
    const code = Number(req.url?.split('/')[1])
    res.writeHead(code)
    res.end('secret provider diagnostics')
  })
  t.after(close)
  for (const code of [401, 403, 429, 503]) {
    await assert.rejects(
      ask({ ...config, endpoint: config.endpoint + '/' + code }, original, signal()),
      (err) => {
        assert(err instanceof Error)
        assert.match(err.message, /[\u4e00-\u9fff]/)
        assert.match(err.message, new RegExp('HTTP ' + code))
        assert.doesNotMatch(err.message, /secret|dummy-key/)
        return true
      }
    )
  }
})

test('redirects are rejected even within a single host', async (t) => {
  let requests = 0
  const { config, close } = await local((_, res) => {
    requests++
    res.writeHead(307, { Location: '/other' })
    res.end()
  })
  t.after(close)
  await assert.rejects(ask(config, run, signal()), /redirect/)
  assert.equal(requests, 1)
})

test('empty, malformed, truncated and oversized replies cannot become suggestions', async (t) => {
  const replies = [
    'bad json',
    '{"choices":[]}',
    '{"choices":[{"message":{"content":" "}}]}',
    '{"choices":[{"message":{"content":"partial"},"finish_reason":"length"}]}',
    'x'.repeat(2_000_001),
  ]
  const { config, close } = await local((_, res) => res.end(replies.shift()))
  t.after(close)
  for (const expected of [/non-empty/, /non-empty/, /non-empty/, /cut short/, /too large/]) {
    await assert.rejects(ask(config, run, signal()), expected)
  }
})

test('cancel during streaming and preflight abort do not expose abort reason', async (t) => {
  const controller = new AbortController()
  const { config, close } = await local((_, res) => {
    res.write('{"choices":')
    setImmediate(() => controller.abort('private reason'))
  })
  t.after(close)
  for (let i = 0; i < 2; i++) {
    await assert.rejects(ask(config, run, controller.signal), { message: 'Request cancelled.' })
  }
})

test('timeout stops an incomplete body without returning a partial suggestion', async (t) => {
  const timeout = new AbortController()
  const { config, close } = await local((_, res) => {
    res.write('{"choices":')
    setImmediate(() => timeout.abort())
  })
  t.after(close)
  let duration = 0
  t.mock.method(AbortSignal, 'timeout', (ms: number) => {
    duration = ms
    return timeout.signal
  })
  await assert.rejects(ask(config, original, signal()), /90 秒/)
  assert.equal(duration, 90_000)
})

test('offline endpoint returns a generic error', async () => {
  const { config, close } = await local((_, res) => res.end())
  close()
  await assert.rejects(ask(config, run, signal()), /Cannot reach/)
})

test('keep repeated template slots when refining a reusable prompt', () => {
  const draft: AIRequest = { kind: 'refine', lang: 'en', text: 'Title: {{topic}}. Explain {{topic}}.' }
  assert.throws(() => validateSuggestion(draft, 'Explain {{topic}}.'), /variable/)
  const revised = 'Title: {{topic}}. Explain {{topic}} to {{reader}}.'
  assert.equal(validateSuggestion(draft, revised), revised)
})
