// mc-research — the desktop half (Hermes Desktop Plugin SDK).
//
// P3 ORPHAN CLEANUP ("Catch" research inbox). The Trinity research inbox whose
// three /documents/research-inbox* proxies had no owner wave, as desktop panes
// backed by the plugin's own scoped backend at /api/plugins/mc-research.
//
// THE STORE. GET /research-inbox/cards reads ONE authoritative store: the live
// data-volume JSON file /opt/data/research-inbox/store/cards.json. The served
// control/api/catch-cards.json snapshot is a one-way projection for the glass.
//
// HUMAN LAYER — COPIED FROM THE GLASS, NOT REINVENTED. This pane reproduces the
// served Catch view (innoveaux-site/html/control/js/catch.js, BUILD 20261007-catch-v3)
// surface-for-surface: the three status columns, the locked empty sentence, the
// lead line, the badge states, the card fields (status chip, source_kind, title,
// date, source_url, why_cares, summary_md), and the "Not Product Lab" footer —
// read live at request time. The earlier generic field-dump renderer is gone.
//
// No build step: the disk door loads this file uncompiled, so UI is written with
// jsx()/jsxs() calls and the ONLY import surface is @hermes/plugin-sdk + react.

import * as SDK from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useState, useCallback, useEffect } from 'react'

const { host } = SDK
const PANES_AREA = SDK.PANES_AREA || 'panes'
const ROUTES_AREA = SDK.ROUTES_AREA || 'routes'
const STATUSBAR_RIGHT = (SDK.STATUSBAR_AREAS && SDK.STATUSBAR_AREAS.right) || 'statusBar.right'

// ctx is register()'s argument; page components live OUTSIDE register(), so capture
// it at module scope here (assigned in register) or every ctx.rest() throws.
let ctx = null

// ---- the two views (id, label, route, sidebar codicon) ----------------------
const VIEWS = [
  { id: 'cards', label: 'Catch — Research Inbox', path: '/research-inbox/cards', icon: 'lightbulb' },
  { id: 'health', label: 'Catch Health', path: '/research-inbox/health', icon: 'pulse' }
]

// The three Catch status columns, exactly as the served glass groups them.
const COLUMNS = [
  { id: 'stumbled', label: 'Stumbled' },
  { id: 'rabbithole', label: 'Rabbithole' },
  { id: 'research', label: 'Research' }
]

// The glass's locked copy — carried over verbatim (catch.js EMPTY, lines 174-179).
const EMPTY_COPY = 'Nothing caught yet — Telegram Kneaux when something snags you.'
const LEAD_COPY = 'Things that snagged you. Kneaux files them. Phone path: Telegram Kneaux.'
const UNAVAILABLE_COPY = 'Catch is unavailable. The inbox was not read, so this is not an empty book.'

// ---- human formatters -------------------------------------------------------
const _num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString())
const _date = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return String(iso)
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', year: 'numeric' }).format(d)
  } catch (e) { return String(iso) }
}

const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '18px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  lead: { color: 'var(--ui-text-secondary, var(--ui-text-tertiary))', margin: '4px 0 0', maxWidth: '70ch' },
  cols: { display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' },
  col: { flex: '1 1 240px', minWidth: '220px', border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px' },
  colH: { fontSize: '13px', fontWeight: 600, margin: '0 0 8px', display: 'flex', justifyContent: 'space-between' },
  n: { color: 'var(--ui-text-tertiary)', fontWeight: 500 },
  card: { borderTop: '1px solid var(--ui-border)', padding: '8px 0' },
  chip: { display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', marginRight: '4px', color: 'var(--ui-text-tertiary)' },
  cardTitle: { fontSize: '14px', fontWeight: 600, margin: '4px 0 2px' },
  meta: { color: 'var(--ui-text-tertiary)', fontSize: '11px', marginBottom: '4px' },
  url: { display: 'block', wordBreak: 'break-all', fontSize: '12px', marginBottom: '4px' },
  why: { margin: '4px 0 0' },
  sum: { margin: '4px 0 0', whiteSpace: 'pre-wrap' },
  empty: { color: 'var(--ui-text-tertiary)', margin: 0 },
  foot: { color: 'var(--ui-text-tertiary)', fontSize: '11px', marginTop: 'auto' },
  badge: { display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)' },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' }
}

function Badge({ text }) {
  return jsx('span', { style: T.badge, children: text })
}

// One Catch card — status chip, kind chip, title, date, URL (or "No URL"), why_cares, summary.
function CatchCard({ card }) {
  return jsxs('article', { style: T.card, children: [
    jsxs('div', { children: [
      jsx('span', { style: T.chip, children: card.status || 'stumbled' }),
      jsx('span', { style: T.chip, children: card.source_kind || 'note' })
    ] }),
    jsx('h3', { style: T.cardTitle, children: card.title || card.id }),
    jsx('div', { style: T.meta, children: _date(card.stumbled_at) }),
    card.source_url
      ? jsx('a', { style: T.url, href: card.source_url, target: '_blank', rel: 'noopener noreferrer', children: card.source_url })
      : jsx('span', { style: { ...T.meta, display: 'block' }, children: 'No URL' }),
    card.why_cares ? jsx('p', { style: T.why, children: card.why_cares }) : null,
    card.summary_md ? jsx('p', { style: T.sum, children: card.summary_md }) : null
  ] })
}

// ---- the CARDS pane — the Catch board (one column per status) ---------------
function CardsView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/research-inbox/cards'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])

  const all = Array.isArray(state.data) ? state.data : []
  const unavailable = state.status === 'error'
  const loading = state.status !== 'ok' && !unavailable
  const empty = state.status === 'ok' && all.length === 0

  const by = { stumbled: [], rabbithole: [], research: [] }
  all.forEach((c) => { const k = by[c.status] ? c.status : 'stumbled'; by[k].push(c) })

  const badge = unavailable ? 'Shell · Unavailable' : loading ? 'Partial · Loading' : empty ? 'Live · empty' : 'Live'
  const banner = unavailable ? UNAVAILABLE_COPY : empty ? EMPTY_COPY : LEAD_COPY

  return jsxs('div', { style: T.wrap, children: [
    jsxs('header', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }, children: [
      jsxs('div', { children: [
        jsx('h1', { style: T.h, children: 'Catch' }),
        jsx('p', { style: T.lead, children: banner })
      ] }),
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' }, children: [
        jsx(Badge, { text: badge }),
        jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
      ] })
    ] }),
    loading
      ? jsx('p', { style: T.empty, children: 'Reading the Catch store…' })
      : jsx('div', { style: T.cols, children: COLUMNS.map((col) => jsxs('section', { style: T.col, children: [
          jsxs('h2', { style: T.colH, children: [
            jsx('span', { children: col.label }),
            jsx('span', { style: T.n, children: by[col.id].length })
          ] }),
          by[col.id].length
            ? by[col.id].map((c) => jsx(CatchCard, { card: c }, c.id))
            : jsx('p', { style: T.empty, children: 'None in ' + col.label + '.' })
        ] }, col.id)) }),
    jsx('p', { style: T.foot, children: 'Research inbox. Not Product Lab.' })
  ] })
}

// ---- the HEALTH pane — is the store reachable, and how much does it hold? ---
function HealthView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/research-inbox/health'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])

  const d = state.data || {}
  const unreachable = state.status === 'error'
  const loading = state.status !== 'ok' && !unreachable
  const n = typeof d.count === 'number' ? d.count : null
  const badge = unreachable ? 'Unreachable' : loading ? 'Checking…' : n === 0 ? 'Reachable · empty' : 'Reachable'
  const line = unreachable
    ? 'The Catch store did not answer, so we cannot say whether it is empty or holding anything.'
    : loading
      ? 'Checking the Catch store…'
      : `The Catch store is reachable${n === null ? '' : n === 0 ? ' and empty' : ` and holds ${_num(n)} card${n === 1 ? '' : 's'}`}.`

  return jsxs('div', { style: T.wrap, children: [
    jsxs('header', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }, children: [
      jsxs('div', { children: [
        jsx('h1', { style: T.h, children: 'Catch — store health' }),
        jsx('p', { style: T.lead, children: line })
      ] }),
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' }, children: [
        jsx(Badge, { text: badge }),
        jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
      ] })
    ] }),
    unreachable ? jsx('p', { style: T.empty, children: state.error }) : null,
    jsx('p', { style: T.foot, children: 'One store: /opt/data/research-inbox/store/cards.json — read at request time.' })
  ] })
}

const VIEW_COMPONENT = { cards: CardsView, health: HealthView }
function View({ view }) {
  const C = VIEW_COMPONENT[view.id] || CardsView
  return jsx(C, {})
}

function OverviewPage() {
  return jsxs('div', { style: T.wrap, children: [
    jsx(CardsView, {}),
    jsx('div', { style: { borderTop: '1px solid var(--ui-border)', paddingTop: '12px' }, children: jsx(HealthView, {}) })
  ] })
}

export default {
  id: 'mc-research', // must equal the folder name
  name: 'Mission Control — Catch',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    // The overview page + its sidebar row.
    ctx.register({ id: 'page', area: ROUTES_AREA, title: 'Catch', data: { path: '/mc-research' }, render: () => jsx(OverviewPage, {}) })
    // Rail row removed — Mission Control holds the sub-pages (CEO 2026-12-09); the route stays.

    // A page + a right-docked PANE per view — the deliverable is the set of panes.
    VIEWS.forEach((v) => {
      ctx.register({ id: `page-${v.id}`, area: ROUTES_AREA, title: v.label, data: { path: `/mc-research/${v.id}` }, render: () => jsx(View, { view: v }) })
      ctx.register({ id: `pane-${v.id}`, area: PANES_AREA, title: `Catch — ${v.label}`, data: { placement: 'right', width: '420px' }, render: () => jsx(View, { view: v }) })
    })

    // A status chip: is the Catch store reachable, and how many cards does it hold?
    function CatchChip() {
      const [s, setS] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/research-inbox/cards'); setS(Array.isArray(res) ? res.length : (res ? 'ok' : null)) }
        catch (e) { setS(false) }
      }, [])
      useEffect(() => { check() }, [check])
      const label = s === null ? 'CATCH …' : s === false ? 'CATCH ✕' : `CATCH ${s}`
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'Mission Control — Catch plugin door (research inbox count)',
        onClick: () => { host.navigate('/mc-research') },
        children: label
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 145, render: () => jsx(CatchChip, {}) })
  }
}
