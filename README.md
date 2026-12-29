# dsh-lazy-mcp

DeepSeek Harness（DSH）的按需连接 MCP 网关。默认使用 `lazy` 模式：启动 DSH 时不启动服务器，第一次需要它时才连接，空闲 10 分钟后自动断开。断开后仍可在面板中搜索已缓存的工具、查看说明和输入参数。

支持本地 **stdio** 进程和 **Streamable HTTP** 服务。对于 HTTP 服务，断开的是客户端连接，不会关闭远端服务。

## 从源码安装

准备 Node.js 20 或更高版本、pnpm 和已安装的 DSH。插件使用原生 JavaScript，无需构建。

```sh
git clone https://github.com/ender-candle/dsh-lazy-mcp.git
cd dsh-lazy-mcp
pnpm install --frozen-lockfile
pnpm run check
```

在 DSH 中将仓库根目录作为本地插件包安装到当前配置并启用。也可以把下面这句话发给 DSH 助手，把路径换成实际的绝对路径：

> 请将 `D:\Projects\dsh-lazy-mcp` 作为本地插件包链接到当前 DSH 配置并启用。

按安装提示重启 DSH，在侧边栏打开 **MCP**。初次安装时服务器列表为空，这是正常的。使用本地链接安装时，请保留仓库及已安装的依赖。

## 添加第一台服务器

点击 **添加服务器**，填写名称（1–32 位英文字母、数字、短横线或下划线），选择传输方式。下面是两种示例，使用前请替换为自己的程序或地址。

| 字段 | 本地进程 | HTTP 服务 |
| --- | --- | --- |
| 名称 | `local-tools` | `remote-tools` |
| 传输方式 | `stdio` | `streamable-http` |
| 启动命令 | `node` | — |
| 启动参数 | `D:\MCP\server.js` | — |
| 服务地址 | — | `http://127.0.0.1:8000/mcp` |
| 可选设置 | 工作目录、环境变量 | 请求头 |

启动参数每行一个，含空格的路径也放在同一行。可以选择预设图标，或输入 Emoji、简短文字；清空后恢复默认的终端或网络图标。

确认信任该命令或服务后，点击 **保存并应用**。点击 **连接** 完成首次工具发现，再点击卡片上的工具数量，搜索工具名或描述，展开单个工具查看输入参数（JSON Schema）。随后点击 **断开**，可以验证缓存是否可用。

> **安全提示**：本地启动命令会在运行 DSH 的机器上执行。面板将环境变量和请求头的值交给 DSH 凭据服务保存。不要把密钥写进命令、启动参数、URL 或提交到仓库的配置中。配置管理需要本机已登录的 DSH 所有者会话。

## 在面板中管理连接

- **查找服务器**：按名称、描述或传输方式搜索，也可筛选休眠、连接中、已连接、正在使用、连接失败。
- **查看工具**：展开列表不会启动休眠服务，也不会延长空闲时间。没有缓存时需先连接一次。缓存不代表服务当前在线。
- **查看计时**：卡片显示连接时长和自动断开倒计时。计时每秒更新，服务器状态每 5 秒刷新，也可手动刷新。倒计时结束后，以网关返回的状态为准。
- **编辑与删除**：保存服务器配置会重载网关，可能中断进行中的调用。删除只从网关移除服务器，不会卸载本地程序或改写外部导入文件。

### 生命周期

| 模式 | 何时连接 | 何时自动断开 |
| --- | --- | --- |
| `lazy`（默认） | 首次需要时 | 空闲达到设定时间 |
| `lazy-keep-alive` | 首次需要时 | 首次连接成功后常驻 |
| `eager` | 网关启动时 | 默认常驻，显式设置单台空闲时间后按该值断开 |
| `keep-alive` | 网关启动时 | 当前实现与 `eager` 相同 |

### 全局超时

在 **全局超时设置** 中统一修改，点击 **保存并应用**。面板单位为秒，配置文件单位为毫秒。

| 设置 | 默认值 | 配置字段 |
| --- | ---: | --- |
| 空闲断开 | 600 秒 | `idleDisconnectMs` |
| 连接超时 | 30 秒 | `connectTimeoutMs` |
| 工具调用超时 | 60 秒 | `callTimeoutMs` |

只调整全局空闲时间无需重载网关。单台服务器设置的空闲时间优先于全局值；**恢复默认** 将全局空闲时间恢复为配置文件中的值，保存后生效。

## 供 Agent 使用的工具

| 工具 | 用途 |
| --- | --- |
| `mcp_servers` | 列出服务器、连接状态和工具数量 |
| `mcp_tools` | 查看工具说明和输入参数；优先使用缓存，`refresh: true` 强制重新发现 |
| `mcp_call` | 按服务器名、工具名和参数调用工具 |
| `mcp_resources` | 列出服务器提供的资源和资源模板 |
| `mcp_read_resource` | 按 URI 读取资源 |

例如，可以让助手「列出所有 MCP 服务器，不要连接」，或「查看 `local-tools` 的可用工具和参数，先不要执行工具」。与面板展开不同，`mcp_tools` 在没有缓存时可能建立连接。

## 高级配置

以下是插件条目 `lazy-mcp` 的 `config` 内容示例，不是完整的 DSH 配置文件。手动覆盖整个 `config` 时，请同时保留需要的原有字段。

```yaml
idleDisconnectMs: 600000
connectTimeoutMs: 30000
callTimeoutMs: 60000
servers:
  - name: local-tools
    icon: '🛠️'
    transport: stdio
    command: node
    args: ['D:\MCP\server.js']
    lifecycle: lazy
    idleDisconnectMs: 120000
  - name: remote-tools
    transport: streamable-http
    url: http://127.0.0.1:8000/mcp
    lifecycle: lazy-keep-alive
```

已有标准 `mcpServers` JSON 配置时，可以通过 `configPaths` 引入。配置按 `configPaths` → `mcpServers` → `servers` → `overrides` 的顺序处理，后面的同名定义优先，最后应用字段覆盖。例如：

```yaml
configPaths:
  - '~/.config/mcp/mcp.json'
servers:
  - name: unused-server
    disabled: true
overrides:
  local-tools:
    lifecycle: lazy
```

## 常见问题

**为什么一直显示「工具数未知」？** 尚未获取工具列表。点击连接，检查启动命令、参数、工作目录或 HTTP 服务地址；首次成功连接后即可查看工具。

**为什么改了代码但界面没变化？** 确认 DSH 链接的是当前仓库，运行 `pnpm run check` 检查语法，再完整退出并重新启动 DSH。该命令只检查语法，不会启动 MCP 服务。

## 许可证

[MIT](LICENSE)
