// mc-systems — the desktop half (Hermes Desktop Plugin SDK).
//
// P3 WAVE 1 ("systems_*"). The Trinity systems_* panels as desktop panes,
// backed by the plugin's own scoped backend at /api/plugins/mc-systems. Each pane
// reaches its route with ctx.rest('/systems/<panel>') — the shared door namespace.
//
// HUMAN LAYER — COPIED FROM THE GLASS, NOT REINVENTED. This pane reproduces the
// served Systems view (innoveaux-site/html/control/systems/index.html, build
// tc-floor-build: 20260902-v1e) surface-for-surface: the Technology Corner
// topbar, the hero verdict ("Platform status" / headline / plain line), the
// advisory strip, the badge words (Up / Watch / Down), the chip labels, the
// "—" placeholder, the empty copy, the Refresh control, and the footer —
// read live at request time. The earlier generic key/value + JSON dump renderer
// (ObjectCard / Value) is GONE: every field is now spoken in the glass's own
// human wording, never printed as raw JSON.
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

// ---- the nine panels (id, label, route, sidebar codicon) --------------------
const PANELS = [
  { id: 'supervision', label: 'Runtime Supervision', path: '/systems/supervision', icon: 'server-process' },
  { id: 'gateways', label: 'Gateways', path: '/systems/gateways', icon: 'plug' },
  { id: 'resources', label: 'System Resources', path: '/systems/resources', icon: 'pulse' },
  { id: 'cron', label: 'Cron Jobs', path: '/systems/cron', icon: 'clock' },
  { id: 'errors', label: 'Recent Errors', path: '/systems/errors', icon: 'warning' },
  { id: 'vault', label: 'Knowledge Vault', path: '/systems/vault', icon: 'archive' },
  { id: 'cko_health', label: 'CKO Domain Health', path: '/systems/cko-health', icon: 'heart' },
  { id: 'api_servers', label: 'API Servers', path: '/systems/api-servers', icon: 'radio-tower' },
  { id: 'workers', label: 'Workers', path: '/systems/workers', icon: 'robot' }
]

// ---- the glass's locked copy, carried over verbatim -------------------------
const EYEBROW = 'Innoveaux Labs · Technology'
const TITLE = 'Technology Corner'
const SUBTITLE = 'Platform status · control plane · runtime'
const VERDICT_LABEL = 'Platform status'
const ADVISORY_LABEL = 'Advisories'
const REFRESH_LABEL = 'Refresh'
const CHECKING_HEADLINE = 'Checking…'
const LOADING_PLAIN = 'Loading live platform status…'
const UNAVAILABLE_HEADLINE = 'Status unavailable'
const UNAVAILABLE_PLAIN = 'Could not classify platform status.'
const ATTENTION_WORD = 'Attention required'
const EMPTY_SEATS = 'No seat probe data.'
const FOOT_COPY = 'Status refreshes with ops cadence · Platform health lives here; production conversation with the CSE.'
const DASH = '—'

// ---- human verdict vocabulary (glass meta: nominal, advisories, attention) ---
const VERDICT_WORD = {
  green: 'Nominal',
  yellow: 'Advisory',
  red: ATTENTION_WORD,
  error: ATTENTION_WORD,
  unknown: UNAVAILABLE_HEADLINE
}
const BADGE_WORD = { up: 'Up', watch: 'Watch', down: 'Down' }

const verdictWord = (v) => VERDICT_WORD[v] || UNAVAILABLE_HEADLINE
const toneOf = (v) => (v === 'green' ? 'up' : v === 'red' || v === 'error' ? 'down' : v === 'yellow' ? 'watch' : '')
const freshnessWord = (s) => ({
  green: 'Green', yellow: 'Advisory', red: ATTENTION_WORD,
  fresh: 'Fresh', stale: 'Stale', very_stale: 'Very stale',
  unknown: 'Unknown', na: 'N/A', retired: 'Retired', ok: 'Fresh'
}[s] || (s ? String(s) : DASH))

const _num = (n) => (n === null || n === undefined ? DASH : Number(n).toLocaleString())
const _age = (s) => {
  if (s === null || s === undefined) return DASH
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}
const _isFailed = (j) => ['error', 'failed', 'fail'].indexOf(String((j && j.last_status) || '').toLowerCase()) >= 0

// ---- the glass's stylesheet, adapted to the SDK theme tokens ----------------
const T = {
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '12px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  topbar: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', padding: '12px 14px', border: '1px solid var(--ui-border)', borderRadius: '12px' },
  eyebrow: { fontSize: '11px', letterSpacing: '0.24em', textTransform: 'uppercase', color: 'var(--ui-text-tertiary)' },
  h1: { fontSize: '17px', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', margin: '2px 0 0' },
  sub: { fontSize: '12px', color: 'var(--ui-text-tertiary)', marginTop: '2px' },
  hero: { border: '1px solid var(--ui-border)', borderRadius: '14px', padding: '16px 18px' },
  verdictLabel: { fontSize: '11px', letterSpacing: '0.24em', textTransform: 'uppercase', color: 'var(--ui-text-tertiary)' },
  verdict: { fontSize: '26px', fontWeight: 700, letterSpacing: '0.02em', margin: '6px 0 8px', lineHeight: 1.05 },
  plain: { fontSize: '13px', lineHeight: 1.5, color: 'var(--ui-text-secondary, var(--ui-text-tertiary))', margin: 0, maxWidth: '52rem' },
  metaRow: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' },
  chip: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 10px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: 'var(--ui-text-tertiary)' },
  dot: (t) => ({ width: '8px', height: '8px', borderRadius: '50%', background: t === 'up' ? 'var(--ui-good, #00c831)' : t === 'watch' ? 'var(--ui-warn, #e6b800)' : t === 'down' ? 'var(--ui-danger, #ff4d6a)' : 'var(--ui-text-tertiary)' }),
  strip: { border: '1px solid var(--ui-border)', borderRadius: '12px', padding: '10px 14px', background: 'var(--ui-bg-secondary, transparent)' },
  stripLabel: { fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  stripList: { margin: 0, paddingLeft: '1.1rem', lineHeight: 1.5 },
  card: { border: '1px solid var(--ui-border)', borderRadius: '14px', padding: '14px 16px', flex: '1 1 320px', minWidth: '280px' },
  cardH: { fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', margin: '0 0 10px', color: 'var(--ui-text-secondary, var(--ui-text-primary))' },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--ui-border)', marginBottom: '6px' },
  rowLeft: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  name: { fontSize: '13px' },
  detail: { fontSize: '11px', color: 'var(--ui-text-tertiary)', wordBreak: 'break-word' },
  badge: (t) => ({ fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: '6px', fontWeight: 600, flex: '0 0 auto', color: t === 'up' ? 'var(--ui-good, #00c831)' : t === 'watch' ? 'var(--ui-warn, #e6b800)' : t === 'down' ? 'var(--ui-danger, #ff4d6a)' : 'var(--ui-text-tertiary)' }),
  empty: { color: 'var(--ui-text-tertiary)', margin: 0 },
  grid: { display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'stretch' },
  foot: { color: 'var(--ui-text-tertiary)', fontSize: '11px', marginTop: 'auto', lineHeight: 1.45 },
  btn: { border: '1px solid var(--ui-border)', borderRadius: '6px', padding: '3px 10px' }
}

// The glass's badge(): Up / Watch / Down.
function Badge({ tone }) {
  const t = tone || ''
  return jsx('span', { style: T.badge(t), children: BADGE_WORD[t] || DASH })
}

// The glass's chip(): a dot + label.
function Chip({ label, tone }) {
  return jsxs('span', { style: T.chip, children: [
    jsx('span', { style: T.dot(tone || '') }),
    jsx('span', { children: label })
  ] })
}

// The glass's row(): name + detail on the left, a status badge on the right.
function Row({ name, detail, tone }) {
  return jsxs('div', { style: T.row, children: [
    jsxs('div', { style: T.rowLeft, children: [
      jsx('span', { style: T.name, children: name || DASH }),
      detail ? jsx('span', { style: T.detail, children: detail }) : null
    ] }),
    jsx(Badge, { tone })
  ] })
}

// ---- per-panel human renderer ----------------------------------------------
// Every branch speaks the glass's human language; none prints raw JSON.
function panelHuman(panel, d) {
  if (!d || typeof d !== 'object') return { title: panel.label, summary: '', rows: [] }

  switch (panel.id) {
    case 'supervision': {
      const board = Array.isArray(d.board) ? d.board : []
      return {
        title: 'Runtime supervision',
        summary: d.summary || 'Mission Control runtime board — Compose supervision.',
        rows: board.map((b) => ({
          name: b.label || b.id,
          detail: b.detail || b.role || '',
          tone: b.status === 'up' ? 'up' : b.status === 'down' ? 'down' : 'watch'
        })),
        note: d.board_summary || ''
      }
    }
    case 'gateways': {
      const gws = Array.isArray(d.gateways) ? d.gateways : []
      return {
        title: 'Gateways',
        summary: 'One host gateway serves every profile.',
        rows: gws.map((g) => ({
          name: g.profile || ('port ' + g.port),
          detail: [g.health, ':' + g.port, g.version ? 'v' + g.version : null, g.latency_ms != null ? g.latency_ms + ' ms' : null].filter(Boolean).join(' · '),
          tone: toneOf(g.status)
        }))
      }
    }
    case 'resources': {
      const c = d.cpu || {}, m = d.memory || {}, dk = d.disk || {}, ld = d.load || {}
      return {
        title: 'Host & shared services',
        summary: 'CPU, memory, disk and load on the machine that runs the platform.',
        rows: [
          { name: 'CPU', detail: c.percent != null ? c.percent + '% used' : DASH, tone: toneOf(c.status) },
          { name: 'Memory', detail: m.percent != null ? m.percent + '% used (' + _num(m.used_mb) + ' of ' + _num(m.total_mb) + ' MB)' : DASH, tone: toneOf(m.status) },
          { name: 'Disk /opt/data', detail: dk.percent != null ? dk.percent + '% used (' + _num(dk.used_gb) + ' of ' + _num(dk.total_gb) + ' GB)' : DASH, tone: toneOf(dk.status) },
          { name: 'Load average', detail: ld.load_1m != null ? ld.load_1m + ' run queue · ' + _num(ld.cpus) + ' cores' : DASH, tone: toneOf(ld.status) }
        ]
      }
    }
    case 'cron': {
      const jobs = Array.isArray(d.jobs) ? d.jobs : []
      return {
        title: 'Cron jobs',
        summary: _num(d.total_jobs) + ' jobs · ' + _num(d.failed_count) + ' failed · ' + _num(d.disabled_count) + ' disabled · ' + _num(d.never_run_count) + ' never run',
        rows: jobs.map((j) => ({
          name: j.name || j.job_id,
          detail: [j.profile, j.schedule, 'last ' + (j.last_status || 'unknown')].filter(Boolean).join(' · '),
          tone: _isFailed(j) ? 'down' : j.enabled === false ? 'watch' : 'up'
        }))
      }
    }
    case 'errors': {
      const errs = Array.isArray(d.errors) ? d.errors : []
      return {
        title: 'Recent errors',
        summary: _num(d.critical_count) + ' critical · ' + _num(d.error_count) + ' errors · ' + _num(d.warning_count) + ' warnings · window ' + _num(d.window_minutes) + ' min',
        rows: errs.map((r) => ({
          name: [r.level, r.kind].filter(Boolean).join(' · '),
          detail: (r.message || '') + (r.timestamp ? ' · ' + r.timestamp : ''),
          tone: r.severity === 'critical' ? 'down' : r.severity === 'error' ? 'watch' : 'up'
        }))
      }
    }
    case 'vault': {
      const git = d.git || {}, fc = d.file_counts || {}, mem = d.memories || {}, pend = d.pending_memory || {}
      return {
        title: 'Knowledge Vault',
        summary: d.vault_exists ? 'Git repo status and file counts.' : 'The vault was not found.',
        rows: [
          { name: 'Vault path', detail: d.vault_path || DASH, tone: d.vault_exists ? 'up' : 'down' },
          { name: 'Branch', detail: git.branch || DASH, tone: git.is_git_repo ? 'up' : 'watch' },
          { name: 'Files', detail: _num(fc.total) + ' files', tone: 'up' },
          { name: 'Memories', detail: _num(mem.profile_count) + ' profiles · ' + _num(mem.total_bytes) + ' bytes', tone: 'up' },
          { name: 'Pending memory', detail: _num(pend.total) + ' waiting', tone: (pend.total || 0) > 50 ? 'watch' : 'up' },
          { name: 'Freshness', detail: freshnessWord(d.staleness), tone: d.staleness === 'fresh' ? 'up' : d.staleness === 'very_stale' ? 'down' : 'watch' }
        ]
      }
    }
    case 'cko_health': {
      const tiles = Array.isArray(d.tiles) ? d.tiles : []
      return {
        title: 'CKO Domain Health',
        summary: 'CKO knowledge-plane tiles.',
        rows: tiles.map((t) => ({
          name: t.label,
          detail: [freshnessWord(t.status), t.last_run, t.summary].filter(Boolean).join(' · '),
          tone: toneOf(t.status)
        }))
      }
    }
    case 'api_servers': {
      const svc = Array.isArray(d.services) ? d.services : []
      const rows = svc.map((s) => ({
        name: s.name || DASH,
        detail: (s.host || '') + ':' + s.port + (s.binding_safe === false ? ' · unsafe binding' : ''),
        tone: toneOf(s.status)
      }))
      rows.push({ name: 'Unsafe bindings', detail: _num(d.unsafe_count) + ' found', tone: (d.unsafe_count || 0) > 0 ? 'watch' : 'up' })
      return { title: 'API servers', summary: 'API server status and unsafe-binding scan.', rows }
    }
    case 'workers': {
      const ws = Array.isArray(d.workers) ? d.workers : []
      return {
        title: 'Workers',
        summary: d.summary || (_num(d.running) + ' running · ' + _num(d.active) + ' active · ' + _num(d.stalled) + ' stalled · ' + _num(d.dead) + ' dead'),
        rows: ws.map((w) => ({
          name: (w.assignee || 'worker') + ' · #' + w.task_id,
          detail: (w.title || '') + (w.activity ? ' · ' + w.activity : ''),
          tone: w.state === 'stalled' ? 'down' : w.state === 'active' ? 'up' : 'watch'
        }))
      }
    }
    default:
      return { title: d.panel || panel.label, summary: '', rows: [] }
  }
}

// Plain-sentence line under the verdict, in the glass's voice.
function plainLine(overall, summary) {
  if (summary) return summary
  if (overall === 'green') return 'All checked services are up. This is the platform’s own reading, refreshed with ops cadence.'
  if (overall === 'yellow') return 'The platform is up with advisories — review the lines below.'
  if (overall === 'red' || overall === 'error') return 'One or more services need attention. Do not rely on a healthy reading until this clears.'
  return UNAVAILABLE_PLAIN
}

// One panel: fetch its route and speak it in the glass's human layer.
function PanelView({ panel }) {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try {
      setState({ status: 'ok', data: await ctx.rest(panel.path), error: null })
    } catch (e) {
      setState({ status: 'error', data: null, error: String((e && e.message) || e) })
    }
  }, [panel.path])
  useEffect(() => { load() }, [load])

  const loading = state.status !== 'ok' && state.status !== 'error'
  const unavailable = state.status === 'error'
  const human = state.status === 'ok' ? panelHuman(panel, state.data) : null
  const overall = unavailable ? 'error' : human ? (state.data.overall || state.data.verdict || (state.data.ok === false ? 'red' : 'green')) : 'unknown'
  const tone = toneOf(overall)

  const advisories = human ? human.rows.filter((r) => r.tone && r.tone !== 'up').map((r) => r.name + (r.detail ? ' — ' + r.detail : '')) : []

  return jsxs('div', { style: T.card, children: [
    jsxs('header', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }, children: [
      jsxs('div', { children: [
        jsx('div', { style: T.eyebrow, children: EYEBROW }),
        jsx('h1', { style: T.h1, children: human ? human.title : TITLE }),
        jsx('div', { style: T.sub, children: human ? human.summary : SUBTITLE })
      ] }),
      jsx('button', { type: 'button', style: T.btn, onClick: load, children: REFRESH_LABEL })
    ] }),
    jsxs('section', { style: T.hero, children: [
      jsx('div', { style: T.verdictLabel, children: VERDICT_LABEL }),
      jsx('div', { style: { ...T.verdict, color: tone === 'down' ? 'var(--ui-danger, #ff4d6a)' : tone === 'watch' ? 'var(--ui-warn, #e6b800)' : tone === 'up' ? 'var(--ui-good, #00c831)' : 'var(--ui-text-tertiary)' },
        children: loading ? CHECKING_HEADLINE : unavailable ? ATTENTION_WORD : verdictWord(overall) }),
      jsx('p', { style: T.plain, children: loading ? LOADING_PLAIN : unavailable ? 'The panel did not answer, so we cannot say whether it is nominal or holding advisories.' : plainLine(overall, null) }),
      jsxs('div', { style: T.metaRow, children: [
        jsx(Chip, { label: 'Status ' + (loading ? DASH : verdictWord(overall)), tone })
      ] })
    ] }),
    !loading && advisories.length
      ? jsxs('section', { style: T.strip, children: [
          jsx('div', { style: T.stripLabel, children: ADVISORY_LABEL }),
          jsx('ul', { style: T.stripList, children: advisories.map((line, i) => jsx('li', { children: line }, i)) })
        ] })
      : null,
    unavailable ? jsx('p', { style: T.empty, children: 'error: ' + state.error }) : null,
    !loading && human
      ? jsx('section', { children: human.rows.length
          ? human.rows.map((r, i) => jsx(Row, { name: r.name, detail: r.detail, tone: r.tone }, i))
          : jsx('p', { style: T.empty, children: EMPTY_SEATS }) })
      : null,
    !loading && human && human.note ? jsx('div', { style: T.sub, children: human.note }) : null,
    jsx('p', { style: T.foot, children: FOOT_COPY })
  ] })
}

// The Systems overview page: every panel, live, in one scroll.
function SystemsPage() {
  return jsxs('div', { style: T.wrap, children: [
    jsxs('header', { style: T.topbar, children: [
      jsxs('div', { children: [
        jsx('div', { style: T.eyebrow, children: EYEBROW }),
        jsx('h1', { style: T.h1, children: TITLE }),
        jsx('div', { style: T.sub, children: SUBTITLE })
      ] })
    ] }),
    jsx('div', { style: T.grid, children: PANELS.map((p) => jsx(PanelView, { panel: p }, p.id)) }),
    jsx('p', { style: T.foot, children: FOOT_COPY })
  ] })
}

export default {
  id: 'mc-systems', // must equal the folder name
  name: 'Mission Control — Systems',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    // The overview page + its sidebar row.
    ctx.register({ id: 'page', area: ROUTES_AREA, title: 'Systems', data: { path: '/mc-systems' }, render: () => jsx(SystemsPage, {}) })
    // Rail row removed — Mission Control holds the sub-pages (CEO 2026-12-09); the route stays.

    // A page + a right-docked PANE per panel — the wave's deliverable is the set
    // of panes; each is independently reachable and independently verifiable.
    PANELS.forEach((p) => {
      ctx.register({ id: `page-${p.id}`, area: ROUTES_AREA, title: p.label, data: { path: `/mc-systems/${p.id}` }, render: () => jsx(PanelView, { panel: p }) })
      ctx.register({ id: `pane-${p.id}`, area: PANES_AREA, title: `Systems — ${p.label}`, data: { placement: 'right', width: '360px' }, render: () => jsx(PanelView, { panel: p }) })
    })

    // A status chip: systems reachable at a glance.
    function SystemsChip() {
      const [ok, setOk] = useState(null)
      const check = useCallback(async () => {
        try { const res = await ctx.rest('/ping'); setOk(!!(res && res.ok)) } catch (e) { setOk(false) }
      }, [])
      useEffect(() => { check() }, [check])
      return jsx('button', {
        type: 'button',
        className: 'px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)',
        title: 'Mission Control — Systems plugin door',
        onClick: () => { host.navigate('/mc-systems') },
        children: ok === null ? 'SYS …' : ok ? 'SYS ●' : 'SYS ✕'
      })
    }
    ctx.register({ id: 'chip', area: STATUSBAR_RIGHT, order: 141, render: () => jsx(SystemsChip, {}) })
  }
}
