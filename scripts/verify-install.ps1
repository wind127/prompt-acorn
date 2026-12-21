#requires -Version 5.1
# Invoked by verify-install.py inside its private desktop and Windows job.
$ErrorActionPreference = 'Stop'
$folder = $env:ACORN_CHECK_DIR
$work = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\work'))
if (!$folder -or [IO.Path]::GetDirectoryName($folder) -ne $work -or
    [IO.Path]::GetFileName($folder) -notmatch '^verify-install-' -or
    $env:PROMPTACORN_HOME -ne (Join-Path $folder 'profile')) {
    throw 'Run python scripts/verify-install.py from the project.'
}
$report = [ordered]@{ passed = $false }
try {
    $result = & (Join-Path $PSScriptRoot 'install.ps1') -Archive $env:ACORN_CHECK_ZIP -InstallDir (Join-Path $folder 'Programs')
    $report.release = $result
    $expected = Join-Path $folder ('Programs\' + $result.Version + '\PromptAcorn.exe')
    if (!$result.WindowConfirmed -or $result.Executable -ne $expected) { throw 'Window or executable mismatch.' }
    $app = Get-Process -Id $result.ProcessId
    $app.Refresh()
    if ($app.Path -ne $expected -or !$result.WindowHandle -or !$app.Responding) { throw 'No responsive app window.' }
    $report.window = $result.WindowHandle
    $report.title = $app.MainWindowTitle
    if (!(Test-Path -LiteralPath (Join-Path $env:PROMPTACORN_HOME 'library.sqlite'))) { throw 'Library missing.' }
    $report.passed = $true
} catch {
    $report.error = $_.Exception.Message
    $report.where = $_.ScriptStackTrace
}
$report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $folder ($env:ACORN_CHECK_PHASE + '.json')) -Encoding UTF8
if (!$report.passed) { exit 1 }
