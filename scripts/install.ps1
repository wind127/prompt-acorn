#requires -Version 5.1
[CmdletBinding()]
param(
    [string] $Archive,
    [string] $Checksums,
    [string] $InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\PromptAcorn'),
    [switch] $NoLaunch
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or $architecture -ne 'AMD64') {
    throw 'This package requires Windows x64.'
}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Get-AcornLocalPath([string] $Path) {
    $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    if ($full -notmatch '^[A-Za-z]:\\') { throw 'Choose a path on a local drive.' }
    return [IO.Path]::GetFullPath($full)
}

function Confirm-AcornInstallation([IO.Compression.ZipArchive] $Zip, [string] $Directory) {
    # Reuse only an intact installation of this exact release. Never repair in place.
    $conflict = "Existing installation differs from the ZIP. Choose another -InstallDir. Kept $Directory"
    $pending = [Collections.Generic.Stack[string]]::new()
    $pending.Push($Directory)
    $files = 0
    while ($pending.Count) {
        $item = Get-Item -LiteralPath $pending.Pop() -Force
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw $conflict }
        if ($item.PSIsContainer) {
            foreach ($child in (Get-ChildItem -LiteralPath $item.FullName -Force)) { $pending.Push($child.FullName) }
        } else {
            $files++
        }
    }
    foreach ($entry in $Zip.Entries) {
        if (!$entry.Name) { continue }
        $file = Join-Path $Directory $entry.FullName
        if (![IO.File]::Exists($file)) { throw $conflict }
        $reader = $entry.Open()
        try { $expected = (Get-FileHash -InputStream $reader -Algorithm SHA256).Hash }
        finally { $reader.Dispose() }
        if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) { throw $conflict }
        $files--
    }
    if ($files -ne 0) { throw $conflict }
}

function Receive-AcornPackage {
    param([uri] $Uri, [long] $Bytes, [string] $OutputPath)
    # Bounded parallelism keeps a slow connection from forcing a restart of the entire ZIP.
    # Fail closed on an unexpected response. The caller can still try a single GET.
    Add-Type -AssemblyName System.Net.Http
    $chunk = 4MB
    $client = [Net.Http.HttpClient]::new()
    $client.Timeout = [TimeSpan]::FromMinutes(3)
    $client.MaxResponseContentBufferSize = $chunk
    $client.DefaultRequestHeaders.UserAgent.ParseAdd('PromptAcorn-Installer/1.0')
    $pending = [Collections.Generic.Queue[object]]::new()
    $next = 0L
    $written = 0L
    $output = [IO.File]::Open($OutputPath, 'CreateNew', 'Write', 'None')
    try {
        while ($written -lt $Bytes) {
            while ($pending.Count -lt 6 -and $next -lt $Bytes) {
                $last = [Math]::Min([long]($next + $chunk - 1), [long]($Bytes - 1))
                $request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Get, $Uri)
                $request.Headers.Range = [Net.Http.Headers.RangeHeaderValue]::new($next, $last)
                $pending.Enqueue(@{ From=$next; To=$last; Request=$request; Task=$client.SendAsync($request) })
                $next = $last + 1
            }
            $part = $pending.Dequeue()
            for ($attempt = 1; $attempt -le 3; $attempt++) {
                $response = $null
                try {
                    $response = $part.Task.GetAwaiter().GetResult()
                    $range = $response.Content.Headers.ContentRange
                    if ([int]$response.StatusCode -ne 206 -or $range.From -ne $written -or
                        $range.To -ne $part.To -or $range.Length -ne $Bytes) { throw 'Unexpected byte range.' }
                    $data = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
                    if ($data.Length -ne $part.To - $written + 1) { throw 'Incomplete response.' }
                    break
                } catch {
                    if ($attempt -eq 3 -or ($response -and [int]$response.StatusCode -eq 200)) { throw }
                    Start-Sleep -Seconds $attempt
                } finally {
                    if ($response) { $response.Dispose() }
                    $part.Request.Dispose()
                }
                $part.Request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Get, $Uri)
                $part.Request.Headers.Range = [Net.Http.Headers.RangeHeaderValue]::new($part.From, $part.To)
                $part.Task = $client.SendAsync($part.Request)
            }
            $output.Write($data, 0, $data.Length)
            $written += $data.Length
        }
    } finally {
        $output.Dispose()
        $client.Dispose()
        foreach ($part in $pending) { $part.Request.Dispose() }
    }
}

$root = Get-AcornLocalPath $InstallDir
if (!$Archive) {
    if ($Checksums) { throw '-Checksums requires -Archive.' }
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/wind127/prompt-acorn/releases/latest' -UseBasicParsing -TimeoutSec 30
    $tag = [string]$release.tag_name
    if ($release.prerelease -or $release.draft -or $tag -cnotmatch '^v[0-9]+\.[0-9]+\.[0-9]+$') {
        throw 'No stable PromptAcorn release found.'
    }
    $name = "PromptAcorn-$tag-win-x64.zip"
    $base = "https://github.com/wind127/prompt-acorn/releases/download/$tag"
    $cache = Join-Path ([IO.Path]::GetTempPath()) ('PromptAcorn-' + [guid]::NewGuid())
    [void][IO.Directory]::CreateDirectory($cache)
    foreach ($asset in @('SHA256SUMS.txt', $name)) {
        if ($release.assets.name -cnotcontains $asset) { throw "Missing release file $asset" }
        $info = $release.assets | Where-Object { $_.name -ceq $asset }
        if ($asset -ceq $name -and $info.size -gt 8MB) {
            try {
                $partPath = Join-Path $cache "$name.partial"
                Receive-AcornPackage "$base/$asset" $info.size $partPath
                [IO.File]::Move($partPath, (Join-Path $cache $asset))
                continue
            } catch {
                Write-Verbose 'Parallel download unavailable. Retrying with a single connection.'
            }
        }
        try {
            Invoke-WebRequest -Uri "$base/$asset" -OutFile (Join-Path $cache $asset) -UseBasicParsing -TimeoutSec 1800
        } catch {
            throw "Download interrupted. Get $name and SHA256SUMS.txt from the $tag release, then rerun with -Archive and the ZIP path."
        }
    }
    $Archive = Join-Path $cache $name
}

$Archive = Get-AcornLocalPath $Archive
$name = [IO.Path]::GetFileName($Archive)
if ($name -cnotmatch '^PromptAcorn-(v[0-9]+\.[0-9]+\.[0-9]+)-win-x64\.zip$') {
    throw 'Use the original release file name, such as PromptAcorn-v1.0.0-win-x64.zip.'
}
$version = $Matches[1]
if (!$Checksums) { $Checksums = Join-Path ([IO.Path]::GetDirectoryName($Archive)) 'SHA256SUMS.txt' }
$pattern = '^\s*([a-fA-F0-9]{64})\s+\*?' + [regex]::Escape($name) + '\s*$'
$hashes = @(foreach ($line in [IO.File]::ReadAllLines((Get-AcornLocalPath $Checksums))) {
    if ($line -cmatch $pattern) { $Matches[1] }
})
if ($hashes.Count -ne 1) { throw "Expected one SHA256SUMS.txt entry for $name." }

$destination = Join-Path $root $version
foreach ($dataPath in @((Join-Path $env:APPDATA 'PromptAcorn'), $env:PROMPTACORN_HOME)) {
    if (!$dataPath) { continue }
    $folder = (Get-AcornLocalPath $dataPath).TrimEnd('\') + '\'
    if (($destination + '\').StartsWith($folder, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Choose an -InstallDir outside the data directory.'
    }
}
$exe = Join-Path $destination 'PromptAcorn.exe'
$stream = [IO.File]::OpenRead($Archive)
try {
    $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
    if ($hash -ne $hashes[0]) { throw 'SHA-256 mismatch. Download both files from the same release.' }
    $stream.Position = 0
    $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Read, $true)
    try {
        $paths = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        foreach ($entry in $zip.Entries) {
            $relative = $entry.FullName.Replace('\', '/').TrimEnd('/')
            if (!$relative -or $relative -match '(^|/)\.{1,2}(/|$)|^/|:|//|[. ](/|$)' -or !$paths.Add($relative)) {
                throw 'Invalid ZIP entry path.'
            }
        }
        if (!$paths.Contains('PromptAcorn.exe')) { throw 'Expected PromptAcorn.exe at the root of the ZIP.' }
        if (Test-Path -LiteralPath $destination) {
            Confirm-AcornInstallation $zip $destination
        } else {
            # Keep incomplete extractions separate. Move only our new version into place.
            $stage = Join-Path $root ('.unpacking-' + [guid]::NewGuid())
            [void][IO.Directory]::CreateDirectory($stage)
            [IO.Compression.ZipFileExtensions]::ExtractToDirectory($zip, $stage)
            $stagedExe = Join-Path $stage 'PromptAcorn.exe'
            if (![IO.File]::Exists($stagedExe)) { throw 'Executable missing after extraction.' }
            if (Get-Item -LiteralPath $Archive -Stream Zone.Identifier -ErrorAction SilentlyContinue) {
                $zone = Get-Content -LiteralPath $Archive -Stream Zone.Identifier -Raw
                Set-Content -LiteralPath $stagedExe -Stream Zone.Identifier -Value $zone -NoNewline
            }
            [IO.Directory]::Move($stage, $destination)
        }
    } finally { $zip.Dispose() }
} finally { $stream.Dispose() }

$confirmed = $false
$processId = $null
$windowHandle = [IntPtr]::Zero
if (!$NoLaunch) {
    $session = [Diagnostics.Process]::GetCurrentProcess().SessionId
    $running = @(Get-Process -Name PromptAcorn -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session })
    if ($running | Where-Object { $_.Path -ne $exe }) {
        throw "Another PromptAcorn version is running. Quit it from the tray when ready, then open $exe"
    }
    $app = Start-Process -FilePath $exe -WorkingDirectory $destination -PassThru
    $timeout = [Diagnostics.Stopwatch]::StartNew()
    do {
        Start-Sleep -Milliseconds 250
        foreach ($candidate in (@($app) + $running)) {
            $candidate.Refresh()
            if ($candidate.HasExited) { continue }
            if ($candidate.MainWindowTitle -like '*PromptAcorn*') {
                $windowHandle = $candidate.MainWindowHandle
            } elseif ($timeout.Elapsed.TotalSeconds -ge 2) {
                # An IME overlay may be the first window reported by .NET.
                # Check only visible windows owned by this instance.
                if (!('AcornInstallWindow' -as [type])) {
                    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class AcornInstallWindow {
    delegate bool Visitor(IntPtr window, IntPtr state);
    [DllImport("user32")] static extern bool EnumWindows(Visitor visitor, IntPtr state);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder title, int size);
    public static IntPtr Find(uint process) {
        IntPtr match = IntPtr.Zero;
        EnumWindows(delegate(IntPtr window, IntPtr state) {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != process || !IsWindowVisible(window)) return true;
            var title = new StringBuilder(256);
            GetWindowText(window, title, title.Capacity);
            if (!title.ToString().Contains("PromptAcorn")) return true;
            match = window;
            return false;
        }, IntPtr.Zero);
        return match;
    }
}
'@
                }
                $windowHandle = [AcornInstallWindow]::Find($candidate.Id)
            }
            if ($windowHandle -ne [IntPtr]::Zero) {
                $processId = $candidate.Id
                $confirmed = $true
                break
            }
        }
    } until ($confirmed -or $timeout.Elapsed.TotalSeconds -ge 30)
    if (!$confirmed) { throw "Installed at $exe but no PromptAcorn window was confirmed. Check Windows messages." }
}

[pscustomobject]@{
    Version = $version
    Executable = $exe
    Archive = $Archive
    Sha256 = $hash
    ProcessId = $processId
    WindowHandle = $windowHandle.ToInt64()
    WindowConfirmed = $confirmed
}
