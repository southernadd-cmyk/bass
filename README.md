# Beneath a Steel Sky for one or two switches

Revolution Software's 1994 adventure, in its original CD edition with voices, playable in a browser with one switch, two switches, touch or a mouse. It runs on ScummVM and works [on its own](https://southernadd-cmyk.github.io/bass/) or in the [Switch Game Hub](https://southernadd-cmyk.github.io/switch/). This adaptation is in development; Revolution's original game and voices are preserved.

## How it plays

Escape Union City with Foster and his robotic companion Joey. Explore rooms, inspect objects, use items together, speak to characters and solve the original point-and-click puzzles. The picture and a separate list of choices share the screen; the interface exposes the original game actions as scannable choices.

- **Things in the picture** are listed by name. Choose one, then use it, look at it, or use something you carry on it.
- **Things I carry** opens the game's strip of items.
- **Conversations** list each line you can say.
- **Repeat last line** appears in Menu and alongside conversation choices after a subtitle appears. Review the last 12 lines with Earlier line, Later line and Read again. The browser reads the text if speech is enabled. Back returns without choosing a reply. History is saved with each automatic or manual save and restored with that exact moment. Starting a new game clears its history; older saves without recorded dialogue begin a fresh history. Going back never includes lines from the discarded future.
- **Visited places** in Menu is an optional, read-only notebook: one discovered place per page, named from up to two landmarks on a presented room screen. It never reveals an unseen room or solves a puzzle. The current notebook is saved with the autosave; using Go back restores the notebook belonging to the selected moment. Older moments without a notebook start recording from the restored place. Starting a new game begins a fresh notebook.
- **Walk or point** walks Foster about, or points anywhere by row and square.
- **Saving**: the game saves by itself every few seconds. Save keeps a moment, and Go back returns to a saved or earlier one, including after Foster dies. New moments show familiar landmarks from the visited scene, and a recent named choice when recorded. Older saves still work with their recorded place and time.

In this game a left click looks, walks, or uses what is in hand, and a right click acts. The mouse works on the picture as it always did.

## Switch access, settings and progress

| Mode | Controls |
| --- | --- |
| One switch / Auto scan | Wait for the highlight, then press your switch to choose. Use a switch configured as Select. |
| Two switches | Next switch moves the highlight; Select switch chooses. Holding Next to go backwards is optional. |
| Pointer / touch | Choose from the list or interact with the picture. |

If a scan is parked, the selection switch resumes it before making a choice. The optional Pause switch can brake scanning when enabled. The Hub's supported scan, speech and display preferences are used when launched from there; use Hub calibration to configure the Select role for single-switch play. The original voiced dialogue and subtitles remain available, and the scanning interface has its own spoken labels. The first launch downloads the game assets in pieces and caches them locally; give the loading screen time to finish. The music uses ScummVM's software synthesiser without requiring a MIDI device permission.

The adaptation advertises 20 optional Hub achievements based on original gameplay. When launched from a Hub profile, save slots and ScummVM's save files are scoped to that profile; standalone saves remain independent. From the game menu, choose **Exit game** and confirm to save and return to the Hub. These are local browser saves, not online accounts, and clearing browser storage can remove progress. The [Hub accessibility guide](https://github.com/southernadd-cmyk/switch/blob/main/accessibility.md) explains the shared control and save conventions. Browser tests use keyboard-equivalent switch presses; this documentation update does not establish physical-device access or WCAG conformance.

## Files

| Path | What it is |
|---|---|
| `site/js/game.mjs` | The choices, and following the game |
| `site/js/engine.mjs` | Starting ScummVM, clicks, and save files |
| `site/js/dialogue.mjs` | Recent observed subtitle history, with up to 12 lines read one at a time |
| `site/js/pieces.js` | Downloads the big game file in pieces, and keeps them on the device |
| `site/js/awards.mjs` | Achievements for the hub, listed in `site/hub.config.json` |
| `site/js/setup.js`, `store.js`, `hub.js` | Each player's own saves, and the hub's messages |
| `site/js/scan-core.js`, `speech.js`, `controls.mjs` | Switch scanning and speech, shared with Scree! |
| `site/scummvm.js`, `.wasm` | The engine, built with both patches |
| `site/data/` | ScummVM's own files, without the ones this game never uses (menu translations, on-screen keyboards, help, shaders), which the engine would otherwise download at every first start |
| `patches/` | Changes to ScummVM's Sky engine, under its licence |

## Build and test

```sh
python scripts/build.py --game-zip /path/to/sky-cd.zip --cache-only # use an authorised local, hash-pinned CD
python scripts/build-offline.py # after normal site checks, prepare the explicit Hub snapshot
node scripts/check.mjs       # checks _site
node scripts/check-moments.mjs # checks contextual save labels
node scripts/check-dialogue.mjs # checks bounded, observed subtitle history
node tools/serve.mjs 8162    # serves site/ with the CD files in .asset-cache/cd
```

The explicit Switch Game Hub offline build retains the original CD data and included licence without altering either. Its snapshot contains verified bounded slices of the original `sky.dsk` (rather than caching another whole copy) and byte-identical aliases for ScummVM's two theme archives. Offline play reads only the downloaded snapshot; ordinary online play retains the existing progressively cached range-loading path. Existing legacy online range caches are not deleted. Choice speech uses only an available local device voice offline, while the original game voices and subtitles are unchanged. A missing local voice is explained, and scanning does not wait for an unavailable voice.

The build and PR CI require the previously verified CD cache rather than silently obtaining new files. If the cache is absent, use an authorised local archive with `--game-zip` to verify the original pins before proceeding. The game data itself is never committed to this repository.

The switch-guidance workflow also runs `node scripts/check-moments-browser.mjs`, which exercises the real wrapper with a simulated engine boundary, including save review and dialogue replay. This does not replace playtesting the original game engine or physical switches.

The "Build the engine" workflow builds ScummVM from commit `0f7a44f1061b19842f1dfcf5a4afbea7d39a087f` of [chkuendig/scummvm](https://github.com/chkuendig/scummvm) with both patches. `sky-words-and-saves-a11y.patch` adds the words of speech and conversation choices, and saves when the page asks.

## Credits

The game is © Revolution Software Ltd, who released it as freeware; its data is unmodified, and its readme and licence are included. ScummVM is © the ScummVM team, under the GNU General Public License: see `site/COPYING.txt`, `site/COPYRIGHT.txt` and `site/credits.html`. Do not charge for the game itself.
