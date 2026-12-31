; Kurulum ekranı: karşılama, kısayol seçimi, bitiş ve kaldırma sayfaları.
!macro customHeader
  LangString tlkWelcomeTitle 1033 "Welcome to TLK Studio"
  LangString tlkWelcomeTitle 1055 "TLK Studio’ya hoş geldin"
  LangString tlkWelcomeText 1033 "Claude, Codex and other AI tools side by side on one canvas.$\r$\n$\r$\nSetup takes about a minute. Your settings and files stay in place when you update.$\r$\n$\r$\nThe program is free. The AI tools use your own accounts."
  LangString tlkWelcomeText 1055 "Claude, Codex ve öteki yapay zekâlar tek tuvalde, yan yana.$\r$\n$\r$\nKurulum yaklaşık bir dakika sürer. Güncellerken ayarların ve dosyaların yerinde kalır.$\r$\n$\r$\nProgram ücretsizdir. Yapay zekâlar kendi hesaplarını kullanır."
  LangString tlkOptTitle 1033 "Shortcuts"
  LangString tlkOptTitle 1055 "Kısayollar"
  LangString tlkOptText 1033 "Choose where you want to open TLK Studio from."
  LangString tlkOptText 1055 "TLK Studio’yu nereden açmak istediğini seç."
  LangString tlkOptDesk 1033 "Add a shortcut to the desktop"
  LangString tlkOptDesk 1055 "Masaüstüne kısayol ekle"
  LangString tlkOptNote 1033 "TLK Studio is always added to the Start menu."
  LangString tlkOptNote 1055 "TLK Studio, Başlat menüsüne her durumda eklenir."
  LangString tlkDoneTitle 1033 "TLK Studio is ready"
  LangString tlkDoneTitle 1055 "TLK Studio hazır"
  LangString tlkDoneText 1033 "On first launch, pick the AI tools you use. If one is not installed yet, you can install it from inside the program."
  LangString tlkDoneText 1055 "İlk açılışta kullandığın yapay zekâları seç. Kurulu olmayanı programın içinden kurabilirsin."
  LangString tlkDoneRun 1033 "Open TLK Studio"
  LangString tlkDoneRun 1055 "TLK Studio’yu aç"
  LangString tlkUnText 1033 "The program was removed. Your files, settings and mods were not deleted. To remove the settings too, delete this folder:$\r$\n$\r$\n$APPDATA\TLK Studio"
  LangString tlkUnText 1055 "Program kaldırıldı. Dosyaların, ayarların ve modların silinmedi. Ayarları da kaldırmak istersen şu klasörü sil:$\r$\n$\r$\n$APPDATA\TLK Studio"
!macroend

!ifndef BUILD_UNINSTALLER
  Var tlkDesk
  Var tlkNoDesk

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "$(tlkWelcomeTitle)"
    !define MUI_WELCOMEPAGE_TEXT "$(tlkWelcomeText)"
    !insertmacro skipPageIfUpdated
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customPageAfterChangeDir
    ; Bu sayfa araya girince şablonun klasör adını düzelten işlevi kurulum sayfasında kalmalı.
    Page custom tlkOptions tlkOptionsLeave
    Function tlkOptions
      ${if} ${isUpdated}
        Abort
      ${endif}
      !insertmacro MUI_HEADER_TEXT "$(tlkOptTitle)" "$(tlkOptText)"
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateCheckbox} 0 6u 100% 12u "$(tlkOptDesk)"
      Pop $tlkDesk
      ${if} $tlkNoDesk != "1"
        ${NSD_Check} $tlkDesk
      ${endif}
      ${NSD_CreateLabel} 0 28u 100% 20u "$(tlkOptNote)"
      Pop $0
      nsDialogs::Show
    FunctionEnd
    Function tlkOptionsLeave
      ${NSD_GetState} $tlkDesk $0
      ${if} $0 == ${BST_CHECKED}
        StrCpy $tlkNoDesk "0"
      ${else}
        StrCpy $tlkNoDesk "1"
      ${endif}
    FunctionEnd
  !macroend

  !macro customInstall
    ${if} $tlkNoDesk == "1"
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
    ${endif}
  !macroend

  !macro customFinishPage
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd
    !define MUI_FINISHPAGE_TITLE "$(tlkDoneTitle)"
    !define MUI_FINISHPAGE_TEXT "$(tlkDoneText)"
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_TEXT "$(tlkDoneRun)"
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !define MUI_FINISHPAGE_LINK "talkdedsec.com"
    !define MUI_FINISHPAGE_LINK_LOCATION "https://talkdedsec.com"
    !insertmacro MUI_PAGE_FINISH
  !macroend
!else
  !macro customUninstallPage
    !define MUI_FINISHPAGE_TEXT "$(tlkUnText)"
  !macroend
!endif
