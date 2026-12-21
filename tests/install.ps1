#requires -Version 5.1
# Only synthetic ZIP files are used. Never launch the placeholder executable.
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot '..\scripts\install.ps1'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('acorn test [' + [guid]::NewGuid() + ']')
[void][IO.Directory]::CreateDirectory($fixture)
$root = Join-Path $fixture 'My Programs'
$originalHome = $env:PROMPTACORN_HOME
$env:PROMPTACORN_HOME = Join-Path $fixture 'Existing data'
[void][IO.Directory]::CreateDirectory($env:PROMPTACORN_HOME)
$database = Join-Path $env:PROMPTACORN_HOME 'library.sqlite'
[IO.File]::WriteAllText($database, 'existing data')
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function New-TestPackage([string] $Version, [string] $Entry = 'PromptAcorn.exe') {
    $name = "PromptAcorn-$Version-win-x64.zip"
    $archive = Join-Path $fixture $name
    $zip = [IO.Compression.ZipFile]::Open($archive, [IO.Compression.ZipArchiveMode]::Create)
    try {
        [void]$zip.CreateEntry('resources/')
        foreach ($path in @($Entry, 'resources/app/package.json')) {
            $writer = [IO.StreamWriter]::new($zip.CreateEntry($path).Open())
            try { $writer.Write($Version) } finally { $writer.Dispose() }
        }
    } finally { $zip.Dispose() }
    $digest = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText((Join-Path $fixture 'SHA256SUMS.txt'), "$digest  $name")
    return $archive
}

function Assert-AcornFailure([scriptblock] $Run, [string] $Expected) {
    try { & $Run } catch {
        if ($_.Exception.Message -notlike "*$Expected*") { throw }
        return
    }
    throw "Expected an error containing $Expected"
}

# Simulate only the two network operations, including GitHub release selection.
function Invoke-RestMethod([string] $Uri, [switch] $UseBasicParsing, [int] $TimeoutSec) {
    if ($Uri -ne 'https://api.github.com/repos/wind127/prompt-acorn/releases/latest') { throw 'Unexpected API URL.' }
    return @{
        prerelease=$preview; draft=$false; tag_name='v2.0.0'
        assets=@(@{name='SHA256SUMS.txt'}, @{name='PromptAcorn-v2.0.0-win-x64.zip'})
    }
}

function Invoke-WebRequest([string] $Uri, [string] $OutFile, [switch] $UseBasicParsing, [int] $TimeoutSec) {
    $asset = [IO.Path]::GetFileName($OutFile)
    if ($Uri -ne "https://github.com/wind127/prompt-acorn/releases/download/v2.0.0/$asset") { throw "Unexpected asset URL $Uri" }
    if ($TimeoutSec -lt 1800) { throw 'Insufficient time allowed for large downloads.' }
    if ($interrupt -and $asset.EndsWith('.zip')) { throw 'Download timed out.' }
    [IO.File]::Copy((Join-Path $fixture $asset), $OutFile)
}

function Get-Process([string] $Name, [string] $ErrorAction) {
    if ($oldVersion) { return [pscustomobject]@{ SessionId=[Diagnostics.Process]::GetCurrentProcess().SessionId; Path=$oldVersion } }
}

function Start-Process([string] $FilePath, [string] $WorkingDirectory, [switch] $PassThru) {
    if (!$expectedExe -or $expectedExe -ne $FilePath) { throw 'Unexpected launch attempt.' }
    $window = [pscustomobject]@{ HasExited=$false; MainWindowHandle=[IntPtr]42; MainWindowTitle='PromptAcorn'; Id=12345 }
    $window | Add-Member -MemberType ScriptMethod -Name Refresh -Value {}
    return $window
}

try {
    $zip1 = New-TestPackage 'v1.0.0'
    $first = & $installer -Archive $zip1 -InstallDir $root -NoLaunch
    if ($first.Version -ne 'v1.0.0' -or $first.WindowConfirmed -or [IO.File]::ReadAllText($first.Executable) -ne 'v1.0.0') {
        throw 'Offline extraction failed.'
    }
    $again = & $installer -Archive $zip1 -InstallDir $root -NoLaunch
    if ($again.Executable -ne $first.Executable) { throw 'Reinstall did not reuse the verified version.' }
    $expectedExe = $first.Executable
    $started = & $installer -Archive $zip1 -InstallDir $root
    if (!$started.WindowConfirmed -or $started.ProcessId -ne 12345) { throw 'Window verification failed.' }
    $expectedExe = $null
    $oldVersion = 'C:\Example\PromptAcorn.exe'
    Assert-AcornFailure { & $installer -Archive $zip1 -InstallDir $root } 'Another PromptAcorn version'
    $oldVersion = $null
    Assert-AcornFailure { & $installer -Archive $zip1 -InstallDir $env:PROMPTACORN_HOME -NoLaunch } 'data directory'
    $preview = $true
    Assert-AcornFailure { & $installer -InstallDir $root -NoLaunch } 'stable'
    $preview = $false
    $zip2 = New-TestPackage 'v2.0.0'
    $interrupt = $true
    Assert-AcornFailure { & $installer -InstallDir $root -NoLaunch } 'rerun with -Archive'
    $interrupt = $false
    $second = & $installer -InstallDir $root -NoLaunch
    if ($second.Version -ne 'v2.0.0' -or [IO.File]::ReadAllText($second.Executable) -ne 'v2.0.0' -or
        [IO.File]::ReadAllText($first.Executable) -ne 'v1.0.0') { throw 'Side-by-side upgrade failed.' }
    [IO.File]::WriteAllText($second.Executable, 'kept local file')
    Assert-AcornFailure { & $installer -Archive $zip2 -InstallDir $root -NoLaunch } 'differs'
    if ([IO.File]::ReadAllText($second.Executable) -ne 'kept local file') { throw 'An existing file changed.' }
    $zip3 = New-TestPackage 'v3.0.0'
    $manifest = Join-Path $fixture 'SHA256SUMS.txt'
    $line = [IO.File]::ReadAllText($manifest)
    [IO.File]::WriteAllLines($manifest, @($line,$line))
    Assert-AcornFailure { & $installer -Archive $zip3 -Checksums $manifest -InstallDir $root -NoLaunch } 'Expected one'
    [IO.File]::WriteAllText($manifest, $line)
    [IO.File]::AppendAllText($zip3, 'bad bytes')
    Assert-AcornFailure { & $installer -Archive $zip3 -InstallDir $root -NoLaunch } 'SHA-256 mismatch'
    if (Test-Path -LiteralPath (Join-Path $root 'v3.0.0')) { throw 'Damaged ZIP was extracted.' }
    $zip4 = New-TestPackage 'v4.0.0' 'nested/PromptAcorn.exe'
    Assert-AcornFailure { & $installer -Archive $zip4 -InstallDir $root -NoLaunch } 'at the root'
    $zip5 = New-TestPackage 'v5.0.0' '../outside.txt'
    Assert-AcornFailure { & $installer -Archive $zip5 -InstallDir $root -NoLaunch } 'Invalid ZIP entry path'
    if ([IO.File]::ReadAllText($database) -ne 'existing data') { throw 'Data directory was modified.' }
    'PASS offline install, reuse, simulated release and launch, upgrade, conflict handling, checksum and path checks, preserved data.'
} finally {
    $env:PROMPTACORN_HOME = $originalHome
}
