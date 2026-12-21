const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const pngToIco = require('png-to-ico').default
const { version, productName, main } = require('../package.json')

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

async function pack() {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw Error('Build the Windows release on Windows x64.')
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a numeric major.minor.patch version.')
  const root = path.resolve(__dirname, '..')
  const dir = path.join(root, 'release')
  const base = productName + '-v' + version + '-win-x64'
  const zip = path.join(dir, base + '.zip')
  const legacy = process.argv.includes('--legacy')
  const name = base + (legacy ? '.exe' : '-fast.exe')
  const output = path.join(dir, name)
  const checksum = output + '.sha256'
  if (fs.existsSync(output) || fs.existsSync(checksum))
    throw Error('Move the previous single-file build and its checksum out of release/ first.')

  // Use the exact bytes from pack:win, even if the working tree has changed.
  const manifest = fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').split(/\r?\n/)
  if (!manifest.includes(sha256(zip) + '  ' + path.basename(zip)))
    throw Error('The release ZIP does not match SHA256SUMS.txt.')
  const work = path.join(root, 'work')
  fs.mkdirSync(work, { recursive: true })
  const stage = fs.mkdtempSync(path.join(work, 'single-'))
  const payload = path.join(stage, 'payload')
  const icon = path.join(stage, 'app.ico')
  const exe = path.join(stage, name)
  execFileSync(require('7zip-bin').path7za, ['x', zip, '-o' + payload, '-y'], { windowsHide: true })
  const app = path.join(payload, 'resources', 'app')
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'))
  if (pkg.version !== version || pkg.productName !== productName || pkg.main !== main)
    throw Error('Unexpected app metadata in the release ZIP.')
  fs.accessSync(path.join(payload, productName + '.exe'))
  fs.accessSync(path.join(app, main))
  fs.writeFileSync(icon, await pngToIco(path.join(root, 'assets', 'icon.png')))
  if (!legacy) {
    const { prepareCompiler, compile } = require('./portable/build.cjs')
    prepareCompiler(stage)
    require('./portable/payload.cjs').writePayload(payload, stage)
    compile(stage, exe)
  } else
    execFileSync(
      process.env.MAKENSIS || 'makensis.exe',
      [
        '/V3',
        '/INPUTCHARSET',
        'UTF8',
        '/DVERSION=' + version,
        '/DOUTPUT=' + exe,
        '/DICON=' + icon,
        '/DPAYLOAD=' + payload,
        path.join(__dirname, 'portable.nsi'),
      ],
      { windowsHide: true, stdio: 'inherit' }
    )
  const hash = sha256(exe)
  fs.copyFileSync(exe, output, fs.constants.COPYFILE_EXCL)
  fs.writeFileSync(checksum, hash + '  ' + name + '\n', { flag: 'wx' })
  console.log(name, hash)
}

pack().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
