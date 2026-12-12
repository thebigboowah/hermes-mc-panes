// mc-crm-v2 — the desktop half (Hermes Desktop Plugin SDK).
//
// P3 WAVE 5 ("crm_v2" — the CRM spine). The Trinity CRM surface as desktop panes,
// backed by the plugin's own scoped backend at /api/plugins/mc-crm-v2. Each pane
// reaches its route with ctx.rest('/crm/v2/...') — the shared door namespace.
//
// HUMAN LAYER — COPIED FROM THE GLASS, NOT REINVENTED. This pane reproduces the
// served CRM lens (innoveaux-site/html/control/js/crm-panel.js, the ADR-032
// relationship OS glass behind id="view-crm"): the same lens labels (Dashboard,
// Businesses, Contacts, Opportunities, Projects, Tasks), the same list chrome
// (toolbar, the table column headings), the same locked empty sentences, the same
// provenance. The earlier generic field-dump / key-value / JSON renderer is gone.
//
// THE STORE. Every pane renders what the vendored crm_v2 router returns, which reads
// the Postgres `crm` system of record (the platform Postgres host). The pane shows the payload's
// own live_sor provenance so the reader always knows which truth it is looking at,
// and freshness is the read time. The served crm-snapshot.json projection is never
// touched — see dashboard/plugin_api.py.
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

// ---- the CRM lenses — labels are CEO nouns, exactly as the glass left nav -----
// (crm-panel.js LENSES, lines 19-29. Internal ids keep working paths; the labels
// are the human vocabulary the reader sees.)
const VIEWS = [
  { id: 'dashboard', label: 'Dashboard', path: '/crm/v2/dashboard', icon: 'dashboard' },
  { id: 'businesses', label: 'Businesses', path: '/crm/v2/organizations', icon: 'organization' },
  { id: 'contacts', label: 'Contacts', path: '/crm/v2/contacts', icon: 'person' },
  { id: 'opportunities', label: 'Opportunities', path: '/crm/v2/opportunities', icon: 'target' },
  { id: 'projects', label: 'Projects', path: '/crm/v2/projects', icon: 'project' },
  { id: 'activities', label: 'Activities', path: '/crm/v2/activities', icon: 'pulse' },
  { id: 'tasks', label: 'Tasks', path: '/crm/v2/tasks', icon: 'checklist' },
  { id: 'health', label: 'CRM Health', path: '/crm/v2/health', icon: 'heart' },
  { id: 'meta', label: 'CRM Catalogue', path: '/crm/v2/meta', icon: 'list-tree' }
]

// ---- the glass's locked copy — carried over verbatim (crm-panel.js) -----------
const UPDATING_COPY = 'CRM is updating — try Refresh.'
const READING_COPY = 'CRM is updating — hit Refresh in a moment.'
const DASHBOARD_NOTE = 'Dashboard aggregates open work on glass; not a separate SoR table.'

// Per-lens human vocabulary: one lead sentence, the locked empty sentence, the
// list chrome (the glass's own <th> headings) and how each field reads.
const LENS = {
  dashboard: {
    lead: 'The CRM at a glance — a visual summary of the other lenses.',
    empty: 'Dashboard is a summary of the other lenses — nothing to list here.'
  },
  businesses: {
    lead: 'The business spine — one row per business.',
    empty: 'No businesses yet. Create one with a display name.',
    add: 'Add Business',
    search: 'Search businesses…',
    columns: ['Business', 'Status', 'Type', 'Industry', 'Domain'],
    fields: [
      { key: 'name', get: (r) => r.display_name || r.legal_name || r.id },
      { key: 'status', get: (r) => r.record_status || 'active' },
      { key: 'type', get: (r) => r.org_type || '—' },
      { key: 'industry', get: (r) => r.industry || '—' },
      { key: 'domain', get: (r) => r.domain || r.website || '—' }
    ]
  },
  contacts: {
    lead: 'The person spine — one row per person.',
    empty: 'No contacts yet. Add one with a display name and email or phone.',
    add: 'Add Contact',
    search: 'Search contacts…',
    columns: ['Contact', 'Status', 'Email', 'Phone', 'Owner'],
    fields: [
      { key: 'name', get: (r) => r.full_name || r.display_name || r.preferred_name || r.id },
      { key: 'status', get: (r) => r.contact_status || 'active' },
      { key: 'email', get: (r) => r.primary_email || '—' },
      { key: 'phone', get: (r) => r.primary_phone || '—' },
      { key: 'owner', get: (r) => r.owner_user_id || '—' }
    ]
  },
  opportunities: {
    lead: 'The opportunity spine — one row per deal.',
    empty: 'No Opportunities yet.',
    search: 'Search opportunities…',
    columns: ['Opportunity', 'Business', 'Stage', 'Status', 'Value'],
    fields: [
      { key: 'name', get: (r) => r.display_name || r.title || r.name || r.id },
      { key: 'business', get: (r) => r.business_name || r.organization_id || '—' },
      { key: 'stage', get: (r) => r.commercial_stage || r.pipeline_stage || '—' },
      { key: 'status', get: (r) => r.opportunity_status || 'open' },
      { key: 'value', get: (r) => (r.amount_estimate != null && r.amount_estimate !== '' ? (r.currency || 'USD') + ' ' + r.amount_estimate : '—') }
    ]
  },
  projects: {
    lead: 'Delivery projects — one row per project.',
    empty: 'No Projects yet.',
    search: 'Search projects…',
    columns: ['Project', 'Opportunity', 'Stage', 'Status', 'Files'],
    fields: [
      { key: 'project', get: (r) => r.title || r.name || r.id },
      { key: 'opportunity', get: (r) => r.opportunity_title || (r.custom_fields && r.custom_fields.opportunity_title) || r.opportunity_id || '—' },
      { key: 'stage', get: (r) => r.delivery_stage || r.pipeline_stage || '—' },
      { key: 'status', get: (r) => r.brief_status || r.record_status || '—' },
      { key: 'files', get: (r) => _num((r.custom_fields && Array.isArray(r.custom_fields.phase4_attachments)) ? r.custom_fields.phase4_attachments.length : 0) }
    ]
  },
  activities: {
    lead: 'What happened across the CRM, newest first.',
    empty: 'No activity yet.',
    search: 'Search activities…',
    columns: ['Activity', 'Kind', 'When'],
    fields: [
      { key: 'activity', get: (r) => r.title || r.summary || r.glass_label || r.id },
      { key: 'kind', get: (r) => r.kind || r.activity_type || r.channel || '—' },
      { key: 'when', get: (r) => _when(r.occurred_at || r.created_at) }
    ]
  },
  tasks: {
    lead: 'The commitments index — one row per task.',
    empty: 'No tasks yet.',
    search: 'Search tasks…',
    columns: ['Task', 'Status'],
    fields: [
      { key: 'task', get: (r) => r.title || r.id },
      { key: 'status', get: (r) => r.status || '—' }
    ]
  }
}

// ---- human formatters -------------------------------------------------------
const _num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString())
const _when = (v) => {
  if (v === null || v === undefined || v === '') return '—'
  const d = new Date(v)
  if (isNaN(d.getTime())) return String(v)
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)
  } catch (e) { return String(v) }
}

const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '18px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  lead: { color: 'var(--ui-text-secondary, var(--ui-text-tertiary))', margin: '4px 0 0', maxWidth: '70ch' },
  head: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' },
  badge: { display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)' },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' },
  toolbar: { display: 'flex', gap: '8px', alignItems: 'center' },
  field: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '4px 8px', flex: '1 1 auto' },
  empty: { color: 'var(--ui-text-tertiary)', margin: 0 },
  tableWrap: { border: '1px solid var(--ui-border)', borderRadius: '8px', overflow: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '12px' },
  th: { textAlign: 'left', padding: '6px 10px', borderBottom: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)', fontWeight: 500 },
  td: { padding: '6px 10px', borderBottom: '1px solid var(--ui-border)', verticalAlign: 'top' },
  name: { fontWeight: 600 },
  row: { display: 'flex', gap: '10px', flexWrap: 'wrap' },
  card: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px', flex: '1 1 200px', minWidth: '170px' },
  cardTitle: { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '2px 0' },
  pill: (ok) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: ok ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }),
  foot: { color: 'var(--ui-text-tertiary)', fontSize: '11px', marginTop: 'auto' }
}

function Badge({ text }) {
  return jsx('span', { style: T.badge, children: text })
}

function Card({ title, children }) {
  return jsxs('div', { style: T.card, children: [
    title ? jsx('div', { style: T.cardTitle, children: title }) : null,
    children
  ] })
}
function KV({ k, v }) {
  return jsxs('div', { style: T.kv, children: [
    jsx('span', { style: T.sub, children: k }),
    jsx('span', { children: v })
  ] })
}

// The store provenance pill — the wave's headline fact, in human words.
function StorePill({ store }) {
  const s = String(store || '')
  const ok = s.indexOf('postgres') === 0 || s === 'postgres'
  return jsx('span', { style: T.pill(ok), children: ok ? 'Postgres · crm' : (store || 'unknown') })
}

function hint(res, keys) {
  if (!res) return null
  for (const k of keys) if (Array.isArray(res[k])) return res[k]
  return null
}

// One human table for a list lens — the glass's own <th> headings, one row per record.
function LensTable({ spec, rows }) {
  return jsxs('div', { style: T.tableWrap, children: [
    jsxs('table', { style: T.table, children: [
      jsx('thead', { children: jsx('tr', { children: spec.columns.map((c) => jsx('th', { style: T.th, children: c }, c)) }) }),
      jsx('tbody', { children: rows.map((row, i) => jsxs('tr', { children:
        spec.fields.map((f, fi) => jsx('td', { style: fi === 0 ? { ...T.td, ...T.name } : T.td, children: String(f.get(row)) }, f.key))
      }, (row && row.id) || i)) })
    ] })
  ] })
}

// ---- the LENS pane — one human view of the CRM store ------------------------
function LensView({ view }) {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const [q, setQ] = useState('')

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest(view.path), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [view])
  useEffect(() => { load() }, [load])

  const spec = LENS[view.id] || {}
  const d = state.data
  const rows = hint(d, ['items']) || []
  const filtered = q ? rows.filter((x) => spec.fields.some((f) => String(f.get(x)).toLowerCase().includes(q.toLowerCase()))) : rows
  const store = d && (d.live_sor || d.db_mode || d.store)
  const count = d && (d.count != null ? d.count : rows.length)
  const unavailable = state.status === 'error'
  const loading = state.status !== 'ok' && !unavailable
  const isEmpty = state.status === 'ok' && rows.length === 0
  const badge = unavailable ? 'Shell · Unavailable' : loading ? 'Partial · Loading' : isEmpty ? 'Live · empty' : 'Live'

  const header = jsxs('header', { style: T.head, children: [
    jsxs('div', { children: [
      jsx('h1', { style: T.h, children: `Mission Control — CRM · ${view.label}` }),
      jsx('p', { style: T.lead, children: spec.lead || '' })
    ] }),
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' }, children: [
      jsx(Badge, { text: badge }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
    ] })
  ] })

  if (unavailable)
    return jsxs('div', { style: T.wrap, children: [header, jsx('p', { style: T.empty, children: UPDATING_COPY })] })
  if (loading)
    return jsxs('div', { style: T.wrap, children: [header, jsx('p', { style: T.empty, children: READING_COPY })] })
  if (!d)
    return jsxs('div', { style: T.wrap, children: [header, jsx('p', { style: T.empty, children: READING_COPY })] })

  // Dashboard and the catalogue lenses are prose, not lists — the glass hides the
  // list for Dashboard; the note is the store's own human sentence.
  const isList = !!(spec.columns && spec.fields)

  return jsxs('div', { style: T.wrap, children: [
    header,
    jsxs('div', { style: T.row, children: [
      jsx(Card, { title: 'Store', children: jsxs('div', { children: [
        jsxs('div', { style: T.kv, children: [
          jsx('span', { style: T.sub, children: 'system of record' }),
          jsx(StorePill, { store: store })
        ] }),
        jsx(KV, { k: 'records', v: _num(count) })
      ] }) }),
      isList ? jsx(Card, { title: 'Shown', children: jsxs('div', { children: [
        jsx(KV, { k: 'view', v: view.label }),
        jsx(KV, { k: 'listed', v: `${_num(filtered.length)} of ${_num(rows.length)}` })
      ] }) }) : null
    ] }),
    isList
      ? (rows.length ? jsxs('div', { children: [
          jsxs('div', { style: T.toolbar, children: [
            spec.add ? jsx('button', { type: 'button', style: T.btn, children: spec.add }) : null,
            jsx('input', { style: T.field, placeholder: spec.search || 'Search…', value: q, onChange: (e) => setQ(e.target.value || '') })
          ] }),
          jsx(LensTable, { spec, rows: filtered })
        ] })
        : jsx('p', { style: T.empty, children: spec.empty || '' }))
      : jsx('p', { style: T.empty, children: view.id === 'dashboard' ? DASHBOARD_NOTE : (spec.empty || 'Nothing to list here.') }),
    jsx('p', { style: T.foot, children: 'Read live from the Postgres `crm` system of record at request time.' })
  ] })
}

const VIEW_COMPONENT = {}
VIEWS.forEach((v) => { VIEW_COMPONENT[v.id] = (props) => jsx(LensView, { view: v, ...props }) })

function View({ view }) {
  const C = VIEW_COMPONENT[view.id] || (() => jsx(LensView, { view: view }))
  return jsx(C, {})
}

function OverviewPage() {
  const [ping, setPing] = useState(null)
  useEffect(() => {
    (async () => { try { setPing(await ctx.rest('/ping')) } catch (e) { setPing({ ok: false }) } })()
  }, [])
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Mission Control — CRM' }),
      jsx('span', { style: T.sub, children: ping ? `${ping.panels ? ping.panels.length : 0} lenses · ${ping.store || ''}` : '…' })
    ] }),
    jsx(LensView, { view: VIEWS[0] }),
    jsx(LensView, { view: VIEWS[1] }),
    jsx(LensView, { view: VIEWS[2] })
  ] })
}

export default {
  id: 'mc-crm-v2', // must equal the folder name
  name: 'Mission Control — CRM',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    // The overview page + its sidebar row.
    ctx.register({ id: 'page', area: ROUTES_AREA, title: 'CRM', data: { path: '/mc-crm-v2' }, render: () => jsx(OverviewPage, {}) })
    // Rail row removed — Mission Control holds the sub-pages (CEO 2026-12-09); the route stays.

    // A page + a right-docked PANE per lens — the wave's deliverable is the set
    // of panes; each is independently reachable and independently verifiable.
    VIEWS.forEach((v) => {
      ctx.register({ id: `page-${v.id}`, area: ROUTES_AREA, title: `CRM — ${v.label}`, data: { path: `/mc-crm-v2/${v.id}` }, render: () => jsx(View, { view: v }) })
      ctx.register({ id: `pane-${v.id}`, area: PANES_AREA, title: `CRM — ${v.label}`, data: { placement: 'right', width: '460px' }, render: () => jsx(View, { view: v }) })
    })

    // A status chip: is the CRM store reachable, and which store is it?
    function CRMChip() {
      const [s, setS] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/crm/v2/health'); setS(res && (res.live_sor || res.db_mode) ? (res.live_sor || res.db_mode) : (res ? 'ok' : null)) }
        catch (e) { setS(false) }
      }, [])
      useEffect(() => { check() }, [check])
      const label = s === null ? 'CRM …' : s === false ? 'CRM ✕' : String(s).indexOf('postgres') === 0 ? 'CRM ●PG' : `CRM ●${String(s).slice(0, 4)}`
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'Mission Control — CRM plugin door (store pill)',
        onClick: () => { host.navigate('/mc-crm-v2') },
        children: label
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 144, render: () => jsx(CRMChip, {}) })
  }
}
