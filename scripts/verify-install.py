"""Verify an actual Windows release in a private desktop. No visible desktop switch."""
import argparse
import ctypes as c
from ctypes import wintypes as w
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

if sys.platform != 'win32':
    raise SystemExit('Requires Windows x64, PowerShell and Node.js 22.17 or later.')


class StartupInfo(c.Structure):
    _fields_ = [
        ('cb', w.DWORD), ('reserved', w.LPWSTR), ('desktop', w.LPWSTR),
        ('title', w.LPWSTR), ('geometry', w.DWORD * 7), ('flags', w.DWORD),
        ('show', w.WORD), ('length', w.WORD), ('reserved2', c.c_void_p),
        ('stdin', w.HANDLE), ('stdout', w.HANDLE), ('stderr', w.HANDLE)
    ]


class ProcessInfo(c.Structure):
    _fields_ = [
        ('process', w.HANDLE), ('thread', w.HANDLE), ('pid', w.DWORD), ('tid', w.DWORD)
    ]


kernel = c.WinDLL('kernel32', use_last_error=True)
user = c.WinDLL('user32', use_last_error=True)
kernel.CreateJobObjectW.restype = w.HANDLE
kernel.OpenProcess.restype = w.HANDLE
user.CreateDesktopW.restype = w.HANDLE
user.GetThreadDesktop.restype = w.HANDLE


def require(ok, why):
    if not ok:
        raise RuntimeError(why)


def check_windows(ok):
    if not ok:
        raise c.WinError(c.get_last_error())
    return ok


def launch(job, desktop, folder, phase):
    os.environ['ACORN_CHECK_PHASE'] = phase
    si, info = StartupInfo(), ProcessInfo()
    si.cb, si.desktop = c.sizeof(si), desktop
    args = [shell, '-NoProfile', '-NonInteractive', '-File', 'scripts/verify-install.ps1']
    cmd = c.create_unicode_buffer(subprocess.list2cmdline(args))
    # Suspend this test worker until we can track its descendants as one job.
    check_windows(kernel.CreateProcessW(shell, cmd, None, None, False, 0x08000004, None,
                                        str(root), c.byref(si), c.byref(info)))
    process = w.HANDLE(info.process)
    try:
        if not kernel.AssignProcessToJobObject(job, process):
            reason = c.WinError(c.get_last_error())
            kernel.TerminateProcess(process, 1)
            raise reason
        require(kernel.ResumeThread(w.HANDLE(info.thread)) != -1, 'Cannot resume the test installer.')
        timeout = 2_000_000 if not os.environ['ACORN_CHECK_ZIP'] else 120_000
        require(kernel.WaitForSingleObject(process, timeout) == 0, 'Installer did not finish.')
    finally:
        kernel.CloseHandle(w.HANDLE(info.thread))
        kernel.CloseHandle(process)
    report = json.loads((folder / (phase + '.json')).read_text(encoding='utf-8-sig'))
    require(report['passed'], str(report))
    return report


def window_on_desktop(report, job):
    window = w.HWND(report['window'])
    pid = w.DWORD()
    check_windows(user.GetWindowThreadProcessId(window, c.byref(pid)))
    require(pid.value == report['release']['ProcessId'], 'Unexpected window owner.')
    process = w.HANDLE(check_windows(kernel.OpenProcess(0x1000, False, pid.value)))
    try:
        member = w.BOOL()
        check_windows(kernel.IsProcessInJob(process, job, c.byref(member)))
        require(member.value, 'The window does not belong to the isolated test job.')
    finally:
        kernel.CloseHandle(process)
    handles = set()
    @c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def collect(hwnd, _):
        handles.add(hwnd)
        return True
    check_windows(user.EnumDesktopWindows(desktop_handle, collect, 0))
    require(window.value in handles, 'The window does not belong to the test desktop.')
    cls = c.create_unicode_buffer(128)
    check_windows(user.GetClassNameW(window, cls, len(cls)))
    require(cls.value.startswith('Chrome_WidgetWin_') and user.IsWindowVisible(window),
            'Expected a visible Electron window on the test desktop.')
    return window


def sample_record(executable, phase):
    # Use the library shipped inside the ZIP. No renderer instrumentation,
    # networking, clipboard or keyboard input. Use a separate SQLite connection.
    library = Path(executable).parent / 'resources/app/dist/library.js'
    code = """
const { Library } = require(process.argv[1])
const assert = require('node:assert/strict')
const db = new Library(require('node:path').join(process.env.PROMPTACORN_HOME, 'library.sqlite'))
const original = 'Meeting notes / 别猜负责人'
if (process.argv[2] === 'fresh') {
  assert.equal(db.list().length, 0)
  const draft = db.create(original)
  db.update(draft.id, {title:'Standup', body:'Items from {{notes}}', group:'Test', tags:['smoke'], starred:true})
}
const hits = db.list('别猜')
assert.equal(hits.length, 1)
const saved = db.get(hits[0].id)
assert.equal(saved.original, original)
assert.equal(saved.versions[0].body, original)
db.close()
process.stdout.write(JSON.stringify(saved))
"""
    out = subprocess.run(['node', '--no-warnings', '-e', code, str(library), phase], cwd=root,
                         capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW, timeout=30)
    require(out.returncode == 0, out.stderr.decode(errors='replace'))
    return json.loads(out.stdout)


def verify(phase):
    job = w.HANDLE(check_windows(kernel.CreateJobObjectW(None, None)))
    try:
        report = launch(job, desktop_name, run_dir, phase)
        window = window_on_desktop(report, job)
        record = sample_record(report['release']['Executable'], phase)
        # Close this window only. In a normal session closing hides to the tray.
        check_windows(user.PostMessageW(window, 0x0010, 0, 0))
        deadline = time.monotonic() + 5
        while user.IsWindowVisible(window) and time.monotonic() < deadline:
            time.sleep(0.1)
        require(not user.IsWindowVisible(window), 'Main window did not close or hide.')
        return report['release'], record
    finally:
        # No Explorer tray exists here. End only this worker and any remaining
        # test children to exercise recovery on the next launch.
        kernel.TerminateJobObject(job, 0)
        kernel.CloseHandle(job)


root = Path(__file__).resolve().parents[1]
# Let each shell load its own modules. Inheriting pwsh's module search path
# from a Python parent shadows the Windows PowerShell 5.1 utility module.
os.environ.pop('PSModulePath', None)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory', type=Path, nargs='?', default=root / 'release',
                    help='folder containing one release ZIP and SHA256SUMS.txt')
parser.add_argument('--online', action='store_true', help='test the public releases/latest path instead')
parser.add_argument('--shell', choices=('powershell.exe', 'pwsh.exe'), default='powershell.exe')
args = parser.parse_args()
shell = shutil.which(args.shell)
require(shell and shutil.which('node'), 'Missing PowerShell or Node.js.')
if args.online:
    os.environ['ACORN_CHECK_ZIP'] = ''
else:
    packages = list(args.directory.resolve().glob('PromptAcorn-v*-win-x64.zip'))
    require(len(packages) == 1, 'Supply a folder with one PromptAcorn-v*-win-x64.zip release.')
    os.environ['ACORN_CHECK_ZIP'] = str(packages[0])

work = root / 'work'
work.mkdir(exist_ok=True)
run_dir = Path(tempfile.mkdtemp(dir=work, prefix='verify-install-'))
print('Test files:', run_dir, flush=True)
os.environ['ACORN_CHECK_DIR'] = str(run_dir)
os.environ['PROMPTACORN_HOME'] = str(run_dir / 'profile')
os.environ['TEMP'] = os.environ['TMP'] = str(run_dir)
desktop_name = 'AcornInstall' + uuid.uuid4().hex
desktop_handle = w.HANDLE(check_windows(user.CreateDesktopW(desktop_name, None, None, 0, 0x1ff, None)))
previous = w.HANDLE(check_windows(user.GetThreadDesktop(kernel.GetCurrentThreadId())))
try:
    # Restrict this verifier's own thread to the private desktop. Never call SwitchDesktop.
    check_windows(user.SetThreadDesktop(desktop_handle))
    fresh, original = verify('fresh')
    time.sleep(1)
    os.environ['ACORN_CHECK_ZIP'] = fresh['Archive']
    again, restored = verify('reinstall')
    require(fresh['Sha256'] == again['Sha256'] and fresh['Executable'] == again['Executable'],
            'Package or executable changed.')
    require(original == restored, 'Reinstallation changed the saved record.')
    result = dict(passed=True, version=fresh['Version'], sha256=fresh['Sha256'], online=args.online,
                  shell=args.shell, freshWindow=True, reinstallWindow=True, windowClose=True,
                  isolatedDesktop=True, profileRetained=True, recordSource='packaged library',
                  shutdown='test job terminated after closing the window')
    output = json.dumps(result, indent=2)
    (run_dir / 'summary.json').write_text(output + '\n', encoding='utf-8')
    print(output)
finally:
    user.SetThreadDesktop(previous)
    user.CloseDesktop(desktop_handle)
