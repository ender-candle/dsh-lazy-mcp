// Dashboard, server editor and session indicator share the same authenticated route.
window.__ModuleLoader__.load({
  id: 'dsh-lazy-mcp',
  factory(require) {
    const React = require('react')
    const { createElement: h, useState, useEffect, useRef } = React
    const STATE_URL = '/lazy-mcp/state'
    async function panelFetch(method, body) {
      const options = { mode: 'same-origin', cache: 'no-store', redirect: 'error' }
      const state = await fetch(STATE_URL, options)
      if (!state.ok) throw new Error(`读取面板会话失败（HTTP ${state.status}）`)
      const { panelToken } = await state.json()
      if (!panelToken) throw new Error('未获取本机所有者校验码，请完整重启 DSH 后重试')
      return fetch(STATE_URL, { ...options, method, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, panelToken }) })
    }
    async function request(body) {
      const response = await panelFetch('POST', body)
      const data = await response.json().catch(() => null)
      if (!response.ok || !data || data.error) throw new Error(data?.error || `请求失败（HTTP ${response.status}）`)
      return data
    }

    // One poller for both slots. Late replies must not undo a manual refresh.
    const listeners = new Set()
    let snapshot = {}, timer, seq = 0
    async function refresh() {
      clearTimeout(timer)
      const id = ++seq
      let next
      try {
        const res = await fetch(STATE_URL, { cache: 'no-store' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const { servers } = await res.json()
        if (!Array.isArray(servers)) throw new Error('无效的服务器列表')
        next = { servers }
      } catch (e) { next = { ...snapshot, error: e.message } }
      if (seq !== id) return
      snapshot = next
      for (const notify of listeners) notify(snapshot)
      if (listeners.size) timer = setTimeout(refresh, 5000)
    }
    function useStateFeed() {
      const [state, set] = useState(snapshot)
      useEffect(() => {
        listeners.add(set)
        set(snapshot)
        if (listeners.size === 1) void refresh()
        return () => { listeners.delete(set); if (!listeners.size) clearTimeout(timer) }
      }, [])
      return state
    }
    const states = { active: '正在使用', connected: '已连接', connecting: '连接中', dormant: '休眠', failed: '连接失败' }
    function status(s) {
      if (s.status === 'connecting') return 'connecting'
      if (s.lastError) return 'failed'
      if (s.status === 'ready') return s.lastUsedAt >= s.connectedAt && Date.now() - s.lastUsedAt <= 120000 ? 'active' : 'connected'
      return 'dormant'
    }
    function ago(t) {
      if (!t) return '从未使用'
      const n = Math.max(0, (Date.now() - t) / 1000)
      return n < 60 ? '刚刚使用' : `${n < 3600 ? Math.floor(n / 60) + ' 分钟' : n < 86400 ? Math.floor(n / 3600) + ' 小时' : Math.floor(n / 86400) + ' 天'}前使用`
    }
    const paths = {
      down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6',
      server: 'M5 3h14q2 0 2 2v4q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM5 13h14q2 0 2 2v4q0 2-2 2H5q-2 0-2-2v-4q0-2 2-2ZM7 7h1M7 17h1',
      search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
      plus: 'M5 12h14M12 5v14', close: 'm6 6 12 12M18 6 6 18', check: 'm4 12 5 5L20 6',
      clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
      edit: 'm4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1ZM14 6l4 4',
      trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
      terminal: 'm4 6 6 6-6 6m9 0h7', globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q-8 9 0 18 8-9 0-18Z',
      play: 'M7 4v16l13-8Z', stop: 'M5 5h14v14H5Z', refresh: 'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2',
    }
    function icon(name, size = 16) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0 } }, h('path', { d: paths[name] }))
    }
    const css = `
.lmcp {--fg:var(--dsw-alias-label-primary);--sub:var(--dsw-alias-label-secondary);--line:var(--dsw-alias-border-l1);--brand:var(--dsw-alias-brand-primary);--danger:var(--dsw-alias-state-error-primary);--base:var(--dsw-alias-bg-base);--surface:var(--dsw-alias-bg-layer-1);--soft:color-mix(in srgb,var(--fg) 5%,transparent);color:var(--fg);height:100%;overflow:auto;container-type:inline-size;font-size:13px;line-height:1.55;font-variant-numeric:tabular-nums}
.lmcp *, .lmcp {box-sizing:border-box}
.lmcp .wrap {max-width:1120px;margin:auto;padding:clamp(16px,3cqi,36px)}
.lmcp .row,.lmcp .actions,.lmcp .tools {display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.lmcp .grow {flex:1;min-width:0;overflow-wrap:anywhere}
.lmcp h2,.lmcp h3 {font:inherit;font-size:18px;font-weight:650;margin:0;line-height:1.4;color:inherit}
.lmcp h2 {font-size:23px;letter-spacing:-.5px}
.lmcp .sub,.lmcp .meta {color:var(--sub);font-size:12px}
.lmcp .meta {display:flex;align-items:center;gap:3px 12px;flex-wrap:wrap;margin-top:4px}
.lmcp button,.lmcp input:not([type=checkbox]),.lmcp select {font:inherit;line-height:1.4;min-width:0;color:var(--fg);background:var(--base);border:1px solid var(--dsw-alias-border-l2);border-radius:9px!important;padding:8px 11px;min-height:36px;box-shadow:none;transition:background .15s,border-color .15s}
.lmcp input:not([type=checkbox]),.lmcp select {width:100%}
.lmcp button {cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-weight:500;white-space:nowrap}
.lmcp button:hover:not(:disabled) {background:color-mix(in srgb,var(--brand) 9%,var(--base));border-color:var(--brand)}
.lmcp button.primary {background:var(--brand);color:var(--base);border-color:transparent}
.lmcp button.primary:hover:not(:disabled) {background:color-mix(in srgb,var(--brand) 88%,var(--fg))}
.lmcp button.ghost,.lmcp button.del {background:transparent;border-color:transparent;padding:7px;min-height:32px}
.lmcp button.del {color:var(--danger)}
.lmcp button.danger {color:var(--danger);border-color:currentColor}
.lmcp button:disabled {opacity:.5;cursor:not-allowed}
.lmcp :focus-visible {outline:2px solid var(--brand)!important;outline-offset:2px}
.lmcp .tools {margin:24px 0 14px;gap:10px}
.lmcp .search {position:relative;flex:1 1 180px;color:var(--sub)}
.lmcp .search svg {position:absolute;left:12px;top:10px}
.lmcp .search input[type=search] {padding-left:36px}
.lmcp .tools select {width:auto;max-width:100%}
.lmcp .card,.lmcp .empty {background:var(--surface);border:1px solid var(--line);border-radius:13px!important;padding:11px 15px;margin-bottom:8px;display:flex;align-items:center;gap:9px 12px;flex-wrap:wrap}
.lmcp .card:hover {border-color:var(--dsw-alias-border-l2)}
.lmcp .tile {display:grid;place-items:center;width:38px;height:38px;align-self:flex-start;border-radius:10px!important;background:color-mix(in srgb,var(--brand) 9%,transparent);color:var(--brand);overflow:hidden}
.lmcp .tile span {width:100%;text-align:center;overflow-wrap:anywhere;font-weight:650;line-height:1.15}
.lmcp .presets button {min-height:30px;padding:3px 6px;font-size:16px}
.lmcp .presets button[aria-pressed=true] {border-color:var(--brand);background:var(--soft)}
.lmcp .name {font-size:15px;font-weight:650;overflow-wrap:anywhere}
.lmcp .badge {display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:550;padding:1px 8px;border-radius:20px!important;color:var(--tone,var(--sub));background:color-mix(in srgb,currentColor 11%,transparent);border:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.lmcp .badge:before {content:'';height:6px;width:6px;border-radius:50%!important;background:currentColor}
.lmcp .badge.active {--tone:var(--dsw-alias-state-success-primary);--hue:155} .lmcp .badge.connected {--tone:var(--brand);--hue:255} .lmcp .badge.connecting {--tone:var(--dsw-alias-state-warn-primary);--hue:65} .lmcp .badge.failed {--tone:var(--danger);--hue:25}
@supports (color:oklch(from currentColor l c h)) { .lmcp .badge:not(.dormant) {color:oklch(from var(--fg) calc(.34 + l * .52) .16 var(--hue))} }
.lmcp .desc {margin-top:3px;overflow-wrap:anywhere}
.lmcp .meta button {min-height:22px;padding:0 3px;gap:3px;background:transparent;border:none;color:var(--brand);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line)}
.lmcp .catalog {flex:0 0 100%;min-width:0;border-top:1px solid var(--line);padding-top:10px;overflow-wrap:anywhere}
.lmcp .catalog .row input {flex:1 1 170px;max-width:360px;min-height:30px;padding:5px 9px}
.lmcp .catalog-list {max-height:min(48vh,440px);overflow:auto;overscroll-behavior:contain;margin-top:6px}
.lmcp .catalog details {padding:7px 4px;border-top:1px solid var(--line)}
.lmcp .catalog summary {cursor:pointer;font-weight:600}
.lmcp .catalog summary .sub {display:block;font-weight:400;margin:2px 0 0 14px;white-space:pre-line}
.lmcp .catalog details:not([open]) summary .sub {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.lmcp .catalog pre {font:12px/1.6 monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--soft);padding:10px;margin:6px 0;border-radius:8px;color:var(--fg)}
.lmcp .empty {flex-direction:column;justify-content:center;min-height:220px;color:var(--sub)}
.lmcp .err {color:var(--danger);overflow-wrap:anywhere;margin:8px 0}
.lmcp .toast {position:fixed;bottom:24px;left:50%;transform:translateX(-50%);padding:10px 18px;border-radius:12px!important;background:var(--fg);color:var(--base);z-index:10;pointer-events:none}
.lmcp dialog {color:var(--fg);font:inherit;width:min(580px,94vw);max-width:94vw;max-height:90dvh;overflow:hidden;margin:auto;padding:0;background:var(--base);background-image:linear-gradient(var(--surface),var(--surface));border:1px solid var(--line);border-radius:19px!important;box-shadow:0 22px 72px color-mix(in srgb,var(--fg) 17%,transparent)}
.lmcp dialog[open] {display:flex;flex-direction:column}
.lmcp dialog::backdrop {background:color-mix(in srgb,var(--fg) 25%,transparent);backdrop-filter:blur(5px)}
.lmcp .head,.lmcp .foot {padding:16px 22px;flex-shrink:0}
.lmcp .head {border-bottom:1px solid var(--line)}
.lmcp .foot {border-top:1px solid var(--line);justify-content:flex-end}
.lmcp .body {padding:20px 22px;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:16px}
.lmcp .body>* {flex-shrink:0}
.lmcp .grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,202px),1fr));gap:14px}
.lmcp .field {display:grid;gap:6px;min-width:0;font-weight:500}
.lmcp .field :is(input,select) {font-weight:400}
.lmcp .kv {display:flex;align-items:center;gap:6px;margin-top:6px}
.lmcp .kv input {flex:1}
.lmcp .hint {padding:12px 14px;border-radius:10px!important;background:var(--soft);line-height:1.7;color:var(--sub);font-size:12px}
.lmcp .time {display:grid;grid-template-columns:1fr minmax(88px,30%) auto;align-items:center;gap:10px}
.lmcp .time input[type=number] {text-align:right}
.lmcp .time .sub {margin-top:3px}
.lmcp .time button {font-size:12px;color:var(--brand);padding:0;min-height:24px}
.lmcp input[type=checkbox] {accent-color:var(--brand)}
@container (max-width:730px) { .lmcp .actions {width:100%;padding-top:6px;border-top:1px solid var(--line)} .lmcp .actions button:first-child {margin-right:auto} .lmcp .card {padding:10px} .lmcp .heading>.grow {flex-basis:100%} }
@media(max-width:460px){.lmcp .head,.lmcp .foot,.lmcp .body {padding:14px}.lmcp .time {gap:6px}.lmcp .time .sub {display:none}}
`
    function button(text, click, glyph, kind = '', disabled = false, label = text) {
      return h('button', { type: 'button', onClick: click, className: kind, disabled, title: label, 'aria-label': label }, glyph && icon(glyph), text)
    }
    const div = (className, ...children) => h('div', { className }, ...children)
    const error = text => text && h('div', { className: 'err', role: 'alert' }, text)
    const presets = ['🧊', '🎮', '🔌', '📐', '🌍', '🛠️', '🗂️', '🤖']
    function tile(s) {
      const symbol = s.icon?.trim()
      const n = Array.from(symbol || '').length
      return div('tile', symbol ? h('span', { title: symbol, style: { fontSize: n <= 1 || symbol.includes('\u200d') ? 19 : n <= 2 ? 16 : n <= 4 ? 12 : 9 } }, symbol)
        : icon(s.transport === 'stdio' ? 'terminal' : 'globe', 20))
    }
    function clock(seconds) {
      const pair = n => String(n).padStart(2, '0')
      return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pair).join(':')
    }
    function ConnectionTime({ server: s }) {
      const [now, tick] = useState(Date.now)
      useEffect(() => {
        const id = setInterval(() => tick(Date.now()), 1000)
        return () => clearInterval(id)
      }, [])
      const left = Number.isFinite(s.idleDeadlineAt) ? Math.ceil((s.idleDeadlineAt - now) / 1000) : null
      return h(React.Fragment, null,
        s.connectedAt && h('span', null, `已连接 ${clock(Math.max(0, Math.floor((now - s.connectedAt) / 1000)))}`),
        h('span', null, left == null ? (s.pinned || s.lifecycle !== 'lazy' ? '常驻' : '暂无断开计时') : left > 0 ? `${clock(left)} 后自动断开` : '等待状态同步…'))
    }
    function ToolDetails({ tool }) {
      const [expanded, set] = useState(false)
      return h('details', { onToggle: e => set(e.currentTarget.open) },
        h('summary', null, tool.name, h('span', { className: 'sub' }, tool.description || '暂无描述')),
        expanded && h('pre', null, JSON.stringify(tool.inputSchema ?? {}, null, 2)))
    }
    function Catalog({ server: s }) {
      const [data, set] = useState(null), [query, search] = useState(''), [retry, reload] = useState(0)
      useEffect(() => {
        let disposed = false
        set(null)
        request({ action: 'tools', server: s.name }).then(result => {
          if (!disposed) set(result)
        }).catch(e => { if (!disposed) set({ error: e.message }) })
        return () => { disposed = true }
      }, [s.name, s.metadataFetchedAt, retry])
      if (!data) return div('catalog sub', '正在读取工具列表…')
      if (data.error) return div('catalog row', error(data.error), button('重试', () => reload(n => n + 1)))
      if (!data.tools?.length) return div('catalog sub', s.toolCount < 0 ? '暂无缓存。请手动连接以获取工具列表。' : '此服务没有提供工具。')
      const keyword = query.trim().toLowerCase()
      const matches = data.tools.filter(t => `${t.name} ${t.description || ''}`.toLowerCase().includes(keyword))
      return div('catalog', div('row', div('grow sub', `${s.status !== 'ready' || data.metadataSource === 'cache' ? '缓存' : '已加载'} · ${matches.length}/${data.tools.length} 个工具 · 展开查看输入参数`),
        h('input', { type: 'search', 'aria-label': `搜索 ${s.name} 工具`, placeholder: '搜索工具名称或描述', value: query, onChange: e => search(e.target.value) })),
        div('catalog-list', matches.length ? matches.map(t => h(ToolDetails, { key: t.name, tool: t })) : '没有匹配的工具'))
    }
    function Card({ server: s, open }) {
      const [expanded, expand] = useState(false)
      const [busy, setBusy] = useState(false)
      const [failure, fail] = useState('')
      const current = status(s), ready = s.status === 'ready', waiting = s.status === 'connecting'
      async function toggle() {
        setBusy(true); fail('')
        try { await request({ server: s.name, action: ready ? 'disconnect' : 'connect' }) }
        catch (e) { fail(e.message) }
        finally { await refresh(); setBusy(false) }
      }
      return div('card', tile(s),
        div('grow', div('row', h('strong', { className: 'name' }, s.name), h('span', { className: `badge ${current}` }, states[current]), h('span', { className: 'sub' }, `${s.transport} · ${s.lifecycle}`)),
          s.description && div('desc', s.description),
          div('meta', h('button', { type: 'button', 'aria-expanded': expanded, onClick: () => expand(!expanded) },
              s.toolCount < 0 ? '工具数未知' : `${s.toolCount} 个工具${!ready || s.metadataSource === 'cache' ? '（缓存）' : ''}`, icon(expanded ? 'up' : 'down', 13)),
            h('span', null, ago(s.lastUsedAt)), h('span', null, `连接 ${s.connects} 次`), s.idleDisconnectMsExplicit && '独立空闲时间', ready && h(ConnectionTime, { server: s })),
          error(s.lastError || failure)),
        div('actions', button(busy ? '处理中…' : waiting ? '连接中…' : ready ? '断开' : '连接', toggle, ready ? 'stop' : 'play', '', busy || waiting),
          button('编辑', () => open('save', s.name), 'edit', 'ghost', busy), button('删除', () => open('remove', s.name), 'trash', 'del', busy)),
        expanded && h(Catalog, { server: s }))
    }
    const lifecycle = [['lazy', '按需启动，空闲断开 · lazy'], ['lazy-keep-alive', '首次使用后常驻 · lazy-keep-alive'], ['eager', '启动时连接 · eager'], ['keep-alive', '启动时常驻 · keep-alive']]
    function ms(value) {
      const n = Math.round(Number(value) * 1000)
      if (!Number.isSafeInteger(n) || n < 1000 || n > 2147483647) throw new Error('时间范围为 1 至 2147483.647 秒。')
      return n
    }
    function entryFrom(d) {
      const name = d.name?.trim() || ''
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(name)) throw new Error('名称限 1–32 个英文字母、数字、下划线或短横线。')
      const local = d.transport === 'stdio'
      if (local ? !d.command?.trim() : !d.url?.trim()) throw new Error(local ? '请填写启动命令。' : '请填写服务地址。')
      const pairs = local ? d.env : d.headers
      const keys = new Set()
      for (const [key] of pairs) {
        const id = local ? key : key.toLowerCase()
        if (!key || key.trim() !== key || keys.has(id)) throw new Error('变量或请求头名称不能为空、重复或带有首尾空格。')
        keys.add(id)
      }
      const symbol = d.icon?.trim() || ''
      if (Array.from(symbol).length > 8) throw new Error('图标最多使用 8 个字符，组合表情可能占多个字符。')
      return { name, icon: symbol, transport: d.transport, description: d.description ?? '', lifecycle: d.lifecycle,
        idleDisconnectMs: d.idle === '' ? undefined : ms(d.idle),
        ...local ? { command: d.command, args: d.args, cwd: d.cwd || undefined, env: Object.fromEntries(pairs) }
          : { url: d.url.trim(), headers: Object.fromEntries(pairs) } }
    }
    function Dialog({ action, original, close, saved }) {
      const ref = useRef(null)
      const [draft, set] = useState(null)
      const [failure, fail] = useState('')
      const [trusted, trust] = useState(false)
      const [busy, saving] = useState(false)
      const times = action === 'timeouts', remove = action === 'remove'
      const title = times ? '全局超时设置' : remove ? '删除服务器' : original ? '编辑服务器' : '添加服务器'
      useEffect(() => {
        const el = ref.current
        el.showModal()
        let disposed = false
        request({ action: 'config' }).then(c => {
          if (disposed) return
          if (!Array.isArray(c.servers) || !c.revision) throw new Error('无法读取配置，请重启 DSH 后重试。')
          const s = original ? c.servers.find(row => row.name === original) : { transport: 'stdio', lifecycle: 'lazy' }
          if (!s) throw new Error('服务器已不存在，请刷新后重试。')
          if (times && !Number.isFinite(c.idleDisconnectMs)) throw new Error('请重启 DSH 加载新版超时设置。')
          const idle = times ? c.idleDisconnectMs : s.idleDisconnectMs
          set({ ...s, revision: c.revision, args: s.args ?? [], env: Object.entries(s.env ?? {}), headers: Object.entries(s.headers ?? {}),
            idle: idle == null ? '' : String(idle / 1000), defaultIdle: c.configuredIdleDisconnectMs / 1000,
            connect: String(c.connectTimeoutMs / 1000), call: String(c.callTimeoutMs / 1000),
            initial: [idle, c.connectTimeoutMs, c.callTimeoutMs] })
        }).catch(e => { if (!disposed) fail(e.message) })
        return () => { disposed = true; el.close() }
      }, [original, times])
      function change(k, value) { set(prev => ({ ...prev, [k]: value })); trust(false); fail('') }
      const d = draft, local = d?.transport === 'stdio'
      const changed = d && ['idle', 'connect', 'call'].map((k, i) => Math.round(Number(d[k]) * 1000) !== d.initial[i])
      const reload = !times || changed?.[1] || changed?.[2]
      async function submit() {
        if (busy || !d || (action === 'save' && !trusted)) return
        saving(true); fail('')
        try {
          const body = { action, original, revision: d.revision }
          if (times) Object.assign(body, { idleDisconnectMs: ms(d.idle), connectTimeoutMs: ms(d.connect), callTimeoutMs: ms(d.call) })
          else if (!remove) body.entry = entryFrom(d)
          const result = await request(body)
          if (!result.ok) throw new Error('未收到保存确认，请重新检查配置。')
          saved(remove ? '服务器已删除' : '设置已保存')
        } catch (e) { fail(e.message); saving(false) }
      }
      function control(key, label, placeholder, options) {
        const props = { value: d[key] ?? '', 'aria-label': label, onChange: e => change(key, e.target.value) }
        const number = ['idle', 'connect', 'call'].includes(key)
        return options ? h('select', props, options.map(([value, text]) => h('option', { key: value, value }, text)))
          : h('input', { ...props, placeholder, type: number ? 'number' : 'text', min: number ? 1 : undefined, step: number ? 1 : undefined })
      }
      const field = (key, label, ...rest) => h('label', { className: 'field' }, label, control(key, label, ...rest))
      function rows(key, label) {
        const list = d[key], pairs = key !== 'args'
        return div('', div('row', div('grow', `${label} · ${list.length}`), button('添加', () => change(key, [...list, pairs ? ['', ''] : '']), 'plus', 'ghost', false, `添加${label}`)),
          list.map((item, i) => h('div', { key: i, className: 'kv' }, (pairs ? item : [item]).map((v, j) => h('input', {
            key: j, value: v, 'aria-label': `${label} ${i + 1} ${j ? '值' : '名称'}`, type: j ? 'password' : 'text', autoComplete: 'off',
            placeholder: pairs ? (j ? '值' : '名称') : '单个参数，如 --port', onChange: e => {
              const next = list.slice()
              next[i] = pairs ? item.map((value, n) => n === j ? e.target.value : value) : e.target.value
              change(key, next)
            },
          })), button('', () => change(key, list.filter((_, n) => i !== n)), 'close', 'ghost', false, `移除${label} ${i + 1}`))))
      }
      function time(key, name, hint) {
        return div('time', div('', h('strong', null, name), div('sub', hint), key === 'idle' && button(`恢复默认（${d.defaultIdle} 秒）`, () => change(key, String(d.defaultIdle)), null, 'ghost', Number(d.idle) === d.defaultIdle)), control(key, name + '（秒）'), '秒')
      }
      function content() {
        if (!d) return failure ? null : '正在读取配置…'
        if (times) return h(React.Fragment, null,
          time('idle', '空闲断开', '仅适用于未单独设置空闲时间的 lazy 服务'), time('connect', '连接超时', '等待服务启动并获取工具列表的最长时间'), time('call', '工具调用超时', '等待单次工具调用完成的最长时间'))
        if (remove) return div('grow', '确定从网关中移除 ', h('strong', null, original), ' 吗？此操作不会卸载本机程序，也不会修改外部导入文件。')
        return h(React.Fragment, null,
          div('grid', field('name', '服务器名称', '例如 blender'), field('transport', '传输方式', '', [['stdio', '本地进程 · stdio'], ['streamable-http', 'Streamable HTTP']])),
          div('field', '服务器图标', div('row', tile(d), div('grow', control('icon', '服务器图标', '输入表情或简称，最多 8 个字符')),
            button('恢复默认', () => change('icon', ''), null, 'ghost', !d.icon)),
            div('row presets', presets.map(p => h('button', { type: 'button', key: p, 'aria-label': `选择图标 ${p}`, 'aria-pressed': d.icon === p, onClick: () => change('icon', p) }, p)))),
          field('description', '描述', '可选，简述服务用途'), field('lifecycle', '生命周期', '', lifecycle),
          d.lifecycle === 'lazy' && field('idle', '空闲断开（秒）', '留空跟随全局设置'),
          local ? h(React.Fragment, null, field('command', '启动命令', '例如 npx 或可执行文件路径'), field('cwd', '工作目录', '可选'), rows('args', '启动参数'), rows('env', '环境变量'))
            : h(React.Fragment, null, field('url', '服务地址', 'https://example.com/mcp'), rows('headers', '请求头')),
          div('sub', '环境变量和请求头由 DSH 凭据服务保存。•••••• 表示保留原值。命令、参数和地址以明文保存，请勿填入密钥。'),
          h('label', { className: 'row' }, h('input', { type: 'checkbox', checked: trusted, onChange: e => trust(e.target.checked) }), local ? '我信任此命令及参数，允许在本机执行' : '我信任此服务地址及请求头'))
      }
      return h('dialog', { ref, 'aria-label': title, onCancel: e => { e.preventDefault(); if (!busy) close() } },
        div('head row', icon(times ? 'clock' : remove ? 'trash' : 'server', 20), div('grow', h('h3', null, title)), button('', close, 'close', 'ghost', busy, '关闭')),
        h('div', { className: 'body', inert: busy ? true : undefined }, content(), d && div('hint', reload ? '保存后将重载 MCP 网关，可能中断正在进行的调用。' : '只修改空闲断开时间时，无需重载网关。')),
        div('foot row', failure && div('grow', error(failure)), button('取消', close, null, '', busy), d && button(busy ? '处理中…' : remove ? '确认删除' : '保存并应用', submit, null, remove ? 'danger' : 'primary', busy || (action === 'save' && !trusted) || (times && !changed.some(Boolean)))))
    }

    function Panel() {
      const { servers, error: warning } = useStateFeed()
      const [query, search] = useState(''), [filter, select] = useState('')
      const [editor, show] = useState(null), [notice, notify] = useState('')
      useEffect(() => {
        if (!notice) return
        const id = setTimeout(() => notify(''), 3000)
        return () => clearTimeout(id)
      }, [notice])
      function open(action, original) { notify(''); show({ action, original }) }
      const all = servers || [], online = all.filter(s => s.status === 'ready').length
      const visible = all.filter(s => (!filter || filter === status(s)) && [s.name, s.description, s.transport, s.lifecycle].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
      return div('lmcp', h('style', null, css), div('wrap',
        div('row heading', div('grow', h('h2', null, 'MCP 服务器'), div('sub', servers ? `${all.length} 台服务器 · ${online} 台在线 · 每 5 秒刷新` : warning ? '状态不可用' : '正在读取…')),
          button('全局超时设置', () => open('timeouts'), 'clock'), button('添加服务器', () => open('save'), 'plus', 'primary')),
        div('tools', div('search', icon('search'), h('input', { type: 'search', placeholder: '搜索名称、描述或传输方式', 'aria-label': '搜索服务器', value: query, onChange: e => search(e.target.value) })),
          h('select', { 'aria-label': '按状态筛选', value: filter, onChange: e => select(e.target.value) }, h('option', { value: '' }, '全部状态'), Object.entries(states).map(([k, v]) => h('option', { key: k, value: k }, `${v} · ${all.filter(s => status(s) === k).length}`))), button('', refresh, 'refresh', '', false, '刷新状态')),
        error(warning && `刷新失败，${servers ? '显示上次状态：' : ''}${warning}`),
        visible.map(s => h(Card, { key: s.name, server: s, open })),
        servers && !visible.length && div('empty', icon(all.length ? 'search' : 'server', 32), all.length ? '没有匹配的服务器' : '尚未添加 MCP 服务器', all.length ? button('清除筛选', () => { search(''); select('') }) : button('添加服务器', () => open('save'), 'plus')),
        editor && h(Dialog, { ...editor, close: () => show(null), saved: message => { show(null); notify(message); void refresh() } }),
        notice && h('div', { className: 'toast row', role: 'status' }, icon('check'), notice)))
    }
    function Chip() {
      const { servers, error } = useStateFeed()
      const live = servers?.filter(s => s.status === 'ready' || s.status === 'connecting')
      if (error || !live?.length) return null
      const color = live.some(s => status(s) === 'active') ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-brand-primary)'
      return h('span', { title: live.map(s => `${s.name} · ${states[status(s)]}`).join('\n'), style: { display: 'inline-flex', alignItems: 'center', gap: 5, color, background: 'color-mix(in srgb,currentColor 9%,transparent)', padding: '3px 9px', borderRadius: 14, fontSize: 12, maxWidth: 190, whiteSpace: 'nowrap' } },
        icon('server', 14), h('span', { style: { textOverflow: 'ellipsis', overflow: 'hidden' } }, live.length === 1 ? `${live[0].name}${live[0].status === 'connecting' ? ' …' : ''}` : `MCP · ${live.length}`))
    }
    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: 'lazy-mcp', order: 40, label: 'MCP' }, ({ size }) => icon('server', size || 20)))
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'lazy-mcp' }, Panel))
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({ name: 'conversation.session.header.utilities', id: 'lazy-mcp:header', order: 5, label: 'MCP' }, Chip))
      },
    }
  },
})
