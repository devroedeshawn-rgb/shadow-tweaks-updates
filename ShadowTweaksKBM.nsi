; Build: makensis ShadowTweaksKBM.nsi   (writes ShadowTweaksKBM-Setup.exe)
Unicode true
!include LogicLib.nsh
!include x64.nsh
!define NAME "Shadow Tweaks KBM"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ShadowTweaksKBM"
!define EDGE "Software\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe"
Name "${NAME}"
OutFile "ShadowTweaksKBM-Setup.exe"
Icon "ShadowTweaksKBM.ico"
UninstallIcon "ShadowTweaksKBM.ico"
RequestExecutionLevel user
; Fixed folder: saved profiles belong to this path, so an update must land in the same place.
InstallDir "$LOCALAPPDATA\Programs\ShadowTweaksKBM"
VIProductVersion "1.1.0.0"
VIAddVersionKey "ProductName" "${NAME}"
VIAddVersionKey "FileDescription" "${NAME} Setup"
VIAddVersionKey "FileVersion" "1.1"
VIAddVersionKey "LegalCopyright" "Shadow Tweaks"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
AutoCloseWindow true

Var Target
Var Args
Var Pc

Section
  SetOutPath "$INSTDIR"
  File "ShadowTweaksKBM.html"
  File "ShadowTweaksKBM.ico"
  ; The number Windows gives this PC. The page makes its PC code from it.
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  ReadRegStr $Pc HKLM "SOFTWARE\Microsoft\Cryptography" "MachineGuid"
  SetRegView lastused
  ${If} $Pc != ""
    FileOpen $0 "$INSTDIR\pc.js" w
    FileWrite $0 "window.KBMPC='$Pc'"
    FileClose $0
  ${EndIf}
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Edge opens the page as an app window. Without Edge it opens in the default browser.
  ReadRegStr $Target HKLM "${EDGE}" ""
  ${If} $Target == ""
    ReadRegStr $Target HKCU "${EDGE}" ""
  ${EndIf}
  ${If} ${FileExists} "$Target"
    StrCpy $Args '"--app=file:///$INSTDIR\ShadowTweaksKBM.html"'
  ${Else}
    StrCpy $Target "$INSTDIR\ShadowTweaksKBM.html"
    StrCpy $Args ""
  ${EndIf}
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$Target" "$Args" "$INSTDIR\ShadowTweaksKBM.ico"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$Target" "$Args" "$INSTDIR\ShadowTweaksKBM.ico"

  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "1.1"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Shadow Tweaks"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\ShadowTweaksKBM.ico"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Function .onInstSuccess
  IfSilent +2
  ExecShell "open" "$DESKTOP\${NAME}.lnk"
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\${NAME}.lnk"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$INSTDIR\ShadowTweaksKBM.html"
  Delete "$INSTDIR\ShadowTweaksKBM.ico"
  Delete "$INSTDIR\pc.js"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
