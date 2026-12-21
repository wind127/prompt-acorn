Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SilentInstall silent
AutoCloseWindow true
CRCCheck force
SetCompressor zlib

Name "PromptAcorn"
OutFile "${OUTPUT}"
Icon "${ICON}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "PromptAcorn"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "PromptAcorn"
VIAddVersionKey "CompanyName" "PromptAcorn contributors"
VIAddVersionKey "LegalCopyright" "Copyright 2026 PromptAcorn contributors"

Section
  ; NSIS owns this per-launch directory and removes it on exit. The app
  ; keeps its library in AppData, independent of the executable location.
  InitPluginsDir
  SetOutPath "$PLUGINSDIR\App"
  File /r "${PAYLOAD}\*"
  ClearErrors
  ExecWait '"$PLUGINSDIR\App\PromptAcorn.exe"' $0
  IfErrors failed
  SetOutPath "$TEMP"
  ; Electron's GPU and renderer processes can briefly outlive the main
  ; process after an interruption. Let them release their mapped files
  ; before NSIS cleans up the private runtime.
  Sleep 2500
  SetErrorLevel $0
  Quit

  failed:
  SetOutPath "$TEMP"
  MessageBox MB_OK|MB_ICONSTOP "PromptAcorn could not start. Check that you are using 64-bit Windows and can run apps from your temporary folder."
  SetErrorLevel 1
SectionEnd
