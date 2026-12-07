/*! Copyright (c) 2016 Tony Kuzub. All rights reserved. Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). Distribution and reuse, in part or in any form, is strictly frowned upon; usage and permissions: 1@like.audio */
/** The M411 (1969, transcription preamplifier) as a track of SPROCKETS, on MAG WRITER: its red screen, ARM, GAIN,
 *  SCRATCH, the EQ trims, its micro POD-22 bar and REC. */

import { panelHtml, type Panel, type PanelKnob } from '../../src/modules/insert-rack';
import { esc, dB, base, dotMatrix, keyRow } from './kit';
import { maskingTape, tapeStore } from '../../src/modules/masking-tape';

/** a piece of masking tape at each dubber's foot (user, 2026-12-07: "masking tape at the bottom", "for each mag
 *  dubber"): written, coloured or drawn on (the XTM's src/modules/masking-tape.ts) */
export const tapes = tapeStore('xtm.sprockets');
import type { Track, LbFile } from './sprockets';

/** A file's name for an eight-character screen: its clock, HH-MM-SS (the date is its folder). */
export const fileClock = (p: string) => (/(\d\d-\d\d-\d\d)(?: \(\d+\))?\.wav$/i.exec(p)?.[1] ?? base(p).replace(/\.wav$/i, '')).toUpperCase().slice(0, 8);

export const GAIN: PanelKnob = {
  kind: 'knob', key: 'gain_db', label: 'GAIN', at: [20.3, 92], d: 10, min: -20, max: 20, step: 0.5, unit: 'dB',
  scale: [[-20, '−20'], [0, '0'], [20, '+20']], fmt: (v) => `${dB(v)} dB`,
};
/** The M411 as a track: ARM, GAIN, SCRATCH; the bar and REC under them. */
const M411_PANEL: Panel = {
  w: 40.64, top: 128, bottom: 4,
  items: [
    ...keyRow('arm', 'ARM', 111, 'red', 'arm', 'red'),
    GAIN, { kind: 'text', at: [20.3, 82.5], s: 'GAIN', size: 2.2 },
    ...keyRow('scratch', 'SCRATCH', 72, 'black', 'scratch', 'amber'),
    { kind: 'led', label: 'recording', at: [20.3, 17], colour: 'red', meter: 'rec' }, { kind: 'text', at: [20.3, 12.5], s: 'REC', size: 2.1 },
  ],
};

/** The EQ trims (user, 2026-12-04: "in the M411 we needed the EQ functions as trim pots"):
 *  LO EQ / HI EQ / GAP EQ, screwdriver pots beside the bar, ± 6 dB. */
export const TRIM_DB = 6;
/** GAP EQ: 0 … +5.5 dB, the peak falling 20 → 10 kHz as it comes up. */
export const GAP_DB = 5.5;
export const TRIMS: [TrimKey, string, string][] = [['lo_db', 'LO EQ', '100 Hz shelf'], ['hi_db', 'HI EQ', '5 kHz shelf'], ['gap_db', 'GAP EQ', 'resonant peak, 20 → 10 kHz as it comes up (the head gap)']];
export type TrimKey = 'lo_db' | 'hi_db' | 'gap_db';
export const trimAngle = (v: number, k: TrimKey = 'lo_db') => (k === 'gap_db' ? -135 + (270 * v) / GAP_DB : -135 + (270 * (v + TRIM_DB)) / (2 * TRIM_DB));
function trimHtml(t: Track, k: TrimKey, label: string, y: number): string {
  const v = t[k] ?? 0, span = 124, x = 31;
  const what = TRIMS.find((x) => x[0] === k)![2];
  return `<span class="ir-p ir-t lb-trim-t" style="left:${((19 / 40.64) * 100).toFixed(2)}%;top:${(((128 - y) / span) * 100).toFixed(2)}%;font-size:calc(var(--u) * 1.9)">${label}</span>`
    + `<button type="button" class="ir-p lb-trim" data-lb-trim="${k}" data-lb-n="${t.n}" aria-label="${esc(`${label} TRK ${t.n}`)}" title="${esc(`${label} (${what}) ${dB(v)} dB: turn with the wheel or drag; double-click: 0`)}" style="left:${((x / 40.64) * 100).toFixed(2)}%;top:${(((128 - y) / span) * 100).toFixed(2)}%;width:calc(var(--u) * 6.4);height:calc(var(--u) * 6.4)">`
    + `<svg viewBox="-10 -10 20 20"><circle r="9.4" class="lb-trim-body"/><circle r="7.2" class="lb-trim-face"/><g class="lb-trim-rot" transform="rotate(${trimAngle(v, k).toFixed(1)})"><rect x="-1" y="-7" width="2" height="14" rx="0.6" class="lb-trim-slot"/></g><circle cx="0" cy="-9.4" r="0.9" class="lb-trim-mark"/></svg></button>`;
}

/** An M411's face and its input's title (the screen, the panel, the trims, the bar). */
export function m411Face(t: Track, on: boolean, openFile: LbFile | undefined): { face: string; inTitle: string } {
  // the screen: the file the track goes into (user, 2026-12-04: "this should be the file name and 8 wide"); the Tap
  // names them by the clock, YYYY-MM-DD HH-MM-SS.wav, so the time fills the eight
  const name = !on ? 'NO TAP' : t.arm && openFile ? fileClock(openFile.path) : t.arm ? 'ARMED' : '--------';
  const inTitle = `INPUT: ${on ? (t.flow ? `${t.label || t.flow}, ${t.ch ? `channel ${t.ch}` : 'the mono sum'}` : 'none') : 'start the Ward-Beck Audio Tap'} (click to choose)`;
  const face = panelHtml({ id: `TRK${t.n}` }, M411_PANEL, { arm: t.arm, gain_db: t.gain_db, scratch: t.scratch })
      .replace(/<\/div>$/, TRIMS.map(([k, label], j) => trimHtml(t, k, label, 58 - j * 13)).join('') + `<div class="lb-screen" style="left:6%;width:88%;top:${((128 - 126.5) / 124 * 100).toFixed(2)}%;height:${(7 / 124 * 100).toFixed(2)}%" title="${esc(t.arm && openFile ? `${openFile.path} · ${inTitle}` : inTitle)}">${dotMatrix(name, 8)}</div>`
        + `<div class="ir-p lb-tape-at" style="left:50%;top:${((128 - 8.5) / 124 * 100).toFixed(2)}%;width:92%">${maskingTape(tapes, `TRK${t.n}`, '', { cls: 'lb-tape' })}</div>`
        + `<div class="lb-bar" data-meter-ch="${t.n - 1}" style="left:9%;width:26%;top:${((128 - 64) / 124 * 100).toFixed(2)}%;height:${(44 / 124 * 100).toFixed(2)}%"></div></div>`);
  return { face, inTitle };
}
