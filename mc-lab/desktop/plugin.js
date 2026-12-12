// mc-lab — the desktop half (Hermes Desktop Plugin SDK).
//
// P3 WAVE 3 ("assessments / war room / product lab / ECR / applications"). The Trinity
// assessments / war-room (CEO Desk chat) / product-lab / ECR / applications
// surfaces as desktop panes, backed by the plugin's own scoped backend at
// /api/plugins/mc-lab. Each pane reaches its route with ctx.rest('/<path>').
//
// Faithfulness: this is a PANEL REBUILD, not a pixel-parity diff (P2-PILOT §5);
// 1:1 visual parity is a Phase-4 acceptance item. Every pane renders the SAME
// fields the served route returns, read live at request time, with the payload's
// own `read_at`/`generated_at` shown so a stale render is impossible.
//
// No build step: the disk door loads this file uncompiled, so UI is written with
// jsx()/jsxs() calls and the ONLY import surface is @hermes/plugin-sdk + react.

import * as SDK from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useState, useCallback, useEffect } from 'react'

const { host } = SDK
const PANES_AREA = SDK.PANES_AREA || 'panes'
const ROUTES_AREA = SDK.ROUTES_AREA || 'routes'
const NAV_AREA = SDK.SIDEBAR_NAV_AREA || SDK.SIDEBAR_NAV_AREAS || 'sidebar.nav'
const STATUSBAR_RIGHT = (SDK.STATUSBAR_AREAS && SDK.STATUSBAR_AREAS.right) || 'statusBar.right'

// ctx is register()'s argument; page components live OUTSIDE register(), so capture
// it at module scope here (assigned in register) or every ctx.rest() throws.
let ctx = null

// ---- the wave-3 panels (id, label, route, sidebar codicon) ------------------
const PANELS = [
  { id: 'assessments', label: 'Assessments', path: '/assessments', icon: 'ruby' },
  { id: 'assessments_periods', label: 'Assessment Periods', path: '/assessments/period-windows', icon: 'calendar' },
  { id: 'assessments_archives', label: 'Assessment Archives', path: '/assessments/archives', icon: 'archive' },
  { id: 'war_room_rooms', label: 'War Room — Rooms', path: '/war-room/rooms', icon: 'comment-discussion' },
  { id: 'war_room_messages', label: 'War Room — Messages', path: '/war-room/messages', icon: 'comment' },
  { id: 'war_room_status', label: 'War Room — Status', path: '/war-room/status', icon: 'pulse' },
  { id: 'war_room_live', label: 'War Room — Live', path: '/war-room/live', icon: 'broadcast' },
  { id: 'war_room_health', label: 'War Room — Health', path: '/war-room/health', icon: 'heart' },
  { id: 'product_lab_health', label: 'Product Lab — Health', path: '/product-lab/health', icon: 'heart' },
  { id: 'product_lab_meta', label: 'Product Lab — Meta', path: '/product-lab/meta', icon: 'info' },
  { id: 'product_lab_ideas', label: 'Product Lab — Ideas', path: '/product-lab/ideas', icon: 'lightbulb' },
  { id: 'product_lab_research', label: 'Product Lab — Research', path: '/product-lab/research', icon: 'search' },
  { id: 'product_lab_research_entries', label: 'Product Lab — Research Entries', path: '/product-lab/research/entries', icon: 'book' },
  { id: 'ecr_latest', label: 'ECR — Latest', path: '/ecr/latest', icon: 'report' },
  { id: 'ecr_seats', label: 'ECR — Seats', path: '/ecr/seats', icon: 'organization' },
  { id: 'ecr_feedback_tally', label: 'ECR — Feedback Tally', path: '/ecr/report-feedback-tally', icon: 'graph' },
  { id: 'ecr_feedback_list', label: 'ECR — Feedback List', path: '/ecr/report-feedback-list', icon: 'list-unordered' },
  // view-applications (ledger: NOT PORTED). Foundry Reviews (view-foundry) RETIRED
  // by CEO ruling — its pane and /foundry/reviews route are removed, not ported.
  { id: 'applications', label: 'Applications', path: '/applications', icon: 'symbol-app' }
]

// ---- formatting + a small generic renderer (no deps) ------------------------
const _num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString())
// Human one-line label for an object/array — used only as a graceful fallback so a
// nested value never leaks as raw JSON. Never prints a field dump.
const _short = (o) => {
  if (o === null || o === undefined) return '—'
  if (typeof o !== 'object') return String(o)
  if (Array.isArray(o)) return `${o.length} item${o.length === 1 ? '' : 's'}`
  return o.title || o.name || o.label || o.id || o.status || '—'
}

const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '14px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  card: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px', flex: '1 1 260px', minWidth: '220px' },
  cardTitle: { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '2px 0' },
  pill: (ok) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: ok ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }),
  badge: { display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)' },
  lead: { color: 'var(--ui-text-secondary, var(--ui-text-tertiary))', margin: '4px 0 0', maxWidth: '70ch' },
  appGrid: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-start' },
  appCard: { flex: '1 1 240px', minWidth: '220px', border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px' },
  appCardH: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' },
  appName: { fontSize: '14px', fontWeight: 600, margin: 0 },
  appBody: { margin: '6px 0 0' },
  appMeta: { marginTop: '8px' },
  foot: { color: 'var(--ui-text-tertiary)', fontSize: '11px', marginTop: 'auto' },
  num: { fontFamily: 'monospace' },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' }
}

function Card({ title, children }) {
  return jsxs('div', { style: T.card, children: [
    jsx('div', { style: T.cardTitle, children: title }),
    children
  ] })
}
function KV({ k, v }) {
  return jsxs('div', { style: T.kv, children: [
    jsx('span', { style: T.sub, children: k }),
    jsx('span', { style: T.num, children: v })
  ] })
}
function Verdict({ v }) {
  const ok = v === 'green' || v === 'ok' || v === 'up' || v === true
  return jsx('span', { style: T.pill(ok), children: v === true ? 'true' : (v === false ? 'false' : (v || '—')) })
}
function Value({ v }) {
  if (v === null || v === undefined) return jsx('span', { style: T.num, children: '—' })
  if (typeof v === 'boolean') return jsx('span', { style: T.num, children: v ? 'true' : 'false' })
  if (typeof v === 'number') return jsx('span', { style: T.num, children: _num(v) })
  if (typeof v === 'string') return jsx('span', { style: T.num, children: v.length > 200 ? v.slice(0, 200) + '…' : v })
  return jsx('span', { style: T.num, children: _short(v).slice(0, 200) })
}
function ListBlock({ name, arr }) {
  return jsxs('div', { style: { marginTop: '4px' }, children: [
    jsx('div', { style: T.sub, children: `${name} (${arr.length})` }),
    ...arr.slice(0, 12).map((item, i) =>
      jsx('div', { key: i, style: { ...T.kv, alignItems: 'baseline' }, children: [
        jsx('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          children: typeof item === 'object' ? _short(item).slice(0, 160) : String(item) })
      ] }))
  ] })
}
function ObjectCard({ title, obj, skip }) {
  const keys = Object.keys(obj || {}).filter((k) => !skip.includes(k))
  const scalars = keys.filter((k) => obj[k] === null || typeof obj[k] !== 'object')
  const lists = keys.filter((k) => Array.isArray(obj[k]))
  const nested = keys.filter((k) => obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k]))
  return jsxs(Card, { title, children: [
    ...scalars.slice(0, 30).map((k) => jsx(KV, { k, v: jsx(Value, { v: obj[k] }) }, k)),
    ...lists.map((k) => jsx(ListBlock, { name: k, arr: obj[k] }, k)),
    ...nested.slice(0, 6).map((k) => jsx(ListBlock, { name: `${k} (object)`, arr: Object.keys(obj[k]).map((x) => `${x}: ${_short(obj[k][x])}`.slice(0, 140)) }, k))
  ] })
}

// One panel: fetch its route and render verdict + the payload's own fields.
function PanelView({ panel }) {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try {
      const res = await ctx.rest(panel.path)
      setState({ status: 'ok', data: res, error: null })
    } catch (e) {
      setState({ status: 'error', data: null, error: String((e && e.message) || e) })
    }
  }, [panel.path])
  useEffect(() => { load() }, [load])

  const d = state.data
  const stamp = d && typeof d === 'object' ? (d.read_at || d.generated_at || (d.checked_at ? new Date(d.checked_at * 1000).toISOString() : null)) : null
  const header = jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
    jsx('div', { style: T.h, children: `Lab — ${panel.label}` }),
    jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' }),
    jsx('span', { style: T.sub, children: stamp ? `read ${stamp}` : state.status })
  ] })

  if (state.status === 'error')
    return jsxs('div', { style: T.wrap, children: [header, jsx('div', { style: T.sub, children: `error: ${state.error}` })] })
  if (d === null || d === undefined)
    return jsxs('div', { style: T.wrap, children: [header, jsx('div', { style: T.sub, children: `reading ${panel.path}…` })] })

  if (Array.isArray(d)) {
    return jsxs('div', { style: T.wrap, children: [header, jsx('div', { style: T.row, children: [
      jsxs(Card, { title: 'List', children: [jsx(ListBlock, { name: panel.label, arr: d })] })
    ] })] })
  }

  const verdict = d.overall || d.verdict || d.status || (d.ok === false ? 'error' : (d.ok === true ? 'ok' : null))
  return jsxs('div', { style: T.wrap, children: [
    header,
    verdict !== null ? jsx('div', { style: T.row, children: [
      jsxs(Card, { title: 'Verdict', children: [
        jsxs('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
          jsx(Verdict, { v: verdict }),
          jsx('span', { style: T.sub, children: d.panel || d.surface || panel.label })
        ] })
      ] })
    ] }) : null,
    jsx('div', { style: T.row, children: [
      jsx(ObjectCard, { title: 'Detail', obj: d, skip: ['panel', 'overall', 'verdict', 'ok', 'status'] })
    ] })
  ] })
}

// ---- the APPLICATIONS desk — human markup copied from the served glass ------
// Glass source: innoveaux-site/html/control/business/index.html,
// <section id="view-applications">. The heading "Applications", the
// "Private · not public" badge, the lead sentence, and the three app cards
// (name, status badge, sentence) are carried over VERBATIM. Live data still comes
// from ctx.rest('/applications'); a card becomes a door only once the app runs
// here — the route reports that honestly (state 'off' vs 'private-door'), never a
// fabricated green. This is not a JSON/field dump.
const APPS_LEAD = 'These cards are the apps we are moving off Replit. None of them open on the public internet. A card becomes a door only after that app is running here and you can use it from this page.'
const APPS_BADGE = 'Private · not public'
// The glass's per-card status wording, keyed by the route's state tokens.
const APP_STATE_LABEL = { off: 'Off', 'private-door': 'Private door' }
const APP_DOOR_LABEL = 'Open Punts2Profits'

function ApplicationsPage({ panel }) {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try {
      const res = await ctx.rest(panel.path)
      setState({ status: 'ok', data: res, error: null })
    } catch (e) {
      setState({ status: 'error', data: null, error: String((e && e.message) || e) })
    }
  }, [panel.path])
  useEffect(() => { load() }, [load])

  const d = state.data
  const loading = state.status !== 'ok' && state.status !== 'error'
  const cards = d && Array.isArray(d.cards) ? d.cards : []

  const header = jsxs('header', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }, children: [
    jsx('h1', { style: T.h, children: 'Applications' }),
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' }, children: [
      jsx('span', { style: T.badge, children: APPS_BADGE }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
    ] })
  ] })

  if (state.status === 'error')
    return jsxs('div', { style: T.wrap, children: [
      header,
      jsx('p', { style: T.lead, children: `Applications are unavailable. ${state.error}` })
    ] })

  return jsxs('div', { style: T.wrap, children: [
    header,
    jsx('p', { style: T.lead, children: APPS_LEAD }),
    loading
      ? jsx('p', { style: T.sub, children: 'Reading the Applications desk…' })
      : jsx('div', { style: T.appGrid, children: cards.map((c) => jsxs('article', { style: T.appCard, children: [
          jsxs('div', { style: T.appCardH, children: [
            jsx('h3', { style: T.appName, children: c.name }),
            jsx('span', { style: T.badge, children: APP_STATE_LABEL[c.state] || c.state })
          ] }),
          jsx('p', { style: T.appBody, children: c.detail }),
          c.door && c.state === 'private-door'
            ? jsx('div', { style: T.appMeta, children: jsx('a', { href: c.door, children: APP_DOOR_LABEL }) })
            : null
        ] }, c.id)) }),
    jsx('p', { style: T.foot, children: d ? `Read ${d.read_at}.` : '' })
  ] })
}

function LabPage() {
  const [ping, setPing] = useState(null)
  useEffect(() => {
    (async () => {
      try { setPing(await ctx.rest('/ping')) } catch (e) { setPing({ ok: false, error: String(e) }) }
    })()
  }, [])
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Mission Control — Lab & Desk' }),
      jsx('span', { style: T.sub, children: ping ? `wave ${ping.wave} · ${ping.panels ? ping.panels.length : 0} panels` : '…' })
    ] }),
    jsx('div', { style: T.row, children: PANELS.map((p) => jsx(PanelView, { panel: p }, p.id)) })
  ] })
}

export default {
  id: 'mc-lab', // must equal the folder name
  name: 'Mission Control — Lab & Desk',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    ctx.register({ id: 'page', area: ROUTES_AREA, title: 'Lab', data: { path: '/mc-lab' }, render: () => jsx(LabPage, {}) })
    // Rail row removed — Mission Control holds the sub-pages (CEO 2026-12-09); the route stays.

    PANELS.forEach((p) => {
      const Comp = p.id === 'applications' ? ApplicationsPage : PanelView
      ctx.register({ id: `page-${p.id}`, area: ROUTES_AREA, title: p.label, data: { path: `/mc-lab/${p.id}` }, render: () => jsx(Comp, { panel: p }) })
      ctx.register({ id: `pane-${p.id}`, area: PANES_AREA, title: `Lab — ${p.label}`, data: { placement: 'right', width: '380px' }, render: () => jsx(Comp, { panel: p }) })
    })

    function LabChip() {
      const [ok, setOk] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/ping'); setOk(!!(res && res.ok)) } catch (e) { setOk(false) }
      }, [])
      useEffect(() => { check() }, [check])
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'Mission Control — Lab plugin door',
        onClick: () => { host.navigate('/mc-lab') },
        children: ok === null ? 'LAB …' : ok ? 'LAB ●' : 'LAB ✕'
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 143, render: () => jsx(LabChip, {}) })
  }
}
