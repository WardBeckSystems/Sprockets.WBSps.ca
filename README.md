# Sprockets.WBSps.ca

SPROCKETS, the recorder and player of the Ward-Beck XTM: a sprocketed magnetic-film machine (full-coat, sepmag) with
an M411 transcription amplifier for every track, a RECORD head and a PLAY head, and a timecode-locked capture to
Broadcast WAVE files cut every ten minutes. Two tabs: SPROCKETS (FILM and TRANSPORT), then MAG WRITER (the M411s).

| Module | |
|---|---|
| **FILM** (five wide; Recorder · Player) | the transport (supply reel, tension arm, hold-back sprocket, damping roller, the drum with ERASE / RECORD / PLAY, damping roller, drive sprocket, take-up reel), the film off the supply pack, round every wheel on clean tangents and onto the take-up pack; the heads from the front over the oxide: one lane per track, the level laid on the film at the RECORD head and carried left to right to the PLAY head. Drag the PLAY head along the perforations (wheel: one perf; double-click: 0) to set the sprocket-to-head offset. The stock always runs (TAP or not, recording or not), a timecode pilot along it; a take rolling to disk chops it (a splice at the RECORD head, again when it stops), and before each cut the motor (8 s) and changeover (1 s) cues are burnt on four frames at the RECORD head; OFFSET (frames + perfs), MS, FOOTAGE (feet + frames), TRACKS − / +. The stock follows the tracks: 16 mm for one (7.2 in/s), 35 mm up to six (18 in/s, four perfs a frame), 70 mm up to 24 (22.5 in/s, five perfs, interleaved odd / even head stacks), wide beyond. Top screw: one input flow, channel n to track n; bottom screw: the PLAY head's flow, `wbs-sprockets-play` |
| **TRANSPORT** (two wide) | the time of day as timecode (this machine's clock, kept by NTP; LOCK lit while NTP is synchronized), 24 / 25 / 29.97 DF / 30, IN and OUT (a capture waits for IN and stops at OUT), ENABLE CAPTURE (the first time, RECORD TO asks where the files go), the next cut with its two cue lamps, the free hours, the newest files; bottom screw: the folder |
| **M411** ×N (1969\|2, transcription preamplifier; on MAG WRITER) | a track: a red screen with the file it goes into (HH-MM-SS) or ARMED, ARM, GAIN, SCRATCH (the data sheet's selectable filter, −6 dB at 6 kHz, −20 dB at 10 kHz), the EQ trims LO EQ (100 Hz shelf), HI EQ (5 kHz shelf), GAP EQ (a resonant peak, 0 … +5.5 dB, 20 → 10 kHz), its micro POD-22 bar, REC; top screw: its input (the router's outputs first, by their router names, then any flow; one channel or the sum, every channel's level beside the screw) |

Capture: every armed track into one 24-bit 48 kHz Broadcast WAVE (bext TimeReference = samples since local midnight,
iXML track names and timecode rate) in `<folder>/YYYY-MM-DD/YYYY-MM-DD HH-MM-SS.wav`, named by the clock. A file is cut
on every 10-minute mark of the day and runs one second past it: consecutive files overlap by exactly 48 000 samples.

The [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap) does the work
(`rust/`, `GET` / `POST /api/sprockets`); rest the pointer on any control for its API call.
The rack polls and draws only while it is on screen. One file per module: `web/FILM.ts` the film machine,
`web/TRANSPORT.ts` the transport (and RECORD TO), `web/M411.ts` a track; `web/kit.ts` the helpers they share,
`web/index.ts` the rack, `web/sprockets.ts` polls the TAP, `web/sprockets.css`.

## Layout

The face and the engine go together, one repo:

| | |
|---|---|
| `web/` | the XTM face, mounted in [XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca) as `Sprockets.WBSps.ca/` |
| `rust/` | the [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap) plugin (crate `wbs-sprockets`, `/api/sprockets`), mounted in the Tap as `modules/Sprockets.WBSps.ca/` and built in its workspace (it plugs into the Tap's `plugin/` contract) |

Test procedure and link check: [TEST.md](TEST.md).

Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
