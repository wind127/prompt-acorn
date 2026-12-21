import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { test } from 'node:test'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'

test(
  'Windows installer reassembles out-of-order ranges and retries a failed part',
  { skip: process.platform !== 'win32', timeout: 35000 },
  async (t) => {
    // A missing part must never shift the rest of the ZIP or get filled with a server error.
    const bytes = randomBytes(9 * 1024 * 1024 + 71)
    const folder = await mkdtemp(join(tmpdir(), 'acorn-ranges-'))
    let retried = false
    const received: number[] = []
    const server = createServer((req, res) => {
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? '')
      if (!m) {
        res.writeHead(400).end()
        return
      }
      const lo = Number(m[1]),
        hi = Number(m[2])
      if (lo === 4194304 && !retried) {
        retried = true
        res.writeHead(503).end()
        return
      }
      setTimeout(
        () => {
          received.push(lo)
          res.writeHead(206, {
            'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
            'Content-Length': hi - lo + 1,
          })
          res.end(bytes.subarray(lo, hi + 1))
        },
        lo === 0 ? 250 : 0
      )
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => server.close())
    const { port } = server.address() as AddressInfo
    const env = { ...process.env, ACORN_DOWNLOAD_TEST: join(folder, 'result.zip'), PSModulePath: undefined }
    const script = [
      "$ErrorActionPreference='Stop'",
      '$scriptFile=(Resolve-Path -LiteralPath scripts/install.ps1).Path',
      '$source=[System.Management.Automation.Language.Parser]::ParseFile($scriptFile,[ref]$null,[ref]$null)',
      "$fn=$source.Find({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Receive-AcornPackage'}, $false)",
      '& $fn.Body.GetScriptBlock() -Uri http://127.0.0.1:' +
        port +
        '/file -Bytes ' +
        bytes.length +
        ' -OutputPath $env:ACORN_DOWNLOAD_TEST',
    ].join(';')
    await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env,
      windowsHide: true,
      timeout: 27000,
    })
    assert.ok(retried)
    assert.deepEqual(
      received.sort((a, b) => a - b),
      [0, 4194304, 8388608]
    )
    assert.ok(bytes.equals(await readFile(env.ACORN_DOWNLOAD_TEST)))
  }
)
