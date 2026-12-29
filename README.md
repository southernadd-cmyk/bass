# Beneath a Steel Sky for one or two switches

Revolution Software's 1994 adventure, in its original CD edition with voices, playable in a browser with one switch, two switches, touch or a mouse. It runs on ScummVM and works on its own or in the [Switch Game Hub](https://southernadd-cmyk.github.io/switch/).

## How it plays

The picture is on the left and the choices are beside it. With one switch and Auto Scan on, the highlight moves by itself: Enter chooses, and Space pauses or resumes the scan. Space moves to the next choice in two-switch mode, or when Auto Scan is off. The hub's switch, speech and display settings are used when it is opened from there.

- **Things in the picture** are listed by name. Choose one, then use it, look at it, or use something you carry on it.
- **Things I carry** opens the game's strip of items.
- **Conversations** list each line you can say.
- **Walk or point** walks Foster about, or points anywhere by row and square.
- **Saving**: the game saves by itself every few seconds. Save keeps a moment, and Go back returns to a saved or earlier one, including after Foster dies.

In this game a left click looks, walks, or uses what is in hand, and a right click acts. The mouse works on the picture as it always did.

## Files

| Path | What it is |
|---|---|
| `site/js/game.mjs` | The choices, and following the game |
| `site/js/engine.mjs` | Starting ScummVM, clicks, and save files |
| `site/js/pieces.js` | Downloads the big game file in pieces, and keeps them on the device |
| `site/js/awards.mjs` | Achievements for the hub, listed in `site/hub.config.json` |
| `site/js/setup.js`, `store.js`, `hub.js` | Each player's own saves, and the hub's messages |
| `site/js/scan-core.js`, `speech.js`, `controls.mjs` | Switch scanning and speech, shared with Scree! |
| `site/scummvm.js`, `.wasm` | The engine, built with both patches |
| `site/data/` | ScummVM's own files, without the ones this game never uses (menu translations, on-screen keyboards, help, shaders), which the engine would otherwise download at every first start |
| `patches/` | Changes to ScummVM's Sky engine, under its licence |

## Build and test

```sh
python scripts/build.py      # makes _site; downloads the CD game, checked against assets.lock.json
node scripts/check.mjs       # checks _site
node tools/serve.mjs 8162    # serves site/ with the CD files in .asset-cache/cd
```

The "Build the engine" workflow builds ScummVM from commit `0f7a44f1061b19842f1dfcf5a4afbea7d39a087f` of [chkuendig/scummvm](https://github.com/chkuendig/scummvm) with both patches. `sky-words-and-saves-a11y.patch` adds the words of speech and conversation choices, and saves when the page asks.

## Credits

The game is © Revolution Software Ltd, who released it as freeware; its data is unmodified, and its readme and licence are included. ScummVM is © the ScummVM team, under the GNU General Public License: see `site/COPYING.txt`, `site/COPYRIGHT.txt` and `site/credits.html`. Do not charge for the game itself.
