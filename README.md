# Now & Next

**What are we doing now, and what comes next?** Now & Next is a family day board for the [BUSY Bar](https://busy.app).
The front display shows the room what is happening now as a picture and a word, and under it the block that comes
next with its time. The back display shows whoever sits behind the bar the whole day. A Now and Next board is a
well-known visual support for young children and for anyone with ADHD: the day stops being a surprise, without a clock
to race. The day is set once in the BUSY Bar's web page, a time and an activity for each block; it starts as a sample
school day and weekend that show how it works. It runs offline and sends nothing anywhere.

<img src="screenshots/front-2@8x.png" width="576" alt="The heads-up five minutes before a change: School now, and Snack 5 min in amber with a small apple">
<img src="screenshots/front-1@8x.png" width="576" alt="Homework now, with a sheet of paper and a pencil; under it the small picture of toy blocks and Play 5:00">
<img src="screenshots/front-3@8x.png" width="576" alt="Start/Pause: Dinner moves up to the big picture, Next in 25 min">
<img src="screenshots/front-4@8x.png" width="576" alt="Looking ahead with the wheel: Bath, Later 7:00 in white">
<img src="screenshots/front-5@8x.png" width="576" alt="At night: Bed with a moon, and Wake up 7:00 with a small sunrise">
<img src="screenshots/front-6@8x.png" width="576" alt="Holding OK on Quiet time: the picker shows the book picture, and Start: keep with Start in blue">
<img src="screenshots/back-1@8x.png" width="480" alt="The back display: the weekday plan, the time now, a bar of the day's blocks, the list with Homework lit, and two help lines">
<img src="screenshots/back-2@8x.png" width="480" alt="The back display while looking ahead: the row of Bath outlined, its block bright on the day bar, and the help lines for a look">
<img src="screenshots/back-3@8x.png" width="480" alt="The back display while choosing a picture: Quiet time lit, 15 of 63: reading, and the help lines for the picker">

## How it works

- Each block of the day runs until the next one begins. The front display shows the one happening now, big, and the
  next one small, with its time when the name leaves room for it.
- When a block begins, a soft chime plays and the next block's picture moves up into the big place: the way a
  family moves the cards on a paper Now and Next board.
- A few minutes before a change (5 unless set otherwise), the next block turns amber and counts down its minutes,
  with one soft note: time to finish up.
- The back display lists the day with its times, the block now lit, under a bar that shows the day's blocks in
  proportion and a line at the time now.
- Pictures come from the words: "Swimming lesson" gets the swim ring, "Walk the dog" the dog, "Piano practice" a note.
  There are 62 pictures, from wake up and breakfast through school, homework, sport, music, the park and the beach to
  bath and bed. Part of a word is enough when no whole word matches: "Afterschool club" gets the school. A word with
  no picture gets a plain card, and its word is shown all the same.
- A picture that does not fit is changed on the bar: hold OK on the block, turn the wheel to another picture, and
  press Start/Pause. The choice is kept for that activity, in both plans.

## Controls

- **Start/Pause**: what's next. The next block moves up into the big place and says how long until it begins
  ("Next in 25 min"), then moves back. From a look ahead, back to now.
- **OK**: the other plan, for today only: the weekend plan on a school holiday. OK again puts the usual plan back.
  It never switches to a plan that cannot be read, and works even when today's plan cannot be read.
- **Wheel**: look at earlier and later blocks, with their times. The board comes back to now after a few seconds.
  Turning past the first or last block nudges the display a pixel, with a low note.
- **Back**: back to now from a look ahead or what's next, or closes a note; on the board, leaves the app.
- **Hold OK** (about a second): another picture for the block shown, now, looked at or next. Turn the wheel through
  the pictures, then Start/Pause (or OK) keeps the one showing and Back leaves it as it was. Choosing the picture
  the words found puts the block back to it.

The back display's two help lines name what each control does on the screen showing. A slow press counts the same
as a short one (OK only becomes a hold after about a second), and a press during a move cuts it short and does its job.

A first launch shows five short cards, one control each, with a picture of its button and its name in blue: the OK
card names the plan OK switches to today, and is left out while one plan serves every day. Each press moves on one
card, and Back puts them away. With **Show tips** on Always they show at every launch.

## Planning the day

In the BUSY Bar's web page (Apps, Now & Next), **Weekday plan** and **Weekend plan** each have ten rows: an activity,
typed in, and under it its time, picked from a clock. They start as a sample day; change the rows to your own day. On
the sample days the back display shows the page's address: "Plan your day at 192.168.1.20 > Apps".

- Each block runs until the next one begins, and the last runs through the night until the next day's first one, so
  end the day with Bed or Free time.
- Leave an activity empty to leave its row out. Rows may be filled in any order: the day is put in order of time.
- Two rows at the same time keep the first; the back display says which row was left out and why.
- Short names fit best on the front display: about ten letters stand still, longer ones scroll slowly.

## Settings

Set in the BUSY Bar's web page; a change shows on the bar within 5 seconds. On the bar's own Setup screen each plan
is one row that opens to its activities and times, to read there and change in the web page.

- **Weekday plan** and **Weekend plan**: ten rows each, as above. Every activity of one plan left empty: the other
  serves every day. Both empty: the sample days.
- **Weekend**: the days the weekend plan is for: Sat Sun, Fri Sat, or Never (it then comes only with OK).
- **Heads-up**: how long before a change the next block turns amber, with one soft note: Off, 2 min, 5 min or
  10 min.
- **Sounds**: the chime when a block begins, the heads-up note, and a low note when the wheel turns past the first or
  last block. Each also shows on the display, so nothing is missed with Sounds off.
- **24-hour clock**: times as 18:00 instead of 6:00.
- **Show tips**: Once (the first launch only) or Always (every launch).

## How it is built

TypeScript in strict mode, for the bar's embedded JavaScript runtime. `main.ts` holds the app's state and what each
control does to it; every other module has one job, and the rules have no device calls, so they are tested on Node:

| Module | Job |
| --- | --- |
| `src/day.ts` | Reads a plan's rows into blocks, and says which rows it could not read and why. Pure |
| `src/pictures.ts` | Which picture goes with a name: one chosen on the bar, or the one its words find. Pure |
| `src/plan.ts`, `src/samples.ts` | Where the day stands at any moment: the block now, the next one, the minutes between. Pure |
| `src/views.ts`, `src/front.ts`, `src/back.ts` | What both displays show for the state of the app, as lists of elements. Pure |
| `src/words.ts`, `src/widths.ts` | How times and waits are written, and how wide text comes out in the bar's fonts |
| `src/screen.ts` | The one way to the displays: one request in flight, only changed elements sent, refusals ridden out |
| `src/bar.ts` | The app's own small client for the bar: the seven calls it makes, with plain `fetch` |
| `src/config.ts`, `src/store.ts`, `src/zone.ts` | The settings (read again every 4 seconds), what is kept between launches (the pictures chosen on the bar and a copy of the settings too), the bar's time zone |
| `src/hints.ts`, `src/buttons.ts`, `src/sound.ts`, `src/input.ts`, `src/timer.ts` | The hint cards, the pictures of the buttons and their names in blue, the three sounds, what a control means (a held OK too), and a timer that never clears one that already fired |
| `src/controls.ts` | The rules of the controls: where the wheel goes, what Start/Pause does, which plan OK chooses, where the picture picker opens and turns. Pure |
| `src/main.ts` | Wires it together: the app's state, carrying out what each control does to it, when to draw |

A few choices worth knowing:

- **One question, asked every minute.** `boardAt()` in `src/plan.ts` works out the board from the time alone, so a
  restart, a clock that jumps or a day changed in the web page all land on the right block with no special cases.
  The minute's tick comes just after each minute begins; a block's chime and move play only when it began moments
  ago, never after a jump in time.
- **The move is played by the firmware.** Each picture has a small animation in four parts (grow from the Next place,
  slide out, and both backwards), drawn by `tools/make_art.py` and packed with the firmware's own encoder; two of them
  start in one request and play frame-locked.
- **Daylight saving is followed.** The bar's `/api/time` carries the true zone offset; the app reads it every 15
  minutes, as its own clock can keep one offset all year.
- **The board is there as the app opens.** A copy of the last settings read is kept on the bar, so the board is drawn
  from it at once; the bar's answer replaces it a moment later only if the day was changed while the app was closed.
  The copy is written 3 seconds after settings change, once they stop changing, so a day being typed in the web page
  is written to the flash once. Before the first copy is kept (the first launch after installing or updating), the
  front display stays dark for the moment the bar takes to answer.
- **It fits the bar's default 128 KiB heap** (peak about 110 KiB of the manifest's 128 KiB in the emulator on firmware 1.5.1 and 1.4.1): the
  device library's general client loads every one of the bar's API calls, so `src/bar.ts` makes the seven it needs with
  plain `fetch`, and the day bar on the back is one small picture instead of a rectangle per block.
- **Pictures are found through an index.** The bar's JavaScript is slow at loops: trying every word of the table on
  every name took over two seconds for a day. The table is indexed once at start, names already matched are
  remembered, and the sample days are read only once the settings arrive, so the first card answers at once. Part of
  a word is looked for only when no whole word matched, longest first, and only for words of four letters or more:
  "cat" is never found in "education".
- **A screen changes in one request.** The elements a new screen no longer has go in the same draw request as the
  new ones, moved off the display, and are cleared after: the old words never show under the new ones, and the display
  is never empty for a moment.
- **A refused draw never stops the app.** Newer firmware refuses to draw while a BUSY or custom timer holds the
  displays; the newest frame waits and goes, whole, once the bar takes it.
- **Before the settings arrive**, both displays show the layout with dashes, never an empty display.

## Build, test, run

```sh
npm ci
npm run typecheck     # strict TypeScript
npm test              # the unit tests, on Node alone: no BUSY Bar needed
npm run build         # dist/io.github.deepshift-dev.nownext.tgz
npm run app:install   # on a BUSY Bar connected over USB
```

The tests (`tests/`) cover reading a plan's rows (in any order, empty activities, the time picker's values, rows that
cannot be read), the picture for each everyday word (part of a word too), where the day stands at any moment
(midnight, weekends, the plan for one day, a broken plan next to a good one), the settings file and its sample rows,
the controls (a slow press and a held OK; where the wheel, Start/Pause, OK and the picker go), the hint cards (each card's words fit beside its button's picture, its
control's name in blue), the zone offset across a daylight-saving change, the screen swapping in one request and
riding out refusals, and every frame of two whole days on two plans, the picture picker with every picture included:
each text inside its display with its margin, the back display's title clear of the clock, the help lines in their
order and format, the address line at its longest, each element id keeping one type.

Emulator-tested on BUSY Bar firmware 1.5.1 and 1.4.1, in BUSY Bar Emulator.

## The art and sounds

Every picture is drawn pixel by pixel in `tools/pictures.py`: 63 pictures at 14x14 for now and 7x7 for next, in one
palette with three tones to a colour, lit from the top right. `tools/make_art.py` writes them as PNG files, draws the
moves between the two places and packs them into `.anim` files at 25 frames a second, and draws the app icons and the
warning sign; `src/buttons.ts` draws the hint cards' button pictures from the shared patterns of the bar's buttons.
The three sounds are made by `tools/make_sounds.py`: soft bell notes, a sine with a
little of its octave, and a short low knock. `tools/make_widths.py` writes the font width table.

```sh
python3 tools/make_art.py --sheets previews   # needs Pillow, and the firmware's encoder (BUSY_FIRMWARE_SCRIPTS)
python3 tools/make_sounds.py
python3 tools/make_widths.py
```

Letter widths are measured from the BUSY Bar's built-in fonts (SIL Open Font License 1.1, based on Ark Pixel Font,
© 2021 TakWolf, © 2024-2026 Flipper FZCO).

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub.

## License

MIT: see [LICENSE](LICENSE).
