const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const R = require('resedit')
const pngToIco = require('png-to-ico').default
const { version, productName, main, license } = require('../package.json')

async function pack() {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw Error('Build the Windows release on Windows x64.')
  const dir = path.resolve('release')
  fs.mkdirSync(dir, { recursive: true })
  const dest = fs.mkdtempSync(path.join(dir, 'portable-'))
  const source = path.dirname(require('electron'))
  const app = path.join(dest, 'resources', 'app')
  const zipName = 'PromptAcorn-v' + version + '-win-x64.zip'
  const zip = path.join(dir, zipName)
  for (const name of fs.readdirSync(source)) {
    if (['resources', 'electron.exe', 'version'].includes(name)) continue
    fs.cpSync(path.join(source, name), path.join(dest, name), { recursive: true })
  }
  const exe = R.NtExecutable.from(fs.readFileSync(require('electron')), { ignoreCert: true })
  const res = R.NtExecutableResource.from(exe)
  const icon = R.Data.IconFile.from(await pngToIco('assets/icon.png'))
  R.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    1,
    1033,
    icon.icons.map((i) => i.data)
  )
  const info = R.Resource.VersionInfo.fromEntries(res.entries)[0]
  const [major, minor, patch] = version.split('.').map(Number)
  info.setFileVersion(major, minor, patch, 0, 1033)
  info.setProductVersion(major, minor, patch, 0, 1033)
  info.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      FileDescription: productName,
      ProductName: productName,
      InternalName: productName,
      OriginalFilename: productName + '.exe',
      CompanyName: 'PromptAcorn contributors',
      LegalCopyright: 'Copyright 2026 PromptAcorn contributors',
    }
  )
  info.outputToResourceEntries(res.entries)
  res.outputResource(exe)
  fs.writeFileSync(path.join(dest, productName + '.exe'), Buffer.from(exe.generate()))
  fs.mkdirSync(app, { recursive: true })
  fs.writeFileSync(
    path.join(app, 'package.json'),
    JSON.stringify({ name: 'prompt-acorn', productName, main, version, license })
  )
  for (const part of ['dist', 'assets', 'node_modules/koffi', 'node_modules/@koromix/koffi-win32-x64']) {
    fs.cpSync(part, path.join(app, part), { recursive: true, filter: (file) => !file.endsWith('.map') })
  }
  fs.copyFileSync('LICENSE', path.join(app, 'LICENSE'))
  const notices = [
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    'diff',
    '@fontsource-variable/nunito-sans',
    'koffi',
  ]
    .map(
      (pkg) =>
        pkg +
        '\n\n' +
        fs.readFileSync(path.join('node_modules', pkg, pkg === 'koffi' ? 'LICENSE.txt' : 'LICENSE'), 'utf8')
    )
    .join('\n\n')
  fs.writeFileSync(path.join(dest, 'Third-party notices.txt'), notices)
  // Always create a new archive so a rebuild cannot inherit retired files.
  const tmp = dest + '.zip'
  execFileSync(require('7zip-bin').path7za, ['a', '-tzip', '-mx=5', tmp, '.\\*'], {
    cwd: dest,
    windowsHide: true,
  })
  fs.renameSync(tmp, zip)
  const hash = createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
  fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), hash + '  ' + zipName + '\n')
  console.log(dest, zipName, hash)
}
pack().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
