"""Measure two Windows single-file builds on the same desktop host."""
import json
from pathlib import Path
from statistics import median
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
prefix = 'PromptAcorn-v' + version + '-win-x64'
zipped = root / 'release' / (prefix + '.zip')
work = root / 'work'
work.mkdir(exist_ok=True)
out = Path(tempfile.mkdtemp(dir=work, prefix='compare-single-'))
report = {'version': version, 'order': [], 'builds': {}}
for name, suffix in [('original', '.exe'), ('fast', '-fast.exe')]:
    file = root / 'release' / (prefix + suffix)
    report['builds'][name] = dict(file=file.name, bytes=file.stat().st_size, runs=[])

for order in [('original', 'fast'), ('fast', 'original'), ('original', 'fast')]:
    for name in order:
        report['order'].append(name)
        build = report['builds'][name]
        cmd = [sys.executable, '-I', '-B', '-X', 'utf8', str(root / 'scripts/verify-single.py'),
               str(root / 'release' / build['file']), '--zip', str(zipped)]
        proc = subprocess.run(cmd, cwd=root, capture_output=True, encoding='utf-8', timeout=420)
        if proc.returncode:
            raise SystemExit(proc.stdout + proc.stderr)
        sample = json.loads(proc.stdout[proc.stdout.index('{\n'):])
        first, second = sample['first'], sample['second']
        if (not sample['passed'] or sample['sha256'] != build.setdefault('sha256', sample['sha256']) or
                sample['zipSha256'] != report.setdefault('zipSha256', sample['zipSha256']) or
                first['zipFilesVerifiedSha256'] != report.setdefault('files', first['zipFilesVerifiedSha256']) or
                first['temporaryFilesRemaining'] or second['temporaryFilesRemaining']):
            raise SystemExit('The comparison did not use identical, cleanly released runtime files.')
        run = dict(firstMs=first['windowMs'], restartMs=second['windowMs'],
                   reopenMs=first['reopenFromTray']['windowMs'])
        build['runs'].append(run)
        print(name, run, flush=True)

for build in report['builds'].values():
    build['medians'] = {metric: median(r[metric] for r in build['runs']) for metric in build['runs'][0]}

result = out / 'comparison.json'
result.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
print('Comparison:', result)
