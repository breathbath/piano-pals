# Piano Pals

Piano trainer for kids (~10). A static site: TypeScript source in `src/`, bundled by esbuild into `dist/`. Open on Android Chrome, **landscape**.

## Learning model
The app is a list of **skills** (Middle C, keyboard map, reading the staff, steps & skips, rhythm, black keys, chords, scales, ear training, moving around).
Every skill has the same path: **lesson → practice (several exercises) → quiz → concerts**. Nothing is locked: open any skill, any item, in any order.
Items you have finished are ticked and show their stars; the rest say "not yet". Skill cards show visited/total and stars.
Content is plain text in `content/` (format: `content/README.md`), so adding a song or exercise is an edit, not a code change.

- Exercise/quiz step types: play the notes, press a chord, find a named note, read a note from the staff, repeat a tune by ear.
- **Speed**: one slider (40%–200%, remembered) for concert tempo, how fast notes fall, and the "Listen" demos.
- Concerts: falling notes or moving sheet music, timing score.

## Input modes
- **Keyboard (MIDI)**: USB keyboard via OTG cable, Web MIDI (Chrome Android). "Play sound here" if the keyboard has no speaker.
- **Piano sound (mic)**: one note at a time (pitchy); octave errors are forgiven.
- **Screen keys**: tap, or use the computer keyboard (bottom row `Z X C V B N M , . /` = C4–E5 with `S D G H J L ;` as black keys; top row `Q W E R T Y U I` = C5–C6 with `2 3 5 6 7`).

## Develop
```
npm install
npm run dev        # watch + serve http://localhost:8077
npm run check      # typecheck + unit tests
npm run e2e        # build, then drive the real app in headless Chrome (needs Chrome; CHROME=/path to override)
npm run build      # production build into dist/
```

### Code map (`src/`)
| module | job |
| --- | --- |
| `main.ts` | entry, wires modules together |
| `dsl.ts`, `types.ts` | parser for the content files, content types |
| `content.ts` | loads and merges content files |
| `progress.ts`, `state.ts` | progress maths; settings + stars + visited (localStorage) |
| `audio.ts`, `input.ts` | sampled piano / synth; screen, MIDI and mic input |
| `keyboard.ts`, `hands.ts`, `staff.ts` | keyboard widget, drawn hands, treble staff |
| `views/home.ts`, `views/skill.ts` | skills list, one skill's path, settings |
| `views/steps.ts`, `views/concert.ts` | guided steps, concert player (canvas) |
| `speed.ts`, `timers.ts`, `nav.ts`, `ui.ts` | speed slider, cancelable timers, navigation hooks, panel/view helpers |
| `styles/*.css` | styles, bundled into one CSS file |

Tests (`src/*.test.ts`, vitest): parser, content sanity (every skill complete, unique ids), progress logic, and `legacy.test.ts`, which re-parses the pre-skills content with the original parser and checks nothing was lost.

### Build and caching
`scripts/build.mjs` minifies JS and CSS, puts a content hash in every file name (`app-<hash>.js`, `.css`, `hand-<hash>.webp`), converts `assets/*.png` to WebP and fills the names into `index.html`. A new build therefore has new file names, so no stale cache. `sw.js` serves hashed files cache-first, and `index.html` and `content/` network-first (offline fallback). The home Settings screen has "Force refresh" as a last resort.

## Host on GitHub Pages (built locally, no GitHub Actions)
This is a one-person project, so the site is built on your machine and only the finished result is pushed; there is no CI to wait for.
Web MIDI and the microphone need HTTPS, which Pages provides.

```
git commit ...            # the source is pushed normally (git push) so nothing gets lost
npm run deploy            # runs check + build, then publishes dist/ as the `gh-pages` branch
```
`npm run deploy` refuses to run with uncommitted changes (the live site always matches a commit). `node scripts/deploy.mjs --dry-run` builds the site commit without pushing.
The `gh-pages` branch holds only build output and is replaced on each deploy.
**One-time setting:** repo Settings → Pages → Source = *Deploy from a branch* → branch `gh-pages`, folder `/ (root)`.

## Libraries (loaded from esm.sh at runtime)
[smplr](https://github.com/danigb/smplr) (sampled grand piano, synth fallback) and [pitchy](https://github.com/ianprime0509/pitchy) (mic pitch detection).

## Not done yet
Bass clef / left hand, note-length checking in exercises (concerts do grade timing), MIDI file import.
