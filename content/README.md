# Content format

The engine (`app.js`, `dsl.js`) knows nothing about specific lessons. Everything you see in the menu
comes from the text files listed in `content/index.txt`. Edit them, push, reload.

Lines starting with `#` or `//` are comments. A block starts at the left margin; its lines are indented.

## Units
A line `unit <id> "Unit 1 · Title"` starts a unit: every lesson / exercise / concert below it (until the next `unit` line) belongs to it.
The menu draws units as sections of a music staff, easy on the left and hard on the right, separated by bar lines. Order in the file = order on the staff.

## Notes
`C4` is middle C. `F#4` sharp, `Bb3` flat. `R` is a rest (silence).
A length in beats follows a slash: `E4/2` two beats, `D4/.5` half a beat, default 1.
A lone `|` is a bar line (ignored, only for reading).

## Lesson / exercise (guided steps)
```
lesson <id> "<title>"          # or: exercise <id> "<title>"
  info "<text, HTML ok>" show="C4 E4"
  play "<text>" title="<heading>" notes="C4 D4 E4"
  quiz "<text>" pool="C4 D4 E4" count=6
```
- `info`: explanation; `show` lights up and draws the notes (optional).
- `play`: the learner plays the notes in order, the engine waits for each one.
- `quiz`: "play the note named X" without hints (any octave counts); `count` questions.
- Optional on `info` and `play`: `hand="right C4"` (or `"left"`, `"left C3"`) = which hand, and where the thumb (right) / little finger (left) rests;
  `fingers="1 2 3 1 2 3 4 5"` = finger (1 thumb ... 5 little) for every note, so the drawn hand follows real fingering (scales etc.).
  Without them the app picks a hand position automatically for tunes that fit under five white keys.
- Stars (1-3) are given by the number of mistakes over all steps.

## Concert (timed song)
```
concert <id> "<title>" bpm=90
  notes E4 E4 F4 G4 | G4 F4 E4 D4
  notes C4/2 R/1 C4/1
```
`notes` lines are appended in order. Optional: `hand="right"` in the header and `fingers 1 2 3 ...` body lines (one number per note) to show the hand while playing. The player picks falling-notes or sheet-music view and slow/normal tempo.

`<id>` must be unique across all files (stars are saved under it).
Errors in the files (unknown note, missing notes=, ...) are shown on the home screen with file and line number.
