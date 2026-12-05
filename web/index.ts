/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * SPROCKETS, the recorder and player (first called the LAYBACK rack; user, 2026-12-04: "a time code locked wave recorder … records 10 minute chunks that are time
 * coded … a multi track that is based on the film layback amplifier … M410 transcription amp … record to a folder
 * in the disk based on the ntp time … an overlap of 1 second exactly in the 10 min … an in and out … take the
 * markings: the ARM, the Enable capture, and the inputs selection, and the time code as displayed"). The archive's
 * transcription amplifier is the M411 (1969).
 *
 *   M411 ×8     a track: its input selection above it (any flow, one channel or the mono sum); on its face ARM,
 *               GAIN and SCRATCH (the M411 data sheet's controls), its micro POD-22 bar, REC lit while it is written.
 *   TRANSPORT   two modules wide: the time of day as timecode, LOCK (NTP), the frame rate, IN and OUT, ENABLE
 *               CAPTURE, the next cut and the files; the folder above it.
 *
 * The TAP does the work (apps/inserts sprockets.rs → /api/sprockets). Without it the modules are drawn in colour,
 * nothing lit, and the inputs say 'no TAP'.
 */

import { installKnobDefs, panelHtml, toT, fromT, type Panel, type PanelKnob, type PanelItem } from '../../src/modules/insert-rack';
import { racks, type RackFlow } from '../../src/audio/engine/racks';
import { shownFrames, putText, putVar } from '../../src/modules/visible-loop';
import { OUTPUTS, MXL_FLOW } from '../../WebRouter/src';
import { registerApiHover, type ApiTarget } from '../../src/app/api-hover';
import { Pod22Rack8 } from '../../src/views/pod22-micro';
import { renderDotMatrix } from '../../src/views/xtm/lib/dot-matrix';
import { sprockets, tcLabel, type Track } from './sprockets';
import { filmFace, paintFilm, laneOf, spliceSvg, burnSvg, PERF_PX, RECORD_X } from './film';

const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** The router's outputs first, by their router names, ready to pick (user, 2026-12-04: "the outputs of the routed
 *  things should be here ready to go"); then every other flow. */
const ROUTER_OUT = Object.entries(MXL_FLOW).map(([c, id]) => ({ id, tag: OUTPUTS[+c]?.tag ?? '', name: OUTPUTS[+c]?.name ?? id }));
function flowList(flows: RackFlow[], on: (id: string) => boolean, attr: string): string {
  const pick = (id: string, label: string, title: string, small = '', off = false) =>
    `<button type="button" class="${on(id) ? 'lb-on' : ''}" ${attr}="${esc(id)}" title="${esc(title)}"${off ? ' disabled' : ''}>${label}${small ? ` <small>${esc(small)}</small>` : ''}</button>`;
  const routed = ROUTER_OUT.map((r) => {
    const f = flows.find((x) => x.id === r.id);
    return pick(r.id, `<b>${esc(r.tag)}</b> ${esc(r.name)}`, f ? `${r.tag} ${r.name}: ${f.id} · ${f.channels} ch · ${f.rate / 1000} kHz` : `${r.tag} ${r.name}: not sent yet (${r.id})`, f ? String(f.channels) : '', !f);
  }).join('');
  const rest = flows.filter((x) => !ROUTER_OUT.some((r) => r.id === x.id))
    .map((x) => pick(x.id, esc(x.label), `${x.id} · ${x.domain} · ${x.channels} ch · ${x.rate / 1000} kHz`, String(x.channels))).join('');
  return `<b>ROUTER</b><div class="lb-menu-list lb-menu-router">${routed}</div><b>FLOWS</b><div class="lb-menu-list">${rest}</div>`;
}
const dB = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(Math.abs(v) < 10 && v % 1 ? 1 : 0)}`;
const base = (p: string) => p.split(/[\\/]/).pop() ?? p;
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The little screens: the XTM's own 5×7 dot matrix, in red (user, 2026-12-04: "same as xtm but red"). */
const DM_ON = '#ff3b2f', DM_OFF = 'rgba(255, 59, 47, 0.08)';
const dotMatrix = (text: string, cols = text.length): string => {
  const t = text.slice(0, cols).padEnd(cols);
  return `<svg viewBox="-0.8 -0.8 ${(cols * 6.2 - 1.2 + 1.6).toFixed(1)} 7.6" preserveAspectRatio="xMidYMid meet">${renderDotMatrix(t, 0, 0, 1, DM_ON, DM_OFF)}</svg>`;
};
/** A file's name for an eight-character screen: its clock, HH-MM-SS (the date is its folder). */
const fileClock = (p: string) => (/(\d\d-\d\d-\d\d)(?: \(\d+\))?\.wav$/i.exec(p)?.[1] ?? base(p).replace(/\.wav$/i, '')).toUpperCase().slice(0, 8);

/** A key, its legend and its lamp, across the panel (the COMS's rows). */
const keyRow = (key: string, label: string, y: number, colour: 'red' | 'white' | 'black', lamp: string, led: 'red' | 'amber' | 'green' = 'green'): PanelItem[] => [
  { kind: 'push', key, label, at: [9, y], d: 8, colour },
  { kind: 'text', at: [22, y], s: label, size: 2.3 },
  { kind: 'led', label, at: [34, y], colour: led, meter: lamp },
];

const GAIN: PanelKnob = {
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
    { kind: 'led', label: 'recording', at: [20.3, 12], colour: 'red', meter: 'rec' }, { kind: 'text', at: [20.3, 7], s: 'REC', size: 2.1 },
  ],
};

/** The EQ trims (user, 2026-12-04: "in the M411 we needed the EQ functions as trim pots"):
 *  LO EQ / HI EQ / GAP EQ, screwdriver pots beside the bar, ± 6 dB. */
export const TRIM_DB = 6;
/** GAP EQ: 0 … +5.5 dB, the peak falling 20 → 10 kHz as it comes up. */
export const GAP_DB = 5.5;
const TRIMS: [TrimKey, string, string][] = [['lo_db', 'LO EQ', '100 Hz shelf'], ['hi_db', 'HI EQ', '5 kHz shelf'], ['gap_db', 'GAP EQ', 'resonant peak, 20 → 10 kHz as it comes up (the head gap)']];
type TrimKey = 'lo_db' | 'hi_db' | 'gap_db';
const trimAngle = (v: number, k: TrimKey = 'lo_db') => (k === 'gap_db' ? -135 + (270 * v) / GAP_DB : -135 + (270 * (v + TRIM_DB)) / (2 * TRIM_DB));
function trimHtml(t: Track, k: TrimKey, label: string, y: number): string {
  const v = t[k] ?? 0, span = 124, x = 31;
  const what = TRIMS.find((x) => x[0] === k)![2];
  return `<span class="ir-p ir-t lb-trim-t" style="left:${((19 / 40.64) * 100).toFixed(2)}%;top:${(((128 - y) / span) * 100).toFixed(2)}%;font-size:calc(var(--u) * 1.9)">${label}</span>`
    + `<button type="button" class="ir-p lb-trim" data-lb-trim="${k}" data-lb-n="${t.n}" aria-label="${esc(`${label} TRK ${t.n}`)}" title="${esc(`${label} (${what}) ${dB(v)} dB: turn with the wheel or drag; double-click: 0`)}" style="left:${((x / 40.64) * 100).toFixed(2)}%;top:${(((128 - y) / span) * 100).toFixed(2)}%;width:calc(var(--u) * 6.4);height:calc(var(--u) * 6.4)">`
    + `<svg viewBox="-10 -10 20 20"><circle r="9.4" class="lb-trim-body"/><circle r="7.2" class="lb-trim-face"/><g class="lb-trim-rot" transform="rotate(${trimAngle(v, k).toFixed(1)})"><rect x="-1" y="-7" width="2" height="14" rx="0.6" class="lb-trim-slot"/></g><circle cx="0" cy="-9.4" r="0.9" class="lb-trim-mark"/></svg></button>`;
}

/** The transport, two modules wide: the timecode is drawn over the panel (lb-tc), the rest are panel parts. */
const W2 = 81.28;
const FPS = ['24', '25', '29.97', '30'];
const TRANSPORT_PANEL: Panel = {
  w: W2, top: 128, bottom: 4,
  items: [
    { kind: 'led', label: 'LOCK: NTP synchronized', at: [10, 100], colour: 'green', meter: 'lock' }, { kind: 'text', at: [10, 95], s: 'LOCK', size: 2.1 },
    ...FPS.flatMap((f, i): PanelItem[] => [
      { kind: 'push', key: 'fps', label: `${f} fps`, at: [28 + i * 14, 100], d: 6.5, colour: 'black', value: i },
      { kind: 'text', at: [28 + i * 14, 95], s: f, size: 2.1 },
    ]),
    { kind: 'push', key: 'in', label: 'IN: mark the timecode now (again: clear)', at: [10, 82], d: 8, colour: 'white' }, { kind: 'text', at: [10, 76.5], s: 'IN', size: 2.2 },
    { kind: 'push', key: 'out', label: 'OUT: mark the timecode now (again: clear)', at: [10, 66], d: 8, colour: 'white' }, { kind: 'text', at: [10, 60.5], s: 'OUT', size: 2.2 },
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

export class SprocketsView {
  private dragging = false;
  private meters: Pod22Rack8 | null = null;
  /** the screw whose menu is open */
  private menu: { mod: string; k: 'in' | 'out' } | null = null;
  constructor(private el: HTMLElement) {}

  build(): this {
    installKnobDefs();
    const seen = this.el; // lazy: polled and drawn only while on screen
    sprockets.onChange(() => this.render());
    sprockets.watch(seen);
    racks.onChange(() => this.render()); // the flows the inputs offer
    racks.watch(seen);
    this.render();
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('change', (e) => this.change(e));
    // a field or a list being used keeps its element (a redraw would take it from under the hand)
    this.el.addEventListener('focusin', (e) => { if ((e.target as HTMLElement).matches('input, select')) this.dragging = true; });
    this.el.addEventListener('focusout', () => { this.dragging = false; });
    this.el.addEventListener('pointerdown', (e) => this.drag(e));
    this.el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    this.el.addEventListener('dblclick', (e) => {
      const tr = this.trimOf(e);
      if (tr) this.setTrim(tr.el, tr.n, tr.k, 0);
      else if (this.playHead(e)) { this.setOffset(0); this.render(); }
    });
    registerApiHover((el) => this.apiOf(el));
    shownFrames(seen, () => this.paint()); // lazy: a frame loop only while on screen
    return this;
  }

  /** The tiny meters: one per channel, spaced evenly across (1 … 64); the chosen ones lit by their frame. */
  private band(cls: string, key: string, n: number, sel: (c: number) => boolean, title: (c: number) => string): string {
    return `<div class="lb-band ${cls}" data-lb-band="${key}">${Array.from({ length: n }, (_, c) => `<i class="${sel(c) ? 'lb-sel' : ''}" data-lb-c="${c + 1}" title="${esc(title(c))}"><b></b></i>`).join('')}</div>`;
  }

  /** A module: the top screw picks its input (its channels' meters beside it), the bottom screw its output. */
  private slot(mod: string, model: string, does: string, face: string, io: { in?: string; out: string; inBand?: string; outBand: string }, units = 1): string {
    const dim = sprockets.online ? '' : ' ir-idle';
    const screw = (k: 'in' | 'out', title: string) => `<button type="button" class="wbs-screw lb-screw lb-screw-${k}" data-lb-sel="${k}" data-lb-mod="${mod}" aria-haspopup="menu" aria-expanded="${this.menu?.mod === mod && this.menu.k === k}" title="${esc(title)}"></button>`;
    const menu = this.menu?.mod === mod ? this.menuHtml(mod, this.menu.k) : '';
    // a wide module's slot as wide as its modules (css/components/insert-rack.css makes every slot one)
    return `<div class="ir-slot lb-slot" data-rack-units="${units}"${units > 1 ? ` style="width:${175 * units}px;min-width:${175 * units}px"` : ''}>
      <section class="wbs-mod ir-mod lb-mod" data-lb="${mod}"${units > 1 ? ` style="--rack-units:${units}"` : ''} aria-label="${esc(`${model} ${does}`)}">
        <div class="wbs-mod-top"><span>WBS</span>${io.in !== undefined ? screw('in', io.in) : '<i class="wbs-screw"></i>'}<span>${esc(model)}</span></div>
        ${io.inBand ?? ''}
        <div class="wbs-mod-does">${esc(does)}</div>
        <div class="wbs-mod-grp ir-panel-grp${dim}">${face}</div>
        ${io.outBand}${screw('out', io.out)}${menu}
      </section></div>`;
  }

  /** What a screw offers: a track's input (the flows, then its channels), its output; the transport's folder. */
  private menuHtml(mod: string, k: 'in' | 'out'): string {
    const s = sprockets.s;
    const n = +(/^TRK(\d)$/.exec(mod)?.[1] ?? 0);
    const t = s.tracks[n - 1];
    let body = '';
    if (t && k === 'in') {
      const flows = racks.flows.filter((x) => x.id !== s.flow);
      const ch = flows.find((x) => x.id === t.flow)?.channels ?? t.inputs?.length ?? 0;
      body = `<b>INPUT · TRK ${n}</b><div class="lb-menu-list">`
        + `<button type="button" class="${t.flow ? '' : 'lb-on'}" data-lb-pick-flow="">— none —</button></div>`
        + flowList(flows, (id) => id === t.flow, 'data-lb-pick-flow')
        + (t.flow ? `<b>CHANNEL</b><div class="lb-menu-chs"><button type="button" class="${t.ch ? '' : 'lb-on'}" data-lb-pick-ch="0">SUM</button>${Array.from({ length: ch }, (_, c) => `<button type="button" class="${t.ch === c + 1 ? 'lb-on' : ''}" data-lb-pick-ch="${c + 1}">${c + 1}</button>`).join('')}</div>` : '');
    } else if (mod === 'FILM' && k === 'in') {
      const flows = racks.flows.filter((x) => x.id !== s.flow && x.id !== s.film?.out_flow);
      body = `<b>INPUT · ONE FLOW, CHANNEL n TO TRACK n</b><div class="lb-menu-list">`
        + `<button type="button" class="${s.film?.input ? '' : 'lb-on'}" data-lb-pick-input="">— each M411 its own —</button></div>`
        + flowList(flows, (id) => id === s.film?.input, 'data-lb-pick-input')
        + '<small>picking one sets the tracks to its channels: as many as it has</small>';
    } else if (mod === 'FILM') {
      body = `<b>OUTPUT · PLAY HEAD</b><div class="lb-menu-list"><button type="button" class="lb-on" disabled>${esc(s.film?.out_flow ?? '')} · ${s.tracks.length} ch</button></div><small>the film, read back ${esc(s.film?.offset_frames ?? '')} frames + perfs after the RECORD head</small>`;
    } else if (t) {
      body = `<b>OUTPUT · TRK ${n}</b><div class="lb-menu-list"><button type="button" class="lb-on" disabled>${esc(s.flow)} · CH ${n}</button></div><small>into every file while ARMED; the router hears it as ${esc(s.flow)}</small>`;
    } else {
      body = `<b>OUTPUT · FILES</b><input type="text" class="lb-folder" data-lb-folder value="${esc(s.folder)}" spellcheck="false" aria-label="the folder the files go to (a folder per day in it)"${sprockets.online ? '' : ' disabled'}><small>a folder per day in it · ${esc(s.flow)}: all eight tracks</small>`;
    }
    return `<div class="lb-menu lb-menu-${k}" role="menu">${body}</div>`;
  }

  private render(): void {
    if (this.dragging) return; // the knob in the hand, the field being typed in keep their elements
    this.spHtml = null; // a new film face: its splices written again
    const s = sprockets.s;
    const on = sprockets.online;
    const openFile = s.files.find((f) => f.open);
    const tracks = s.tracks.map((t) => {
      // the screen: the file the track goes into (user, 2026-12-04: "this should be the file name and 8 wide"); the Tap
      // names them by the clock, YYYY-MM-DD HH-MM-SS.wav, so the time fills the eight
      const name = !on ? 'NO TAP' : t.arm && openFile ? fileClock(openFile.path) : t.arm ? 'ARMED' : '--------';
      const inTitle = `INPUT: ${on ? (t.flow ? `${t.label || t.flow}, ${t.ch ? `channel ${t.ch}` : 'the mono sum'}` : 'none') : 'start the Ward-Beck Audio Tap'} (click to choose)`;
      const nIn = t.inputs?.length ?? 0;
      return this.slot(`TRK${t.n}`, 'M411', `Transcription · TRK ${t.n}`,
        panelHtml({ id: `TRK${t.n}` }, M411_PANEL, { arm: t.arm, gain_db: t.gain_db, scratch: t.scratch })
          .replace(/<\/div>$/, TRIMS.map(([k, label], j) => trimHtml(t, k, label, 58 - j * 13)).join('') + `<div class="lb-screen" style="left:6%;width:88%;top:${((128 - 126.5) / 124 * 100).toFixed(2)}%;height:${(7 / 124 * 100).toFixed(2)}%" title="${esc(t.arm && openFile ? `${openFile.path} · ${inTitle}` : inTitle)}">${dotMatrix(name, 8)}</div>`
            + `<div class="lb-bar" data-meter-ch="${t.n - 1}" style="left:9%;width:26%;top:${((128 - 64) / 124 * 100).toFixed(2)}%;height:${(44 / 124 * 100).toFixed(2)}%"></div></div>`),
        {
          in: inTitle,
          inBand: this.band('lb-band-in', `in${t.n}`, nIn, (c) => !t.ch || t.ch === c + 1, (c) => `CH ${c + 1}${t.ch === c + 1 ? ' (recorded)' : !t.ch ? ' (in the sum)' : ''}: click to record it`),
          out: `OUTPUT: ${s.flow} CH ${t.n} (click to see)`,
          outBand: this.band('lb-band-out', `out${t.n}`, 1, () => true, () => `TRK ${t.n} out`),
        });
    }).join('');
    const files = s.files.slice(0, 4).map((f) => `<li class="${f.open ? 'lb-open' : ''}" title="${esc(`${f.path} · ${f.tracks} tracks · ${f.seconds} s`)}">${esc(base(f.path).replace(/\.wav$/, ''))}</li>`).join('');
    const face = panelHtml({ id: 'TRANSPORT' }, TRANSPORT_PANEL, { fps: Math.max(0, FPS.indexOf(s.fps)), in: !!s.in, out: !!s.out, capture: s.capture })
      .replace(/<\/div>$/, [
        over('lb-tc', 4, 124, 77.28, 108, `<span data-lb-tc>${dotMatrix('--:--:--:--')}</span>`, 'title="the time of day, this machine\'s clock kept by NTP"'),
        over('lb-field', 18, 85.5, 77.28, 78.5, `<input type="text" class="lb-tcin" data-lb-tcin="in" value="${esc(s.in)}" placeholder="--:--:--:--" spellcheck="false" aria-label="IN timecode"${sprockets.online ? '' : ' disabled'}>`),
        over('lb-field', 18, 69.5, 77.28, 62.5, `<input type="text" class="lb-tcin" data-lb-tcin="out" value="${esc(s.out)}" placeholder="--:--:--:--" spellcheck="false" aria-label="OUT timecode"${sprockets.online ? '' : ' disabled'}>`),
        over('lb-cut', 34, 50, 77.28, 30, '<b>NEXT CUT</b><span data-lb-cut>--:--</span><small data-lb-free></small><i class="lb-burns" title="the cue marks: motor at 8 s, changeover at 1 s"><i data-lb-burn="8"></i><i data-lb-burn="1"></i></i>'),
        over('lb-files', 4, 17, 77.28, 2, `<ol>${s.error ? `<li class="lb-err" title="${esc(s.error)}">${esc(s.error)}</li>` : ''}${on ? '' : '<li class="lb-err">needs the Ward-Beck Audio Tap</li>'}${files}</ol>`),
      ].join('') + '</div>');
    const transport = this.slot('TRANSPORT', 'SPROCKETS', 'Timecode · Capture', face, {
      out: `OUTPUT: the files, in ${s.folder || 'the folder'} (click to choose)`,
      outBand: this.band('lb-band-out', 'out', s.tracks.length, (c) => !!s.tracks[c]?.arm, (c) => `TRK ${c + 1}${s.tracks[c]?.arm ? ' (armed)' : ''}`),
    }, 2);
    // the machine (user, 2026-12-04: "this is the tab"): the film, its heads, the tracks; seven modules wide
    const f = s.film;
    const film = this.slot('FILM', 'SPROCKETS', 'Recorder · Player', filmFace(s, on), {
      in: `INPUT: ${f?.input ? `${f.input_label || f.input}, channel n to track n` : 'each M411 its own'} (click to choose one flow for all)`,
      inBand: this.band('lb-band-in', 'film-in', s.tracks.length, () => true, (c) => `TRK ${c + 1} at the RECORD head`),
      out: `OUTPUT: the PLAY head, ${f?.out_flow ?? 'wbs-sprockets-play'} (${s.tracks.length} channels)`,
      outBand: this.band('lb-band-out', 'film-out', s.tracks.length, () => true, (c) => `TRK ${c + 1} at the PLAY head`),
    }, 7); // seven wide (user, 2026-12-04: "one more module wide"; 2026-12-05: "make the tape heads 2 more module wide")
    // two tabs (user, 2026-12-04: "this should be 8 wide second page … Mag Writer"): the machine and its transport,
    // then the eight M411s together on MAG WRITER (rack-ratio.ts: data-rack-break starts a bay on a tab of its own)
    this.el.dataset.rackPageNames = 'SPROCKETS|MAG WRITER';
    this.el.innerHTML = `<div class="wbs-bay ir-bay lb-bay">${film}${transport}</div><div class="wbs-bay ir-bay lb-bay lb-bay-tracks" data-rack-break="page">${tracks}</div>`;
    this.meters = new Pod22Rack8(this.el.querySelector('.lb-bay-tracks')!);
    this.el.querySelectorAll('.lb-bar svg').forEach((v) => v.setAttribute('preserveAspectRatio', 'none'));
  }

  private change(e: Event): void {
    const t = e.target as HTMLElement;
    if (t.matches('select[data-lb-flow]')) sprockets.set({ track: { n: +t.dataset.lbFlow!, flow: (t as HTMLSelectElement).value, ch: 0 } });
    else if (t.matches('select[data-lb-ch]')) sprockets.set({ track: { n: +t.dataset.lbCh!, ch: +(t as HTMLSelectElement).value } });
    else if (t.matches('input[data-lb-tcin]')) sprockets.set({ [t.dataset.lbTcin!]: (t as HTMLInputElement).value.trim() });
    else if (t.matches('input[data-lb-folder]')) sprockets.set({ folder: (t as HTMLInputElement).value.trim() });
    else return;
    this.dragging = false;
    (t as HTMLElement).blur();
  }

  private click(e: Event): void {
    const el = e.target as HTMLElement;
    const sc = el.closest<HTMLElement>('[data-lb-sel]');
    if (sc) {
      const m = { mod: sc.dataset.lbMod!, k: sc.dataset.lbSel as 'in' | 'out' };
      this.menu = this.menu?.mod === m.mod && this.menu.k === m.k ? null : m;
      this.render();
      return;
    }
    const n = +(/^TRK(\d)$/.exec(el.closest<HTMLElement>('[data-lb]')?.dataset.lb ?? '')?.[1] ?? 0);
    const pf = el.closest<HTMLElement>('[data-lb-pick-flow]');
    if (pf && n) { sprockets.set({ track: { n, flow: pf.dataset.lbPickFlow, ch: 0 } }); this.render(); return; }
    const pi = el.closest<HTMLElement>('[data-lb-pick-input]');
    if (pi) {
      const id = pi.dataset.lbPickInput!, ch = racks.flows.find((x) => x.id === id)?.channels ?? 0;
      // one flow: as many tracks as it has channels (the amps grow with them)
      sprockets.set(id ? { tracks: Math.max(1, Math.min(64, ch || sprockets.s.tracks.length)), input: id } : { input: '' });
      this.menu = null; this.render(); return;
    }
    const tk = el.closest<HTMLElement>('[data-film-tracks]');
    if (tk) { sprockets.set({ tracks: Math.max(1, Math.min(64, sprockets.s.tracks.length + +tk.dataset.filmTracks!)) }); return; }
    const pc = el.closest<HTMLElement>('[data-lb-pick-ch]');
    if (pc && n) { sprockets.set({ track: { n, ch: +pc.dataset.lbPickCh! } }); this.menu = null; this.render(); return; }
    // a channel's meter beside the top screw: record that channel (again: the sum)
    const mc = el.closest<HTMLElement>('.lb-band-in [data-lb-c]');
    if (mc && n) { const c = +mc.dataset.lbC!; sprockets.set({ track: { n, ch: sprockets.s.tracks[n - 1]?.ch === c ? 0 : c } }); this.render(); return; }
    if (!el.closest('.lb-menu') && this.menu) { this.menu = null; this.render(); }
    const b = el.closest<HTMLElement>('button[data-ir-mod]');
    if (!b) return;
    const mod = b.dataset.irMod!, key = b.dataset.irKey!, s = sprockets.s;
    const trk = /^TRK(\d)$/.exec(mod);
    if (trk) {
      const t = s.tracks[+trk[1] - 1]!;
      if (key === 'arm' || key === 'scratch') sprockets.set({ track: { n: t.n, [key]: !t[key] } });
    } else if (mod === 'TRANSPORT') {
      if (key === 'capture') { if (s.capture) sprockets.set({ capture: false }); else askFolder(s.folder, (folder) => sprockets.set({ folder, capture: true })); }
      else if (key === 'fps') sprockets.set({ fps: FPS[+b.dataset.irVal!] });
      // IN / OUT: mark the timecode now; marked already: clear it
      else if (key === 'in' || key === 'out') sprockets.set({ [key]: s[key] ? '' : tcLabel(sprockets.sodNow(), s.fps) });
    }
    this.render();
  }

  private turn(knob: HTMLElement, t: number): void {
    const n = +(/^TRK(\d)$/.exec(knob.dataset.irMod!)?.[1] ?? 0);
    const tr = sprockets.s.tracks[n - 1];
    if (!tr) return;
    const v = Math.round(fromT(GAIN, Math.max(0, Math.min(1, t))) * 2) / 2;
    if (v === tr.gain_db) return;
    sprockets.set({ track: { n, gain_db: v } });
    knob.querySelectorAll('.ir-rot').forEach((g) => g.setAttribute('transform', `rotate(${(-150 + 300 * toT(GAIN, v)).toFixed(1)})`));
    knob.title = `GAIN ${dB(v)} dB`;
  }

  /** A trim pot under the pointer, its track and value. */
  private trimOf(e: Event): { el: HTMLElement; n: number; k: TrimKey; v: number } | null {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.lb-trim');
    if (!el) return null;
    const n = +el.dataset.lbN!, k = el.dataset.lbTrim as TrimKey;
    return { el, n, k, v: sprockets.s.tracks[n - 1]?.[k] ?? 0 };
  }

  private setTrim(el: HTMLElement, n: number, k: TrimKey, v: number): void {
    v = Math.max(k === 'gap_db' ? 0 : -TRIM_DB, Math.min(k === 'gap_db' ? GAP_DB : TRIM_DB, Math.round(v * 2) / 2));
    const t = sprockets.s.tracks[n - 1];
    if (!t || t[k] === v) return;
    sprockets.set({ track: { n, [k]: v } });
    el.querySelector('.lb-trim-rot')?.setAttribute('transform', `rotate(${trimAngle(v, k).toFixed(1)})`);
    el.title = `${TRIMS.find((x) => x[0] === k)![1]} ${dB(v)} dB`;
  }

  private knobOf(e: Event): { el: HTMLElement; tr: Track } | null {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.ir-knob[data-ir-mod]');
    const tr = el && sprockets.s.tracks[+(/^TRK(\d)$/.exec(el.dataset.irMod!)?.[1] ?? 0) - 1];
    return el && tr ? { el, tr } : null;
  }

  /** The PLAY head under the pointer: a perforation's worth of the front view's SVG units, in screen px. */
  private playHead(e: Event): { g: SVGGElement; svg: SVGSVGElement } | null {
    const g = (e.target as Element).closest<SVGGElement>('[data-film-play]');
    const svg = g?.ownerSVGElement;
    return g && svg && sprockets.online && sprockets.s.film ? { g, svg } : null;
  }

  private setOffset(perfs: number): void {
    const f = sprockets.s.film;
    if (!f) return;
    perfs = Math.max(0, Math.min(f.max_perfs, Math.round(perfs)));
    if (perfs === f.offset_perfs) return;
    f.offset_perfs = perfs;
    sprockets.set({ film: { offset_perfs: perfs } });
  }

  private drag(e: PointerEvent): void {
    const ph = this.playHead(e);
    if (ph) {
      // drag the PLAY head along the perforations: the sprocket-to-head offset (user: "so the user can move the
      // sprocket to head offset to make sync")
      const m = ph.svg.getScreenCTM();
      if (!m) return;
      this.dragging = true;
      ph.g.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => {
        const x = (ev.clientX - m.e) / m.a;
        const p = Math.round((x - RECORD_X) / PERF_PX);
        this.setOffset(p);
        ph.g.setAttribute('transform', `translate(${RECORD_X + Math.min(sprockets.s.film?.offset_perfs ?? 0, 64) * PERF_PX} 0)`);
      };
      const up = () => { ph.g.removeEventListener('pointermove', move); this.dragging = false; this.render(); };
      ph.g.addEventListener('pointermove', move);
      ph.g.addEventListener('pointerup', up, { once: true });
      ph.g.addEventListener('pointercancel', up, { once: true });
      return;
    }
    const tr = sprockets.online ? this.trimOf(e) : null;
    if (tr) {
      const y0 = e.clientY;
      let moved = false;
      const move = (m: PointerEvent) => {
        if (!moved && Math.abs(y0 - m.clientY) < 3) return;
        if (!moved) { moved = true; this.dragging = true; tr.el.setPointerCapture(e.pointerId); }
        this.setTrim(tr.el, tr.n, tr.k, tr.v + (y0 - m.clientY) / 12);
      };
      const up = () => { tr.el.removeEventListener('pointermove', move); if (moved) { this.dragging = false; this.render(); } };
      tr.el.addEventListener('pointermove', move);
      tr.el.addEventListener('pointerup', up, { once: true });
      tr.el.addEventListener('pointercancel', up, { once: true });
      return;
    }
    const k = sprockets.online ? this.knobOf(e) : null;
    if (!k) return;
    const y0 = e.clientY, start = toT(GAIN, k.tr.gain_db);
    let moved = false;
    const move = (m: PointerEvent) => {
      if (!moved && Math.abs(y0 - m.clientY) < 3) return;
      if (!moved) { moved = true; this.dragging = true; k.el.setPointerCapture(e.pointerId); }
      this.turn(k.el, start + (y0 - m.clientY) / 160);
    };
    const up = () => {
      k.el.removeEventListener('pointermove', move);
      if (moved) { this.dragging = false; this.render(); }
    };
    k.el.addEventListener('pointermove', move);
    k.el.addEventListener('pointerup', up, { once: true });
    k.el.addEventListener('pointercancel', up, { once: true });
  }

  private wheel(e: WheelEvent): void {
    if (this.playHead(e) && sprockets.s.film) { e.preventDefault(); this.setOffset(sprockets.s.film.offset_perfs + (e.deltaY < 0 ? 1 : -1)); this.render(); return; }
    const tr = sprockets.online ? this.trimOf(e) : null;
    if (tr) { e.preventDefault(); this.setTrim(tr.el, tr.n, tr.k, tr.v + (e.deltaY < 0 ? 0.5 : -0.5)); return; }
    const k = sprockets.online ? this.knobOf(e) : null;
    if (!k) return;
    e.preventDefault();
    this.turn(k.el, toT(GAIN, k.tr.gain_db) + (e.deltaY < 0 ? 0.03 : -0.03));
  }

  /** What the RECORD head laid on the film: per lane, (perforation, level) as the film ran past it. */
  private flux: Array<Array<[number, number]>> = [];
  /** Where the stock was chopped (user, 2026-12-04: "WHEN record is hit the stock gets chopped and the recording to
   *  disk begins"): the perforation at the RECORD head, and whether the take began (or ended) there. */
  private splices: Array<[number, boolean]> = [];
  private rolled: boolean | null = null;
  /** The cue marks before each cut (user, 2026-12-04: "cigarette burns in the count down"), as on a reel's end: the
   *  motor cue 8 s before, the changeover cue 1 s before, each four frames burnt in the top right corner. The
   *  perforation each began at the RECORD head. */
  private burns: number[] = [];
  private spHtml: string | null = null;
  private lastLeft: number | null = null;
  /** Each frame: the film's motion, the levels laid on it at the RECORD head, carried right to the PLAY head (user's
   *  "Sprocketed Magnetic Film" drawing: blank film left of the RECORD head, the flux right of it). */
  private paintTrace(el: HTMLElement, perfs: number, on: boolean): void {
    const f = sprockets.s.film;
    paintFilm(el, f, perfs, on);
    if (!f) return;
    const n = f.tracks, span = (900 - RECORD_X) / PERF_PX + 2;
    // a film that ran back (a new TAP, a restart) starts clean
    const last = this.flux[0]?.[this.flux[0].length - 1]?.[0];
    if (this.flux.length !== n || (last != null && perfs < last)) { this.flux = Array.from({ length: n }, () => []); this.splices = []; }
    // RECORD hit: the stock chopped at the RECORD head, the take to disk from there; let go: chopped again
    const roll = on && sprockets.s.state === 'roll';
    if (this.rolled !== null && roll !== this.rolled) this.splices.push([perfs, roll]);
    this.rolled = roll;
    this.splices = this.splices.filter(([p]) => perfs - p <= span);
    // the countdown to the next cut crossing 8 s and 1 s: a cue burnt at the RECORD head
    const st = sprockets.s, left = st.chunk_s - ((sprockets.sodNow() / 48000) % st.chunk_s);
    if (on && this.lastLeft !== null) for (const t of [8, 1]) if (this.lastLeft > t && left <= t) this.burns.push(perfs);
    this.lastLeft = left;
    this.burns = this.burns.filter((p) => perfs - p <= span + 4 * f.perfs_per_frame);
    el.classList.toggle('rolling', roll);
    const sp = el.querySelector('[data-film-splices]');
    const by = laneOf(n, 0).y + 7;
    // (written only when there is something new: no splice and no burn on the film, nothing is written)
    const spHtml = this.splices.map(([p, start]) => spliceSvg(RECORD_X + (perfs - p) * PERF_PX, start)).join('')
      // four frames each, a burn in every frame's corner (the frame's last perforation), as far as the film has run
      + this.burns.flatMap((p) => [0, 1, 2, 3].map((k) => p + (k + 1) * f.perfs_per_frame - 1).filter((q) => q <= perfs)
        .map((q) => burnSvg(RECORD_X + (perfs - q) * PERF_PX, by))).join('');
    if (sp && spHtml !== this.spHtml) { this.spHtml = spHtml; sp.innerHTML = spHtml; }
    el.querySelectorAll<SVGPathElement>('[data-film-trace]').forEach((p) => {
      const i = +p.dataset.filmTrace!, run = this.flux[i]!;
      const db = on ? f.in[i] ?? -120 : -120;
      const a = Math.max(0, Math.min(1, (db + 60) / 60));
      if (!run.length || perfs - run[run.length - 1]![0] > 0.25) run.push([perfs, a]);
      while (run.length && perfs - run[0]![0] > span) run.shift();
      const { y, h } = laneOf(n, i), mid = y + h / 2, amp = (h / 2) * 0.85;
      // the flux: an envelope round the lane's centre line, at the RECORD head now, further right the older
      let up = '', down = '';
      for (let k = run.length - 1; k >= 0; k--) {
        const [pp, v] = run[k]!, x = (RECORD_X + (perfs - pp) * PERF_PX).toFixed(1);
        up += `${up ? 'L' : 'M'}${x} ${(mid - v * amp).toFixed(1)}`;
        down = `L${x} ${(mid + v * amp).toFixed(1)}` + down;
      }
      p.setAttribute('d', up ? `${up}${down}Z` : '');
    });
  }

  /** Each frame the tab shows: the timecode, the lamps, the bars, the countdown. */
  private paint(): void {
    const s = sprockets.s, on = sprockets.online;
    const sod = sprockets.sodNow();
    const tc = this.el.querySelector<HTMLElement>('[data-lb-tc]');
    const label = tcLabel(sod, s.fps);
    if (tc && tc.dataset.shown !== label) { tc.dataset.shown = label; tc.innerHTML = dotMatrix(label); }
    const cut = this.el.querySelector<HTMLElement>('[data-lb-cut]');
    if (cut) putText(cut, on ? mmss(s.chunk_s - ((sod / 48000) % s.chunk_s)) : '--:--');
    // the cue marks in the countdown's corner, as a projectionist sees them: the motor cue at 8 s, the changeover at 1 s
    const left = s.chunk_s - ((sod / 48000) % s.chunk_s);
    this.el.querySelectorAll<HTMLElement>('[data-lb-burn]').forEach((b) => b.classList.toggle('on', on && left <= +b.dataset.lbBurn!));
    const free = this.el.querySelector<HTMLElement>('[data-lb-free]');
    if (free) putText(free, on && s.free_hours != null ? `${s.free_hours} h free` : '');
    const roll = s.state === 'roll';
    const lamps: Record<string, Record<string, boolean>> = { TRANSPORT: { lock: s.lock, wait: s.state === 'wait', roll } };
    for (const t of s.tracks) lamps[`TRK${t.n}`] = { arm: t.arm, scratch: t.scratch, rec: roll && t.arm };
    this.el.querySelectorAll<HTMLElement>('[data-lb]').forEach((m) => {
      const l = lamps[m.dataset.lb!] ?? {};
      m.querySelectorAll<HTMLElement>('[data-ir-lamp]').forEach((e) => e.classList.toggle('lit', on && !!l[e.dataset.irLamp!]));
    });
    this.meters?.render(on ? { peak: s.tracks.map((t) => t.dbfs), rms: s.tracks.map((t) => t.rms) } : null);
    const filmEl = this.el.querySelector<HTMLElement>('.film-face');
    if (filmEl) this.paintTrace(filmEl, sprockets.perfsNow(), on);
    // the tiny meters: -60 … 0 dBFS
    const h = (db: number | undefined) => `${Math.max(0, Math.min(100, (((on ? db : -120) ?? -120) + 60) / 60 * 100)).toFixed(0)}%`;
    this.el.querySelectorAll<HTMLElement>('[data-lb-band]').forEach((band) => {
      const k = band.dataset.lbBand!, n = +(k.match(/\d+$/)?.[0] ?? 0);
      const lv = k === 'film-in' ? s.film?.in ?? [] : k === 'film-out' ? s.film?.out ?? [] : k.startsWith('in') ? s.tracks[n - 1]?.inputs ?? [] : k === 'out' ? s.tracks.map((t) => t.dbfs) : [s.tracks[n - 1]?.dbfs ?? -120];
      band.querySelectorAll<HTMLElement>('b').forEach((b, c) => putVar(b, '--h', h(lv[c])));
    });
  }

  /** What a SPROCKETS control is on the Audio Tap, for the card a resting pointer opens (src/app/api-hover.ts). */
  private apiOf(el: Element): ApiTarget | null {
    if (!this.el.contains(el)) return null;
    const h = el as HTMLElement, s = sprockets.s;
    const module = h.closest('.ir-slot')?.querySelector('[data-lb]')?.getAttribute('aria-label') ?? 'SPROCKETS';
    const does = 'Ward-Beck SPROCKETS: an M411 a track, record and play heads, captured to Broadcast WAVE, timecoded by the time of day (NTP), a file every 10 minutes with 1 second over';
    const post = (control: string, value: string, range: string, body: Record<string, unknown>, read: string): ApiTarget =>
      ({ module, does, control, value, range, method: 'POST', path: '/api/sprockets', body, read: `/api/sprockets → ${read}` });
    if (h.matches('select[data-lb-flow]')) { const n = +h.dataset.lbFlow!; return post('input', s.tracks[n - 1]?.label || 'nothing', 'any MXL flow: GET /api/racks/flows', { track: { n, flow: (h as HTMLSelectElement).value || '<flow id>' } }, `tracks[${n - 1}].flow`); }
    if (h.matches('select[data-lb-ch]')) { const n = +h.dataset.lbCh!; return post('channel', String(s.tracks[n - 1]?.ch ?? 0), '0 (mono sum) | 1 …', { track: { n, ch: s.tracks[n - 1]?.ch ?? 0 } }, `tracks[${n - 1}].ch`); }
    if (h.matches('input[data-lb-tcin]')) { const k = h.dataset.lbTcin!; return post(k.toUpperCase(), (s as any)[k] || 'none', 'HH:MM:SS:FF | ""', { [k]: (s as any)[k] || 'HH:MM:SS:FF' }, k); }
    if (h.matches('.lb-trim')) {
      const n = +h.dataset.lbN!, k = h.dataset.lbTrim as TrimKey, t = TRIMS.find((x) => x[0] === k)!;
      return post(`${t[1]} (${t[2]})`, `${dB(s.tracks[n - 1]?.[k] ?? 0)} dB`, `−${TRIM_DB} … +${TRIM_DB} dB`, { track: { n, [k]: s.tracks[n - 1]?.[k] ?? 0 } }, `tracks[${n - 1}].${k}`);
    }
    if (h.matches('input[data-lb-folder]')) return post('folder', s.folder, 'a path: a folder per day in it', { folder: s.folder }, 'folder');
    const m = h.dataset.irMod, key = h.dataset.irKey;
    if (!m || !key) return null;
    const trk = /^TRK(\d)$/.exec(m);
    if (trk) {
      const n = +trk[1], t = s.tracks[n - 1]!;
      if (key === 'gain_db') return post('GAIN', `${dB(t.gain_db)} dB`, '−20 … +20 dB', { track: { n, gain_db: t.gain_db } }, `tracks[${n - 1}].gain_db`);
      if (key === 'arm' || key === 'scratch') return post(key.toUpperCase(), String(t[key]), 'true | false', { track: { n, [key]: !t[key] } }, `tracks[${n - 1}].${key}`);
    }
    if (m === 'TRANSPORT') {
      if (key === 'capture') return post('ENABLE CAPTURE', String(s.capture), 'true | false', { capture: !s.capture }, 'capture, state');
      if (key === 'fps') return post('frame rate', s.fps, FPS.join(' | '), { fps: FPS[+(h.dataset.irVal ?? 0)] }, 'fps');
      if (key === 'in' || key === 'out') return post(key.toUpperCase(), s[key] || 'none', 'HH:MM:SS:FF | ""', { [key]: s[key] ? '' : 'HH:MM:SS:FF' }, key);
    }
    return null;
  }
}

/**
 * Where the recordings go, asked before the first capture (user, 2026-12-04: "where are the recordings going? … i was
 * never asked where to record"): a prompt on the page with the folder the TAP would use, changed or kept. Kept, it is
 * not asked again for that folder in this browser (ASKED_KEY); a folder per day goes in it.
 */
const ASKED_KEY = 'xtm.sprockets.folder';
function askFolder(now: string, go: (folder: string) => void): void {
  try { if (now && localStorage.getItem(ASKED_KEY) === now) return go(now); } catch {}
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
