"""Exercise a real single-file release twice on a private Windows desktop.

Run python scripts/verify-single.py [path-to-exe]. Node.js is used by the test
to create and inspect data. Only Windows directories are on the launcher's PATH.
"""
import argparse
import ctypes as c
from ctypes import wintypes as w
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import uuid
import zipfile

if sys.platform != 'win32':
    raise SystemExit('Requires Windows x64 and Node.js 22.17 or later.')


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
kernel.CreateJobObjectW.restype = kernel.OpenProcess.restype = kernel.CreateFileW.restype = w.HANDLE
user.CreateDesktopW.restype = user.GetThreadDesktop.restype = w.HANDLE
TIMEOUT = 258
TEST_EXIT = 23


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def checked(ok):
    if not ok:
        raise c.WinError(c.get_last_error())
    return ok


def stream_hash(handle):
    result = sha256()
    for data in iter(lambda: handle.read(1024 * 1024), b''):
        result.update(data)
    return result.hexdigest()


def digest(path):
    with path.open('rb') as handle:
        return stream_hash(handle)


def compare_to_zip(directory):
    files = {p.relative_to(directory).as_posix(): p for p in directory.rglob('*') if p.is_file()}
    with zipfile.ZipFile(args.zip) as package:
        entries = [entry for entry in package.infolist() if not entry.is_dir()]
        names = {entry.filename.replace('\\', '/') for entry in entries}
        require(len(entries) == len(names), 'The ZIP contains duplicate file names.')
        require(names == set(files), 'Runtime and ZIP file sets differ: ' + str(names ^ set(files)))
        for entry in entries:
            name = entry.filename.replace('\\', '/')
            with package.open(entry) as stream:
                require(stream_hash(stream) == digest(files[name]), 'SHA-256 mismatch for ' + name)
    return len(files)


def fixture(module, action):
    # The old ZIP's own Library writes the initial record. The extracted EXE's
    # Library reads it, then writes a second record on a separate connection.
    code = """
const { Library } = require(process.argv[1])
const assert = require('node:assert/strict')
const db = new Library(require('node:path').join(process.env.PROMPTACORN_HOME, 'library.sqlite'))
const stage = process.argv[2]
if (stage === 'seed') {
  assert.equal(db.list().length, 0)
  const one = db.create('旧版资料 / 别猜负责人')
  db.update(one.id, {title:'Meeting tasks', body:'Read {{notes}}', group:'Work', tags:['test'], starred:true})
}
const old = db.list('别猜')
assert.equal(old.length, 1)
assert.equal(db.get(old[0].id).versions[0].body, '旧版资料 / 别猜负责人')
if (stage === 'first') db.create('Second record / 新增记录')
assert.equal(db.list().length, stage === 'seed' ? 1 : 2)
const records = db.list().map(x => db.get(x.id)).sort((a, b) => a.created - b.created)
db.close()
process.stdout.write(JSON.stringify(records))
"""
    run = subprocess.run([node, '--no-warnings', '-e', code, str(module), action],
                         cwd=folder, capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW,
                         env=dict(os.environ, TEMP=str(folder), TMP=str(folder)), timeout=30)
    require(run.returncode == 0, run.stderr.decode(errors='replace'))
    return json.loads(run.stdout)


def launch(job, desktop):
    si, info = StartupInfo(), ProcessInfo()
    si.cb, si.desktop = c.sizeof(si), desktop
    cmd = c.create_unicode_buffer(subprocess.list2cmdline([str(executable)]))
    # Start with no arguments and attach to a new job before any child can run.
    checked(kernel.CreateProcessW(str(executable), cmd, None, None, False, 0x4, None,
                                  str(downloads), c.byref(si), c.byref(info)))
    process = w.HANDLE(info.process)
    try:
        if not kernel.AssignProcessToJobObject(job, process):
            reason = c.WinError(c.get_last_error())
            kernel.TerminateProcess(process, 1)
            raise reason
        require(kernel.ResumeThread(w.HANDLE(info.thread)) != -1, 'Could not start the launcher.')
        return process
    except Exception:
        kernel.CloseHandle(process)
        raise
    finally:
        kernel.CloseHandle(w.HANDLE(info.thread))


def visible_main(desktop):
    matches = []

    @c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def inspect(hwnd, _):
        window = w.HWND(hwnd)
        if user.IsWindowVisible(window):
            title, cls = c.create_unicode_buffer(256), c.create_unicode_buffer(128)
            user.GetWindowTextW(window, title, len(title))
            user.GetClassNameW(window, cls, len(cls))
            if cls.value.startswith('Chrome_WidgetWin_') and 'PromptAcorn' in title.value:
                matches.append(window)
        return True

    # A newly created desktop has no windows during silent extraction.
    c.set_last_error(0)
    if not user.EnumDesktopWindows(desktop, inspect, 0) and c.get_last_error():
        raise c.WinError(c.get_last_error())
    return matches[0] if matches else None


def window_process(window, job, temp):
    pid = w.DWORD()
    checked(user.GetWindowThreadProcessId(window, c.byref(pid)))
    process = w.HANDLE(checked(kernel.OpenProcess(0x101001, False, pid.value)))
    try:
        member = w.BOOL()
        checked(kernel.IsProcessInJob(process, job, c.byref(member)))
        require(member.value, 'The window does not belong to the isolated test job.')
        path = c.create_unicode_buffer(32768)
        size = w.DWORD(len(path))
        checked(kernel.QueryFullProcessImageNameW(process, 0, path, c.byref(size)))
        app = Path(path.value).resolve()
        require(app.name.lower() == 'promptacorn.exe' and temp.resolve() in app.parents,
                'Unexpected runtime location: ' + str(app))
        return process, app
    except Exception:
        kernel.CloseHandle(process)
        raise


def require_only_exe():
    require(list(downloads.iterdir()) == [executable], 'The launcher wrote files alongside the download.')


def hide(window):
    checked(user.PostMessageW(window, 0x0010, 0, 0))
    deadline = time.monotonic() + 5
    while user.IsWindowVisible(window) and time.monotonic() < deadline:
        time.sleep(0.1)
    require(not user.IsWindowVisible(window), 'Main window did not hide or close.')


def reopen(job, desktop, window, temp):
    # Start the exact same file in the same environment while the app is hidden.
    existing = set(temp.iterdir())
    extraction_dirs = set()
    start = time.monotonic()
    visible_ms = None
    launcher = launch(job, desktop_name)
    try:
        deadline = time.monotonic() + 120
        while kernel.WaitForSingleObject(launcher, 50) == TIMEOUT:
            require(time.monotonic() < deadline, 'Second launcher did not exit.')
            if visible_ms is None and user.IsWindowVisible(window):
                visible_ms = round((time.monotonic() - start) * 1000)
            require_only_exe()
            for child in set(temp.iterdir()) - existing:
                if (child / 'App').is_dir():
                    extraction_dirs.add(child)
        code = w.DWORD()
        checked(kernel.GetExitCodeProcess(launcher, c.byref(code)))
        require(code.value == 0, 'Second launcher returned ' + str(code.value))
        require(extraction_dirs, 'Could not observe the second extraction directory.')
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if user.IsWindowVisible(window):
                if visible_ms is None:
                    visible_ms = round((time.monotonic() - start) * 1000)
                if not any(p.exists() for p in extraction_dirs):
                    break
            time.sleep(0.05)
        current = visible_main(desktop)
        require(current and current.value == window.value, 'Did not reopen the same PromptAcorn window.')
        require(visible_ms is not None, 'Could not time window reactivation.')
        require(not any(p.exists() for p in extraction_dirs), 'Second launcher left its runtime behind.')
        print('Second launcher exited normally and removed its runtime.', flush=True)
        return dict(sameWindow=True, windowMs=visible_ms, launcherExit=code.value, runtimeFolderRemoved=True)
    finally:
        kernel.CloseHandle(launcher)


def verify(phase, desktop):
    temp = folder / ('temp-' + phase)
    temp.mkdir()
    os.environ['TEMP'] = os.environ['TMP'] = str(temp)
    job = w.HANDLE(checked(kernel.CreateJobObjectW(None, None)))
    launcher = process = None
    try:
        require_only_exe()
        start = time.monotonic()
        launcher = launch(job, desktop_name)
        window = None
        while time.monotonic() - start < 120:
            require(kernel.WaitForSingleObject(launcher, 100) == TIMEOUT, 'Launcher left before showing the app.')
            require_only_exe()
            window = visible_main(desktop)
            if window:
                break
        require(window, 'No PromptAcorn window appeared on the private desktop.')
        elapsed = round((time.monotonic() - start) * 1000)
        process, app = window_process(window, job, temp)
        print(phase, 'window appeared in', elapsed, 'ms.', flush=True)
        checked_files = compare_to_zip(app.parent) if phase == 'first' else None
        if checked_files:
            print('Verified SHA-256 for', checked_files, 'files against the ZIP.', flush=True)
        # Check that the live app actually holds the test database open before
        # connecting from the verification helper.
        db = str(profile / 'library.sqlite')
        probe = kernel.CreateFileW(db, 0x80000000, 0, None, 3, 0, None)
        if probe != w.HANDLE(-1).value:
            kernel.CloseHandle(w.HANDLE(probe))
            raise RuntimeError('The app did not open the seeded profile.')
        require(c.get_last_error() == 32, 'Expected a sharing violation on the open test library.')
        records = fixture(app.parent / 'resources/app/dist/library.js', phase)
        require_only_exe()
        # WM_CLOSE hides to tray. This desktop has no Explorer notification
        # area. End only the checked Electron child and observe the launcher.
        hide(window)
        if phase == 'first':
            duplicate = reopen(job, desktop, window, temp)
            hide(window)
        forced = kernel.WaitForSingleObject(process, 500) == TIMEOUT
        if forced:
            checked(kernel.TerminateProcess(process, TEST_EXIT))
        require(kernel.WaitForSingleObject(process, 10000) == 0, 'Electron did not exit.')
        kernel.CloseHandle(process)
        process = None
        require(kernel.WaitForSingleObject(launcher, 30000) == 0, 'Launcher did not exit.')
        code = w.DWORD()
        checked(kernel.GetExitCodeProcess(launcher, c.byref(code)))
        require(code.value in (0, TEST_EXIT), 'Unexpected launcher exit code ' + str(code.value))
        deadline = time.monotonic() + 10
        while app.parent.exists() and time.monotonic() < deadline:
            time.sleep(0.2)
        leftovers = [p.relative_to(temp).as_posix() for p in temp.rglob('*') if p.is_file()]
        require(not app.parent.exists(), 'Runtime directory was not removed: ' + str(leftovers[:10]))
        print(phase, 'runtime removed. Launcher exit code', code.value, flush=True)
        require_only_exe()
        checks = dict(windowMs=elapsed, windowClosed=True, forcedChildExit=forced,
                      launcherExit=code.value, runtimeFolderRemoved=True,
                      temporaryFilesRemaining=len(leftovers))
        if checked_files:
            checks['zipFilesVerifiedSha256'] = checked_files
            checks['reopenFromTray'] = duplicate
        return records, checks
    finally:
        kernel.TerminateJobObject(job, 1)
        for handle in (process, launcher, job):
            if handle:
                kernel.CloseHandle(handle)


root = Path(__file__).resolve().parents[1]
version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
base = root / 'release' / ('PromptAcorn-v' + version + '-win-x64')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('exe', type=Path, nargs='?', default=Path(str(base) + '-fast.exe'))
parser.add_argument('--zip', type=Path, default=Path(str(base) + '.zip'),
                    help='release ZIP used for the existing database and per-file SHA-256 comparisons')
args = parser.parse_args()
node = shutil.which('node')
require(node and args.exe.is_file(), 'Supply the release EXE and install Node.js for the test helper.')
require(args.zip.is_file(), 'Supply the matching release ZIP.')
work = root / 'work'
work.mkdir(exist_ok=True)
folder = Path(tempfile.mkdtemp(dir=work, prefix='verify-single-'))
print('Test files:', folder, flush=True)
downloads, profile = folder / '下载 文件', folder / '旧版 资料'
downloads.mkdir()
profile.mkdir()
executable = downloads / args.exe.name
shutil.copy2(args.exe, executable)
package_hash = digest(args.exe)
require(digest(executable) == package_hash, 'Copy failed.')
os.environ['PROMPTACORN_HOME'] = str(profile)
os.environ['PATH'] = os.environ['SystemRoot'] + '\\System32;' + os.environ['SystemRoot']
os.environ['TEMP'] = os.environ['TMP'] = str(folder)
seed = folder / 'seed.cjs'
with zipfile.ZipFile(args.zip) as package:
    seed.write_bytes(package.read('resources/app/dist/library.js'))
before = fixture(seed, 'seed')
desktop_name = 'AcornSingle' + uuid.uuid4().hex
desktop = w.HANDLE(checked(user.CreateDesktopW(desktop_name, None, None, 0, 0x1ff, None)))
previous = w.HANDLE(checked(user.GetThreadDesktop(kernel.GetCurrentThreadId())))
try:
    # The verifier thread can only interact with its own non-interactive
    # desktop. Never activate it or send global keyboard or mouse events.
    checked(user.SetThreadDesktop(desktop))
    first_data, first = verify('first', desktop)
    require(first_data[:1] == before, 'Initial launch changed existing prompt data.')
    second_data, second = verify('second', desktop)
    require(second_data == first_data, 'A prompt or revision changed on relaunch.')
    require(package_hash == digest(executable), 'The downloaded EXE changed.')
    report = dict(passed=True, sha256=package_hash, zipSha256=digest(args.zip), privateDesktop=True, onlyExe=True,
                  noUserInput=True, unicodePaths=True, seededFromZip=True,
                  appHeldDatabase=True, dataRetained=True, writesFrom='packaged Library helper',
                  first=first, second=second)
    output = json.dumps(report, indent=2)
    (folder / 'summary.json').write_text(output + '\n', encoding='utf-8')
    print(output)
finally:
    user.SetThreadDesktop(previous)
    user.CloseDesktop(desktop)
