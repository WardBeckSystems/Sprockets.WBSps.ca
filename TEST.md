# Test: SPROCKETS

The mag-film recorder and player: FILM, TRANSPORT, and an M411 per track (MAG WRITER).

## Automated

From the XTM ([XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca), where this repo is a submodule):

```sh
node tools/module-test.mjs Sprockets.WBSps.ca
```

It runs what [test/module-test.json](test/module-test.json) lists:

- links: every link in this repo's Markdown and HTML resolves, files tracked by git, `#anchors` on their headings
- rust: `cargo test` of `wbs-sprockets` in the Audio Tap's checkout
- browser: the XTM built and opened headless, CAPTURE → SPROCKETS pressed: at least 2 modules; SPROCKETS, M411 shown; no part spilling out of a module, no script error
- api (when the Tap answers on :8467, GET only): `/api/sprockets` answers 200 JSON with the listed keys

Exit 0: every part passed or was skipped. A failure says why under the summary table; the screenshot is in the scratch folder.

## By hand

Start the Audio Tap (`http://localhost:8467`) and open the XTM.

1. Open CAPTURE → SPROCKETS. The film runs round the transport with a timecode pilot, Tap or not.
2. TRANSPORT shows the time of day as timecode; LOCK is lit while NTP is synchronized. Step the rate 24 / 25 / 29.97 DF / 30.
3. TRACKS + / −: the stock changes (16 mm for one, 35 mm up to six, 70 mm up to 24).
4. Drag the PLAY head along the perforations: OFFSET changes; double-click: 0.
5. On MAG WRITER ARM a track (its screen says ARMED), set GAIN and the EQ trims. ENABLE CAPTURE (first time: RECORD TO a folder): the screen shows the file; the film is spliced at the RECORD head.
6. A file is cut on each 10-minute mark and overlaps the next by one second. Check the newest files on the TRANSPORT.

## Links

[.github/workflows/links.yml](.github/workflows/links.yml) checks every Markdown link on each push, pull request and weekly
(two at a time; a 429 counts as fine). Outside links from here: add `--external` to the command above.
