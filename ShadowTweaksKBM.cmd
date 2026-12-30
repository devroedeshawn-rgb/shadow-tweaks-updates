@echo off
rem Opens Shadow Tweaks KBM in its own window. Without Microsoft Edge it opens in the default browser.
set "KBM=%~dp0ShadowTweaksKBM.html"
powershell -NoProfile -Command "try { Start-Process msedge -ArgumentList ('--app=' + ([uri]$env:KBM).AbsoluteUri) -ErrorAction Stop } catch { Start-Process -FilePath $env:KBM }"
