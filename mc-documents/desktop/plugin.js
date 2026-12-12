// mc-documents — the desktop half (Hermes Desktop Plugin SDK).
//
// P3 WAVE 4 ("documents"). The Trinity Document Hub as desktop panes, backed by
// the plugin's own scoped backend at /api/plugins/mc-documents. Each pane reaches
// its route with ctx.rest('/documents...') — the shared door namespace.
//
// THE STORE. The Library pane renders what GET /documents returns, which prefers
// the Postgres `document_hub` system of record and falls back to documents.json
// only when PG is unreachable. The pane shows the payload's own `store` field
// (postgres | json_fallback | empty) and `updated_at` so the reader always knows
// which truth it is looking at, and freshness is the read time.
//
// Faithfulness: a PANEL REBUILD, not a pixel-parity diff (P2 §5). Every pane
// renders the SAME fields the served panel returns, read live at request time.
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

// ---- the four views (id, label, route, sidebar codicon) ---------------------
const VIEWS = [
  { id: 'library', label: 'Document Library', path: '/documents', icon: 'book' },
  { id: 'structure', label: 'Kinds, Folders & Statuses', path: '/documents/kinds', icon: 'list-tree' },
  { id: 'acks', label: 'Acknowledgements', path: '/documents/acks', icon: 'check-all' },
  { id: 'meta', label: 'Hub Health', path: '/documents/meta', icon: 'heart' },
  // view-memory (ledger: PARTIAL — km-* tabs had no single home). The CKO home.
  { id: 'memory', label: 'Knowledge & Memory', path: '/memory', icon: 'database' }
]

// ---- formatting + a small generic renderer (no deps) ------------------------
const _num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString())
const _bytes = (n) => {
  if (n === null || n === undefined) return '—'
  const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let v = Number(n)
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(i ? 1 : 0)} ${u[i]}`
}
const _when = (n) => {
  if (n === null || n === undefined) return '—'
  const ms = Number(n) < 1e12 ? Number(n) * 1000 : Number(n)
  try { return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') } catch (e) { return String(n) }
}

const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '14px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  card: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px', flex: '1 1 240px', minWidth: '210px' },
  cardTitle: { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '2px 0' },
  pill: (ok) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: ok ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }),
  num: { fontFamily: 'monospace' },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '12px' },
  th: { textAlign: 'left', padding: '4px 8px', borderBottom: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)', fontWeight: 500 },
  td: { padding: '4px 8px', borderBottom: '1px solid var(--ui-border)', verticalAlign: 'top' }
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

// The store provenance pill — the wave's headline fact.
function StorePill({ store }) {
  const ok = store === 'postgres'
  return jsx('span', { style: T.pill(ok), children: store || 'unknown' })
}

function Value({ v }) {
  if (v === null || v === undefined) return jsx('span', { style: T.num, children: '—' })
  if (typeof v === 'boolean') return jsx('span', { style: T.num, children: v ? 'true' : 'false' })
  if (typeof v === 'number') return jsx('span', { style: T.num, children: _num(v) })
  if (typeof v === 'string') return jsx('span', { style: T.num, children: v.length > 200 ? v.slice(0, 200) + '…' : v })
  return jsx('span', { style: T.num, children: Object.keys(v).length + ' fields' })
}

function ObjectCard({ title, obj, skip }) {
  const keys = Object.keys(obj || {}).filter((k) => !skip.includes(k))
  return jsxs(Card, { title, children: keys.slice(0, 30).map((k) => {
    const v = obj[k]
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return jsx(KV, { k, v: jsx(Value, { v: Object.keys(v).length + ' fields' }) }, k)
    }
    if (Array.isArray(v)) {
      return jsx('div', { key: k, style: { marginTop: '4px' }, children: [
        jsx('div', { style: T.sub, children: `${k} (${v.length})` }),
        ...v.slice(0, 8).map((item, i) =>
          jsx('div', { key: i, style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
            children: typeof item === 'object' ? Object.keys(item).length + ' fields' : String(item) }))
      ] })
    }
    return jsx(KV, { k, v: jsx(Value, { v }) }, k)
  }) })
}

function hint(res, keys) {
  if (!res) return null
  for (const k of keys) if (Array.isArray(res[k])) return res[k]
  return null
}

// ---- the LIBRARY pane — the collapsed store read ----------------------------
function LibraryView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const [sel, setSel] = useState(null)      // doc_id
  const [detail, setDetail] = useState(null)
  const [q, setQ] = useState('')

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/documents'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])

  const openDetail = useCallback(async (id) => {
    setSel(id); setDetail({ status: 'loading' })
    try { setDetail({ status: 'ok', data: await ctx.rest(`/documents/${encodeURIComponent(id)}`) }) }
    catch (e) { setDetail({ status: 'error', error: String((e && e.message) || e) }) }
  }, [])

  const d = state.data
  const docs = hint(d, ['documents']) || []
  const searchBlob = (x) => [x.title, x.name, x.id, x.kind, x.folder, x.status].filter(Boolean).join(' ').toLowerCase()
  const filtered = q
    ? docs.filter((x) => searchBlob(x).includes(q.toLowerCase()))
    : docs
  const stamp = d ? d.updated_at : null

  const header = jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
    jsx('div', { style: T.h, children: 'Mission Control — Documents' }),
    jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' }),
    jsx('span', { style: T.sub, children: stamp ? `updated ${stamp}` : state.status })
  ] })

  if (state.status === 'error')
    return jsxs('div', { style: T.wrap, children: [header, jsx('div', { style: T.sub, children: `error: ${state.error}` })] })
  if (!d)
    return jsxs('div', { style: T.wrap, children: [header, jsx('div', { style: T.sub, children: 'reading the document store…' })] })

  const kinds = Array.isArray(d.kinds) ? d.kinds : []
  const folders = Array.isArray(d.folders) ? d.folders : []

  return jsxs('div', { style: T.wrap, children: [
    header,
    jsx('div', { style: T.row, children: [
      jsx(Card, { title: 'Store', children: jsxs('div', { children: [
        jsxs('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
          jsx('span', { style: T.sub, children: 'system of record' }),
          jsx(StorePill, { store: d.store })
        ] }),
        jsx(KV, { k: 'database', v: d.database || '—' }),
        jsx(KV, { k: 'documents', v: _num(d.count != null ? d.count : docs.length) })
      ] }) }),
      jsx(Card, { title: 'Classification', children: jsxs('div', { children: [
        jsx(KV, { k: 'kinds', v: _num(kinds.length) }),
        jsx(KV, { k: 'folders', v: _num(folders.length) }),
        jsx(KV, { k: 'shown', v: _num(filtered.length) })
      ] }) }),
      jsx(Card, { title: 'Glass', children: jsx(ObjectCard, { title: '', obj: d.glass || {}, skip: [] }) })
    ] }),
    jsxs('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' }, children: [
      jsx('input', {
        style: { ...T.btn, flex: '1 1 auto', padding: '4px 8px' },
        placeholder: 'filter documents…', value: q,
        onChange: (e) => setQ(e.target.value || '')
      }),
      jsx('span', { style: T.sub, children: `${filtered.length} of ${docs.length}` })
    ] }),
    jsx('div', { style: { border: '1px solid var(--ui-border)', borderRadius: '8px', overflow: 'auto' }, children: [
      jsxs('table', { style: T.table, children: [
        jsx('thead', { children: jsx('tr', { children: ['title', 'kind', 'folder', 'status', 'version', 'size', 'updated', ''].map((h) =>
          jsx('th', { style: T.th, children: h }, h)) }) }),
        jsx('tbody', { children: filtered.slice(0, 400).map((doc, i) => jsxs('tr', { children: [
          jsx('td', { style: T.td, children: jsx('a', { href: '#', onClick: (e) => { e.preventDefault(); openDetail(doc.id) },
            children: doc.title || doc.name || doc.id }) }),
          jsx('td', { style: T.td, children: doc.kind || '—' }),
          jsx('td', { style: T.td, children: doc.folder || '—' }),
          jsx('td', { style: T.td, children: doc.status || '—' }),
          jsx('td', { style: { ...T.td, ...T.num }, children: doc.version != null ? doc.version : '—' }),
          jsx('td', { style: { ...T.td, ...T.num }, children: _bytes(doc.size) }),
          jsx('td', { style: { ...T.td, ...T.num }, children: _when(doc.mtime || doc.updated_at) }),
          jsx('td', { style: T.td, children: jsx('button', { type: 'button', style: T.btn, onClick: () => openDetail(doc.id), children: 'open' }) })
        ] }, i || doc.id)) })
      ] })
    ] }),
    sel ? jsxs(Card, { title: `Document — ${sel}`, children: detail && detail.status === 'ok'
      ? jsxs('div', { children: [
          jsx('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
            jsx('span', { style: T.sub, children: 'title' }),
            jsx('span', { children: (detail.data.item || {}).title || (detail.data.item || {}).name || '—' })
          ] }),
          jsx(ObjectCard, { title: 'Fields', obj: detail.data.item || {}, skip: [] }),
          jsx('div', { style: { marginTop: '8px' }, children: [
            jsx('div', { style: T.cardTitle, children: 'preview' }),
            jsx('div', { style: { whiteSpace: 'pre-wrap', maxHeight: '220px', overflow: 'auto', margin: 0, fontSize: '12px' },
              children: (detail.data.preview || '').slice(0, 4000) || '(no preview)' })
          ] })
        ] })
      : jsx('div', { style: T.sub, children: detail && detail.status === 'error' ? `error: ${detail.error}` : 'loading…' }) }) : null
  ] })
}

// ---- the STRUCTURE pane — kinds + folders + statuses ------------------------
function StructureView() {
  const [k, setK] = useState(null); const [f, setF] = useState(null); const [s, setS] = useState(null)
  const [err, setErr] = useState(null)
  const load = useCallback(async () => {
    setErr(null)
    try {
      const [kk, ff, ss] = await Promise.all([
        ctx.rest('/documents/kinds'), ctx.rest('/documents/folders'), ctx.rest('/documents/statuses')
      ])
      setK(kk); setF(ff); setS(ss)
    } catch (e) { setErr(String((e && e.message) || e)) }
  }, [])
  useEffect(() => { load() }, [load])
  const list = (obj, key) => (obj && Array.isArray(obj[key]) ? obj[key] : [])
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Documents — Kinds, Folders & Statuses' }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
    ] }),
    err ? jsx('div', { style: T.sub, children: `error: ${err}` }) : null,
    jsx('div', { style: T.row, children: [
      jsx(Card, { title: `Kinds (${list(k, 'kinds').length})`, children: jsxs('div', { children: [
        jsx('div', { style: T.sub, children: 'custom' }),
        ...list(k, 'kinds').slice(0, 60).map((x) => jsx('div', { key: x, children: String(x) })),
        jsx('div', { style: { ...T.sub, marginTop: '6px' }, children: 'presets' }),
        ...list(k, 'presets').slice(0, 40).map((x) => jsx('div', { style: T.sub, key: x, children: String(x) }))
      ] }) }),
      jsx(Card, { title: `Folders (${list(f, 'folders').length})`, children: jsxs('div', { children: [
        ...list(f, 'folders').slice(0, 80).map((x) => jsx('div', { key: x, children: String(x) })),
        jsx(KV, { k: 'malformed rows', v: _num((f || {}).malformed_documents) })
      ] }) }),
      jsx(Card, { title: `Statuses (${list(s, 'statuses').length})`, children: jsxs('div', { children: [
        ...list(s, 'statuses').slice(0, 60).map((x) => jsx('div', { key: x, children: String(x) }))
      ] }) })
    ] })
  ] })
}

// ---- the ACKS pane — the ADR-015 acknowledgement ledger ---------------------
function AcksView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/documents/acks'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])
  const d = state.data
  const rows = hint(d, ['documents', 'acks', 'items']) || []
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Documents — Acknowledgements (ADR-015)' }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' }),
      jsx('span', { style: T.sub, children: state.status })
    ] }),
    state.status === 'error' ? jsx('div', { style: T.sub, children: `error: ${state.error}` }) : null,
    jsx('div', { style: T.row, children: [
      jsx(Card, { title: 'Required roles', children: jsx(Value, { v: (d && (d.required_roles || d.roles)) || '—' }) }),
      jsx(Card, { title: 'Coverage', children: jsxs('div', { children: [
        jsx(KV, { k: 'documents with acks', v: _num(rows.length) }),
        jsx(KV, { k: 'complete', v: _num(rows.filter((r) => r && (r.complete === true || r.status === 'complete')).length) })
      ] }) })
    ] }),
    jsx(ObjectCard, { title: 'Ledger', obj: d || {}, skip: [] })
  ] })
}

// ---- the META pane — catalog honesty ----------------------------------------
function MetaView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/documents/meta'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])
  const d = state.data
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Documents — Hub Health' }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' }),
      jsx('span', { style: T.sub, children: state.status })
    ] }),
    state.status === 'error' ? jsx('div', { style: T.sub, children: `error: ${state.error}` }) : null,
    jsx('div', { style: T.row, children: [jsx(ObjectCard, { title: 'meta', obj: d || {}, skip: [] })] })
  ] })
}

// ---- the KNOWLEDGE & MEMORY view (view-memory) — the km-* tabs' single home --
// HUMAN LAYER — COPIED FROM THE GLASS, NOT REINVENTED. Every heading, KPI label,
// tab label, lead sentence, empty-state line and status word below is the served
// glass's, read verbatim from innoveaux-site/html/control/business/index.html
// (#view-memory, plus the renderKpis/renderList wording at the foot of that page).
// The earlier generic field/key-value dump renderer is gone; values come from the
// LIVE route GET /memory, read at request time.
const KM_LEAD = 'Live: approvals queue, vault corpus/git, integrity pressure. Not wired: rubric / provenance / xrefs.'
const KM_LEAD_ERR = 'Could not load live API or public snapshot. Check /api proxy or /control/api/knowledge_memory.json export.'
const KM_LOADING = 'Loading live memory / vault telemetry…'
const KM_HONEST = 'This workspace is Partial: live approvals + vault + pressure + CKO domain tiles. Integrity rubric, provenance graph, and cross-ref checker not wired.'
const KM_CKO_META = 'CKO repair suite metrics (ownership stays CKO). R/Y/G tiles + residual issue lines.'
const KM_NOT_WIRED_LEAD = 'Intentionally not shown as Live. These need product APIs before they earn UI:'
const KM_OWNERSHIP = 'Repair jobs: CKO · Dashboard metrics: CSE · CEO Telegram: forbidden without explicit order · deliver=local'

const KM = {
  kpis: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', margin: '12px 0 16px' },
  metric: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px' },
  mLabel: { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)' },
  mValue: { fontSize: '20px', fontWeight: 600, margin: '4px 0 2px' },
  mSub: { fontSize: '11px', color: 'var(--ui-text-tertiary)' },
  tabs: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '10px 0' },
  chip: { display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', marginRight: '6px', background: 'transparent', color: 'var(--ui-text-secondary)' },
  item: { borderTop: '1px solid var(--ui-border)', padding: '8px 0' },
  title: { fontWeight: 600, marginBottom: '2px' },
  meta: { color: 'var(--ui-text-tertiary)', fontSize: '12px' },
  toolbar: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }
}

// One metric tile — the glass's card.metric (label / value / sub).
function KmMetric({ label, value, sub }) {
  return jsxs('div', { style: KM.metric, children: [
    jsx('div', { style: KM.mLabel, children: label }),
    jsx('div', { style: KM.mValue, children: value }),
    jsx('div', { style: KM.mSub, children: sub })
  ] })
}

function MemoryView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const [tab, setTab] = useState('approvals')
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/memory'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])

  const d = state.data
  const errored = state.status === 'error'
  const badge = errored ? 'Error' : 'Partial'
  const lead = errored ? KM_LEAD_ERR : KM_LEAD

  const header = jsxs('header', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }, children: [
    jsxs('div', { children: [
      jsx('h1', { style: { ...T.h, fontSize: '16px' }, children: 'Knowledge & Memory' }),
      jsx('p', { style: { ...KM.meta, maxWidth: '72ch', margin: '4px 0 0' }, children: lead })
    ] }),
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' }, children: [
      jsx('span', { style: T.pill(!errored), children: badge }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
    ] })
  ] })

  if (errored) return jsxs('div', { style: T.wrap, children: [header] })
  if (!d) return jsxs('div', { style: T.wrap, children: [header, jsx('p', { style: KM.meta, children: KM_LOADING })] })

  const ap = d.approvals || {}, v = d.vault || {}, g = v.git || {}, fc = v.file_counts || {}
  const vj = d.vault_journal || {}, pr = d.pressure || {}, cko = d.cko_health || {}, mp = d.memory_provider || {}
  const byProfile = ap.by_profile || {}
  const seats = Object.keys(byProfile)

  const pendingSub = seats.length
    ? seats.map((s) => s.toUpperCase() + ' ' + _num((byProfile[s] || {}).pending)).join(' · ')
    : 'No backlog'
  const gitValue = g.is_git_repo ? (g.dirty ? 'Dirty' : 'Clean') : 'No git'
  const gitSub = g.is_git_repo
    ? ((g.branch || 'branch') + (g.last_commit ? ' · ' + g.last_commit : ''))
    : (v.path || 'path unknown')
  const gitLine = g.is_git_repo
    ? `${g.branch || '?'} · ${g.dirty ? 'dirty' : 'clean'} · untracked ${_num(g.untracked_plus_modified || 0)}${g.last_commit ? ' · last ' + g.last_commit : ''}`
    : 'Not a git repository at selected vault path'

  const tabs = [['approvals', 'Approvals'], ['vault', 'Vault'], ['pressure', 'Pressure'], ['cko', 'CKO Health'], ['notwired', 'Not Wired']]

  let body
  if (tab === 'approvals') {
    body = jsxs('div', { children: [
      jsxs('div', { style: KM.toolbar, children: [
        jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' }),
        jsx('button', { type: 'button', style: T.btn, disabled: true, title: 'Mutations require live /api (not available on public static origin)', children: 'Reject >7d' }),
        jsx('span', { style: KM.meta, children: `${_num(ap.total_pending)} pending · ${_num(pr.residual_total)} residual` })
      ] }),
      jsxs('div', { style: { margin: '10px 0' }, children: [
        jsx('button', { type: 'button', style: KM.chip, children: 'ALL ' + _num(ap.total_pending) }),
        ...seats.map((s) => jsx('button', { type: 'button', style: KM.chip, children: s.toUpperCase() + ' ' + _num((byProfile[s] || {}).pending) }, s))
      ] }),
      (ap.total_pending || 0) === 0
        ? jsx('div', { style: KM.item, children: jsxs('div', { children: [
            jsx('div', { style: KM.title, children: 'Approval queue clear for this filter' }),
            jsx('div', { style: KM.meta, children: 'No pending MEMORY/USER writes' })
          ] }) })
        : seats.map((s) => jsxs('div', { style: KM.item, children: [
            jsx('div', { style: KM.title, children: 'MEMORY/USER writes waiting' }),
            jsx('div', { style: KM.meta, children: `${s.toUpperCase()} · ${_num((byProfile[s] || {}).pending)} pending · ${_num((byProfile[s] || {}).residual)} residual` })
          ] }, s))
    ] })
  } else if (tab === 'vault') {
    body = jsxs('div', { children: [
      jsx('div', { style: KM.kpis, children: [
        jsx(KmMetric, { label: 'Vault Path', value: jsx('span', { style: { fontSize: '13px' }, children: v.path || '—' }), sub: v.exists === false ? 'Missing' : 'Present' }),
        jsx(KmMetric, { label: 'Files / Markdown', value: `${_num(fc.total)} / ${_num(fc['.md'])}`, sub: 'Staleness · ' + (vj.stale ? 'stale' : 'fresh') }),
        jsx(KmMetric, { label: 'Active Memory Files', value: '—', sub: 'MEMORY.md · USER.md' })
      ] }),
      jsxs('div', { style: KM.item, children: [
        jsx('div', { style: KM.title, children: 'Git status' }),
        jsx('div', { style: KM.meta, children: gitLine })
      ] }),
      jsxs('div', { style: KM.item, children: [
        jsx('div', { style: KM.title, children: 'Honest badge note' }),
        jsx('div', { style: KM.meta, children: KM_HONEST })
      ] })
    ] })
  } else if (tab === 'pressure') {
    body = jsxs('div', { children: [
      jsx('div', { style: KM.kpis, children: [
        jsx(KmMetric, { label: 'Approval Backlog', value: _num(pr.pending_total), sub: pr.label || '—' }),
        jsx(KmMetric, { label: 'Residual', value: _num(pr.residual_total), sub: 'Pending + checkpoints' }),
        jsx(KmMetric, { label: 'Continuity Escalator', value: pr.escalator_present ? 'Present' : 'Absent', sub: pr.escalator_stale ? 'STALE' : 'fresh' })
      ] }),
      jsx('div', { style: KM.item, children: jsxs('div', { children: [
        jsx('div', { style: KM.title, children: 'No knowledge-linked bottlenecks in current feed' }),
        jsx('div', { style: KM.meta, children: 'Broader board still tracks process delays elsewhere' })
      ] }) })
    ] })
  } else if (tab === 'cko') {
    body = jsxs('div', { children: [
      jsx('p', { style: KM.meta, children: KM_CKO_META }),
      jsx('div', { style: KM.kpis, children: [
        jsx(KmMetric, { label: 'Watchdogs', value: cko.watchdog_last_run || '—', sub: cko.watchdog_journal_age_s != null ? `journal age ${_num(cko.watchdog_journal_age_s)}s` : 'journal age —' }),
        jsx(KmMetric, { label: 'Memory gate', value: cko.memory_gate_stale ? 'STALE' : 'fresh', sub: 'Pending write gate' }),
        jsx(KmMetric, { label: 'Vault git', value: cko.vault_git_stale ? 'STALE' : 'fresh', sub: 'Repo discipline' }),
        jsx(KmMetric, { label: 'Memory provider (Hindsight)', value: mp.reachable ? 'Reachable' : (mp.error ? 'Unreachable' : '—'), sub: mp.status || mp.database || '—' })
      ] }),
      jsx('p', { style: { ...KM.meta, marginTop: '10px' }, children: KM_OWNERSHIP })
    ] })
  } else {
    body = jsxs('div', { children: [
      jsx('p', { style: KM.meta, children: KM_NOT_WIRED_LEAD }),
      jsxs('div', { children: (d.not_wired || []).map((n) => jsxs('div', { style: KM.item, children: [
        jsx('div', { style: KM.title, children: n.label }),
        jsx('div', { style: KM.meta, children: n.note })
      ] }, n.key)) })
    ] })
  }

  return jsxs('div', { style: T.wrap, children: [
    header,
    jsx('div', { style: KM.kpis, children: [
      jsx(KmMetric, { label: 'Pending Approvals', value: _num(ap.total_pending), sub: pendingSub }),
      jsx(KmMetric, { label: 'Vault Markdown', value: _num(fc['.md']), sub: fc.total != null ? `${_num(fc.total)} total files` : 'Corpus size' }),
      jsx(KmMetric, { label: 'Git', value: gitValue, sub: gitSub }),
      jsx(KmMetric, { label: 'Integrity Pressure', value: pr.label || '—', sub: `${_num(pr.pending_total)} pending · ${_num(pr.residual_total)} residual` })
    ] }),
    jsx('div', { style: KM.tabs, children: tabs.map(([id, l]) => jsx('button', { type: 'button', style: { ...T.btn, ...(tab === id ? { fontWeight: 600 } : {}) }, onClick: () => setTab(id), children: l }, id)) }),
    body
  ] })
}

const VIEW_COMPONENT = { library: LibraryView, structure: StructureView, acks: AcksView, meta: MetaView, memory: MemoryView }

function View({ view }) {
  const C = VIEW_COMPONENT[view.id] || LibraryView
  return jsx(C, {})
}

function OverviewPage() {
  const [ping, setPing] = useState(null)
  useEffect(() => {
    (async () => { try { setPing(await ctx.rest('/ping')) } catch (e) { setPing({ ok: false, error: String(e) }) } })()
  }, [])
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Mission Control — Documents' }),
      jsx('span', { style: T.sub, children: ping ? `wave ${ping.wave} · ${ping.panels ? ping.panels.length : 0} views` : '…' })
    ] }),
    jsx(LibraryView, {}),
    jsx(StructureView, {}),
    jsx(AcksView, {}),
    jsx(MetaView, {})
  ] })
}

export default {
  id: 'mc-documents', // must equal the folder name
  name: 'Mission Control — Documents',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    // The overview page + its sidebar row.
    ctx.register({ id: 'page', area: ROUTES_AREA, title: 'Documents', data: { path: '/mc-documents' }, render: () => jsx(OverviewPage, {}) })
    // Rail row removed — Mission Control holds the sub-pages (CEO 2026-12-09); the route stays.

    // A page + a right-docked PANE per view — the wave's deliverable is the set
    // of panes; each is independently reachable and independently verifiable.
    VIEWS.forEach((v) => {
      ctx.register({ id: `page-${v.id}`, area: ROUTES_AREA, title: v.label, data: { path: `/mc-documents/${v.id}` }, render: () => jsx(View, { view: v }) })
      ctx.register({ id: `pane-${v.id}`, area: PANES_AREA, title: `Documents — ${v.label}`, data: { placement: 'right', width: '420px' }, render: () => jsx(View, { view: v }) })
    })

    // A status chip: is the document store reachable, and which store is it?
    function DocumentsChip() {
      const [s, setS] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/documents'); setS(res && res.store ? res.store : (res ? 'ok' : null)) }
        catch (e) { setS(false) }
      }, [])
      useEffect(() => { check() }, [check])
      const label = s === null ? 'DOC …' : s === false ? 'DOC ✕' : s === 'postgres' ? 'DOC ●PG' : `DOC ●${String(s).slice(0, 4)}`
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'Mission Control — Documents plugin door (store pill)',
        onClick: () => { host.navigate('/mc-documents') },
        children: label
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 143, render: () => jsx(DocumentsChip, {}) })
  }
}
