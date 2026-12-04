# Content format

The engine (the TypeScript app in `src/`) knows nothing about specific lessons. Everything you see in the menu
comes from the text files listed in `content/index.txt`. Edit them, push, reload.

Lines starting with `#` or `//` are comments. A block starts at the left margin; its lines are indented.

## Units = skills
A line `unit <id> "<N> · Title" blurb="one short kid-friendly sentence"` starts a unit (a **skill**): every block below it (until the next `unit` line) belongs to it.
Order inside a skill: 1 `lesson`, 3-5 `exercise`, exactly 1 `quiz` (the skill test), 2 `concert`.
The menu draws units as sections of a music staff, easy on the left and hard on the right, separated by bar lines. Order in the file = order on the staff.
`blurb` is optional and shown under the title.

## Notes
`C4` is middle C. `F#4` sharp, `Bb3` flat. `R` is a rest (silence).
A length in beats follows a slash: `E4/2` two beats, `D4/.5` half a beat, default 1.
A lone `|` is a bar line (ignored, only for reading).

## Lesson / exercise / quiz (guided steps)
```
lesson <id> "<title>"          # or: exercise <id> "<title>"  or: quiz <id> "<title>"
  info "<text, HTML ok>" show="C4 E4"
  play "<text>" title="<heading>" notes="C4 D4 E4"
  quiz "<text>" pool="C4 D4 E4" count=6
```
- `info`: explanation; `show` lights up and draws the notes (optional).
- `play`: the learner plays the notes in order, the engine waits for each one.
- `quiz`: "play the note named X" without hints (any octave counts); `count` questions.
- `read`: a note is drawn on the staff without its name; the learner presses it. `read "<text>" pool="C4 E4 G4" count=6`. The octave matters (a C5 is not a C4).
- `ear`: the app plays a short random tune made from `pool`; the learner plays it back. `ear "<text>" pool="C4 D4 E4" len=3 count=4` (`len` notes per tune, `count` tunes).
- `finger`: a finger number glows on the drawn hand, the learner presses the key under it. `finger "<text>" hand="right C4" count=10` (`hand` = side + the key under the thumb, or the little finger for the left hand).
- `slide`: an animated hand that glides between positions (loops until Next). `slide "<text>" hand="right" stops="C4 G4 C4" caps="caption 1|caption 2|caption 3" title="Watch the hand"`.
- Bonus exercises: add `optional` after the title (`exercise e43 "Finger patterns" optional`). They are drawn dashed on the skill path, never count for "skill done" or the "Next!" marker, and offer a "Skip this bonus" button. Use them for extra practice.
- Notes below middle C (all notes of a tune < C4) are drawn on the bass clef automatically; use `hand="left C3"` for the left hand.
- `chord`: press all the notes together, in any order. `chord "<text>" notes="C4 E4 G4" hand="right C4"`.
- Optional on `info` and `play`: `hand="right C4"` (or `"left"`, `"left C3"`) = which hand, and where the thumb (right) / little finger (left) rests;
  `fingers="1 2 3 1 2 3 4 5"` = finger (1 thumb ... 5 little) for every note, so the drawn hand follows real fingering (scales etc.).
  Without them the app picks a hand position automatically for tunes that fit under five white keys.
- A `quiz` block is a normal block meant as the skill test: 2-3 steps (quiz / read / ear / chord / play), about 8-12 questions in total. It is shown last among the practice items of its skill.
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
