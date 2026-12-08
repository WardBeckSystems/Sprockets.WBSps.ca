/*! Copyright (c) 2016 Tony Kuzub. All rights reserved. Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). Distribution and reuse, in part or in any form, is strictly frowned upon; usage and permissions: 1@like.audio */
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
 *
 * One file per module: FILM.ts, TRANSPORT.ts, M411.ts; the helpers they share in kit.ts; this file the rack.
 */

import { installKnobDefs, toT, fromT } from '../../src/modules/insert-rack';
import { racks } from '../../src/audio/engine/racks';
import { shownFrames, putText, putVar } from '../../src/modules/visible-loop';
import { registerApiHover, type ApiTarget } from '../../src/app/api-hover';
import { Pod22Rack8 } from '../../POD22.WBSps.ca/web/pod22-micro';
import { sprockets, tcLabel, type Track } from './sprockets';
import { FilmTrace, filmFace, PERF_PX, RECORD_X } from './FILM';
import { esc, flowList, dB, dotMatrix, mmss } from './kit';
import { editTape, tapeBusy } from '../../src/modules/masking-tape';
import { m411Face, tapes, GAIN, TRIMS, TRIM_DB, GAP_DB, trimAngle, type TrimKey } from './M411';
import { transportFace, askFolder, FPS, OTHER } from './TRANSPORT';

export { TRIM_DB, GAP_DB };

export class SprocketsView {
  private dragging = false;
  private meters: Pod22Rack8 | null = null;
  /** the HEADS module's two rows: the RECORD head's tracks, the PLAY head's */
  private heads: [Pod22Rack8, Pod22Rack8] | null = null;
  private headsFit = false;
  private trace = new FilmTrace();
  private filmStamp = -1;
  private filmDrawn: HTMLElement | null = null;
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
      body = `<b>OUTPUT · FILES</b><small>into the BIN on the face, a folder per day in it · ${esc(s.flow)}: all eight tracks</small>`;
    }
    return `<div class="lb-menu lb-menu-${k}" role="menu">${body}</div>`;
  }

  private render(): void {
    if (tapeBusy(this.el)) return;
    if (this.dragging) return; // the knob in the hand, the field being typed in keep their elements
    this.trace.spHtml = null; // a new film face: its splices written again
    const s = sprockets.s;
    const on = sprockets.online;
    const openFile = s.files.find((f) => f.open);
    const tracks = s.tracks.map((t) => {
      const { face, inTitle } = m411Face(t, on, openFile);
      const nIn = t.inputs?.length ?? 0;
      return this.slot(`TRK${t.n}`, 'M411', `Transcription · TRK ${t.n}`, face,
        {
          in: inTitle,
          inBand: this.band('lb-band-in', `in${t.n}`, nIn, (c) => !t.ch || t.ch === c + 1, (c) => `CH ${c + 1}${t.ch === c + 1 ? ' (recorded)' : !t.ch ? ' (in the sum)' : ''}: click to record it`),
          out: `OUTPUT: ${s.flow} CH ${t.n} (click to see)`,
          outBand: this.band('lb-band-out', `out${t.n}`, 1, () => true, () => `TRK ${t.n} out`),
        });
    }).join('');
    const face = transportFace(s, on);
    const transport = this.slot('TRANSPORT', 'SPROCKETS', 'Timecode · Capture', face, {
      out: 'OUTPUT: the files, into the BIN (click to see)',
      outBand: this.band('lb-band-out', 'out', s.tracks.length, (c) => !!s.tracks[c]?.arm, (c) => `TRK ${c + 1}${s.tracks[c]?.arm ? ' (armed)' : ''}`),
    }, 2);
    // the machine (user, 2026-12-04: "this is the tab"): the film, its heads, the tracks; seven modules wide
    const f = s.film;
    const film = this.slot('FILM', 'SPROCKETS', 'Recorder · Player', filmFace(s, on), {
      in: `INPUT: ${f?.input ? `${f.input_label || f.input}, channel n to track n` : 'each M411 its own'} (click to choose one flow for all)`,
      out: `OUTPUT: the PLAY head, ${f?.out_flow ?? 'wbs-sprockets-play'} (${s.tracks.length} channels)`,
      outBand: '',
    }, 7);
    // the heads' meters on a module of their own beside the transport, a row each (user, 2026-12-06: "the output
    // meters of the sprockets should be on a module beside the sprocket driver transport … double row")
    const heads = this.slot('HEADS', 'SPROCKETS', 'Record · Play', `<div class="lb-heads">
        <b>RECORD</b><div class="lb-heads-row" data-lb-heads="rec" title="each track at the RECORD head"></div>
        <b>PLAY</b><div class="lb-heads-row" data-lb-heads="play" title="each track at the PLAY head: ${esc(f?.out_flow ?? 'wbs-sprockets-play')}"></div></div>`, { outBand: '', out: `OUTPUT: the PLAY head, ${f?.out_flow ?? 'wbs-sprockets-play'}` }); // seven wide (user, 2026-12-04: "one more module wide"; 2026-12-05: "make the tape heads 2 more module wide")
    // two tabs (user, 2026-12-04: "this should be 8 wide second page … Mag Writer"): the machine and its transport,
    // then the eight M411s together on MAG WRITER (rack-ratio.ts: data-rack-break starts a bay on a tab of its own)
    this.el.dataset.rackPageNames = 'SPROCKETS|MAG WRITER';
    this.el.innerHTML = `<div class="wbs-bay ir-bay lb-bay">${film}${transport}${heads}</div><div class="wbs-bay ir-bay lb-bay lb-bay-tracks" data-rack-break="page">${tracks}</div>`;
    this.meters = new Pod22Rack8(this.el.querySelector('.lb-bay-tracks')!);
    const row = (k: string) => new Pod22Rack8(this.el.querySelector<HTMLElement>(`[data-lb-heads="${k}"]`)!, Math.max(2, s.tracks.length));
    this.heads = [row('rec'), row('play')];
    this.headsFit = false;
    this.el.querySelectorAll('.lb-bar svg').forEach((v) => v.setAttribute('preserveAspectRatio', 'none'));
  }

  private change(e: Event): void {
    const t = e.target as HTMLElement;
    if (t.matches('select[data-lb-flow]')) sprockets.set({ track: { n: +t.dataset.lbFlow!, flow: (t as HTMLSelectElement).value, ch: 0 } });
    else if (t.matches('select[data-lb-ch]')) sprockets.set({ track: { n: +t.dataset.lbCh!, ch: +(t as HTMLSelectElement).value } });
    else if (t.matches('input[data-lb-tcin]')) sprockets.set({ [t.dataset.lbTcin!]: (t as HTMLInputElement).value.trim() });
    else if (t.matches('select[data-lb-bin]')) {
      const v = (t as HTMLSelectElement).value;
      if (v === OTHER) { (t as HTMLSelectElement).value = sprockets.s.folder; askFolder(sprockets.s.folder, (folder) => sprockets.set({ folder }), true); }
      else sprockets.set({ folder: v });
    }
    else return;
    this.dragging = false;
    (t as HTMLElement).blur();
  }

  private click(e: Event): void {
    const el = e.target as HTMLElement;
    const tp = el.closest<HTMLElement>('.lb-tape[data-mtape]');
    if (tp) { e.stopPropagation(); editTape(tp, tapes, () => this.render(), 16); return; }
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
    const fin = s.film?.in ?? [], fout = s.film?.out ?? [];
    this.heads?.[0].render(on ? { peak: fin, rms: fin } : null);
    this.heads?.[1].render(on ? { peak: fout, rms: fout } : null);
    // the bars drawn on their first frame: stretched once to fill their row
    if (this.heads && !this.headsFit) {
      const v = this.el.querySelectorAll('.lb-heads-row svg');
      v.forEach((x) => x.setAttribute('preserveAspectRatio', 'none'));
      this.headsFit = v.length > 0;
    }
    // the film: on each answer from the TAP, or once when it is drawn anew (its motion is CSS loops)
    const filmEl = this.el.querySelector<HTMLElement>('.film-face');
    if (filmEl && (sprockets.stamp !== this.filmStamp || filmEl !== this.filmDrawn)) {
      this.filmStamp = sprockets.stamp;
      this.filmDrawn = filmEl;
      this.trace.paint(filmEl, sprockets.perfsNow(), on);
    }
    // the tiny meters: -60 … 0 dBFS
    const h = (db: number | undefined) => `${Math.max(0, Math.min(100, (((on ? db : -120) ?? -120) + 60) / 60 * 100)).toFixed(0)}%`;
    this.el.querySelectorAll<HTMLElement>('[data-lb-band]').forEach((band) => {
      const k = band.dataset.lbBand!, n = +(k.match(/\d+$/)?.[0] ?? 0);
      const lv = k.startsWith('in') ? s.tracks[n - 1]?.inputs ?? [] : k === 'out' ? s.tracks.map((t) => t.dbfs) : [s.tracks[n - 1]?.dbfs ?? -120];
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
    if (h.matches('select[data-lb-bin]')) return post('BIN', s.folder, 'a path ("" = the default): a folder per day in it; the choices in folders', { folder: s.folder }, 'folder');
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
