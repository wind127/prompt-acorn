"""Run the Electron quick-capture benchmark on its own non-interactive Windows desktop."""
import ctypes as c
from ctypes import wintypes as w
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import uuid

if sys.platform != 'win32':
    raise SystemExit('This benchmark uses a private Windows desktop.')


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


root = Path(__file__).resolve().parents[1]
electron = root / 'node_modules/electron/dist/electron.exe'
if not electron.exists() or not (root / 'dist/ui/index.html').exists():
    raise SystemExit('Install Electron and run npm run build first.')
work = root / 'work'
work.mkdir(exist_ok=True)
folder = Path(tempfile.mkdtemp(prefix='hotkey-', dir=work))
os.environ['PROMPTACORN_HOME'] = str(folder)
kernel = c.WinDLL('kernel32', use_last_error=True)
user = c.WinDLL('user32', use_last_error=True)
user.CreateDesktopW.restype = w.HANDLE
name = 'AcornTest' + uuid.uuid4().hex
# Never switch to this desktop. No SendInput calls, physical input or clipboard use.
desktop = user.CreateDesktopW(name, None, None, 0, 0x1ff, None)
if not desktop:
    raise c.WinError(c.get_last_error())
try:
    si, info = StartupInfo(), ProcessInfo()
    si.cb, si.desktop = c.sizeof(si), name
    cmd = c.create_unicode_buffer(subprocess.list2cmdline([str(electron), 'scripts/hotkey.cjs']))
    if not kernel.CreateProcessW(str(electron), cmd, None, None, False, 0, None,
                                 str(root), c.byref(si), c.byref(info)):
        raise c.WinError(c.get_last_error())
    kernel.CloseHandle(w.HANDLE(info.thread))
    try:
        if kernel.WaitForSingleObject(w.HANDLE(info.process), 120_000) != 0:
            raise RuntimeError('The benchmark timed out. Report folder: ' + str(folder))
    finally:
        kernel.CloseHandle(w.HANDLE(info.process))
finally:
    user.CloseDesktop(w.HANDLE(desktop))
result = (folder / 'summary.json').read_text(encoding='utf-8')
print(result)
print('Full observations:', folder)
if '"passed": true' not in result:
    sys.exit(1)
