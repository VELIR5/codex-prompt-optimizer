Unicode True
RequestExecutionLevel user
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "StrFunc.nsh"
${StrStr}
!include "${CLEANUP}"
!define APP "Prompt Lens"
!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\VELIR5.PromptLens"
!define RUNKEY "Software\Microsoft\Windows\CurrentVersion\Run"
Name "Prompt Lens ${VERSION}"
OutFile "${DEST}\Prompt-Lens-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\PromptLens\app"
SetCompressor zlib
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Prompt Lens"
VIAddVersionKey "CompanyName" "VELIR5"
VIAddVersionKey "LegalCopyright" "Copyright VELIR5"
VIAddVersionKey "FileDescription" "Prompt Lens Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
!define MUI_ICON "${LOGO}"
!define MUI_UNICON "${LOGO}"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Prompt Lens.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"

LangString core ${LANG_ENGLISH} "Prompt Lens and offline Studio"
LangString core ${LANG_SIMPCHINESE} "Prompt Lens 和离线模板编辑器"
LangString desktop ${LANG_ENGLISH} "Desktop shortcut"
LangString desktop ${LANG_SIMPCHINESE} "创建桌面快捷方式"
LangString startup ${LANG_ENGLISH} "Start at sign-in"
LangString startup ${LANG_SIMPCHINESE} "登录 Windows 时启动"
LangString close ${LANG_ENGLISH} "Exit Prompt Lens from the tray before continuing."
LangString close ${LANG_SIMPCHINESE} "请先从系统托盘退出 Prompt Lens。"
LangString failed ${LANG_ENGLISH} "Installation could not finish. Check disk space and permissions."
LangString failed ${LANG_SIMPCHINESE} "安装失败，请检查磁盘空间和目录权限。"

!macro CheckRunning
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\PromptLensCompanion") p.r0'
  ${If} $0 P<> 0
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_ICONSTOP|MB_OK "$(close)" /SD IDOK
    SetErrorLevel 10
    Abort
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    SetErrorLevel 11
    Abort
  ${EndIf}
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\PromptLens\app"
  !insertmacro CheckRunning
FunctionEnd

Section "$(core)" MainSection
  SectionIn RO
  SetShellVarContext current
  IfFileExists "$INSTDIR.next\*.*" problem
  IfFileExists "$INSTDIR.previous\*.*" problem
  ClearErrors
  SetOutPath "$INSTDIR.next"
  IfErrors problem
  File /r "${STAGE}\*"
  FileOpen $0 "$INSTDIR.next\installed.marker" w
  FileWrite $0 "${VERSION}"
  FileClose $0
  WriteUninstaller "$INSTDIR.next\Uninstall.exe"
  SetOutPath "$LOCALAPPDATA\Programs\PromptLens"
  IfErrors stageFailed
  ; Keep a previous installation until the new tree has been copied in full.
  StrCpy $1 "$INSTDIR.previous"
  IfFileExists "$INSTDIR\*.*" 0 copy
  IfFileExists "$INSTDIR\scripts\windows-companion.ps1" 0 stageFailed
  ClearErrors
  Rename "$INSTDIR" "$1"
  IfErrors stageFailed
copy:
  ClearErrors
  Rename "$INSTDIR.next" "$INSTDIR"
  IfErrors recover
  CreateShortcut "$SMPROGRAMS\Prompt Lens.lnk" "$INSTDIR\Prompt Lens.exe"
  WriteRegStr HKCU "${APPKEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${APPKEY}" "Publisher" "VELIR5"
  WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\Prompt Lens.exe"
  WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${APPKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
  ReadRegStr $2 HKCU "${RUNKEY}" "PromptLens"
  ${If} $2 != ""
    ${StrStr} $3 $2 "$INSTDIR\"
    ${If} $3 != ""
      DeleteRegValue HKCU "${RUNKEY}" "PromptLens"
    ${EndIf}
  ${EndIf}
  IfFileExists "$1\scripts\windows-companion.ps1" 0 done
  !insertmacro CleanPayload "$1"
  Goto done
recover:
  Rename "$1" "$INSTDIR"
stageFailed:
  !insertmacro CleanPayload "$INSTDIR.next"
problem:
  MessageBox MB_ICONSTOP|MB_OK "$(failed)" /SD IDOK
  SetErrorLevel 12
  Abort
done:
SectionEnd

Section "$(desktop)" DesktopSection
  CreateShortcut "$DESKTOP\Prompt Lens.lnk" "$INSTDIR\Prompt Lens.exe"
SectionEnd
Section /o "$(startup)" StartupSection
  WriteRegStr HKCU "${RUNKEY}" "PromptLens" '"$INSTDIR\Prompt Lens.exe"'
SectionEnd

Function un.onInit
  ${If} $INSTDIR != "$LOCALAPPDATA\Programs\PromptLens\app"
    Abort
  ${EndIf}
  !insertmacro CheckRunning
FunctionEnd
Section "Uninstall"
  SetShellVarContext current
  ReadRegStr $0 HKCU "${RUNKEY}" "PromptLens"
  ${If} $0 == '"$INSTDIR\Prompt Lens.exe"'
    DeleteRegValue HKCU "${RUNKEY}" "PromptLens"
  ${EndIf}
  Delete "$SMPROGRAMS\Prompt Lens.lnk"
  Delete "$DESKTOP\Prompt Lens.lnk"
  DeleteRegKey HKCU "${APPKEY}"
  !insertmacro CleanPayload "$INSTDIR"
  RMDir "$LOCALAPPDATA\Programs\PromptLens"
SectionEnd
