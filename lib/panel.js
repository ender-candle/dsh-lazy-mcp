import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

const MASK = '••••••'
const unsafe = new Set(['__proto__', 'constructor', 'prototype'])
const local = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

// Editing stdio definitions can launch programs. Never expose this to remote
// clients or accept a form submission from a different site.
export function localPanel(req, peer) {
  return peer?.principal?.kind === 'owner' && local.has(req.socket?.remoteAddress)
    && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host)
}

const keyFor = id => `lazy-mcp/${id}`
const field = row => row.transport === 'stdio' ? 'env' : 'headers'

export function serverIcon(value) {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  return [...text].length <= 8 && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text) ? text : ''
}

export async function hydrateCredentials(ctx, entries) {
  for (const row of entries) {
    if (!row.panelCredential) continue
    if (!/^[a-f0-9-]{36}$/.test(row.panelCredential)) throw new Error('lazy-mcp: invalid credential id')
    const saved = await ctx.get('credentials')?.readRecord(keyFor(row.panelCredential))
    if (saved?.kind !== 'grant' || !saved.payload) throw new Error(`lazy-mcp: missing credentials for ${row.name}`)
    row[field(row)] = saved.payload
  }
}

function redact(row) {
  const { name, description = '', transport, lifecycle = 'lazy', idleDisconnectMs } = row
  const result = { name, description, transport, lifecycle, idleDisconnectMs, icon: serverIcon(row.icon) }
  const key = field(row)
  result[key] = Object.fromEntries(Object.keys(row[key] ?? {}).map(k => [k, MASK]))
  if (transport === 'stdio') {
    result.command = row.command
    result.cwd = row.cwd
    const sensitive = /token|secret|password|auth|api[-_]?key|bearer/i
    result.args = (row.args ?? []).map((arg, i, args) =>
      sensitive.test(args[i - 1]) || sensitive.test(arg) && !/^--?[\w-]+$/.test(arg) || /[?&]|^[\w-]{32,}$/.test(arg) ? MASK : String(arg))
  } else {
    const url = new URL(row.url)
    result.url = url.username || url.password || url.search || url.hash ? MASK : row.url
  }
  return result
}

class InputError extends Error {}
function check(valid, message) { if (!valid) throw new InputError(message) }
function duration(n) {
  check(Number.isInteger(n) && n >= 1000 && n <= 2147483647, '超时必须在 1 至 2147483.647 秒之间')
  return n
}
function restore(value, old) {
  if (value === MASK) check(old !== undefined, '无法匹配隐藏值，请重新输入')
  const text = value === MASK ? old : value
  check(typeof text === 'string' && !text.includes('\0'), '请输入有效的文本值')
  return text
}

function readEntry(input, old) {
  check(input && typeof input.name === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(input.name) && !unsafe.has(input.name), '名称应为 1–32 位字母、数字、下划线或短横线')
  const { name, transport, lifecycle = 'lazy' } = input
  const row = { name, transport, lifecycle, description: restore(input.description ?? '') }
  const icon = serverIcon(input.icon)
  check(input.icon == null || (typeof input.icon === 'string' && input.icon.trim() === icon), '图标请使用不超过 8 个字符的短文本或表情')
  if (icon) row.icon = icon
  if (input.idleDisconnectMs != null) row.idleDisconnectMs = duration(input.idleDisconnectMs)
  if (transport === 'stdio') {
    row.command = restore(input.command).trim()
    check(row.command, '请填写启动命令')
    check(Array.isArray(input.args ?? []), '启动参数应为数组')
    if (input.args?.includes(MASK)) {
      check(old && isDeepStrictEqual(input.args, redact(old).args), '启动参数已变动，请重新输入隐藏参数')
    }
    row.args = (input.args ?? []).map((v, i) => restore(v, old?.args?.[i]))
    if (input.cwd) row.cwd = restore(input.cwd)
  } else {
    check(transport === 'streamable-http', '不支持的传输方式')
    row.url = restore(input.url, old?.url)
    check(/^https?:\/\//i.test(row.url) && URL.canParse(row.url), '请输入完整的 HTTP 或 HTTPS 地址')
    const url = new URL(row.url)
    check(!url.username && !url.password, '请改用请求头传递认证信息')
  }
  const key = field(row)
  const values = input[key] ?? {}
  check(typeof values === 'object' && !Array.isArray(values), '请填写键值对')
  if (Object.values(values).includes(MASK) || row.args?.includes(MASK) || input.args?.includes(MASK)) {
    const sameTarget = transport === 'stdio'
      ? row.command === old?.command && row.cwd === (old?.cwd || undefined) && isDeepStrictEqual(row.args, old?.args ?? [])
      : row.url === old?.url
    check(sameTarget && transport === old?.transport, '连接目标或启动参数已变动，请重新输入隐藏值')
  }
  row[key] = Object.fromEntries(Object.entries(values).map(([k, v]) => {
    check(!unsafe.has(k) && (key === 'env' ? /^[^=\0]+$/ : /^[\w!#$%&'*+.^`|~-]+$/).test(k), '环境变量名或请求头无效')
    const value = restore(v, old?.[key]?.[k])
    check(key !== 'headers' || !/[\r\n]/.test(value), '请求头不能包含换行')
    return [k, value]
  }))
  return row
}

// Modify only the selected server. Tombstones shadow externally imported
// definitions without altering the source file or the rest of the profile.
function update(current, original, row) {
  const config = { ...current, servers: [...(current.servers ?? [])] }
  const names = new Set([original, row?.name].filter(Boolean))
  const position = config.servers.findIndex(s => s.name === original)
  config.servers = config.servers.filter(s => !names.has(s.name))
  if (current.overrides) {
    config.overrides = { ...current.overrides }
    for (const name of names) delete config.overrides[name]
  }
  if (original && original !== row?.name && (current.configPaths?.length || Object.hasOwn(current.mcpServers ?? {}, original))) {
    config.servers.push({ name: original, disabled: true })
  }
  if (row) config.servers.splice(position < 0 ? config.servers.length : position, 0, row)
  return config
}

export function createPanel(ctx, raw, entries, resolved, validate, idle) {
  let revision = randomUUID()
  let writing = false
  return async body => {
    const editor = ctx.get('configEditor')
    const entry = ctx.fiber?.entry
    if (!editor?.edit || !entry) return [503, { error: '当前 DSH 未提供可写的插件配置，请检查配置来源' }]
    if (body.action === 'config') return [200, {
      idleDisconnectMs: resolved.idleDisconnectMs, configuredIdleDisconnectMs: idle.configuredIdleDisconnectMs,
      revision, servers: entries.map(redact), connectTimeoutMs: resolved.connectTimeoutMs, callTimeoutMs: resolved.callTimeoutMs,
    }]
    if (writing || body.revision !== revision) return [409, { error: '配置已更新，请关闭并重新打开编辑器' }]
    writing = true
    let created, previous, stagedIdle = false
    const credentials = ctx.get('credentials')
    try {
      let change
      if (body.action === 'timeouts') {
        const connectTimeoutMs = duration(body.connectTimeoutMs)
        const callTimeoutMs = duration(body.callTimeoutMs)
        const idleMs = duration(body.idleDisconnectMs ?? resolved.idleDisconnectMs)
        // The loader reads the idle preference during restart. Stage it first,
        // but leave live timers unchanged until both writes have succeeded.
        if (!await idle.persist(idleMs)) return [500, { error: '无法保存空闲断开时间，请检查设置目录权限' }]
        if (connectTimeoutMs === resolved.connectTimeoutMs && callTimeoutMs === resolved.callTimeoutMs) {
          idle.activate(idleMs)
          revision = randomUUID()
          return [200, { ok: true }]
        }
        stagedIdle = idleMs !== resolved.idleDisconnectMs
        change = current => ({ ...current, connectTimeoutMs, callTimeoutMs })
      } else {
        const { original } = body
        const old = entries.find(s => s.name === original)
        check(old || (original === undefined && body.action === 'save'), '找不到原服务器')
        previous = old?.panelCredential
        const row = body.action === 'save' ? readEntry(body.entry, old) : undefined
        if (row) {
          check(!entries.some(s => s !== old && s.name === row.name), '此名称已被使用')
          check(old?.name === row.name || !Object.hasOwn(raw.overrides ?? {}, row.name), '此名称已有配置覆盖项')
          try { validate(row) } catch { throw new InputError('服务器参数或生命周期无效') }
          const key = field(row)
          const payload = row[key]
          delete row[key]
          if (Object.keys(payload).length) {
            check(credentials?.modifyRecord, '当前 DSH 无法保存凭据')
            created = randomUUID()
            await credentials.modifyRecord(keyFor(created), async () => ({ kind: 'grant', payload }))
            row.panelCredential = created
          }
        }
        change = current => update(current, original, row)
      }
      await editor.edit(entry, current => {
        check(isDeepStrictEqual({ ...current }, { ...raw }), '配置与运行值不一致，请刷新，或检查动态配置')
        return change(current)
      })
      created = undefined
      revision = randomUUID()
      if (previous && !entries.some(s => s.name !== body.original && s.panelCredential === previous)) {
        try { await credentials.deleteRecord(keyFor(previous)) } catch { ctx.logger?.warn?.('lazy-mcp: 旧凭据未能清理') }
      }
      return [200, { ok: true }]
    } catch (error) {
      if (stagedIdle && !await idle.rollback()) return [500, { error: '超时设置未保存完整，请重新检查空闲断开时间' }]
      if (created) await credentials.deleteRecord(keyFor(created)).catch(() => {})
      return error instanceof InputError ? [400, { error: error.message }] : [500, { error: '保存失败，请检查 DSH 配置写入权限、凭据服务及配置覆盖层' }]
    } finally { writing = false }
  }
}
