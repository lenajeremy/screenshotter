; The Windows installer, built by scripts/build-windows.mjs, which defines NAME, PRODUCT, VERSION,
; VERSION4 (a.b.c.0), APP_ID, EXE, ARCH, STAGE (the app, staged), SEP (the system's path separator:
; makensis on Windows takes only \ in a file pattern, on a Mac only /), ICON and OUT.
;
; For one person, in %LOCALAPPDATA%\Programs\<name>: no administrator rights, no UAC prompt. Run
; again it updates in place; /S does that silently (the app's updater), and /relaunch then opens the
; new version. The person's boards, settings and keys (in %APPDATA% and Pictures) are never touched,
; by installing or uninstalling.

Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
RequestExecutionLevel user
Name "${PRODUCT}"
Caption "${PRODUCT} Setup"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
InstallDirRegKey HKCU "Software\${NAME}" "InstallDir"
BrandingText " "
ShowInstDetails nevershow
ShowUninstDetails nevershow

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

VIProductVersion "${VERSION4}"
VIAddVersionKey "ProductName" "${PRODUCT}"
VIAddVersionKey "FileDescription" "${PRODUCT} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "${PRODUCT}"
VIAddVersionKey "LegalCopyright" "${PRODUCT}"

!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}"
!define UNINSTALLER "Uninstall ${NAME}.exe"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${PRODUCT}"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; The app has to have quit before its files can be replaced. An update starts as the app quits, so
; it gets 20 seconds; after that a silent install ends it, and one run by hand asks.
!macro CLOSE_APP un
Function ${un}CloseApp
  ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
    Return
  ${EndIf}
  StrCpy $R1 0
  IfSilent 0 +3
    StrCpy $R2 40
    Goto try
  StrCpy $R2 4
  try:
    ClearErrors
    FileOpen $R0 "$INSTDIR\${EXE}" a
    IfErrors busy
    FileClose $R0
    Return
  busy:
    IntOp $R1 $R1 + 1
    ${If} $R1 < $R2
      Sleep 500
      Goto try
    ${EndIf}
    IfSilent kill
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${PRODUCT} is open. Quit it, then choose Retry." IDRETRY retry
    Abort
  retry:
    StrCpy $R1 0
    Goto try
  kill:
    nsExec::Exec 'taskkill /f /t /im "${EXE}"'
    Pop $R0
    Sleep 1500
FunctionEnd
!macroend
!insertmacro CLOSE_APP ""
!insertmacro CLOSE_APP "un."

!macro SUPPORTS EXT
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" "${EXT}" ""
!macroend

Section "Install"
  Call CloseApp
  ReadRegStr $R5 HKCU "${UNINSTALL_KEY}" "DisplayVersion"

  ; A clean copy each time, so nothing an older version had lingers beside this one.
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${STAGE}${SEP}*.*"
  WriteUninstaller "$INSTDIR\${UNINSTALLER}"
  WriteRegStr HKCU "Software\${NAME}" "InstallDir" "$INSTDIR"

  ; The Start menu, and the desktop the first time it's installed by hand. (The app gives both
  ; shortcuts its id, so its window and a pinned shortcut share one taskbar button.)
  CreateShortcut "$SMPROGRAMS\${PRODUCT}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  ${If} $R5 == ""
  ${AndIfNot} ${Silent}
    CreateShortcut "$DESKTOP\${PRODUCT}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  ${EndIf}

  ; Settings › Apps.
  ${GetSize} "$INSTDIR" "/S=0K" $R0 $R1 $R2
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${PRODUCT}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${PRODUCT}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\${UNINSTALLER}"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\${UNINSTALLER}" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" $R0
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1

  ; Notifications show under the app's name and picture.
  WriteRegStr HKCU "Software\Classes\AppUserModelId\${APP_ID}" "DisplayName" "${PRODUCT}"
  WriteRegStr HKCU "Software\Classes\AppUserModelId\${APP_ID}" "IconUri" "$INSTDIR\resources\icon.png"

  ; Open with: pictures, videos and Figma files, as the Mac app opens them from Finder.
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}" "FriendlyAppName" "${PRODUCT}"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  !insertmacro SUPPORTS ".png"
  !insertmacro SUPPORTS ".jpg"
  !insertmacro SUPPORTS ".jpeg"
  !insertmacro SUPPORTS ".webp"
  !insertmacro SUPPORTS ".gif"
  !insertmacro SUPPORTS ".svg"
  !insertmacro SUPPORTS ".mp4"
  !insertmacro SUPPORTS ".mov"
  !insertmacro SUPPORTS ".fig"
  WriteRegStr HKCU "Software\Classes\${NAME}.fig" "" "Figma Document"
  WriteRegStr HKCU "Software\Classes\${NAME}.fig\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${NAME}.fig\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.fig\OpenWithProgids" "${NAME}.fig" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; The app's updater ran this: open the new version.
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/relaunch" $R1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
SectionEnd

Section "Uninstall"
  Call un.CloseApp
  Delete "$SMPROGRAMS\${PRODUCT}.lnk"
  Delete "$DESKTOP\${PRODUCT}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\${NAME}"
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\${APP_ID}"
  DeleteRegKey HKCU "Software\Classes\Applications\${EXE}"
  DeleteRegKey HKCU "Software\Classes\${NAME}.fig"
  DeleteRegValue HKCU "Software\Classes\.fig\OpenWithProgids" "${NAME}.fig"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
