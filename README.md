# Model manager

A provider and model management page at **Settings → Model manager**. It keeps
the provider list, connection fields, model list, capabilities, and reasoning
levels in one place instead of spreading them across the Models cards and
`cordis.patch.yml`.

## What it does

- Lists configured provider routes with live registration state, key status,
  model count, and account/provider kind.
- Edits display name, endpoint, protocol, and the API key for pi-ai routes.
  DeepSeek's official route exposes its endpoint, default reasoning effort, and
  model list; the account route is read-only.
- Every edit applies automatically after a short debounce; there is no Apply or
  Save button. The footer reports saving, saved, or a retryable failure.
- **Sync models** opens a right-to-left drawer and asks the Host to interrogate
  the endpoint. It uses the endpoint, protocol, and API key currently shown in
  the editor; the key itself never reaches the browser after it is stored. A
  built-in provider whose endpoint cannot be reached falls back to the installed
  catalog and says so. Each discovered model has a `+` control that adds it
  immediately; configured models the endpoint does not list stay. The drawer
  also has a two-step **Remove all models** action.
- The model row keeps its capability badges and puts **settings** and **remove**
  at the far right. The gear opens a right-to-left drawer with the model fields.
  **Add manually** opens the same drawer with a blank model; the separate
  "Add model" button is gone, and there is no "restore default" action.
- Shows each model's context window, output cap, input types, description, and
  the adapter's actual reasoning metadata. For models the page can edit,
  reasoning levels can be declared explicitly, inherited from the catalog, or
  disabled. A model's protocol-dependent levels follow the protocol currently
  selected in the editor, not the last saved one.
- The Settings panel follows the window width while the plugin is active, and
  the other Settings sections are allowed to fill it too. The provider list and
  the right-hand detail column scroll independently; the page header stays put.
- Both drawers are measured against the Settings content area, so they stay
  inside the settings surface instead of covering the whole window.
- Inside the model reasoning editor, **Probe levels** asks the provider endpoint
  itself, one real request per candidate (`off`, `minimal`, `low`, `medium`,
  `high`, `xhigh`, `max`, `none`), and reports the accepted ones with their
  reasoning-token count. It bypasses the local `reasoningEfforts` map (a 404
  retries the next wire protocol), costs a few hundred tokens per level, and
  accepted levels can be applied in one click.
- **Key manager**: a drawer next to the API key field keeps several keys per
  provider in the browser, reveals/copies/edits/deletes them, tests one against
  the endpoint, and writes the enabled key into the credential store. Opening it
  imports the currently stored credential so the saved key appears there too.
- **Proxy** at the bottom of the connection card routes this provider's model
  requests through an HTTP or SOCKS5 proxy: a switch, protocol/host/port fields,
  and a connectivity test whose dot turns green on success. Rules live in
  `$DSH_HOME/storages/model-manager/proxy.json`; the first run inherits them from
  the retired **Model proxy** plugin. The Host installs an undici dispatcher and
  scopes each `llm/stream` to its provider, so provider discovery follows the
  same route through a host match.
- **Default effort** (`reasoning`) is edited on the provider card for pi-ai
  routes; the model selector then starts on that level.
- Model rows show **models.dev** capability badges — input modalities
  (text/image/audio/video/pdf), tool calls, and reasoning — fetched once and
  cached for a day under `$DSH_HOME/storages/model-manager/models-dev.json`.
  Unknown ids fall back to the adapter's own input types.
- The sync drawer groups discovered models by name prefix (`qwen`, `qwen3.8`,
  `qwen4`, …) with one-row tags and a chevron that expands the rest.
- A pi-ai catalog route that duplicates a native adapter (for example
  `deepseek` next to `deepseek-official`) is hidden while it is unconfigured.
- Adds an installed provider, adds a custom API route, or removes a user-layer
  pi-ai route. Provider IDs and model IDs are not rewritten behind your back.
  Provider marks are real logos where available and a neutral glyph otherwise;
  duplicate name/id lines are suppressed.

## Persistence and limits

- All changes are written through the Host `settings` and `credentials`
  services. The plugin never parses or rewrites `cordis.patch.yml` itself; the
  profile's settings document still stores the resulting user-layer values.
- API keys are write-only from the page. The browser receives only the redacted
  credential descriptor; clearing a key removes that reference and may affect
  other features using the same reference.
- Sync verifies the endpoint's model listing, not inference. A provider can
  list a model that rejects requests; the model editor is the place to correct
  its protocol, endpoint, or capabilities.
- DSH requires at least one model on an active route. **Remove all models**
  clears the drawer so a new set can be added, but closing with an empty list
  restores the previous list and explains the constraint; removing the last
  model from a row is refused for the same reason.
- Reasoning levels are model capabilities, not a provider-wide setting. A model
  with no metadata or declaration has no effort menu; after saving a model, the
  adapter's metadata may make new levels visible.
- The page cannot edit the account route's models, and it does not offer
  Bedrock/Vertex/Azure/Codex-specific authentication, which no single key and
  endpoint can describe. Use the shipped Models page or composition
  configuration for those provider-native credential flows.
- Deleting a provider removes its user-layer profile. An installed catalog
  provider remains available to add again; deleting a custom route also removes
  its model list.

Provider marks are embedded from Simple Icons (CC0) and LobeHub icons (MIT),
plus the official Google G; all trademarks belong to their owners and are used
only to identify the provider.

## Files

- `index.js` — the authenticated `/api/model-manager` route: state, discovery,
  save, add, and delete operations.
- `client.js` — the Settings page.

## Install and use

This repository root **is** the plugin package: `package.json` declares both
`dsh.bundle.patch` (`cordis.patch.yml`) and the browser half (`client.js`), so it
can be installed straight from here.

**Requirements**: a DSH installation with the plugin manager (the desktop app
provides both the manager and pnpm) and a version that satisfies this package's
`engines.dsh` / `@deepseek-ai/dsh-*` ranges.

1. **From a directory** — clone or copy this repository, then open **Settings →
   Plugins → Add plugin** and enter the absolute package directory (for example
   `D:\DSHplugin\ModelManager`), or pick it with the directory control. The
   profile records a `link:` dependency, so keep the directory where it is.
2. **From a Git URL** — the install field also accepts a repository URL such as
   `https://github.com/EpocheRan/ModelManager`. Public repositories install
   directly; a **private** repository needs Git credentials on that machine (the
   manager probes the host with `git ls-remote` before installing).
3. **As a package** — `npm pack` produces a tarball; publish it to a registry and
   install `name@version`, or install from the local tarball path.

After installing, confirm the bundle is enabled on the **Plugins** page and open
**Settings → Model manager**. On first use:

1. Add or open a provider card, set the endpoint, protocol, and API key (or keep
   the account route, which is read-only), and let the debounced save finish.
2. Use **Sync models** to import what the endpoint serves; search or filter by
   the name tags, then confirm.
3. Set a **Default effort** on the provider card if the route should start on a
   specific reasoning level.
4. Open **Key manager** to keep several keys, switch the active one, and test
   connectivity.
5. Open a model's gear and use **Probe levels** to learn which reasoning levels
   the endpoint actually accepts and with how much thinking.

**Notes**

- API keys live in the DSH credential store; the key-manager list itself is
  browser-local (localStorage), and the enabled key is what the model layer
  reads. Nothing secret is committed to this repository.
- Model rows read capabilities from <https://models.dev>; without network access
  the badges fall back to the adapter's input types.
- Uninstalling the bundle removes its rows and leaves provider configuration in
  the profile's settings document untouched.

## 安装与使用

仓库根目录就是插件包（`package.json` 同时声明 `dsh.bundle.patch` 和客户端
`client.js`），可以直接安装。

**前置条件**：DSH 桌面版（自带插件管理器与 pnpm），且版本满足本包的
`engines.dsh` / `@deepseek-ai/dsh-*` 范围。

1. **本地目录安装（推荐）**：克隆或复制本仓库 → **设置 → 插件 → 添加插件** →
   填绝对目录（如 `D:\DSHplugin\ModelManager`）或选择目录。profile 会记录为
   `link:` 依赖，目录不要随意移动。
2. **Git 地址安装**：安装框支持仓库地址，如
   `https://github.com/EpocheRan/ModelManager`。公开仓库可直接装；**私有仓库**
   需要目标机器已配置 Git 凭据（安装前会先用 `git ls-remote` 探测可达性）。
3. **打包安装**：`npm pack` 生成 tarball，可发布到 registry 后按 `name@version`
   安装，也可直接用本地 tarball 路径。

安装后在**插件**页确认 bundle 已启用，打开**设置 → 模型管理**。首次使用：

1. 添加/打开供应商卡片，填写地址、协议、API 密钥（账号路由只读），等防抖保存完成。
2. **同步模型**：按名称标签筛选后导入端点实际提供的模型。
3. 需要时在供应商卡片设置**默认档位**。
4. 打开**密钥管理**：保存多把密钥、切换启用、检测连通性。
5. 打开模型的齿轮，用**探测档位**确认端点真正接受哪些推理档位及对应思考量。

**注意**

- 密钥存在 DSH 凭据库；密钥管理列表保存在浏览器本地（localStorage），启用中的
  那把会被模型层读取。仓库内不含任何密钥。
- 模型能力来自 <https://models.dev>，离线时回退到适配器自带的输入类型。
- 卸载 bundle 只移除插件行，不会改动 profile 设置文档里的供应商配置。
