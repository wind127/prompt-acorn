/** Turn desktop smoke captures into a short walkthrough with explicit step captions.
 * No live keys or personal data are used. Run on Windows after npm run smoke. */
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const { path: ffmpeg } = require('@ffmpeg-installer/ffmpeg')
const args = ['-nostdin', '-loglevel', 'error', '-y']
const scenes = [
  ['partial', 0.75, '1', 'Catch the idea before you lose it.'],
  ['quick', 1.75, '1', 'Catch the idea before you lose it.'],
  ['saved', 1.25, '2', 'Give it a home when you have time.'],
  ['before', 1.25, '3', 'Lock the words that matter.'],
  ['studio', 1.75, '3', 'Make the notes a reusable input.'],
  ['compare', 2, '4', 'Test both prompts on the same notes.'],
  ['library', 1.75, '5', 'Keep the version you prefer.'],
  ['typing', 0.5, '6', 'Next Monday, search your first words.'],
  ['found', 1.75, '6', 'Next Monday, search your first words.'],
  ['ready', 1.25, '7', 'New meeting. Same prompt.'],
  ['copied', 1.5, '7', 'Copy the result and get back to work.'],
]
const font =
  (process.env.WINDIR || 'C:/Windows').replaceAll('\\', '/').replace(':', '\\:') + '/Fonts/segoeuib.ttf'
const label = (text, x, y, size, color) =>
  "drawtext=fontfile='" +
  font +
  "':text='" +
  text +
  "':x=" +
  x +
  ':y=' +
  y +
  ':fontsize=' +
  size +
  ':fontcolor=' +
  color
const filters = []
for (const [index, [file, duration, num, caption]] of scenes.entries()) {
  args.push('-loop', '1', '-framerate', '4', '-t', String(duration), '-i', 'work/' + file + '.png')
  const quick = index < 2
  const fit = quick
    ? 'scale=948:480:flags=lanczos,pad=1280:912:166:266:color=0x133E35'
    : 'scale=1280:810:flags=lanczos,pad=1280:912:0:102:color=0x133E35'
  const layout = [
    fit,
    'setsar=1',
    'format=yuv420p',
    label('PromptAcorn', 35, 28, 34, '0xFFB26A'),
    label(caption, '(w-text_w)/2', 28, 34, 'white'),
    label(num + ' / 7', 'w-text_w-36', 34, 24, '0xC0DDCF'),
    'drawbox=x=0:y=96:w=' + Math.round((1280 * Number(num)) / 7) + ':h=6:color=0xF89F51:t=fill',
  ]
  if (quick)
    layout.push(
      label('Ctrl + Alt + Space', '(w-text_w)/2', 164, 42, '0xEFF9EA'),
      label('Ctrl + Enter to save', '(w-text_w)/2', 806, 26, '0xC6E1C9')
    )
  filters.push('[' + index + ':v]' + layout.join(',') + '[v' + index + ']')
}
filters.push(
  scenes.map((_, i) => '[v' + i + ']').join('') + 'concat=n=' + scenes.length + ':v=1:a=0,fps=24[out]'
)
fs.mkdirSync('docs/media', { recursive: true })
fs.mkdirSync('release', { recursive: true })
const mp4 = 'release/PromptAcorn-demo.mp4'
execFileSync(
  ffmpeg,
  [
    ...args,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[out]',
    '-an',
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-threads',
    '4',
    '-movflags',
    '+faststart',
    mp4,
  ],
  { windowsHide: true }
)
execFileSync(
  ffmpeg,
  [
    '-y',
    '-loglevel',
    'error',
    '-i',
    mp4,
    '-filter_complex',
    'fps=4,scale=1040:-1:flags=lanczos,split[x][y];[x]palettegen=stats_mode=diff[p];[y][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-loop',
    '0',
    'docs/media/demo.gif',
  ],
  { windowsHide: true }
)
for (const name of ['library', 'studio', 'chinese', 'quick'])
  fs.copyFileSync('work/' + name + '.png', 'docs/media/' + name + '.png')
