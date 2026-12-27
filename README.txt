VITRUVIAN - A Warframe Companion

RUN IT
  Double-click vitruvian.exe. No Python, no browser, no console window.
  Keep the whole folder together: the .exe needs WebView2Loader.dll beside it,
  and it reads and writes the data folder next to it.
  Windows may warn "Windows protected your PC" because the file is not code-signed.
  Choose "More info" then "Run anyway".
  It uses Microsoft's WebView2, which is part of Windows 11 and up-to-date Windows 10.

UPDATING THE APP
  The app checks GitHub for a newer version when it opens and every 5 minutes
  while it is on screen, and says so at the top right. Nothing is installed until
  you click "Install". It then offers to close and reopen itself.
  The previous version is kept as vitruvian.old.exe. To roll back, close the app,
  delete vitruvian.exe and rename vitruvian.old.exe to vitruvian.exe.
  Every version's patch notes are in Settings, under Patch notes.

BRING YOUR OLD BUILDS OVER
  Copy the "builds" folder from your old ArsenalPlanner folder into this folder.
  Your rivens are in "builds\rivens", so they come along with it. Deleted and
  changed ones are kept in "builds\history".
  Weapon configs are in "builds\weapons", one file per weapon, and every loadout
  uses the same ones. The first time, the app copies your whole builds folder to
  "builds\history\before shared weapons (date)" and then puts them together. To go
  back to how it was, close the app and replace what is in "builds" with that copy.

COPY A BUILD FROM THE GAME
  Take a screenshot of one of these screens and press Ctrl+V in Vitruvian:
  - Upgrade, on any gear: its mods, ranks and polarities, as a new config.
  - The main Arsenal: your Warframe, primary, secondary, melee and focus school.
  - The Helminth's Archon Shards: the five shards on a Warframe.
  - A weapon's Incarnon evolution tree: its picks. A crop of the ring is enough.
  You check what it read before anything changes. The text reader that comes with
  Windows does the reading, on your computer. The picture is not sent anywhere
  or kept.

WHAT IT TOUCHES
  Only its own folder, plus downloads of community game data (checked each start),
  live world info and news headlines from Digital Extremes' public feed or
  api.warframestat.us, and a check for app updates on GitHub. Opening News also
  loads patch notes from the official site, and pictures, both from warframe.com.
  It never reads, launches or changes Warframe.

WHILE GAMING
  While the window can be seen, the ticker keeps scrolling and live info is
  refreshed every couple of minutes. Minimise it to stop that. You can also turn
  the ticker off in Settings. Hotfix pop-ups use the same refresh and can be
  turned off on the News page.

SOURCE CODE
  The source folder holds the Rust project. You do not need it to run the app.

Ability formulas: WARFRAME Wiki (https://wiki.warframe.com), CC BY-NC-SA 3.0,
non-commercial. See src/LICENSE-wiki-ability-data.txt.
