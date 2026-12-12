// mc-systems-pilot — the desktop half (Hermes Desktop Plugin SDK).
//
// P2 PILOT: one Trinity systems_* vertical (Knowledge Vault Health) as a desktop
// PANE, backed by the plugin's own scoped backend at /api/plugins/mc-systems-pilot.
// The pane reaches it with ctx.rest('/systems/vault') — the shared door namespace.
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

// ctx is register()'s argument; page components live OUTSIDE register(), so capture
// it at module scope here (assigned in register) or every ctx.rest() throws.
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
  wrap: { display: 'flex', height: '100%', flexDirection: 'column', gap: '10px', padding: '14px', fontSize: '13px', overflow: 'auto' },
  h: { fontSize: '14px', fontWeight: 600 },
  sub: { color: 'var(--ui-text-tertiary)' },
  card: { border: '1px solid var(--ui-border)', borderRadius: '8px', padding: '10px', flex: '1 1 220px', minWidth: '200px' },
  cardTitle: { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ui-text-tertiary)', marginBottom: '6px' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '2px 0' },
  pill: (ok) => ({ display: 'inline-block', padding: '1px 8px', borderRadius: '999px', fontSize: '11px', border: '1px solid var(--ui-border)', color: ok ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }),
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

// ---- the Vault Health panel (the pilot vertical) ----------------------------
function VaultHealth() {
  const [state, setState] = useState({ status: 'idle', data: null, error: null })

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try {
      const res = await ctx.rest('/systems/vault')
      setState({ status: 'ok', data: res, error: null })
    } catch (e) {
      setState({ status: 'error', data: null, error: String((e && e.message) || e) })
    }
  }, [])

  useEffect(() => { load() }, [load])

  const d = state.data
  const header = jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' }, children: [
    jsx('div', { style: T.h, children: 'Systems — Knowledge Vault Health' }),
    jsx('button', { type: 'button', style: T.btn, onClick: load, children: 'Refresh' }),
    jsx('span', { style: T.sub, children: d ? `read ${d.read_at}` : state.status })
  ] })

  if (state.status === 'error') {
    return jsxs('div', { style: T.wrap, children: [header,
      jsx('div', { style: T.sub, children: `error: ${state.error}` })] })
  }
  if (!d) {
    return jsxs('div', { style: T.wrap, children: [header,
      jsx('div', { style: T.sub, children: 'reading the vault store…' })] })
  }

  const git = d.git || {}
  const fc = d.file_counts || {}
  const staleness = d.staleness || 'unknown'
  const stalenessOk = staleness === 'fresh'

  const floor = jsxs(Card, { title: 'Verdict (read live from the store)', children: [
    jsxs('div', { style: { ...T.kv, alignItems: 'baseline' }, children: [
      jsx('span', { style: T.pill(d.overall === 'green'), children: d.overall || '—' }),
      jsx('span', { style: T.sub, children: d.panel || '—' })
    ] }),
    jsx(KV, { k: 'vault path', v: d.vault_path || '—' }),
    jsx(KV, { k: 'exists', v: String(d.vault_exists) }),
    jsx(KV, { k: 'staleness', v: jsx('span', { style: T.pill(stalenessOk), children: staleness }) })
  ] })

  const gitCard = jsxs(Card, { title: 'Git', children: [
    jsx(KV, { k: 'is repo', v: String(git.is_git_repo) }),
    jsx(KV, { k: 'branch', v: git.branch || '—' }),
    jsx(KV, { k: 'last commit', v: git.last_commit || '—' }),
    jsx(KV, { k: 'last commit date', v: String(git.last_commit_date || '—').slice(0, 19) }),
    jsx(KV, { k: 'dirty / untracked', v: `${String(git.dirty)} / ${_num(git.untracked)}` })
  ] })

  const filesCard = jsxs(Card, { title: 'Files', children: [
    jsx(KV, { k: 'total', v: _num(fc.total) }),
    ...['.md', '.yaml', '.yml', '.json', '.pdf', '.txt'].map((ext) =>
      jsx(KV, { k: ext, v: _num(fc[ext]) }, ext))
  ] })

  const mem = d.memories || {}
  const pend = d.pending_memory || {}
  const memCard = jsxs(Card, { title: `Active memory (${mem.profile_count ?? 0} profiles)`, children: [
    jsx(KV, { k: 'total bytes', v: _num(mem.total_bytes) }),
    jsx(KV, { k: 'pending memory files', v: _num(pend.total) }),
    ...Object.keys(mem.profiles || {}).map((p) =>
      jsx(KV, { k: p, v: `${(mem.profiles[p].files || []).length} files · pending ${_num((pend.by_profile || {})[p])}` }, p))
  ] })

  const pendingRows = Object.keys(pend.by_profile || {}).sort();
  const pendCard = jsxs(Card, { title: 'Pending by profile', children: [
    ...pendingRows.map((p) => jsx(KV, { k: p, v: _num(pend.by_profile[p]) }, p))
  ] })

  return jsxs('div', { style: T.wrap, children: [
    header,
    jsx('div', { style: T.row, children: [floor] }),
    jsx('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px' }, children: [gitCard, filesCard] }),
    jsx('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px' }, children: [memCard, pendCard] })
  ] })
}

export default {
  id: 'mc-systems-pilot', // must equal the folder name
  name: 'Mission Control — Systems Pilot',
  defaultEnabled: true,
  register(_ctx) {
    ctx = _ctx

    // A full page (reachable, and the pane's content at full width).
    ctx.register({
      id: 'page', area: ROUTES_AREA, title: 'Systems',
      data: { path: '/mc-systems-pilot' },
      render: () => jsx(VaultHealth, {})
    })
    ctx.register({
      id: 'nav', area: NAV_AREA,
      data: { path: '/mc-systems-pilot', label: 'Systems (pilot)', codicon: 'shield' }
    })

    // THE PANE — the vertical delivered as a desktop pane.
    ctx.register({
      id: 'pane', area: PANES_AREA, title: 'Systems — Vault',
      data: { placement: 'right', width: '360px' },
      render: () => jsx(VaultHealth, {})
    })
  }
}
