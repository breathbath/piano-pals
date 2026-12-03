# Piano Pals (proof of concept)

Piano trainer for kids (~10). Static site, no build step. Open on Android Chrome, **landscape**.

## Input modes
- **Keyboard (MIDI)**: USB keyboard via OTG cable, Web MIDI (Chrome Android). Tick "Play sound here" if the keyboard has no speaker.
- **Piano sound (mic)**: listens to an acoustic piano and detects one note at a time (pitchy). Octave errors are forgiven, since the mic often confuses octaves.
- **Screen keys**: tap the on-screen keyboard, or on a computer use the **computer keyboard** (works in any mode, letters are shown on the keys):
  bottom row `Z X C V B N M , . /` = white keys C4–E5 with `S D G H J L ;` as black keys; top row `Q W E R T Y U I` = white keys C5–C6 with `2 3 5 6 7` as black keys.

## Content
Lessons, exercises and concerts are plain text files in `content/` (format: `content/README.md`), read by a small parser (`dsl.js`). The engine (`app.js`) has no hard-coded lessons: to add a song, edit `content/concerts.txt` and push. Content files are fetched uncached, so a normal reload shows the change.

- **Learn**: 2 guided lessons (explain, play-along that waits for the right note, then a no-help check, then a song).
- Notes are shown on a treble-clef staff; the keyboard has 61 keys on wide screens, 37 on phones.
- **Exercises**: note finder quiz, scale, jumps.
- **Concert**: switch between falling notes and moving sheet music, slow/normal tempo, timing score; "Listen" plays a demo.
- Stars are saved in the browser (localStorage).

## Libraries (loaded from esm.sh)
- [smplr](https://github.com/danigb/smplr) for sampled grand piano (falls back to a simple synth if it can't load)
- [pitchy](https://github.com/ianprime0509/pitchy) for microphone pitch detection

## Host on GitHub Pages
Web MIDI and the microphone require HTTPS, which Pages provides.
1. Push this folder to a GitHub repo.
2. Settings → Pages → Deploy from branch → `main` / root.
3. Open `https://<user>.github.io/<repo>/` on the phone.

## Test locally
```
python3 -m http.server 8077
```
On the phone, `chrome://inspect` → port forward 8077 → open `http://localhost:8077` (localhost counts as secure).

## Next ideas
Sheet-music staff display, left hand, more lessons/songs (MIDI file import), note-length checking, chords.

## Cache
GitHub Pages caches files for ~10 min and cannot be configured. Workarounds in place:
- `index.html` loads `app.js`/`dsl.js`/`style.css` with a fresh timestamp each visit; content files are fetched with `cache: 'no-store'`.
- `sw.js` (service worker) fetches every file network-first, falling back to a cached copy only when offline (so the app also works offline after one visit).
- If something looks stale: the home screen has a "🔄 Force refresh" button (clears caches and service worker).

## Hand hints
The ✋ button in the header toggles drawn hands above the keyboard (finger numbers 1-5, current finger highlighted).
Automatic for tunes that fit under 5 white keys; otherwise give `hand="right"` / `fingers="1 2 3 ..."` in the content files (see `content/README.md`).
