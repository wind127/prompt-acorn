const fs = require('node:fs')
const path = require('node:path')
const { constants, zstdCompressSync } = require('node:zlib')

// A compiled-in list of paths and lengths keeps extraction independent of
// filenames in the compressed stream. Blocks also bound the decoder's memory.
function writePayload(root, stage) {
  const entries = []
  const dirs = []
  function visit(folder) {
    for (const leaf of fs.readdirSync(path.join(root, folder)).sort()) {
      if (!/^[a-zA-Z0-9@_. -]+$/.test(leaf) || /[ .]$/.test(leaf)) throw Error('Unexpected path: ' + leaf)
      const name = path.join(folder, leaf)
      const stat = fs.lstatSync(path.join(root, name))
      if (stat.isDirectory()) {
        dirs.push(name)
        visit(name)
      } else if (stat.isFile()) {
        entries.push({ name, size: stat.size })
      } else throw Error('Unexpected link in release: ' + name)
    }
  }
  visit('')
  const block = Buffer.allocUnsafe(16 * 1024 * 1024)
  const blocks = []
  let used = 0
  const output = fs.openSync(path.join(stage, 'payload.zst'), 'wx')
  function flush() {
    if (!used) return
    const encoded = zstdCompressSync(block.subarray(0, used), {
      params: {
        [constants.ZSTD_c_compressionLevel]: 19,
        [constants.ZSTD_c_checksumFlag]: 1,
      },
    })
    fs.writeFileSync(output, encoded)
    blocks.push([encoded.length, used])
    console.log('Block', blocks.length, used, '->', encoded.length)
    used = 0
  }
  try {
    for (const { name, size } of entries) {
      const fd = fs.openSync(path.join(root, name), 'r')
      try {
        let remaining = size
        while (remaining) {
          const n = fs.readSync(fd, block, used, Math.min(remaining, block.length - used))
          if (!n) throw Error('Incomplete file: ' + name)
          used += n
          remaining -= n
          if (used === block.length) flush()
        }
      } finally {
        fs.closeSync(fd)
      }
    }
    flush()
  } finally {
    fs.closeSync(output)
  }
  const header = [
    'static const wchar_t *const dirs[] = {',
    ...dirs.map((name) => '  L' + JSON.stringify(name) + ','),
    '};',
    'static const struct entry files[] = {',
    ...entries.map((f) => '  {L' + JSON.stringify(f.name) + ', ' + f.size + '},'),
    '};',
    'static const struct frame blocks[] = {',
    ...blocks.map(([packed, raw]) => '  {' + packed + ', ' + raw + '},'),
    '};',
    '#define BLOCK_SIZE ' + block.length,
  ]
  fs.writeFileSync(path.join(stage, 'payload.h'), header.join('\n') + '\n')
}

module.exports = { writePayload }
