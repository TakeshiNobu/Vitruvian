VITRUVIAN - A Warframe Companion

RUN IT
  Double-click vitruvian.exe. No Python, no browser, no console window.
  Keep the whole folder together: the .exe needs WebView2Loader.dll beside it,
  and it reads and writes the data folder next to it.
  Windows may warn "Windows protected your PC" because the file is not code-signed.
  Choose "More info" then "Run anyway".
  It uses Microsoft's WebView2, which is part of Windows 11 and up-to-date Windows 10.

UPDATING THE APP
  About page, "Check for app update", then "Install". Close and reopen.
  The previous version is kept as vitruvian.old.exe. To roll back, close the app,
  delete vitruvian.exe and rename vitruvian.old.exe to vitruvian.exe.

BRING YOUR OLD BUILDS OVER
  Copy the "builds" folder from your old ArsenalPlanner folder into this folder.

WHAT IT TOUCHES
  Only its own folder, plus downloads of community game data (once a day at start)
  and live world info and news headlines from Digital Extremes' public feed, with
  api.warframestat.us as backup. Opening News also loads patch notes from the
  official forum (forums.warframe.com) and pictures from warframe.com.
  It never reads, launches or changes Warframe.

WHILE GAMING
  While the window can be seen, the ticker keeps scrolling and live info is
  refreshed every couple of minutes. Minimise it to stop that. You can also turn
  the ticker off on the About page. Hotfix pop-ups use the same refresh and can be
  turned off on the News page.

SOURCE CODE
  The source folder holds the Rust project. You do not need it to run the app.

Ability formulas: WARFRAME Wiki (https://wiki.warframe.com), CC BY-NC-SA 3.0,
non-commercial. See src/LICENSE-wiki-ability-data.txt.
