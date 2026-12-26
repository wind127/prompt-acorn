const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { version } = require('../../package.json')

const zstd = 'zstd-1.5.7'
const digest = 'eb33e51f49a15e023950cd7825ca74a4a2b43db8354825ac24fc1b7ee09e6fa3'

function prepareCompiler(stage) {
  const source = path.join(__dirname, '..', '..', 'work', zstd + '.tar.gz')
  if (createHash('sha256').update(fs.readFileSync(source)).digest('hex') !== digest)
    throw Error('Wrong Zstandard source archive. See docs/development.md.')
  execFileSync('tar.exe', ['-xzf', source, '-C', stage, zstd + '/lib', zstd + '/LICENSE'], {
    windowsHide: true,
  })
  fs.copyFileSync(path.join(stage, zstd, 'LICENSE'), path.join(stage, 'zstd-LICENSE.txt'))
  fs.copyFileSync(
    path.join(__dirname, '..', '..', 'docs', 'third-party', 'MinGW-w64-runtime.txt'),
    path.join(stage, 'MinGW-w64-runtime.txt')
  )
  fs.writeFileSync(
    path.join(stage, 'version.h'),
    '#define APP_VERSION ' + version.replaceAll('.', ',') + ',0\n#define APP_VERSION_STR "' + version + '"\n'
  )
  const manifest = fs.readFileSync(path.join(__dirname, 'launcher.manifest'), 'utf8')
  fs.writeFileSync(path.join(stage, 'launcher.manifest'), manifest.replace('@APP_VERSION@', version + '.0'))
  for (const file of ['launcher.c', 'launcher.rc'])
    fs.copyFileSync(path.join(__dirname, file), path.join(stage, file))
}

function compile(stage, exe) {
  const options = { cwd: stage, windowsHide: true, stdio: 'inherit' }
  execFileSync('windres.exe', ['-i', 'launcher.rc', '-o', 'resource.o', '-O', 'coff'], options)
  const lib = zstd + '/lib'
  const sources = ['common', 'decompress'].flatMap((folder) => {
    const dir = lib + '/' + folder
    return fs
      .readdirSync(path.join(stage, dir))
      .filter((file) => file.endsWith('.c'))
      .map((file) => dir + '/' + file)
  })
  execFileSync(
    'gcc.exe',
    [
      '-std=c11',
      '-O3',
      '-Wall',
      '-Wextra',
      '-s',
      '-static',
      '-municode',
      '-mwindows',
      '-fstack-protector-strong',
      '-Wl,--no-insert-timestamp,--dynamicbase,--nxcompat,--high-entropy-va',
      '-DZSTD_DISABLE_ASM',
      '-DZSTD_LEGACY_SUPPORT=0',
      '-I' + lib,
      'launcher.c',
      ...sources,
      'resource.o',
      '-lole32',
      '-o',
      exe,
    ],
    options
  )
}

module.exports = { prepareCompiler, compile }
