/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/** The SPROCKETS rack's kit: the helpers and panel parts its modules share. */

import { type PanelItem } from '../../src/modules/insert-rack';
import { type RackFlow } from '../../src/audio/engine/racks';
import { OUTPUTS, MXL_FLOW } from '../../WebRouter/src';
import { renderDotMatrix } from '../../src/views/xtm/lib/dot-matrix';

export const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** The router's outputs first, by their router names, ready to pick (user, 2026-12-04: "the outputs of the routed
 *  things should be here ready to go"); then every other flow. */
const ROUTER_OUT = Object.entries(MXL_FLOW).map(([c, id]) => ({ id, tag: OUTPUTS[+c]?.tag ?? '', name: OUTPUTS[+c]?.name ?? id }));
export function flowList(flows: RackFlow[], on: (id: string) => boolean, attr: string): string {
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
export const dB = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(Math.abs(v) < 10 && v % 1 ? 1 : 0)}`;
export const base = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The little screens: the XTM's own 5×7 dot matrix, in red (user, 2026-12-04: "same as xtm but red"). */
const DM_ON = '#ff3b2f', DM_OFF = 'rgba(255, 59, 47, 0.08)';
export const dotMatrix = (text: string, cols = text.length): string => {
  const t = text.slice(0, cols).padEnd(cols);
  return `<svg viewBox="-0.8 -0.8 ${(cols * 6.2 - 1.2 + 1.6).toFixed(1)} 7.6" preserveAspectRatio="xMidYMid meet">${renderDotMatrix(t, 0, 0, 1, DM_ON, DM_OFF)}</svg>`;
};

/** A key, its legend and its lamp, across the panel (the COMS's rows). */
export const keyRow = (key: string, label: string, y: number, colour: 'red' | 'white' | 'black', lamp: string, led: 'red' | 'amber' | 'green' = 'green'): PanelItem[] => [
  { kind: 'push', key, label, at: [9, y], d: 8, colour },
  { kind: 'text', at: [22, y], s: label, size: 2.3 },
  { kind: 'led', label, at: [34, y], colour: led, meter: lamp },
];
