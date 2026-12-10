/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/** The M411 (1969, transcription preamplifier) as a track of SPROCKETS, on MAG WRITER: its red screen, ARM, GAIN,
 *  SCRATCH, REC and its small square VU (the EQ trims and the bar gone, 2026-12-08). */

import { panelHtml, type Panel, type PanelKnob } from '../../src/modules/insert-rack';
import { esc, dB, base, dotMatrix, keyRow } from './kit';
import { maskingTape, tapeStore } from '../../src/modules/masking-tape';
import { squareVuSvg } from '../../src/modules/square-vu';

/** a piece of masking tape at each dubber's foot (user, 2026-12-07: "masking tape at the bottom", "for each mag
 *  dubber"): written, coloured or drawn on (the XTM's src/modules/masking-tape.ts) */
export const tapes = tapeStore('xtm.sprockets');
import type { Track, LbFile } from './sprockets';

/** A file's name for an eight-character screen: its clock, HH-MM-SS (the date is its folder). */
export const fileClock = (p: string) => (/(\d\d-\d\d-\d\d)(?: \(\d+\))?\.wav$/i.exec(p)?.[1] ?? base(p).replace(/\.wav$/i, '')).toUpperCase().slice(0, 8);

export const GAIN: PanelKnob = {
  kind: 'knob', key: 'gain_db', label: 'GAIN', at: [20.3, 86], d: 10, min: -20, max: 20, step: 0.5, unit: 'dB',
  scale: [[-20, '−20'], [0, '0'], [20, '+20']], fmt: (v) => `${dB(v)} dB`,
};
/** The M411 as a track: REC up top under the screen, over ARM's lamp (user, 2026-12-08: "move record button up
 *  top"), then ARM, GAIN, SCRATCH; the square VU under them (M411Face).  */
const M411_PANEL: Panel = {
  w: 40.64, top: 128, bottom: 4,
  items: [
    { kind: 'text', at: [22, 114], s: 'REC', size: 2.3 }, { kind: 'led', label: 'recording', at: [34, 114], colour: 'red', meter: 'rec' },
    ...keyRow('arm', 'ARM', 104, 'red', 'arm', 'red'),
    GAIN, { kind: 'text', at: [20.3, 76.5], s: 'GAIN', size: 2.2 },
    ...keyRow('scratch', 'SCRATCH', 67, 'black', 'scratch', 'amber'),
  ],
};

/** An M411's face and its input's title (the screen, the panel, the square VU and its tape). */
export function m411Face(t: Track, on: boolean, openFile: LbFile | undefined): { face: string; inTitle: string } {
  // the screen: the file the track goes into (user, 2026-12-04: "this should be the file name and 8 wide"); the Tap
  // names them by the clock, YYYY-MM-DD HH-MM-SS.wav, so the time fills the eight
  const name = !on ? 'NO TAP' : t.arm && openFile ? fileClock(openFile.path) : t.arm ? 'ARMED' : '--------';
  const inTitle = `INPUT: ${on ? (t.flow ? `${t.label || t.flow}, ${t.ch ? `channel ${t.ch}` : 'the mono sum'}` : 'none') : 'start the Ward-Beck Audio Tap'} (click to choose)`;
  const face = panelHtml({ id: `TRK${t.n}` }, M411_PANEL, { arm: t.arm, gain_db: t.gain_db, scratch: t.scratch })
      .replace(/<\/div>$/, `<div class="lb-screen" style="left:6%;width:88%;top:${((128 - 126.5) / 124 * 100).toFixed(2)}%;height:${(7 / 124 * 100).toFixed(2)}%" title="${esc(t.arm && openFile ? `${openFile.path} · ${inTitle}` : inTitle)}">${dotMatrix(name, 8)}</div>`
        // the track's small square VU under SCRATCH, its tape on the meter's black (user, 2026-12-08: "replace the bar
        // meter and the knob … those knobs did nothing … a small VU meter square … the masking tape over the meter")
        + `<div class="ir-vusq lb-vu" data-lb-vu="${t.n}" style="left:50%;top:${((128 - 34) / 124 * 100).toFixed(2)}%">${squareVuSvg()}`
        + `<div class="lb-vu-chin">${maskingTape(tapes, `TRK${t.n}`, '', { cls: 'lb-tape' })}</div></div></div>`);
  return { face, inTitle };
}
