// mc-overview — the desktop half (Hermes Desktop Plugin SDK).
//
// One plugin, one shared backend door (`/api/plugins/mc-overview`). This file
// ships the FOUR Mission Control views that GLASS-PORT-LEDGER.md still marks
// not-ported, as native desktop panes:
//   * OVERVIEW      (`ctx.rest('/overview')`)      — view-overview
//   * EMAIL         (`ctx.rest('/email')`)         — view-email
//   * APPLICATIONS  (`ctx.rest('/applications')`)  — view-applications
//   * MEMORY        (`ctx.rest('/memory')`)        — view-memory
// Each page renders from a single live read; the server compiles every body AT
// REQUEST TIME from the existing stores, so nothing here can go stale on its own.
//
// No JSX at runtime beyond react/jsx-runtime, no build step (the disk door loads
// this file uncompiled). Area constants are resolved defensively so a naming
// difference in this Hermes version can't fail the whole load.

import * as SDK from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useState, useCallback, useEffect } from 'react'

const { host } = SDK
const PANES_AREA = SDK.PANES_AREA || 'panes'
const ROUTES_AREA = SDK.ROUTES_AREA || 'routes'
const NAV_AREA = SDK.SIDEBAR_NAV_AREA || SDK.SIDEBAR_NAV_AREAS || 'sidebar.nav'
const STATUSBAR_RIGHT = (SDK.STATUSBAR_AREAS && SDK.STATUSBAR_AREAS.right) || 'statusBar.right'

// ctx is register()'s argument; the page components below are declared OUTSIDE
// register(), so capture it at module scope here (assigned in register).
let ctx = null

const _age = (s) => {
  if (s === null || s === undefined) return '—'
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}
const _num = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString())

const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '16px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '15px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  card: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '12px', flex: '1 1 260px', minWidth: '240px' },
  cardTitle: { fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)', marginBottom: '8px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '2px 0' },
  pill: (ok) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: ok ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }),
  num: { fontFamily: 'monospace' },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' }
}

function Card({ title, children, full }) {
  return jsxs('div', { style: full ? { ...T.card, flex: '1 1 100%' } : T.card, children: [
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
function Header({ title, sub, onRefresh, status, data }) {
  return jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' }, children: [
    jsx('div', { style: T.h, children: title }),
    jsx('button', { type: 'button', style: T.btn, onClick: onRefresh, children: 'Refresh' }),
    jsx('span', { style: T.sub, children: data ? `read ${data.read_at}` : status })
  ] })
}

// A tiny shared loader hook — every page reads one route at request time.
function useDoor(route) {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try {
      const res = await ctx.rest(route)
      setState({ status: 'ok', data: res, error: null })
    } catch (e) {
      setState({ status: 'error', data: null, error: String((e && e.message) || e) })
    }
  }, [route])
  useEffect(() => { load() }, [load])
  return [state, load]
}

function PageShell({ title, state, load, children }) {
  if (state.status === 'error') {
    return jsxs('div', { style: T.wrap, children: [
      jsx(Header, { title, onRefresh: load, status: state.status }),
      jsx('div', { style: { color: 'var(--ui-text-tertiary)' }, children: `error: ${state.error}` })
    ] })
  }
  if (!state.data) {
    return jsxs('div', { style: T.wrap, children: [
      jsx(Header, { title, onRefresh: load, status: state.status }),
      jsx('div', { style: T.sub, children: 'reading the stores…' })
    ] })
  }
  return jsxs('div', { style: T.wrap, children: [jsx(Header, { title, onRefresh: load, data: state.data }), children] })
}

// ---- view-overview: the landing (Department Quick Status + CEO Signals) -----
function OverviewPage() {
  const [state, load] = useDoor('/overview')
  const d = state.data
  return jsx(PageShell, { title: 'Mission Control — Overview', state, load, children: d ? (() => {
    const depts = d.departments || []
    const sig = d.signals || {}
    const board = d.board || {}
    const counts = board.counts || {}
    const host_ = d.host || {}
    const storeRow = Object.keys(d.stores || {}).map((k) =>
      jsx('span', { style: T.pill(d.stores[k]), children: `${k}: ${String(d.stores[k])}` }, k))
    const deptGrid = jsx(Card, { title: `Department Quick Status (${depts.length})`, full: true, children:
      jsxs('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' }, children: depts.map((dep) =>
        jsxs('div', { style: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px', flex: '1 1 180px', minWidth: '170px' }, children: [
          jsx('div', { style: { fontWeight: 600 }, children: `${(dep.role || dep.key).toUpperCase()} · ${dep.domain || ''}` }),
          jsx('div', { style: T.sub, children: dep.agent }),
          jsxs('div', { style: { marginTop: '4px' }, children: [
            jsx('span', { style: T.pill(dep.mode === 'normal'), children: dep.mode === 'attention' ? 'Attention' : 'Normal' }),
            dep.open_signals ? jsx('span', { style: { ...T.sub, marginLeft: '6px' }, children: `${dep.open_signals} open signal(s)` }) : null
          ] }),
          jsx('div', { style: { ...T.sub, marginTop: '4px', fontSize: '11px' }, children: dep.meta || '' }),
          jsx('div', { style: { ...T.sub, marginTop: '4px', fontSize: '11px' }, children: `${dep.online ? 'online' : 'idle'} · ${_num(dep.sessions)} sess · last ${_age(dep.last_activity_age_s)}` })
        ] }, dep.key)) })
    })
    const sigCard = jsxs(Card, { title: `CEO Signals (${sig.open ?? 0} open)`, children: [
      ...Object.keys(sig.by_owner || {}).map((k) => jsx(KV, { k, v: _num(sig.by_owner[k]) }, k)),
      (sig.items || []).length === 0 ? jsx('div', { style: T.sub, children: 'no open signals' }) :
        jsxs('div', { style: { marginTop: '6px' }, children: (sig.items || []).slice(0, 10).map((it) =>
          jsxs('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
            jsx('span', { style: { ...T.num, whiteSpace: 'nowrap' }, children: `${it.owner} ` }),
            jsx('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: it.title, children: it.title || it.id }),
            jsx('span', { style: { ...T.num, color: 'var(--ui-text-tertiary)' }, children: it.updated_at ? it.updated_at.slice(0, 10) : '' })
          ] }, it.id)) })
    ] })
    const boardCard = jsxs(Card, { title: `Board (${_num(board.total)} tasks)`, children: [
      ...['blocked', 'running', 'review', 'ready', 'todo', 'done'].map((k) =>
        jsx(KV, { k, v: _num(counts[k] || 0) }, k)),
      jsx(KV, { k: 'needs attention', v: _num(board.attention_count) })
    ] })
    const hostCard = jsxs(Card, { title: 'Host', children: [
      jsx(KV, { k: 'load 1m / 5m / 15m', v: `${(host_.load || {})['1m'] ?? '—'} / ${(host_.load || {})['5m'] ?? '—'} / ${(host_.load || {})['15m'] ?? '—'}` }),
      jsx(KV, { k: 'cpus', v: String(host_.cpus ?? '—') }),
      jsx(KV, { k: 'disk used', v: (host_.disk || {}).used_pct != null ? `${host_.disk.used_pct}%` : '—' }),
      jsx(KV, { k: 'uptime', v: host_.uptime_s != null ? _age(host_.uptime_s) : '—' })
    ] })
    return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' }, children: [
      jsx('div', { style: T.row, children: storeRow }),
      deptGrid,
      jsx('div', { style: T.row, children: [sigCard, boardCard, hostCard] })
    ] })
  })() : null })
}

// ---- view-email: the honest Email Workspace shell --------------------------
function EmailPage() {
  const [state, load] = useDoor('/email')
  const d = state.data
  return jsx(PageShell, { title: 'Mission Control — Email Workspace', state, load, children: d ? (() => {
    const pol = d.policy || {}
    const tr = d.transport || {}
    return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' }, children: [
      jsxs('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' }, children: [
        jsx('span', { style: T.pill(false), children: d.badge || d.status }),
        jsx('span', { style: T.sub, children: d.wired ? 'connected' : 'shell — not connected to IMAP/SMTP' })
      ] }),
      jsxs(Card, { title: 'Mailbox', full: true, children: [
        jsx('div', { style: { fontSize: '15px' }, children: d.headline }),
        jsx('div', { style: { ...T.sub, marginTop: '8px', lineHeight: 1.5 }, children: d.detail })
      ] }),
      jsxs(Card, { title: 'Policy (ready)', children: [
        jsx(KV, { k: 'internal', v: pol.internal || '—' }),
        jsx(KV, { k: 'external send', v: pol.external_send || '—' })
      ] }),
      jsxs(Card, { title: 'Transport', children: [
        jsx(KV, { k: 'imap', v: String(tr.imap) }),
        jsx(KV, { k: 'smtp', v: String(tr.smtp) }),
        jsx(KV, { k: 'provider', v: tr.provider || '—' })
      ] })
    ] })
  })() : null })
}

// ---- view-applications: the private application desk -----------------------
function ApplicationsPage() {
  const [state, load] = useDoor('/applications')
  const d = state.data
  return jsx(PageShell, { title: 'Mission Control — Applications', state, load, children: d ? (() => {
    const apps = d.apps || []
    return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' }, children: [
      jsxs('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' }, children: [
        jsx('span', { style: T.pill(false), children: d.visibility }),
        jsx('span', { style: T.sub, children: d.note })
      ] }),
      jsxs('div', { style: T.row, children: apps.map((a) => jsxs(Card, { title: a.name, children: [
        jsx('div', { style: { marginBottom: '6px' }, children: jsx('span', { style: T.pill(a.state === 'private-door'), children: a.state }) }),
        jsx('div', { style: { lineHeight: 1.45 }, children: a.text }),
        a.live ? jsxs('div', { style: { marginTop: '8px' }, children: [
          jsx(KV, { k: 'door probe', v: a.live.reachable ? `reachable · ${a.live.status || 'ok'} · db ${a.live.db || '—'}` : `unreachable (${a.live.error || '—'})` }),
          jsx(KV, { k: 'uptime', v: a.live.uptime_sec != null ? _age(a.live.uptime_sec) : '—' })
        ] }) : null,
        a.door ? jsx('div', { style: { marginTop: '8px' }, children: jsx('a', { href: a.door, children: `Open ${a.name}` }) }) : null
      ] }, a.id)) })
    ] })
  })() : null })
}

// ---- view-memory: Knowledge & Memory, the km-* tabs given ONE home ---------
function MemoryPage() {
  const [state, load] = useDoor('/memory')
  const [tab, setTab] = useState('approvals')
  const d = state.data
  return jsx(PageShell, { title: 'Mission Control — Knowledge & Memory', state, load, children: d ? (() => {
    const appr = d.approvals || {}
    const vault = d.vault || {}
    const fc = vault.file_counts || {}
    const git = vault.git || {}
    const press = d.pressure || {}
    const cko = d.cko || {}
    const tabs = [['approvals', 'Approvals'], ['vault', 'Vault'], ['pressure', 'Pressure'], ['cko', 'CKO Health'], ['backlog', 'Not Wired']]
    const kpis = jsxs('div', { style: T.row, children: [
      jsxs(Card, { title: 'Pending Approvals', children: [jsx('div', { style: { fontSize: '20px' }, children: _num(appr.total) }), jsx('div', { style: T.sub, children: Object.keys(appr.by_profile || {}).length ? Object.entries(appr.by_profile).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ') : 'No backlog' })] }),
      jsxs(Card, { title: 'Vault Markdown', children: [jsx('div', { style: { fontSize: '20px' }, children: _num(fc['.md']) }), jsx('div', { style: T.sub, children: `${_num(fc.total)} total files` })] }),
      jsxs(Card, { title: 'Git', children: [jsx('div', { style: { fontSize: '20px' }, children: git.is_git_repo ? (git.dirty ? 'Dirty' : 'Clean') : 'No git' }), jsx('div', { style: T.sub, children: git.is_git_repo ? `${git.branch} · ${git.last_commit}` : (vault.vault_path || '—') })] }),
      jsxs(Card, { title: 'Integrity Pressure', children: [jsx('div', { style: { fontSize: '20px' }, children: press.level }), jsx('div', { style: T.sub, children: `${_num(press.pending)} pending · ${press.critical_bottlenecks} critical bottlenecks` })] })
    ] })
    const tabBar = jsx('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' }, children: tabs.map(([id, label]) =>
      jsx('button', { type: 'button', style: { ...T.btn, fontWeight: tab === id ? 600 : 400 }, onClick: () => setTab(id), children: label }, id)) })

    let body = null
    if (tab === 'approvals') {
      const items = appr.items || []
      body = jsxs(Card, { title: `Pending writes (${items.length})`, full: true, children: [
        items.length === 0 ? jsx('div', { style: T.sub, children: 'queue clear' }) :
          jsxs('div', { children: items.map((it) => jsxs('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
            jsx('span', { style: { ...T.num, whiteSpace: 'nowrap' }, children: `${it.profile} · ${it.subsystem} · ${it.action}` }),
            jsx('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: it.summary, children: it.summary }),
            jsx('span', { style: { ...T.num, color: 'var(--ui-text-tertiary)' }, children: `${it.ops} op(s)` })
          ] }, it.id)) })
      ] })
    } else if (tab === 'vault') {
      body = jsxs(Card, { title: 'Vault', full: true, children: [
        jsx(KV, { k: 'vault path', v: vault.vault_path || '—' }),
        jsx(KV, { k: 'exists', v: String(vault.exists) }),
        jsx(KV, { k: 'files / markdown', v: `${_num(fc.total)} / ${_num(fc['.md'])}` }),
        jsx(KV, { k: 'git', v: git.is_git_repo ? `${git.branch} · ${git.dirty ? 'dirty' : 'clean'} · ${git.last_commit_date || '—'}` : 'not a git repo' }),
        jsx(KV, { k: 'active memory files', v: `${(vault.memory_files || []).length} · ${_num(vault.memory_bytes)} bytes` })
      ] })
    } else if (tab === 'pressure') {
      body = jsxs(Card, { title: `Pressure — ${press.level}`, full: true, children: [
        jsx(KV, { k: 'pending', v: _num(press.pending) }),
        jsx(KV, { k: 'critical bottlenecks', v: _num(press.critical_bottlenecks) }),
        jsx(KV, { k: 'store', v: press.store || '—' })
      ] })
    } else if (tab === 'cko') {
      body = jsxs(Card, { title: 'CKO repair suite', full: true, children: [
        ...(cko.tiles || []).map((t) => jsxs('div', { style: T.kv, children: [
          jsx('span', { style: T.sub, children: t.label }),
          jsxs('span', { style: T.num, children: [jsx('span', { style: T.pill(t.status === 'green'), children: t.status }), ` ${t.summary || ''}`] })
        ] }, t.key)),
        jsx('div', { style: { ...T.sub, marginTop: '8px', fontSize: '11px' }, children: 'Ownership stays CKO.' })
      ] })
    } else {
      body = jsxs(Card, { title: 'Not wired', full: true, children: [
        jsx('div', { style: { ...T.sub, marginBottom: '6px' }, children: 'Intentionally not shown as Live — these need product APIs before they earn UI:' }),
        ...(d.backlog || []).map((b) => jsxs('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
          jsx('span', { children: b.title }),
          jsx('span', { style: { ...T.sub, flex: 1, textAlign: 'right' }, children: b.meta })
        ] }, b.title))
      ] })
    }
    return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' }, children: [
      jsxs('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' }, children: [
        jsx('span', { style: T.pill(false), children: d.badge }),
        jsx('span', { style: T.sub, children: d.badge_note })
      ] }),
      kpis, tabBar, body
    ] })
  })() : null })
}

// ---- /home: the HUMAN landing — one page, seven owner sections -------------
// Plain status only: an owner, a headline a person can read, a few facts, and
// (when something waits) a short list. No raw JSON, no field names. The backend
// composes the sections live at request time.
const TONE = {
  ok: { border: 'var(--ui-border)', dot: 'var(--ui-text-primary)' },
  watch: { border: '#8a6d1a', dot: '#d9a520' },
  alert: { border: '#8a2b2b', dot: '#e05555' },
  unknown: { border: 'var(--ui-border)', dot: 'var(--ui-text-tertiary)' }
}
function SectionCard({ s }) {
  const tone = TONE[s.tone] || TONE.unknown
  const facts = (s.facts || []).map((x, i) => jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' }, children: [
    jsx('div', { style: { fontSize: '11px', color: 'var(--ui-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }, children: x.label }),
    jsx('div', { style: { fontSize: '15px', fontVariantNumeric: 'tabular-nums' }, children: String(x.value) })
  ] }, i))
  const items = (s.items || []).slice(0, 6).map((t, i) =>
    jsx('div', { style: { fontSize: '13px', color: 'var(--ui-text-secondary)', lineHeight: 1.4 }, children: '• ' + t }, i))
  return jsxs('div', {
    style: { border: '1px solid ' + tone.border, borderLeft: '4px solid ' + tone.dot, borderRadius: '8px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' },
    children: [
      jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: '10px' }, children: [
        jsx('div', { style: { fontSize: '13px', fontWeight: 600, letterSpacing: '0.02em' }, children: s.owner }),
        jsx('div', { style: { fontSize: '11px', color: 'var(--ui-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }, children: s.title })
      ] }),
      jsx('div', { style: { fontSize: '20px', fontWeight: 600, lineHeight: 1.25 }, children: s.headline }),
      facts.length ? jsx('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '20px' }, children: facts }) : null,
      items.length ? jsx('div', { style: { borderTop: '1px solid var(--ui-border)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }, children: items }) : null
    ]
  })
}
const MC_SUBS = [
  { label: 'CRM', path: '/mc-crm-v2' }, { label: 'Documents', path: '/mc-documents' },
  { label: 'Lab', path: '/mc-lab' }, { label: 'Catch', path: '/mc-research' },
  { label: 'Signals', path: '/mc-signals' }, { label: 'Systems', path: '/mc-systems' },
  { label: 'Email', path: '/mc-overview/email' }, { label: 'Applications', path: '/mc-overview/applications' },
  { label: 'Knowledge', path: '/mc-overview/memory' }
]
function SubNav() {
  const btn = { border: '1px solid var(--ui-border)', borderRadius: '999px', padding: '3px 12px', fontSize: '13px', cursor: 'pointer' }
  return jsx('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' }, children:
    MC_SUBS.map((s) => jsx('button', { type: 'button', key: s.path, style: btn,
      onClick: () => host.navigate(s.path), children: s.label })) })
}
function HomePage() {
  const [state, load] = useDoor('/home')
  const d = state.data
  return jsx(PageShell, { title: 'Mission Control', state, load, children: d ? (() => {
    return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' }, children: [
      jsx(SubNav, {}),
      ...(d.sections || []).map((s) => jsx(SectionCard, { s }, s.key))
    ] })
  })() : null })
}

export default {
  id: 'mc-overview', // must equal the folder name
  name: 'Mission Control — Overview & Portals',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    // The human landing — one page, seven owner sections (registered first).
    ctx.register({ id: 'home', area: ROUTES_AREA, title: 'Mission Control',
      data: { path: '/mc-home' }, render: () => jsx(HomePage, {}) })
    ctx.register({ id: 'home-nav', area: NAV_AREA,
      data: { path: '/mc-home', label: 'Home', codicon: 'home' } })

    ctx.register({ id: 'overview', area: ROUTES_AREA, title: 'MC Overview',
      data: { path: '/mc-overview' }, render: () => jsx(OverviewPage, {}) })
    ctx.register({ id: 'overview-nav', area: NAV_AREA,
      data: { path: '/mc-overview', label: 'MC Overview', codicon: 'dashboard' } })

    ctx.register({ id: 'email', area: ROUTES_AREA, title: 'Email Workspace',
      data: { path: '/mc-overview/email' }, render: () => jsx(EmailPage, {}) })
    ctx.register({ id: 'email-nav', area: NAV_AREA,
      data: { path: '/mc-overview/email', label: 'Email Workspace', codicon: 'mail' } })

    ctx.register({ id: 'applications', area: ROUTES_AREA, title: 'Applications',
      data: { path: '/mc-overview/applications' }, render: () => jsx(ApplicationsPage, {}) })
    ctx.register({ id: 'applications-nav', area: NAV_AREA,
      data: { path: '/mc-overview/applications', label: 'Applications', codicon: 'rocket' } })

    ctx.register({ id: 'memory', area: ROUTES_AREA, title: 'Knowledge & Memory',
      data: { path: '/mc-overview/memory' }, render: () => jsx(MemoryPage, {}) })
    ctx.register({ id: 'memory-nav', area: NAV_AREA,
      data: { path: '/mc-overview/memory', label: 'Knowledge & Memory', codicon: 'book' } })

    // --- a status chip (proves the door is reachable at a glance) ----------
    function DoorChip() {
      const [ok, setOk] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/ping'); setOk(!!(res && res.ok)) } catch (e) { setOk(false) }
      }, [])
      useEffect(() => { check() }, [check])
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'MC Overview plugin door',
        onClick: () => { host.navigate('/mc-overview') },
        children: ok === null ? 'MC·O …' : ok ? 'MC·O ●' : 'MC·O ✕'
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 150, render: () => jsx(DoorChip, {}) })

    // --- a docked tile: the door check -------------------------------------
    function DoorPage() {
      const [state, load] = useDoor('/ping')
      return jsx(PageShell, { title: 'MC Overview — door check', state, load, children: state.data ? (() => {
        const b = state.data
        return jsxs('div', { style: T.card, children: [
          jsx(KV, { k: 'plugin', v: b.plugin }), jsx(KV, { k: 'stage', v: b.stage }),
          jsx(KV, { k: 'ok', v: String(b.ok) }), jsx(KV, { k: 'server time (UTC)', v: b.server_time_utc }),
          jsx(KV, { k: 'python', v: b.python }), jsx(KV, { k: 'message', v: b.message })
        ] })
      })() : null })
    }
    ctx.register({ id: 'pane', area: PANES_AREA, title: 'MC Overview',
      data: { placement: 'right', width: '320px' }, render: () => jsx(DoorPage, {}) })
  }
}
