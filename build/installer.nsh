; Kurulum ekranı build/installer içindedir; bu kurulum onun arkasında sessiz çalışır. Burada yalnız kaldırma sayfasının metni var.
!macro customHeader
  LangString tlkUnText 1033 "The program was removed. Your files, settings and mods were not deleted. To remove the settings too, delete this folder:$\r$\n$\r$\n$APPDATA\TLK Studio"
  LangString tlkUnText 1055 "Program kaldırıldı. Dosyaların, ayarların ve modların silinmedi. Ayarları da kaldırmak istersen şu klasörü sil:$\r$\n$\r$\n$APPDATA\TLK Studio"
!macroend

!ifdef BUILD_UNINSTALLER
  !macro customUninstallPage
    !define MUI_FINISHPAGE_TEXT "$(tlkUnText)"
  !macroend
!endif
