// mc-signals — the desktop half (Hermes Desktop Plugin SDK).
//
// P3 WAVE 2 ("signals & decisions"). The Trinity surfaces as desktop panes,
// backed by the plugin's own scoped backend at /api/plugins/mc-signals. Each
// pane reaches its route with ctx.rest('/<path>') — the shared door namespace.
//
// HUMAN LAYER — COPIED FROM THE GLASS, NOT REINVENTED. Two views are ported to
// the served glass's human surface, verbatim:
//   * view-email  (innoveaux-site/html/control/business/index.html :6865-6885)
//     "Email Workspace" · "Shell" badge · "Not connected" · "No mailbox linked
//     yet." · the placeholder body · "Policy (ready): internal free flow ·
//     external send needs CEO approval."
//   * view-risks  (business/index.html :7072-7099 + the inline RR renderer at
//     :9588-10154) — the Executive Risk Register as prose/cards: round + phase
//     badge, the Critical/High/Medium/Low counters, department submission
//     status, the executive vote status, and per-risk cards (rank, severity,
//     L×I, category, dept, title, description, owner/composite/status, response
//     plan, archive line, and the CEO/COO/CKO/CPO executive comments grid).
// The generic field-dump renderer (raw serialized key/value spill) is gone from
// the render code; the two named views now speak the glass's language.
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

// ---- the wave-2 panels (id, label, route, sidebar codicon) ------------------
const PANELS = [
  { id: 'activity', label: 'Activity', path: '/activity', icon: 'pulse' },
  { id: 'agent_timeline', label: 'Agent Timeline', path: '/agent-timeline', icon: 'history' },
  { id: 'agents', label: 'Agents', path: '/agents', icon: 'organization' },
  { id: 'bottlenecks', label: 'Bottlenecks', path: '/bottlenecks', icon: 'debug-stackframe' },
  { id: 'approvals', label: 'Approvals', path: '/approvals/pending', icon: 'checklist' },
  { id: 'approvals_status', label: 'Approval Gate', path: '/approvals/status', icon: 'lock' },
  { id: 'decisions', label: 'Decisions', path: '/decisions', icon: 'law' },
  { id: 'decision_actions', label: 'Decision Actions', path: '/decision-actions', icon: 'tasklist' },
  { id: 'desk_docket', label: 'CEO Desk Docket', path: '/desk-docket', icon: 'inbox' },
  { id: 'ceo_signals', label: 'CEO Signals', path: '/ceo-signals', icon: 'bell' },
  { id: 'ceo_signals_open', label: 'CEO Signals — Open', path: '/ceo-signals/open', icon: 'bell-dot' },
  { id: 'manager_signals', label: 'Manager Signals', path: '/manager-signals', icon: 'megaphone' },
  { id: 'risks', label: 'Risk Register', path: '/risks', icon: 'shield' },
  { id: 'risks_matrix', label: 'Risk Matrix', path: '/risks/matrix', icon: 'table' },
  { id: 'risks_categories', label: 'Risk Categories', path: '/risks/categories', icon: 'tag' },
  // view-email — the Email Workspace honest shell.
  { id: 'email', label: 'Email Workspace', path: '/email', icon: 'mail' }
]

// ---- formatting helpers (human strings; never a JSON dump) ------------------
const _num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString())
const _fixed = (n) => (n === null || n === undefined ? '—' : Number(n).toFixed(1))
const _cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '')
const _age = (s) => {
  if (s === null || s === undefined) return '—'
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}
// A readable line for a scalar/list/object — replaces the old raw-serialize spill.
const _flat = (v) => {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'number') return _num(v)
  if (typeof v === 'string') return v.length > 200 ? v.slice(0, 200) + '…' : v
  if (Array.isArray(v)) return v.map(_flat).join(', ')
  return Object.keys(v).map((k) => `${k}: ${_flat(v[k])}`).join(' · ')
}

const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '14px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  card: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px', flex: '1 1 260px', minWidth: '220px' },
  cardTitle: { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '2px 0' },
  pill: (ok) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: ok ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }),
  num: { fontFamily: 'monospace' },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' },
  badge: { display: 'inline-block', padding: '2px 10px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)' },
  lead: { color: 'var(--ui-text-secondary, var(--ui-text-tertiary))', margin: '4px 0 0', maxWidth: '70ch' },
  empty: { color: 'var(--ui-text-tertiary)', margin: 0 },
  foot: { color: 'var(--ui-text-tertiary)', fontSize: '11px', marginTop: 'auto' },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' },
  headerActions: { display: 'flex', alignItems: 'center', gap: '8px' },
  // email shell
  kicker: { margin: '0 0 10px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--ui-text-tertiary)' },
  shell: { display: 'grid', placeItems: 'center', textAlign: 'center', border: '1px dashed var(--ui-border)', borderRadius: '14px', padding: '28px' },
  shellTitle: { margin: '0 0 12px', fontSize: '1.05rem' },
  shellBody: { margin: '0', lineHeight: 1.55, color: 'var(--ui-text-secondary, var(--ui-text-tertiary))' },
  shellPolicy: { margin: '10px 0 0', color: 'var(--ui-text-tertiary)' },
  // risks
  kpis: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px', maxWidth: '520px' },
  kpi: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '8px' },
  kpiLabel: { fontSize: '11px', color: 'var(--ui-text-tertiary)' },
  kpiValue: { fontSize: '20px', fontWeight: 600, lineHeight: 1.2 },
  kpiSub: { fontSize: '11px', color: 'var(--ui-text-tertiary)' },
  badges: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  actions: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' },
  rlist: { display: 'flex', flexDirection: 'column', gap: '10px' },
  rcard: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '12px' },
  rhead: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'baseline' },
  rank: { fontSize: '12px', fontWeight: 600, color: 'var(--ui-text-tertiary)' },
  rmeta: { fontSize: '11px', color: 'var(--ui-text-tertiary)' },
  rmeta2: { fontSize: '12px', color: 'var(--ui-text-tertiary)', margin: '4px 0 0' },
  rtitle: { fontSize: '14px', fontWeight: 600, margin: '4px 0 2px' },
  rdesc: { margin: '4px 0 0', whiteSpace: 'pre-wrap' },
  rresp: { margin: '4px 0 0', color: 'var(--ui-text-secondary, var(--ui-text-tertiary))' },
  execWrap: { marginTop: '10px', borderTop: '1px solid var(--ui-border)', paddingTop: '8px' },
  execHead: { fontSize: '11px', fontWeight: 600, letterSpacing: '0.03em', textTransform: 'uppercase', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  execGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' },
  exec: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '6px 8px' },
  execName: { fontSize: '12px', fontWeight: 600 },
  execRank: { marginLeft: '6px', fontSize: '11px', fontWeight: 400, color: 'var(--ui-text-tertiary)' },
  execComment: { fontSize: '12px', marginTop: '4px', whiteSpace: 'pre-wrap' },
  execEmpty: { fontSize: '11px', color: 'var(--ui-text-tertiary)', marginTop: '4px' },
  sev: (zone) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: zone === 'low' ? 'var(--ui-text-tertiary)' : 'var(--ui-text-primary)' })
}

function Card({ title, children }) {
  return jsxs('div', { style: T.card, children: [
    jsx('div', { style: T.cardTitle, children: title }),
    children
  ] })
}
function Badge({ text }) {
  return jsx('span', { style: T.badge, children: text })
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
  return jsx('span', { style: T.num, children: _flat(v) })
}
function ListBlock({ name, arr }) {
  return jsxs('div', { style: { marginTop: '4px' }, children: [
    jsx('div', { style: T.sub, children: `${name} (${arr.length})` }),
    ...arr.slice(0, 12).map((item, i) =>
      jsx('div', { key: i, style: { ...T.kv, alignItems: 'baseline' }, children: [
        jsx('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          children: _flat(item) })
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
    ...nested.slice(0, 6).map((k) => jsx(ListBlock, { name: `${k} (object)`, arr: Object.keys(obj[k]).map((x) => `${x}: ${_flat(obj[k][x])}`) }, k))
  ] })
}

// A generic panel: fetch its route and render a verdict + readable detail.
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
    jsx('div', { style: T.h, children: `Signals — ${panel.label}` }),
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

// =========================================================================== //
// view-email — the Email Workspace, copied from the served glass's shell.     //
// (business/index.html :6865-6885). No fabricated counts, no sample mail.     //
// =========================================================================== //
const EMAIL_BODY = 'Inbox counts and sample messages were removed — they were placeholders, not real mail. When Himalaya/IMAP is wired, folders and messages will load here.'
const EMAIL_POLICY = 'Policy (ready): internal free flow · external send needs CEO approval.'

function EmailView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/email'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])

  const d = state.data || {}
  const unreachable = state.status === 'error'

  return jsxs('div', { style: T.wrap, children: [
    jsxs('header', { style: T.header, children: [
      jsx('div', { children: jsx('h1', { style: T.h, children: 'Email Workspace' }) }),
      jsxs('div', { style: T.headerActions, children: [
        jsx(Badge, { text: 'Shell' }),
        jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' })
      ] })
    ] }),
    unreachable
      ? jsx('p', { style: T.empty, children: `Email Workspace is unavailable. ${state.error}` })
      : jsxs('div', { style: T.shell, children: [
          jsx('div', { children: [
            jsx('p', { style: T.kicker, children: 'Not connected' }),
            jsx('p', { style: T.shellTitle, children: 'No mailbox linked yet.' }),
            jsx('p', { style: T.shellBody, children: EMAIL_BODY }),
            jsx('p', { style: T.shellPolicy, children: EMAIL_POLICY })
          ] })
        ] }),
    jsx('p', { style: T.foot, children: d.read_at ? `read ${d.read_at}` : '' })
  ] })
}

// =========================================================================== //
// view-risks — the Executive Risk Register as prose/cards, copied from the     //
// served glass (business/index.html :7072-7099 + the inline RR renderer).      //
// =========================================================================== //
const LIKELIHOOD_LABELS = { 1: 'Rare', 2: 'Unlikely', 3: 'Possible', 4: 'Likely', 5: 'Almost Certain' }
const IMPACT_LABELS = { 1: 'Negligible', 2: 'Minor', 3: 'Moderate', 4: 'Major', 5: 'Catastrophic' }
const RISK_ZONE = (l, i) => {
  const s = (Number(l) || 0) * (Number(i) || 0)
  return s >= 15 ? 'critical' : s >= 10 ? 'high' : s >= 5 ? 'medium' : 'low'
}
const PHASE_BADGE = {
  scheduled: 'Scheduled — opens 1st',
  submission: 'Phase 1 · Top-5 due (1 day)',
  voting: 'Phase 2 · Rank on Mission Control',
  voting_extended: 'Phase 2 · Ranking extended',
  ranking_complete: 'Tally complete'
}
const EXEC_ORDER = [
  { key: 'ceo', label: 'CEO' },
  { key: 'coo', label: 'COO' },
  { key: 'cko', label: 'CKO' },
  { key: 'cpo', label: 'CPO' }
]

function Kpi({ label, value, sub }) {
  return jsxs('div', { style: T.kpi, children: [
    jsx('div', { style: T.kpiLabel, children: label }),
    jsx('div', { style: T.kpiValue, children: value === null || value === undefined ? 0 : value }),
    jsx('div', { style: T.kpiSub, children: sub })
  ] })
}

// One risk, as the glass renders it: rank · severity · L×I · category · dept ·
// title · description · owner/composite/status · response plan · archive line ·
// the CEO/COO/CKO/CPO executive comments grid.
function RiskCard({ r }) {
  const zone = RISK_ZONE(r.likelihood, r.impact)
  const raw = (Number(r.likelihood) || 0) * (Number(r.impact) || 0)
  const rank = r.executive_rank != null ? '#' + r.executive_rank : '—'
  const votes = r.executive_votes || {}
  const anyComment = EXEC_ORDER.some((ex) => votes[ex.key] && String((votes[ex.key] || {}).comment || '').trim())

  return jsxs('article', { style: T.rcard, children: [
    jsxs('div', { style: T.rhead, children: [
      jsx('span', { style: T.rank, children: rank }),
      jsx('span', { style: T.sev(zone), children: _cap(zone) }),
      jsx('span', { style: T.rmeta, children: `${r.likelihood}×${r.impact} = ${raw}` }),
      r.category ? jsx('span', { style: T.rmeta, children: r.category }) : null,
      r.owning_dept ? jsx('span', { style: T.rmeta, children: String(r.owning_dept).toUpperCase() }) : null
    ] }),
    jsx('div', { style: T.rtitle, children: r.title || r.risk_id }),
    r.description ? jsx('p', { style: T.rdesc, children: r.description }) : null,
    jsx('p', { style: T.rmeta2, children: `Owner ${r.owner || '—'} · Composite ${_fixed(r.composite_score)} · ${r.status || 'Open'}` }),
    r.response_plan ? jsx('p', { style: T.rresp, children: `${r.response_type || ''}: ${r.response_plan}` }) : null,
    r.archived_at ? jsx('p', { style: T.rmeta2, children: `Archived ${r.archived_at} by ${r.archived_by || '—'} — ${r.archive_reason || ''}` }) : null,
    jsxs('div', { style: T.execWrap, children: [
      jsx('div', { style: T.execHead, children: 'Executive comments' }),
      jsxs('div', { style: T.execGrid, children: [
        ...EXEC_ORDER.map((ex) => {
          const v = votes[ex.key] || null
          const c = v && v.comment ? String(v.comment).trim() : ''
          const tag = v && v.rank != null ? `rank ${v.rank}` : (v && v.vote_type && v.vote_type !== 'rank' ? String(v.vote_type) : null)
          return jsxs('div', { style: T.exec, children: [
            jsxs('div', { style: T.execName, children: [
              ex.label,
              tag ? jsx('span', { style: T.execRank, children: tag }) : null
            ] }),
            c
              ? jsx('div', { style: T.execComment, children: c })
              : jsx('div', { style: T.execEmpty, children: v && v.rank != null ? 'No written comment' : 'No vote' })
          ] }, ex.key)
        }),
        (!anyComment && Object.keys(votes).length === 0)
          ? jsx('div', { style: T.execEmpty, children: 'No executive votes recorded for this risk yet.' })
          : null
      ] })
    ] })
  ] })
}

// The phase-specific action notes the glass prints beside the quick actions.
function phaseNote(phase, deptsPending, execsPending) {
  if (phase === 'scheduled') return 'First real cycle: Day 1 (1st) top-5 request · 1-day SLA · Day 2 rank on Mission Control · tally morning of the 5th. Seed data cleared.'
  if (phase === 'submission' && deptsPending.length > 0) return 'Phase 1: each department submits exactly 5 risks (1-day turnaround). Results appear here as they file.'
  if ((phase === 'voting' || phase === 'voting_extended') && execsPending.length > 0) return 'CEO: use the Rank board below on Mission Control. Full unique order 1..N + written rationale on your top 5. Tally by morning of the 5th.'
  if ((phase === 'voting' || phase === 'voting_extended') && execsPending.length === 0) return 'All executives voted — finalize runs morning of the 5th (or CEO can finalize earlier).'
  if (phase === 'ranking_complete') return 'Ranked — archive when addressed · export single file'
  return null
}

function RisksView() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try { setState({ status: 'ok', data: await ctx.rest('/risks'), error: null }) }
    catch (e) { setState({ status: 'error', data: null, error: String((e && e.message) || e) }) }
  }, [])
  useEffect(() => { load() }, [load])

  const d = state.data
  const unreachable = state.status === 'error'
  const phase = (d && d.phase) || 'unknown'
  const round = (d && d.voting_round) || '—'
  const phaseLabel = PHASE_BADGE[phase] || phase
  const summary = (d && d.risk_matrix_summary) || {}
  const risks = (d && Array.isArray(d.risks)) ? d.risks : []
  const deptsSubmitted = (d && d.departments_submitted) || []
  const deptsPending = (d && d.departments_pending) || []
  const execsVoted = (d && d.executives_voted) || []
  const execsPending = (d && d.executives_pending) || []
  const showExec = phase === 'voting' || phase === 'ranking_complete'
  const note = phaseNote(phase, deptsPending, execsPending)

  // Prefer executive_rank order (final list), else composite — as the glass does.
  const ordered = risks.slice().sort((a, b) => {
    const ar = a.executive_rank, br = b.executive_rank
    if (ar != null && br != null) return ar - br
    if (ar != null) return -1
    if (br != null) return 1
    return (b.composite_score || 0) - (a.composite_score || 0)
  })

  const header = jsxs('header', { style: T.header, children: [
    jsxs('div', { children: [
      jsx('h1', { style: T.h, children: 'Risk Register' }),
      jsx('p', { style: T.lead, children: `Round ${round}` })
    ] }),
    jsxs('div', { style: T.headerActions, children: [
      jsx(Badge, { text: phaseLabel }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: '↻ Refresh' })
    ] })
  ] })

  if (unreachable)
    return jsxs('div', { style: T.wrap, children: [header, jsxs('div', { style: T.rcard, children: [
      jsx(Badge, { text: 'Error' }),
      jsx('div', { style: T.rtitle, children: 'Risk Register unavailable' }),
      jsx('p', { style: T.rmeta2, children: state.error })
    ] })] })
  if (!d)
    return jsxs('div', { style: T.wrap, children: [header, jsx('p', { style: T.empty, children: 'Loading risk data from /api/risks…' })] })

  return jsxs('div', { style: T.wrap, children: [
    header,
    jsxs('div', { style: T.kpis, children: [
      jsx(Kpi, { label: 'Critical', value: summary.critical || 0, sub: 'L×I ≥ 15' }),
      jsx(Kpi, { label: 'High', value: summary.high || 0, sub: 'L×I ≥ 10' }),
      jsx(Kpi, { label: 'Medium', value: summary.medium || 0, sub: 'L×I ≥ 5' }),
      jsx(Kpi, { label: 'Low', value: summary.low || 0, sub: 'L×I < 5' })
    ] }),
    (deptsSubmitted.length || deptsPending.length)
      ? jsx('div', { style: T.badges, children: [
          ...deptsSubmitted.map((dep) => jsx(Badge, { text: `${String(dep).toUpperCase()} Submitted` }, 's-' + dep)),
          ...deptsPending.map((dep) => jsx(Badge, { text: `${String(dep).toUpperCase()} Pending` }, 'p-' + dep))
        ] })
      : null,
    showExec
      ? jsx('div', { style: T.badges, children: [
          jsx(Badge, { text: 'Executives' }),
          ...execsVoted.map((ex) => jsx(Badge, { text: `${String(ex).toUpperCase()} Voted` }, 'v-' + ex)),
          ...execsPending.map((ex) => jsx(Badge, { text: `${String(ex).toUpperCase()} Pending` }, 'vp-' + ex))
        ] })
      : null,
    jsxs('div', { style: T.actions, children: [
      jsx('span', { style: T.rmeta, children: `Active (${d.active_count != null ? d.active_count : risks.length})` }),
      jsx('span', { style: T.rmeta, children: `Archive (${d.archived_count != null ? d.archived_count : '—'})` }),
      note ? jsx('span', { style: { ...T.rmeta, flex: '1 1 100%' }, children: note }) : null
    ] }),
    ordered.length
      ? jsx('div', { style: T.rlist, children: ordered.map((r) => jsx(RiskCard, { r }, r.risk_id)) })
      : jsxs('div', { style: T.rcard, children: [
          jsx(Badge, { text: 'Clear' }),
          jsx('div', { style: T.rtitle, children: 'No risks in this view' }),
          jsx('p', { style: T.rmeta2, children: 'Awaiting submissions or archive empty' })
        ] }),
    jsx('p', { style: T.foot, children: d.read_at ? `read ${d.read_at}` : '' })
  ] })
}

// Route each panel id to its view. Only the two glass-ported views are special.
const VIEW_COMPONENT = { email: EmailView, risks: RisksView }
function PaneComponent({ panel }) {
  const C = VIEW_COMPONENT[panel.id] || PanelView
  return jsx(C, { panel })
}

function SignalsPage() {
  const [ping, setPing] = useState(null)
  useEffect(() => {
    (async () => {
      try { setPing(await ctx.rest('/ping')) } catch (e) { setPing({ ok: false, error: String(e) }) }
    })()
  }, [])
  return jsxs('div', { style: T.wrap, children: [
    jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
      jsx('div', { style: T.h, children: 'Mission Control — Signals & Decisions' }),
      jsx('span', { style: T.sub, children: ping ? `wave ${ping.wave} · ${ping.panels ? ping.panels.length : 0} panels` : '…' })
    ] }),
    jsx('div', { style: T.row, children: PANELS.map((p) => jsx(PaneComponent, { panel: p }, p.id)) })
  ] })
}

export default {
  id: 'mc-signals', // must equal the folder name
  name: 'Mission Control — Signals & Decisions',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    ctx.register({ id: 'page', area: ROUTES_AREA, title: 'Signals', data: { path: '/mc-signals' }, render: () => jsx(SignalsPage, {}) })
    // Rail row removed — Mission Control holds the sub-pages (CEO 2026-12-09); the route stays.

    PANELS.forEach((p) => {
      ctx.register({ id: `page-${p.id}`, area: ROUTES_AREA, title: p.label, data: { path: `/mc-signals/${p.id}` }, render: () => jsx(PaneComponent, { panel: p }) })
      ctx.register({ id: `pane-${p.id}`, area: PANES_AREA, title: `Signals — ${p.label}`, data: { placement: 'right', width: '380px' }, render: () => jsx(PaneComponent, { panel: p }) })
    })

    function SignalsChip() {
      const [ok, setOk] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/ping'); setOk(!!(res && res.ok)) } catch (e) { setOk(false) }
      }, [])
      useEffect(() => { check() }, [check])
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'Mission Control — Signals plugin door',
        onClick: () => { host.navigate('/mc-signals') },
        children: ok === null ? 'SIG …' : ok ? 'SIG ●' : 'SIG ✕'
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 142, render: () => jsx(SignalsChip, {}) })
  }
}
