# Vitruvian - A Warframe Companion

**Beta.** Everything works and it updates itself, but some numbers may still differ from the game. If you find one, open an issue with a screenshot of the game's stats panel.

A local Windows app for Warframe: arsenal builds, codex, live world info and a star chart and more.

Created by Claude. Directed by me for friends and me. Use it if you find it interesting. Don't complain to me that it was built with AI, I don't care.

It never reads, launches or modifies the game.

Directed by TakeshiNobu - Made by Claude

## Build

Written in Rust, using WebView2.

    cargo build --release

Game data is not stored in this repository. See README.txt for how the app is run.

## Credits and notices

An unofficial fan project, not affiliated with or endorsed by Digital Extremes.
Warframe is a trademark of Digital Extremes Ltd.

Bundled fonts are under the SIL Open Font License; see static/fonts.

Live info comes from Digital Extremes public world-state feed, with warframestat.us as backup.
Patch notes on the News page come from the public patch notes pages on warframe.com.
Names of the newest Tau places come from the WARFRAME Wiki (https://wiki.warframe.com).
Name lookups in src/world.json are generated from the community packages
warframe-worldstate-data (WFCD, see src/LICENSE-warframe-worldstate-data.txt) and
warframe-public-export-plus (see src/LICENSE-warframe-public-export-plus.txt). Game names belong to Digital Extremes.
