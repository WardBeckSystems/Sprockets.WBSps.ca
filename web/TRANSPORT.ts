/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/** The SPROCKETS TRANSPORT, two modules wide: timecode (NTP), frame rate, IN and OUT, ENABLE CAPTURE, the next cut,
 *  the files; the BIN, the folder the files go to (a red picker); and RECORD TO, the folder asked before the first
 *  capture. */

import { panelHtml, type Panel, type PanelItem } from '../../src/modules/insert-rack';
import { esc, base, dotMatrix } from './kit';
import { sprockets, type Sprockets } from './sprockets';

/** The transport, two modules wide: the timecode is drawn over the panel (lb-tc), the rest are panel parts. */
const W2 = 81.28;
/** the timecode rates, 100 the default (user, 2026-12-06: "a TC for UTC for the speed this runs at. Default 100") */
export const FPS = ['24', '25', '29.97', '30', '100'];
const TRANSPORT_PANEL: Panel = {
  w: W2, top: 128, bottom: 4,
  items: [
    { kind: 'led', label: 'LOCK: NTP synchronized', at: [10, 100], colour: 'green', meter: 'lock' }, { kind: 'text', at: [10, 95], s: 'LOCK', size: 2.1 },
    ...FPS.flatMap((f, i): PanelItem[] => [
      { kind: 'push', key: 'fps', label: `${f} fps`, at: [25 + i * 12.5, 100], d: 6.5, colour: 'black', value: i },
      { kind: 'text', at: [25 + i * 12.5, 95], s: f, size: 2.1 },
    ]),
    { kind: 'push', key: 'in', label: 'IN: mark the timecode now (again: clear)', at: [10, 82], d: 8, colour: 'white' }, { kind: 'text', at: [10, 76.5], s: 'IN', size: 2.2 },
    { kind: 'push', key: 'out', label: 'OUT: mark the timecode now (again: clear)', at: [10, 66], d: 8, colour: 'white' }, { kind: 'text', at: [10, 60.5], s: 'OUT', size: 2.2 },
    { kind: 'text', at: [10, 53.8], s: 'BIN', size: 2.2 },
    { kind: 'push', key: 'capture', label: 'ENABLE CAPTURE', at: [16, 40], d: 13, colour: 'red' },
    { kind: 'led', label: 'waiting for IN', at: [8, 27], colour: 'amber', meter: 'wait' },
    { kind: 'led', label: 'capturing', at: [24, 27], colour: 'red', meter: 'roll' },
    { kind: 'text', at: [16, 21], s: 'ENABLE CAPTURE', size: 2.2 },
  ],
};
/** Something drawn over the panel, by its corners in panel millimetres. */
const over = (cls: string, x0: number, y0: number, x1: number, y1: number, html: string, attrs = ''): string => {
  const span = TRANSPORT_PANEL.top - TRANSPORT_PANEL.bottom;
  return `<div class="${cls}" ${attrs} style="left:${((x0 / W2) * 100).toFixed(2)}%;top:${(((TRANSPORT_PANEL.top - y0) / span) * 100).toFixed(2)}%;width:${(((x1 - x0) / W2) * 100).toFixed(2)}%;height:${(((y0 - y1) / span) * 100).toFixed(2)}%">${html}</div>`;
};

/** The TRANSPORT's face: its panel, the timecode, IN / OUT fields, the next cut and the newest files over it. */
export function transportFace(s: Sprockets, on: boolean): string {
  const files = s.files.slice(0, 4).map((f) => `<li class="${f.open ? 'lb-open' : ''}" title="${esc(`${f.path} · ${f.tracks} tracks · ${f.seconds} s`)}">${esc(base(f.path).replace(/\.wav$/, ''))}</li>`).join('');
  const face = panelHtml({ id: 'TRANSPORT' }, TRANSPORT_PANEL, { fps: Math.max(0, FPS.indexOf(s.fps)), in: !!s.in, out: !!s.out, capture: s.capture })
    .replace(/<\/div>$/, [
      over('lb-tc', 4, 124, 77.28, 108, `<span data-lb-tc>${dotMatrix('--:--:--:--')}</span>`, 'title="UTC as timecode at the rate below: this machine\'s clock kept by NTP"'),
      over('lb-field', 18, 85.5, 77.28, 78.5, `<input type="text" class="lb-tcin" data-lb-tcin="in" value="${esc(s.in)}" placeholder="--:--:--:--" spellcheck="false" aria-label="IN timecode"${sprockets.online ? '' : ' disabled'}>`),
      over('lb-field', 18, 69.5, 77.28, 62.5, `<input type="text" class="lb-tcin" data-lb-tcin="out" value="${esc(s.out)}" placeholder="--:--:--:--" spellcheck="false" aria-label="OUT timecode"${sprockets.online ? '' : ' disabled'}>`),
      // the BIN (user, 2026-12-06: "the path and a selector to the path"): the folder on a red screen, a click picks
      // another of the TAP's choices or OTHER, typed in RECORD TO
      over('lb-field lb-bin', 18, 57, 77.28, 50.5, `<select data-lb-bin aria-label="BIN: the folder the files go to, a folder per day in it" title="${esc(s.folder)}"${sprockets.online ? '' : ' disabled'}>${[...new Set([s.folder, ...(s.folders ?? [])].filter(Boolean))].map((f) => `<option value="${esc(f)}"${f === s.folder ? ' selected' : ''}>${esc(f)}</option>`).join('')}<option value="${OTHER}">OTHER FOLDER…</option></select>`),
      over('lb-cut', 34, 50, 77.28, 30, '<b>NEXT CUT</b><span data-lb-cut>--:--</span><small data-lb-free></small><i class="lb-burns" title="the cue marks: motor at 8 s, changeover at 1 s"><i data-lb-burn="8"></i><i data-lb-burn="1"></i></i>'),
      over('lb-files', 4, 17, 77.28, 2, `<ol>${s.error ? `<li class="lb-err" title="${esc(s.error)}">${esc(s.error)}</li>` : ''}${on ? '' : '<li class="lb-err">needs the Ward-Beck Audio Tap</li>'}${files}</ol>`),
    ].join('') + '</div>');
  return face;
}

/**
 * Where the recordings go, asked before the first capture (user, 2026-12-04: "where are the recordings going? … i was
 * never asked where to record"): a prompt on the page with the folder the TAP would use, changed or kept. Kept, it is
 * not asked again for that folder in this browser (ASKED_KEY); a folder per day goes in it.
 */
const ASKED_KEY = 'xtm.sprockets.folder';
/** the BIN picker's last choice: type a folder */
export const OTHER = '\u0000other';
/** `ask`: always ask (the BIN's OTHER FOLDER…), not only before the first capture */
export function askFolder(now: string, go: (folder: string) => void, ask = false): void {
  try { if (!ask && now && localStorage.getItem(ASKED_KEY) === now) return go(now); } catch {}
  const back = document.createElement('div');
  back.className = 'lb-ask-back';
  back.innerHTML = `<form class="lb-ask" role="dialog" aria-label="Where to record">
      <b>RECORD TO</b>
      <p>SPROCKETS writes a Broadcast WAVE every 10 minutes, in a folder per day inside this folder, on the machine running the TAP.</p>
      <input type="text" name="folder" spellcheck="false" aria-label="Folder" value="${esc(now)}">
      <div><button type="button" class="wbs-key" data-ask="no">CANCEL</button><button type="submit" class="wbs-key active">RECORD HERE</button></div>
    </form>`;
  const close = () => back.remove();
  const inp = back.querySelector<HTMLInputElement>('input')!;
  back.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = inp.value.trim() || now;
    try { localStorage.setItem(ASKED_KEY, f); } catch {}
    close();
    go(f);
  });
  back.addEventListener('click', (e) => { if (e.target === back || (e.target as HTMLElement).closest('[data-ask="no"]')) close(); });
  back.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); e.stopPropagation(); });
  document.body.appendChild(back);
  inp.focus();
  inp.select();
}
