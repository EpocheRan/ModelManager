/**
 * Model manager — one Settings surface for provider routes and their models.
 *
 * The Host half owns every read and write the page needs:
 *   - state      provider directory + effective settings + credential status
 *                + model metadata resolved through the live `llm` service;
 *   - discover   asks an endpoint what it actually serves, or asks the installed
 *                catalog for a built-in provider when the endpoint cannot be
 *                reached;
 *   - save       writes provider fields and model rows through the settings
 *                service, preserving fields this page does not edit;
 *   - add/delete create and remove pi-ai routes.
 *
 * The page never reads or writes `cordis.patch.yml` directly, and credentials
 * never leave the Host: the browser only ever receives the redacted descriptor.
 *
 * @module @local/model-manager
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

/** Stable Cordis plugin name. */
export const name = 'model-manager'

/** Required service: provider/model metadata and live discovery. */
export const inject = ['llm']

/** Settings route, inside Connection's authenticated `/api` fence. */
export const ROUTE_PATH = '/api/model-manager'

const PI_AI = 'llm-pi-ai'
const DEEPSEEK = 'llm-deepseek'
const DEEPSEEK_PROVIDER = 'deepseek-official'
const ACCOUNT_PROVIDER = 'deepseek-account'
const GEMINI = 'google-generative-ai'

const PROTOCOLS = ['openai-completions', 'openai-responses', 'anthropic-messages', 'google-generative-ai']
const ALL_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const GEMINI_LEVELS = ['minimal', 'low', 'medium', 'high']
const DEEPSEEK_LEVELS = ['off', 'low', 'high', 'max']
const PROBE_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'none']
const MODALITIES = ['text', 'image']
const ROUTE_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/** Public model capability database; fetched once and cached for a day. */
const MODELS_DEV_URL = 'https://models.dev/api.json'
const MODELS_DEV_TTL_MS = 24 * 60 * 60 * 1000
const STORAGE_DIR = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'storages', 'model-manager')
const MODELS_DEV_CACHE = join(STORAGE_DIR, 'models-dev.json')
const PROXY_FILE = join(STORAGE_DIR, 'proxy.json')
const PROXY_PROBE_TIMEOUT_MS = 12000
/** Route family -> models.dev provider ids to prefer when several list the same id. */
const CAPABILITY_PROVIDER_ALIASES = {
  aliyun: ['alibaba', 'alibaba-cn', 'qwen', 'aliyun'],
  'moonshotai-cn': ['moonshotai', 'moonshotai-cn', 'kimi'],
  'deepseek-official': ['deepseek'],
  'deepseek-account': ['deepseek'],
  deepseek: ['deepseek'],
  google: ['google', 'google-vertex'],
  'google-vertex': ['google-vertex', 'google'],
}

/** A few catalog providers whose endpoint is not reported by a configured profile. */
const KNOWN_BASE_URLS = {
  google: 'https://generativelanguage.googleapis.com/v1beta',
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
  'moonshotai-cn': 'https://api.moonshot.cn/v1',
  moonshotai: 'https://api.moonshot.ai/v1',
  zai: 'https://api.z.ai/api/coding/paas/v4',
  'zai-coding-cn': 'https://open.bigmodel.cn/api/coding/paas/v4',
  openrouter: 'https://openrouter.ai/api/v1',
  deepseek: 'https://api.deepseek.com',
}

/**
 * Install the authenticated Settings route.
 * @param ctx - plugin context; `llm` is injected.
 */
export function apply(ctx) {
  ctx.inject(['connection'], (child) => {
    child.effect(() => child.connection.fetch.register({
      path: ROUTE_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: request => handleRequest(ctx, request),
    }))
  })
  void installProxyRouting(ctx).catch(error => ctx.logger.warn('model-manager: per-provider proxy disabled: ' + errorText(error)))
  ctx.logger.info('model-manager: Settings route ready')
}

// ---------------------------------------------------------------------------
// Request handling
// ---------------------------------------------------------------------------

/**
 * Answer one page request.
 * @param ctx - plugin context.
 * @param request - buffered POST request.
 * @returns the JSON response.
 */
async function handleRequest(ctx, request) {
  if (request.method !== 'POST') return jsonResponse({ ok: false, error: 'use POST' }, 405)
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, code: 'bad_request', error: 'body must be JSON' }, 400)
  }
  if (!isRecord(body)) return jsonResponse({ ok: false, code: 'bad_request', error: 'body must be an object' }, 400)
  try {
    switch (body.action) {
      case 'state':
        return jsonResponse({ ok: true, ...await describeState(ctx) })
      case 'discover':
        return jsonResponse({ ok: true, ...await discover(ctx, body) })
      case 'save':
        return jsonResponse({ ok: true, ...await saveProvider(ctx, body) })
      case 'add':
        return jsonResponse({ ok: true, ...await addProvider(ctx, body) })
      case 'delete':
        return jsonResponse({ ok: true, ...await deleteProvider(ctx, body) })
      case 'probe-reasoning':
        return jsonResponse({ ok: true, ...await probeReasoning(ctx, body) })
      case 'key-enable':
        return jsonResponse({ ok: true, ...await enableKey(ctx, body) })
      case 'key-disable':
        return jsonResponse({ ok: true, ...await disableKey(ctx, body) })
      case 'key-reveal':
        return jsonResponse({ ok: true, ...await revealKey(ctx, body) })
      case 'key-test':
        return jsonResponse({ ok: true, result: await testKey(ctx, body) })
      case 'capabilities':
        return jsonResponse({ ok: true, ...await modelCapabilities(body) })
      case 'proxy-state':
        return jsonResponse({ ok: true, ...await proxyState() })
      case 'proxy-save':
        return jsonResponse({ ok: true, ...await proxySave(ctx, body) })
      case 'proxy-test':
        return jsonResponse({ ok: true, result: await proxyTest(body) })
      default:
        return jsonResponse({ ok: false, code: 'bad_request', error: 'unknown action' }, 400)
    }
  } catch (error) {
    const failure = failureOf(error)
    ctx.logger.warn(`model-manager: ${failure.code}: ${failure.message}`)
    return jsonResponse({ ok: false, ...failure }, failure.status)
  }
}

/** JSON response helper. */
function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/** A page-facing failure with a stable code and HTTP status. */
class PageFailure extends Error {
  /**
   * @param {string} code - stable machine code.
   * @param {string} message - user-facing message.
   * @param {number} status - HTTP status.
   */
  constructor(code, message, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

/**
 * Normalize any thrown value into a page failure.
 * @param {unknown} error - thrown value.
 * @returns {{code: string, message: string, status: number}} serializable failure.
 */
function failureOf(error) {
  if (error instanceof PageFailure) return { code: error.code, message: error.message, status: error.status }
  const message = error instanceof Error ? error.message : String(error)
  const code = isRecord(error) && typeof error.code === 'string' ? error.code : 'internal'
  if (code === 'SETTINGS_CONFLICT' || code === 'settings/conflict') {
    return { code: 'conflict', message, status: 409 }
  }
  return { code, message, status: 500 }
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/**
 * Read the provider directory, effective settings, credentials, and model
 * metadata for the Settings page.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {Promise<object>} page state.
 */
async function describeState(ctx) {
  const descriptors = readSettings(ctx)
  const byNs = new Map(descriptors.list.map(descriptor => [descriptor.ns, descriptor]))
  const entries = providerEntries(ctx, byNs)
  const included = []
  const available = []
  for (const entry of entries) {
    const descriptor = entry.settingsNs === '' ? undefined : byNs.get(entry.settingsNs)
    const profile = profileOf(descriptor, entry)
    const userProfile = userProfileOf(descriptor, entry)
    const kind = kindOf(entry)
    if (entry.active || profile !== undefined || userProfile !== undefined) included.push({ entry, descriptor, profile, userProfile, kind })
    else if (kind === 'piai' && entry.settingsNs === PI_AI && !entry.declared) {
      available.push({
        id: entry.provider,
        name: entry.displayName,
        defaultBaseURL: entry.defaultBaseURL,
        nativeAuth: entry.nativeAuth,
        baseURLEnv: entry.baseURLEnv,
      })
    }
  }

  // A native adapter wins over the generic pi-ai catalog route for the same
  // service: an unconfigured pi-ai route ("deepseek") stays hidden while a more
  // specific native route ("deepseek-official") is registered, so the list does
  // not offer the same provider twice.
  const nativeIds = included.filter(item => item.kind !== 'piai').map(item => item.entry.provider)
  const shadowedByNative = provider => nativeIds.some(id => id === provider || id.startsWith(provider + '-'))
  const visible = included.filter(item =>
    item.kind !== 'piai' || item.userProfile !== undefined || !shadowedByNative(item.entry.provider))
  const providers = await Promise.all(visible.map(({ entry, descriptor, profile, userProfile, kind }) =>
    providerState(ctx, entry, descriptor, profile, userProfile, kind)))

  return {
    writable: descriptors.writable,
    settingsError: descriptors.error,
    providers,
    available: available.filter(item => !shadowedByNative(item.id)),
    protocols: PROTOCOLS,
    reasoningLevels: ALL_LEVELS,
    geminiLevels: GEMINI_LEVELS,
    deepseekLevels: DEEPSEEK_LEVELS,
    routePattern: ROUTE_PATTERN.source,
    llmPiAiRevision: byNs.get(PI_AI)?.revision,
  }
}

/**
 * Read settings descriptors without letting a missing provider break the page.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {{list: readonly object[], writable: boolean, error?: string}} descriptors.
 */
function readSettings(ctx) {
  const settings = ctx.get('settings')
  if (settings === undefined) return { list: [], writable: false, error: 'the settings service is unavailable' }
  try {
    return { list: settings.describe(), writable: settings.writable === true }
  } catch (error) {
    return { list: [], writable: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * The provider directory with live-registration state attached.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {Map<string, object>} byNs - settings descriptors by namespace.
 * @returns {object[]} provider entries.
 */
function providerEntries(ctx, byNs) {
  const registered = new Map()
  try {
    for (const provider of ctx.llm.listProviders()) registered.set(provider.id, provider.name)
  } catch {
    // A directory read must not break the page.
  }
  const rows = new Map()
  try {
    for (const entry of ctx.llm.listConfigurableProviders()) {
      rows.set(entry.provider, {
        provider: entry.provider,
        displayName: entry.displayName,
        settingsNs: entry.settingsNs,
        settingsPath: [...entry.settingsPath],
        declared: entry.declared === true,
        defaultBaseURL: entry.defaultBaseURL,
        baseURLEnv: entry.baseURLEnv,
        nativeAuth: entry.nativeAuth,
        error: entry.error,
        active: registered.has(entry.provider),
        registeredName: registered.get(entry.provider),
      })
    }
  } catch {
    // Same: configured routes remain visible through listProviders().
  }
  for (const [id, displayName] of registered) {
    if (rows.has(id)) continue
    rows.set(id, {
      provider: id,
      displayName,
      settingsNs: '',
      settingsPath: [],
      declared: false,
      active: true,
      registeredName: displayName,
    })
  }
  // A route saved just now may not be in the adapter's directory yet (the
  // settings write and the adapter reload are separate events). Derive it from
  // its stored profile so the page can render and continue editing it.
  const piAi = byNs.get(PI_AI)
  for (const profileSource of [piAi?.value, piAi?.user]) {
    if (!isRecord(profileSource) || !isRecord(profileSource.providers)) continue
    for (const [id, profile] of Object.entries(profileSource.providers)) {
      if (rows.has(id) || !isRecord(profile)) continue
      rows.set(id, {
        provider: id,
        displayName: stringOf(profile.displayName) ?? id,
        settingsNs: PI_AI,
        settingsPath: ['providers', id],
        declared: stringOf(profile.api) !== undefined,
        defaultBaseURL: stringOf(profile.baseURL),
        active: registered.has(id),
        registeredName: registered.get(id),
      })
    }
  }
  return [...rows.values()].sort((left, right) => {
    const rank = value => value.provider === ACCOUNT_PROVIDER ? 0 : value.provider === DEEPSEEK_PROVIDER ? 1 : 2
    return rank(left) - rank(right)
      || String(left.displayName ?? left.provider).localeCompare(String(right.displayName ?? right.provider))
  })
}

/** Read one provider profile from an effective namespace value. */
function profileOf(descriptor, entry) {
  if (descriptor === undefined || entry.settingsPath.length === 0) return descriptor?.value
  return getPath(descriptor.value, entry.settingsPath)
}

/** Read one provider profile from the user layer. */
function userProfileOf(descriptor, entry) {
  if (descriptor === undefined || entry.settingsPath.length === 0) return descriptor?.user
  return getPath(descriptor.user, entry.settingsPath)
}

/** Classify a provider row by the adapter family that owns it. */
function kindOf(entry) {
  if (entry.provider === ACCOUNT_PROVIDER) return 'account'
  if (entry.provider === DEEPSEEK_PROVIDER || entry.settingsNs === DEEPSEEK) return 'deepseek'
  if (entry.settingsNs === PI_AI) return 'piai'
  return 'unknown'
}

/**
 * Build one provider's page row.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} entry - directory entry.
 * @param {object|undefined} descriptor - owning settings namespace.
 * @param {object|undefined} profile - effective profile.
 * @param {object|undefined} userProfile - user-layer profile.
 * @param {'piai'|'deepseek'|'account'|'unknown'} kind - adapter family.
 * @returns {Promise<object>} provider row.
 */
async function providerState(ctx, entry, descriptor, profile, userProfile, kind) {
  const credentialRef = credentialRefFor(entry.provider, profile, kind)
  const credential = await credentialInfo(ctx, credentialRef)
  const modelsMode = isRecord(profile) && Array.isArray(profile.models) ? 'explicit' : 'inherit'
  let models = []
  if (entry.active) models = await inspectModels(ctx, entry.provider, profile?.models)
  else if (Array.isArray(profile?.models)) models = configuredModelStates(kind, profile.models)
  return {
    id: entry.provider,
    name: entry.displayName,
    displayName: entry.displayName,
    settingsNs: entry.settingsNs,
    settingsPath: [...entry.settingsPath],
    revision: descriptor?.revision,
    declared: entry.declared === true,
    active: entry.active,
    kind,
    hasUserProfile: userProfile !== undefined,
    removable: kind === 'piai' && userProfile !== undefined && entry.settingsPath.length > 0,
    defaultBaseURL: entry.defaultBaseURL ?? (kind === 'deepseek' ? 'https://api.deepseek.com/anthropic' : undefined),
    baseURLEnv: entry.baseURLEnv,
    nativeAuth: entry.nativeAuth,
    error: entry.error,
    api: stringOf(profile?.api) ?? inferApi(entry.provider, stringOf(profile?.baseURL) ?? entry.defaultBaseURL),
    profile: {
      displayName: stringOf(profile?.displayName),
      baseURL: stringOf(profile?.baseURL),
      api: stringOf(profile?.api),
      apiKeyEnv: credentialRef,
      reasoningEffort: stringOf(profile?.reasoningEffort),
      reasoning: stringOf(profile?.reasoning),
      thinking: stringOf(profile?.thinking),
    },
    credentialRef,
    credential,
    modelsMode,
    canResetModels: kind === 'piai' && modelsMode === 'explicit' && userProfile !== undefined && !entry.declared,
    models,
  }
}

/**
 * Return configured models without resolving adapter metadata.
 * @param {'piai'|'deepseek'|'account'|'unknown'} kind - adapter family.
 * @param {object[]} models - configured model objects.
 * @returns {object[]} page model rows.
 */
function configuredModelStates(kind, models) {
  return models.map(model => modelState(kind, model, undefined, undefined))
}

/**
 * Resolve model metadata through the llm service and merge it with the stored
 * model declarations. Errors are per model: one unknown id does not hide the
 * rest of the catalog.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {string} provider - provider route.
 * @param {object[]|undefined} configured - configured model objects.
 * @returns {Promise<object[]>} page model rows.
 */
async function inspectModels(ctx, provider, configured) {
  let listed = []
  try {
    listed = await withTimeout(ctx.llm.listModels(provider), 8000)
  } catch {
    listed = []
  }
  const rows = new Map()
  for (const model of Array.isArray(configured) ? configured : []) {
    if (isRecord(model) && typeof model.id === 'string' && model.id !== '') rows.set(model.id, model)
  }
  for (const model of listed) {
    if (isRecord(model) && typeof model.id === 'string' && model.id !== '' && !rows.has(model.id)) rows.set(model.id, undefined)
  }
  const ids = [...rows.keys()]
  const infos = await Promise.all(ids.map(async (id) => {
    try {
      return [id, await withTimeout(ctx.llm.resolveModelInfo(provider, id), 5000)]
    } catch {
      return [id, undefined]
    }
  }))
  const infoById = new Map(infos)
  const configuredById = new Map((Array.isArray(configured) ? configured : []).filter(isRecord).map(model => [model.id, model]))
  const listedById = new Map(listed.map(model => [model.id, model]))
  return ids.map(id => modelState(
    provider === DEEPSEEK_PROVIDER ? 'deepseek' : 'piai',
    configuredById.get(id),
    infoById.get(id),
    listedById.get(id),
    id,
  ))
}

/**
 * Merge one configured row, adapter metadata, and the advertised row.
 * @param {'piai'|'deepseek'|'account'|'unknown'} kind - adapter family.
 * @param {object|undefined} configured - stored model row.
 * @param {object|undefined} resolved - resolved adapter info.
 * @param {object|undefined} listed - advertised model info.
 * @param {string} [id] - model id when neither row exists.
 * @returns {object} page model row.
 */
function modelState(kind, configured, resolved, listed, id = configured?.id ?? resolved?.id ?? listed?.id) {
  const declared = isRecord(configured)
  const mode = !declared ? 'inherit'
    : configured.reasoningEfforts === false ? 'off'
      : isRecord(configured.reasoningEfforts) ? 'custom'
        : 'inherit'
  const input = arrayOf(
    configured?.input
    ?? configured?.inputModalities
    ?? resolved?.inputModalities
    ?? listed?.inputModalities,
  )
  return {
    id,
    name: stringOf(configured?.name) ?? stringOf(resolved?.name) ?? stringOf(listed?.name) ?? id,
    description: stringOf(configured?.description) ?? stringOf(resolved?.description) ?? stringOf(listed?.description),
    contextWindow: positiveInt(configured?.contextWindow) ?? positiveInt(resolved?.context?.contextWindow),
    maxTokens: positiveInt(configured?.maxTokens) ?? positiveInt(resolved?.defaultMaxTokens),
    input: input.length === 0 ? undefined : input,
    reasoning: reasoningOf(resolved?.reasoning) ?? reasoningFromEfforts(configured?.reasoningEfforts),
    reasoningMode: mode,
    reasoningEfforts: mode === 'custom' ? { ...configured.reasoningEfforts } : undefined,
    source: declared ? 'configured' : 'catalog',
    configured: declared,
    badge: resolved?.badge,
  }
}

/**
 * Turn a compact reasoning map into selector metadata.
 * @param {false|object|undefined} efforts - stored reasoning efforts.
 * @returns {object|undefined} selector metadata.
 */
function reasoningFromEfforts(efforts) {
  if (!isRecord(efforts)) return undefined
  const entries = Object.entries(efforts)
  if (entries.length === 0) return undefined
  return { efforts: entries.map(([id]) => ({ id, name: id })) }
}

/** Normalize adapter reasoning metadata to a detached, JSON-safe shape. */
function reasoningOf(value) {
  if (!isRecord(value) || !Array.isArray(value.efforts)) return undefined
  const efforts = value.efforts.flatMap(effort => {
    if (!isRecord(effort) || typeof effort.id !== 'string' || effort.id === '') return []
    return [{
      id: effort.id,
      name: stringOf(effort.name) ?? effort.id,
      ...stringOf(effort.description) === undefined ? {} : { description: stringOf(effort.description) },
    }]
  })
  if (efforts.length === 0) return undefined
  return {
    efforts,
    ...stringOf(value.defaultEffort) === undefined ? {} : { defaultEffort: stringOf(value.defaultEffort) },
  }
}

/**
 * Describe one credential through the credentials service, without its value.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {string|undefined} ref - credential reference.
 * @returns {Promise<object|undefined>} redacted credential descriptor.
 */
async function credentialInfo(ctx, ref) {
  if (ref === undefined) return undefined
  const credentials = ctx.get('credentials')
  if (credentials === undefined) return undefined
  try {
    return await credentials.describe(ref)
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

/**
 * Ask an endpoint (or the installed catalog) what models it serves.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request.
 * @returns {Promise<object>} models and their source.
 */
async function discover(ctx, body) {
  const provider = stringOf(body.provider)
  const entry = provider === undefined ? undefined : findEntry(ctx, provider)
  const namespace = body.settingsNs === DEEPSEEK || entry?.settingsNs === DEEPSEEK || provider === DEEPSEEK_PROVIDER
    ? DEEPSEEK
    : PI_AI
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === namespace)
  const profile = entry === undefined ? undefined : profileOf(descriptor, entry)

  if (namespace === DEEPSEEK || provider === DEEPSEEK_PROVIDER) {
    if (provider !== DEEPSEEK_PROVIDER) throw new PageFailure('unsupported_provider', 'DeepSeek discovery is available for deepseek-official only')
    const credential = await credentialInfo(ctx, credentialRefFor(DEEPSEEK_PROVIDER, profile, 'deepseek'))
    const models = await inspectModels(ctx, DEEPSEEK_PROVIDER, profile?.models)
    return {
      models,
      source: 'provider',
      live: credential?.configured === true,
      ...credential?.configured === false
        ? { warning: 'DeepSeek has no configured API key; the list is the stored catalog, not the authenticated endpoint listing.' }
        : {},
    }
  }

  if (body.live !== true && provider !== undefined) {
    const found = await ctx.llm.discoverModels(PI_AI, { provider }, AbortSignal.timeout(20000))
    const models = await enrichFound(ctx, provider, found)
    return { models, source: 'catalog', live: false }
  }

  const baseURL = firstString(body.baseURL, profile?.baseURL, KNOWN_BASE_URLS[provider], entry?.defaultBaseURL)
  if (baseURL === undefined) throw new PageFailure('missing_base_url', 'This provider has no endpoint to interrogate')
  const api = firstString(body.api, profile?.api, inferApi(provider, baseURL))
  const apiKey = firstString(body.apiKey) ?? await storedCredential(ctx, provider, profile, entry)
  let found
  try {
    found = await ctx.llm.discoverModels(PI_AI, {
      baseURL,
      ...api === undefined ? {} : { api },
      ...apiKey === undefined ? {} : { apiKey },
    }, AbortSignal.timeout(20000))
  } catch (error) {
    // A built-in provider still has its installed catalog: report the endpoint
    // failure beside a usable list instead of hiding every model from the page.
    if (entry !== undefined && entry.declared !== true && provider !== undefined) {
      const catalog = await ctx.llm.discoverModels(PI_AI, { provider }, AbortSignal.timeout(10000))
      const models = await enrichFound(ctx, provider, catalog)
      return {
        models,
        source: 'catalog',
        live: false,
        warning: `Endpoint discovery failed: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
    throw error
  }
  const models = await enrichFound(ctx, provider, found)
  return { models, source: 'endpoint', live: true }
}

/**
 * Merge live listing rows with adapter metadata for one registered provider.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {string|undefined} provider - route id, when one exists.
 * @param {object[]} found - discovered rows.
 * @returns {Promise<object[]>} page model rows.
 */
async function enrichFound(ctx, provider, found) {
  const registered = provider !== undefined && ctx.llm.listProviders().some(entry => entry.id === provider)
  return Promise.all(found.map(async (model) => {
    let info
    if (registered) {
      try {
        info = await withTimeout(ctx.llm.resolveModelInfo(provider, model.id), 5000)
      } catch {
        info = undefined
      }
    }
    const input = arrayOf(model.inputModalities ?? info?.inputModalities)
    return {
      id: model.id,
      name: stringOf(model.name) ?? stringOf(info?.name) ?? model.id,
      description: stringOf(info?.description),
      contextWindow: positiveInt(model.contextWindow) ?? positiveInt(info?.context?.contextWindow),
      maxTokens: positiveInt(model.maxTokens) ?? positiveInt(info?.defaultMaxTokens),
      input: input.length === 0 ? undefined : input,
      reasoning: reasoningOf(info?.reasoning),
      reasoningMode: 'inherit',
      source: 'endpoint',
      configured: false,
      badge: info?.badge,
    }
  }))
}

/**
 * Read a stored key for an existing route, or undefined when none is stored.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {string|undefined} provider - route.
 * @param {object|undefined} profile - effective profile.
 * @param {object|undefined} entry - directory entry.
 * @returns {Promise<string|undefined>} the secret, only inside the Host.
 */
async function storedCredential(ctx, provider, profile, entry) {
  if (provider === undefined) return undefined
  const ref = credentialRefFor(provider, profile, kindOf(entry ?? { provider, settingsNs: PI_AI }))
  if (ref === undefined) return undefined
  const credentials = ctx.get('credentials')
  if (credentials === undefined) return undefined
  try {
    return (await credentials.resolve(ref))?.value
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// Reasoning probe
// ---------------------------------------------------------------------------

/**
 * Validate candidate reasoning levels by asking the provider endpoint itself.
 *
 * The registered adapter pre-checks an effort against the route's declared
 * `reasoningEfforts` map, so routing the probe through it only echoes the local
 * configuration. This probe instead sends one minimal request per level
 * straight to the endpoint, so the answer is the server's own vocabulary.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request.
 * @returns {Promise<object>} declared and probed levels.
 */
async function probeReasoning(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const model = requiredString(body.model, 'model')
  if (!ctx.llm.listProviders().some(entry => entry.id === provider)) {
    throw new PageFailure('inactive_provider', 'provider "' + provider + '" has no active adapter to probe')
  }
  const requested = Array.isArray(body.levels) ? body.levels : PROBE_LEVELS
  const levels = [...new Set(requested.filter(level => typeof level === 'string' && level.length > 0))]
  if (levels.length === 0) throw new PageFailure('invalid_levels', 'at least one reasoning level is required')
  if (levels.length > PROBE_LEVELS.length + 2) throw new PageFailure('too_many_levels', 'too many reasoning levels to probe')
  let declared
  try {
    const info = await withTimeout(ctx.llm.resolveModelInfo(provider, model), 5000)
    declared = reasoningOf(info?.reasoning)?.efforts.map(effort => effort.id)
  } catch {
    declared = undefined
  }
  const entry = findEntry(ctx, provider)
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === PI_AI)
  const profile = entry === undefined || descriptor === undefined ? undefined : profileOf(descriptor, entry)
  const baseURL = firstString(profile?.baseURL, entry?.defaultBaseURL, KNOWN_BASE_URLS[provider])
  if (baseURL === undefined) throw new PageFailure('missing_base_url', 'provider "' + provider + '" has no endpoint to probe')
  const api = firstString(profile?.api, inferApi(provider, baseURL))
  const apis = [...new Set([api, 'anthropic-messages', 'openai-completions', GEMINI])].filter(value => typeof value === 'string' && value !== '')
  const apiKey = await storedCredential(ctx, provider, profile, entry)
  const target = { baseURL, apis, model, apiKey }
  const results = []
  for (const level of levels) {
    results.push({ level, ...await probeLevelOnEndpoint(target, level) })
  }
  return { provider, model, declared, results, source: 'endpoint' }
}

/**
 * Send one tiny request carrying the candidate effort straight to the endpoint.
 * @param {{baseURL: string, api: string|undefined, model: string, apiKey: string|undefined}} target - endpoint facts.
 * @param {string} level - candidate effort id.
 * @returns {Promise<{ok: boolean, reason?: string, status?: number, error?: string, latencyMs?: number}>} result.
 */
async function probeLevelOnEndpoint(target, level) {
  const candidates = Array.isArray(target.apis) && target.apis.length > 0 ? target.apis : [target.api]
  let last
  for (const api of candidates) {
    last = await probeWithProtocol({ ...target, api }, level)
    if (last.ok === true) return last
    // A 404 means this path is not the endpoint's protocol; try the next one.
    if (last.status !== 404) return last
  }
  return last
}

/** Send the probe request with one concrete protocol. */
async function probeWithProtocol(target, level) {
  const prompt = 'A farmer has 17 sheep. All but 9 run away. Then he buys 4 times as many as remain, sells a third of his herd, and buys 7 more. How many sheep does he have? Think it through, then answer with only the final number.'
  const headers = { 'content-type': 'application/json', accept: 'application/json' }
  if (target.apiKey !== undefined) {
    if (target.api === GEMINI) headers['x-goog-api-key'] = target.apiKey
    else if (target.api === 'anthropic-messages') {
      headers['x-api-key'] = target.apiKey
      headers['anthropic-version'] = '2023-06-01'
    } else headers.authorization = 'Bearer ' + target.apiKey
  }
  let url
  let body
  if (target.api === 'openai-responses') {
    url = joinBase(target.baseURL, 'responses')
    body = { model: target.model, input: prompt, max_output_tokens: 512, reasoning: { effort: level } }
  } else if (target.api === 'anthropic-messages') {
    // The Anthropic protocol posts to {base}/v1/messages; catalog base URLs such
    // as https://api.minimaxi.com/anthropic carry no version segment.
    url = joinBase(/\/v\d+$/u.test(target.baseURL) ? target.baseURL : joinBase(target.baseURL, 'v1'), 'messages')
    body = {
      model: target.model,
      max_tokens: 512,
      messages: [{ role: 'user', content: prompt }],
      thinking: { type: 'enabled', budget_tokens: 1024 },
    }
  } else if (target.api === GEMINI) {
    url = joinBase(target.baseURL, 'models/' + encodeURIComponent(target.model) + ':generateContent')
    body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 512, thinkingConfig: { thinkingLevel: level } },
    }
  } else {
    url = joinBase(target.baseURL, 'chat/completions')
    body = {
      model: target.model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 512,
      reasoning_effort: level,
    }
  }
  const started = Date.now()
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, reason: 'network', error: message }
  }
  const latencyMs = Date.now() - started
  const text = await response.text().catch(() => '')
  if (response.ok) {
    let reasoningTokens
    try {
      const parsed = JSON.parse(text)
      const usage = parsed?.usage ?? parsed?.usageMetadata ?? {}
      reasoningTokens = usage.output_tokens_details?.reasoning_tokens
        ?? usage.completion_tokens_details?.reasoning_tokens
        ?? usage.thoughtsTokenCount
    } catch {
      // A missing usage block just leaves the thinking signal unmeasured.
    }
    return { ok: true, reason: 'accepted', status: response.status, latencyMs, reasoningTokens }
  }
  let message = text.replace(/\s+/gu, ' ').slice(0, 240)
  try {
    const parsed = JSON.parse(text)
    const failure = parsed?.error
    message = (typeof failure === 'string' ? failure : stringOf(failure?.message)) ?? stringOf(parsed?.message) ?? message
  } catch {
    // A non-JSON refusal body still carries the status the page reports.
  }
  return { ok: false, reason: 'rejected', status: response.status, error: String(response.status) + ' · ' + message, latencyMs }
}

// ---------------------------------------------------------------------------
// Capability catalog (models.dev)
// ---------------------------------------------------------------------------

/** In-process copy of the parsed database and the index built from it. */
let modelsDevMemory

/**
 * Read the capability database from memory, then a fresh disk cache, then the
 * network. The file is one JSON document; the in-memory index answers rows.
 * @returns {Promise<{fetchedAt: number, index: Map<string, object[]>}>} the parsed database index.
 */
async function modelsDevDatabase() {
  if (modelsDevMemory !== undefined && Date.now() - modelsDevMemory.fetchedAt < MODELS_DEV_TTL_MS) return modelsDevMemory
  try {
    const info = await stat(MODELS_DEV_CACHE)
    if (Date.now() - info.mtimeMs < MODELS_DEV_TTL_MS) {
      const data = JSON.parse(await readFile(MODELS_DEV_CACHE, 'utf8'))
      modelsDevMemory = { fetchedAt: info.mtimeMs, index: indexModelsDev(data) }
      return modelsDevMemory
    }
  } catch {
    // No usable cache: fall through to the network.
  }
  let response
  try {
    response = await fetch(MODELS_DEV_URL, { signal: AbortSignal.timeout(25000) })
  } catch (error) {
    throw new PageFailure('capability_unavailable', 'models.dev is unreachable: ' + (error instanceof Error ? error.message : String(error)), 502)
  }
  if (!response.ok) throw new PageFailure('capability_unavailable', 'models.dev answered HTTP ' + String(response.status), 502)
  const data = await response.json()
  const fetchedAt = Date.now()
  modelsDevMemory = { fetchedAt, index: indexModelsDev(data) }
  try {
    await mkdir(dirname(MODELS_DEV_CACHE), { recursive: true })
    await writeFile(MODELS_DEV_CACHE, JSON.stringify(data), 'utf8')
  } catch {
    // A read-only home keeps the in-memory copy only.
  }
  return modelsDevMemory
}

/** Index every provider model by lower-case id. */
function indexModelsDev(data) {
  const index = new Map()
  for (const [providerId, provider] of Object.entries(data ?? {})) {
    for (const [modelId, model] of Object.entries(provider?.models ?? {})) {
      const key = modelId.toLowerCase()
      const list = index.get(key)
      if (list === undefined) index.set(key, [{ providerId, model }])
      else list.push({ providerId, model })
    }
  }
  return index
}

/** Look one model id up, preferring the provider family the route belongs to. */
function lookupCapability(index, provider, modelId) {
  const candidates = index.get(String(modelId).toLowerCase())
  if (candidates === undefined) return undefined
  for (const alias of CAPABILITY_PROVIDER_ALIASES[provider] ?? []) {
    const hit = candidates.find(candidate => candidate.providerId === alias)
    if (hit !== undefined) return hit.model
  }
  return candidates[0].model
}

/** Project the fields the page renders. */
function projectCapability(model) {
  return {
    name: stringOf(model.name),
    family: stringOf(model.family),
    attachment: model.attachment === true,
    reasoning: model.reasoning === true,
    toolCall: model.tool_call === true,
    structuredOutput: model.structured_output === true,
    input: Array.isArray(model.modalities?.input) ? model.modalities.input.filter(item => typeof item === 'string') : [],
    output: Array.isArray(model.modalities?.output) ? model.modalities.output.filter(item => typeof item === 'string') : [],
    openWeights: model.open_weights === true,
    context: Number.isInteger(model.limit?.context) ? model.limit.context : undefined,
    maxOutput: Number.isInteger(model.limit?.output) ? model.limit.output : undefined,
    releaseDate: stringOf(model.release_date),
  }
}

/**
 * Answer capability rows for the models one provider card lists.
 * @param {object} body - page request with provider and model ids.
 * @returns {Promise<object>} capability facts per requested model id.
 */
async function modelCapabilities(body) {
  const provider = stringOf(body.provider)
  const ids = Array.isArray(body.models) ? body.models.filter(id => typeof id === 'string' && id.length > 0) : []
  if (ids.length === 0) return { source: 'models.dev', capabilities: {} }
  const { fetchedAt, index } = await modelsDevDatabase()
  const capabilities = {}
  for (const id of ids) {
    let model = lookupCapability(index, provider, id)
    if (model === undefined) {
      // A route may carry a longer variant suffix; retry with it trimmed.
      const parts = id.split('-')
      for (let cut = 1; cut <= 3 && model === undefined && parts.length - cut > 0; cut += 1) {
        model = lookupCapability(index, provider, parts.slice(0, parts.length - cut).join('-'))
      }
    }
    if (model !== undefined) capabilities[id] = projectCapability(model)
  }
  return { source: 'models.dev', fetchedAt, capabilities }
}

// ---------------------------------------------------------------------------
// Per-provider proxy
// ---------------------------------------------------------------------------

/** Live per-provider proxy configuration, read from the plugin's own data file. */
let proxyConfig
/** Provider scope of the model stream currently being consumed. */
const proxyScope = new AsyncLocalStorage()
/** undici loaded from the running installation, memoized across fiber rebuilds. */
let proxyUndici
/** API hosts each route uses, for requests that carry no provider (discovery). */
let proxyHosts = new Map()

/** Well-known API roots a proxy test can reach through the tunnel. */
const PROXY_PROBE_URLS = {
  google: 'https://generativelanguage.googleapis.com/v1beta/models',
  'google-vertex': 'https://aiplatform.googleapis.com/v1/projects',
  openai: 'https://api.openai.com/v1/models',
  'openai-codex': 'https://api.openai.com/v1/models',
  anthropic: 'https://api.anthropic.com/v1/models',
  deepseek: 'https://api.deepseek.com/models',
  'deepseek-official': 'https://api.deepseek.com/models',
  'deepseek-account': 'https://api.deepseek.com/models',
  groq: 'https://api.groq.com/openai/v1/models',
  mistral: 'https://api.mistral.ai/v1/models',
  xai: 'https://api.x.ai/v1/models',
}

/** Read one error with its cause chain as one line. */
function errorText(error) {
  const parts = []
  let current = error
  for (let depth = 0; depth < 4 && current !== undefined && current !== null; depth += 1) {
    if (current instanceof Error) {
      parts.push(typeof current.code === 'string' ? current.message + ' (' + current.code + ')' : current.message)
      current = current.cause
    } else {
      parts.push(String(current))
      break
    }
  }
  return parts.join(': ')
}

/** Normalize one stored provider entry, or drop it. */
function normalizeProxyEntry(value) {
  if (!isRecord(value)) return undefined
  const host = stringOf(value.host)
  const port = Number(value.port)
  if (host === undefined || !Number.isInteger(port) || port < 1 || port > 65535) return undefined
  return {
    enabled: value.enabled === true,
    protocol: value.protocol === 'socks5' ? 'socks5' : 'http',
    host,
    port,
  }
}

/** Load the proxy file, seeding it from the retired proxy plugin on first run. */
async function loadProxyConfig() {
  if (proxyConfig !== undefined) return proxyConfig
  try {
    const raw = JSON.parse(await readFile(PROXY_FILE, 'utf8'))
    const providers = {}
    for (const [provider, value] of Object.entries(isRecord(raw?.providers) ? raw.providers : {})) {
      const entry = normalizeProxyEntry(value)
      if (entry !== undefined) providers[provider] = entry
    }
    proxyConfig = { providers }
    return proxyConfig
  } catch {
    proxyConfig = await seedProxyConfig()
    await saveProxyConfig()
    return proxyConfig
  }
}

/** Inherit enabled rules from the model proxy plugin this page replaces. */
async function seedProxyConfig() {
  const providers = {}
  try {
    const legacy = JSON.parse(await readFile(join(dirname(STORAGE_DIR), 'google-model-proxy', 'state.json'), 'utf8'))
    for (const rule of Array.isArray(legacy?.rules) ? legacy.rules : []) {
      if (!isRecord(rule) || rule.enabled !== true) continue
      const host = stringOf(rule.host)
      const port = Number(rule.port)
      if (host === undefined || !Number.isInteger(port) || port < 1 || port > 65535) continue
      for (const provider of Array.isArray(rule.providers) ? rule.providers : []) {
        if (typeof provider !== 'string' || provider === '') continue
        providers[provider] = { enabled: true, protocol: rule.protocol === 'socks5' ? 'socks5' : 'http', host, port }
      }
    }
  } catch {
    // No legacy rules to inherit.
  }
  return { providers }
}

/** Persist the live configuration; a read-only home keeps the memory copy. */
async function saveProxyConfig() {
  try {
    await mkdir(dirname(PROXY_FILE), { recursive: true })
    await writeFile(PROXY_FILE, JSON.stringify(proxyConfig), 'utf8')
  } catch {
    // The page still works for this process.
  }
}

/** Collect the API hosts every route uses. */
function refreshProxyHosts(ctx) {
  const hosts = new Map()
  const add = (provider, url) => {
    try {
      const host = new URL(url).hostname.toLowerCase()
      if (host === '') return
      const list = hosts.get(provider)
      if (list === undefined) hosts.set(provider, [host])
      else if (!list.includes(host)) list.push(host)
    } catch {
      // Not a URL; ignore.
    }
  }
  for (const [provider, url] of Object.entries(KNOWN_BASE_URLS)) add(provider, url)
  try {
    for (const entry of ctx.llm.listConfigurableProviders()) {
      if (typeof entry.defaultBaseURL === 'string') add(entry.provider, entry.defaultBaseURL)
    }
  } catch {
    // The directory is unavailable; provider matching still works.
  }
  try {
    for (const descriptor of readSettings(ctx).list) {
      for (const [provider, profile] of Object.entries(descriptor.value?.providers ?? {})) {
        if (isRecord(profile) && typeof profile.baseURL === 'string') add(provider, profile.baseURL)
      }
    }
  } catch {
    // Unreadable settings leave the static hosts only.
  }
  proxyHosts = hosts
}

/** The proxy entry that carries one request, by provider first and host second. */
function proxyRuleFor(provider, host) {
  const providers = proxyConfig?.providers ?? {}
  if (typeof provider === 'string' && provider !== '') {
    const entry = providers[provider]
    if (entry !== undefined && entry.enabled === true) return entry
  }
  if (typeof host === 'string' && host !== '') {
    for (const [id, entry] of Object.entries(providers)) {
      if (entry.enabled !== true) continue
      if ((proxyHosts.get(id) ?? []).includes(host)) return entry
    }
  }
  return undefined
}

/** Render one entry as the proxy URL undici agents take. */
function proxyEndpoint(rule) {
  return (rule.protocol === 'socks5' ? 'socks5' : 'http') + '://' + rule.host + ':' + String(rule.port)
}

/** Build one undici proxy dispatcher. */
function createProxyAgent(module, rule) {
  const endpoint = proxyEndpoint(rule)
  if (rule.protocol === 'socks5') {
    if (typeof module.Socks5ProxyAgent !== 'function') throw new Error('this undici cannot use SOCKS5')
    return new module.Socks5ProxyAgent(endpoint)
  }
  return new module.ProxyAgent({ uri: endpoint })
}

/** Build the router that delegates selected requests to a proxy agent. */
function createProxyRouter(module, previous, agents, logger) {
  return class ProxyRouter extends module.Dispatcher {
    dispatch(opts, handler) {
      const store = proxyScope.getStore()
      const provider = typeof store?.provider === 'string' ? store.provider : undefined
      let host = ''
      try {
        host = new URL(String(opts?.origin)).hostname.toLowerCase()
      } catch {
        host = ''
      }
      const rule = proxyRuleFor(provider, host)
      if (rule === undefined) return previous.dispatch(opts, handler)
      try {
        const endpoint = proxyEndpoint(rule)
        let agent = agents.get(endpoint)
        if (agent === undefined) {
          agent = createProxyAgent(module, rule)
          agents.set(endpoint, agent)
        }
        return agent.dispatch(opts, handler)
      } catch (error) {
        logger.warn('model-manager: proxy ' + proxyEndpoint(rule) + ' unusable (' + errorText(error) + '); request stays direct')
        return previous.dispatch(opts, handler)
      }
    }
    close() {
      return Promise.resolve()
    }
    destroy() {
      return Promise.resolve()
    }
  }
}

/** Candidate node_modules roots of the running installation. */
function candidateModuleRoots() {
  const roots = []
  const installDir = process.env.DSH_INSTALL_DIR
  if (typeof installDir === 'string' && installDir !== '') roots.push(resolve(installDir, '..', '..'))
  const execDir = dirname(process.execPath)
  roots.push(join(execDir, 'resources', 'app.asar', 'dsh', 'node_modules'))
  roots.push(join(execDir, 'resources', 'app', 'dsh', 'node_modules'))
  roots.push(join(execDir, '..', 'resources', 'app.asar', 'dsh', 'node_modules'))
  return [...new Set(roots)]
}

/** Load undici from the running installation; a profile plugin cannot see it. */
async function loadUndiciModule() {
  if (proxyUndici !== undefined) return proxyUndici
  const required = ['Dispatcher', 'ProxyAgent', 'getGlobalDispatcher', 'setGlobalDispatcher']
  for (const root of candidateModuleRoots()) {
    try {
      const requireFrom = createRequire(join(root, 'model-manager-anchor.js'))
      const module = requireFrom('undici')
      if (required.every(name => typeof module[name] === 'function')) {
        proxyUndici = module
        return module
      }
    } catch {
      // Not this root.
    }
  }
  throw new Error('undici is unreachable from the running installation')
}

/** Install the dispatcher and per-stream provider scope once the plugin starts. */
async function installProxyRouting(ctx) {
  await loadProxyConfig()
  refreshProxyHosts(ctx)
  const module = await loadUndiciModule()
  const agents = new Map()
  const previous = module.getGlobalDispatcher()
  const logger = ctx.logger
  const Router = createProxyRouter(module, previous, agents, logger)
  const router = new Router()
  ctx.effect(() => {
    try {
      module.setGlobalDispatcher(router)
    } catch (error) {
      logger.warn('model-manager: cannot install the proxy dispatcher: ' + errorText(error))
      return () => {}
    }
    return async () => {
      try {
        module.setGlobalDispatcher(previous)
      } catch {
        // The previous dispatcher stays installed.
      }
      await Promise.all([...agents.values()].map(agent => Promise.resolve(agent.close?.()).catch(() => {})))
      agents.clear()
    }
  })
  ctx.on('llm/stream', (options, next) => {
    const provider = typeof options?.provider === 'string' ? options.provider : ''
    const scope = { provider }
    return (async function* scoped() {
      const source = proxyScope.run(scope, () => next())
      const iterator = source[Symbol.asyncIterator]()
      try {
        while (true) {
          const step = await proxyScope.run(scope, () => iterator.next())
          if (step.done === true) break
          yield step.value
        }
      } finally {
        try {
          await proxyScope.run(scope, () => iterator.return?.())
        } catch {
          // A consumer that stopped the source needs no second close.
        }
      }
    })()
  })
}

/** Describe the live proxy configuration for the page. */
async function proxyState() {
  await loadProxyConfig()
  return { providers: proxyConfig.providers }
}

/** Write one provider's proxy entry. */
async function proxySave(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  await loadProxyConfig()
  const providers = { ...proxyConfig.providers }
  if (body.proxy === null || body.proxy === undefined) {
    delete providers[provider]
  } else {
    const entry = normalizeProxyEntry(body.proxy)
    if (entry === undefined) throw new PageFailure('invalid_proxy', 'proxy host and port are required')
    providers[provider] = entry
  }
  proxyConfig = { providers }
  await saveProxyConfig()
  refreshProxyHosts(ctx)
  return { providers }
}

/** Test one proxy by asking a provider endpoint through it. */
async function proxyTest(body) {
  const provider = stringOf(body.provider)
  const entry = isRecord(body.proxy) ? normalizeProxyEntry({ ...body.proxy, enabled: true }) : undefined
  if (entry === undefined) throw new PageFailure('invalid_proxy', 'proxy host and port are required')
  const module = await loadUndiciModule().catch(error => {
    throw new PageFailure('proxy_unavailable', errorText(error), 503)
  })
  const url = stringOf(body.url) ?? PROXY_PROBE_URLS[provider] ?? 'https://www.google.com/generate_204'
  const started = Date.now()
  let agent
  try {
    agent = createProxyAgent(module, entry)
  } catch (error) {
    return { ok: false, message: errorText(error) }
  }
  try {
    const response = await module.request(url, {
      method: 'GET',
      dispatcher: agent,
      headers: { accept: '*/*' },
      signal: AbortSignal.timeout(PROXY_PROBE_TIMEOUT_MS),
    })
    await response.body?.dump?.()
    return { ok: true, status: response.statusCode, latencyMs: Date.now() - started }
  } catch (error) {
    return { ok: false, status: 0, message: errorText(error), latencyMs: Date.now() - started }
  } finally {
    try {
      await agent?.close?.()
    } catch {
      // Closing a failed agent is best-effort.
    }
  }
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

/**
 * Persist edits to one existing provider.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request.
 * @returns {Promise<object>} the refreshed state.
 */
async function saveProvider(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const entry = findEntry(ctx, provider)
  if (entry === undefined || entry.settingsNs === '') throw new PageFailure('unknown_provider', `provider "${provider}" is not configurable`)
  const kind = kindOf(entry)
  if (kind !== 'piai' && kind !== 'deepseek') throw new PageFailure('read_only_provider', 'This provider is managed elsewhere')
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === entry.settingsNs)
  if (descriptor === undefined) throw new PageFailure('missing_settings', 'The settings service has no section for this provider')
  const profile = profileOf(descriptor, entry)
  if (!isRecord(profile)) throw new PageFailure('missing_profile', 'This provider has no stored profile to edit')
  const path = [...entry.settingsPath]
  const ops = []
  const values = isRecord(body.values) ? body.values : {}
  const pendingApi = kind === 'piai' && entry.declared && Object.hasOwn(values, 'api')
    ? optionalApi(values.api)
    : undefined

  if (kind === 'piai') {
    if ('displayName' in values) setOptional(ops, path, 'displayName', optionalString(values.displayName), stringOf(profile.displayName))
    if ('baseURL' in values) {
      const baseURL = optionalUrl(values.baseURL)
      setOptional(ops, path, 'baseURL', baseURL, stringOf(profile.baseURL))
    }
    if (pendingApi !== undefined || (entry.declared && Object.hasOwn(values, 'api'))) {
      setOptional(ops, path, 'api', pendingApi, stringOf(profile.api))
    }
    if (Object.hasOwn(values, 'defaultReasoning')) {
      setOptional(ops, path, 'reasoning', optionalEffort(values.defaultReasoning, ALL_LEVELS), stringOf(profile.reasoning))
    }
  } else {
    if ('baseURL' in values) {
      const baseURL = optionalUrl(values.baseURL)
      setOptional(ops, path, 'baseURL', baseURL, stringOf(profile.baseURL))
    }
    if ('reasoningEffort' in values) {
      const effort = optionalEffort(values.reasoningEffort, DEEPSEEK_LEVELS)
      setOptional(ops, path, 'reasoningEffort', effort, stringOf(profile.reasoningEffort))
    }
  }

  if (body.modelsDirty === true) {
    if (body.modelsMode === 'inherit') {
      if (entry.declared) throw new PageFailure('models_required', 'A custom provider must keep at least one model')
      if (Array.isArray(profile.models)) ops.push({ op: 'unset', path: [...path, 'models'] })
    } else {
      const effectiveApi = pendingApi
        ?? stringOf(profile.api)
        ?? inferApi(provider, stringOf(profile.baseURL) ?? entry.defaultBaseURL ?? KNOWN_BASE_URLS[provider])
      const models = materializeModels(kind, body.models, profile.models, effectiveApi)
      ops.push({ op: 'set', path: [...path, 'models'], value: models })
    }
  }

  const ref = credentialRefFor(provider, profile, kind)
  const key = body.key === undefined ? undefined : requiredKey(body.key)
  const removeKey = body.removeKey === true
  if (key !== undefined && ref !== undefined && stringOf(profile.apiKeyEnv) === undefined) {
    ops.push({ op: 'set', path: [...path, 'apiKeyEnv'], value: ref })
  }
  if (ops.length > 0) {
    await requireSettings(ctx).mutate(descriptor.ns, ops, integerOrUndefined(body.revision) ?? descriptor.revision)
  }
  if (key !== undefined) await storeKey(ctx, ref, key)
  if (removeKey && ref !== undefined) await removeKeyAt(ctx, ref)
  return { state: await describeState(ctx) }
}

/**
 * Create a new pi-ai provider route.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request.
 * @returns {Promise<object>} the refreshed state.
 */
async function addProvider(ctx, body) {
  const route = requiredString(body.provider, 'provider')
  if (!ROUTE_PATTERN.test(route)) throw new PageFailure('invalid_route', 'Provider IDs must be lowercase words separated by hyphens')
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === PI_AI)
  if (descriptor === undefined) throw new PageFailure('missing_settings', 'The pi-ai settings section is unavailable')
  const stored = getPath(descriptor.value, ['providers', route]) ?? getPath(descriptor.user, ['providers', route])
  if (stored !== undefined || ctx.llm.listProviders().some(entry => entry.id === route)) {
    throw new PageFailure('route_taken', `provider "${route}" already exists`)
  }
  const key = body.key === undefined ? undefined : requiredKey(body.key)
  const ref = deriveKeyRef(route)
  let profile
  if (body.mode === 'catalog') {
    const candidate = findDirectoryEntry(ctx, route)
    if (candidate === undefined || candidate.settingsNs !== PI_AI || candidate.declared === true) {
      throw new PageFailure('unknown_catalog_provider', `provider "${route}" is not an installed catalog provider`)
    }
    profile = key === undefined ? {} : { apiKeyEnv: ref }
  } else {
    const catalogEntry = findEntry(ctx, route)
    if (catalogEntry !== undefined && catalogEntry.settingsNs === PI_AI && catalogEntry.declared !== true) {
      throw new PageFailure('catalog_route', `provider "${route}" is an installed catalog provider; add it as a built-in provider`)
    }
    const baseURL = requiredUrl(body.baseURL)
    const api = requiredApi(body.api)
    if (api === GEMINI && key === undefined) {
      throw new PageFailure('key_required', 'The Gemini API protocol needs an API key')
    }
    const models = materializeModels('piai', body.models, undefined, api)
    profile = {
      ...optionalString(body.displayName) === undefined ? {} : { displayName: optionalString(body.displayName) },
      ...key === undefined ? {} : { apiKeyEnv: ref },
      api,
      baseURL,
      models,
    }
  }
  await requireSettings(ctx).mutate(PI_AI, [{ op: 'set', path: ['providers', route], value: profile }], descriptor.revision)
  if (key !== undefined) await storeKey(ctx, ref, key)
  return { state: await describeState(ctx) }
}

/**
 * Delete one user-owned pi-ai provider route.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request.
 * @returns {Promise<object>} the refreshed state.
 */
async function deleteProvider(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const entry = findEntry(ctx, provider)
  if (entry === undefined || entry.settingsNs !== PI_AI || entry.settingsPath.length === 0) {
    throw new PageFailure('not_removable', 'This provider is not a removable pi-ai route')
  }
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === PI_AI)
  if (descriptor === undefined) throw new PageFailure('missing_settings', 'The pi-ai settings section is unavailable')
  const profile = profileOf(descriptor, entry)
  if (getPath(descriptor.user, entry.settingsPath) === undefined) throw new PageFailure('not_removable', 'This provider is not owned by the user layer')
  const ref = credentialRefFor(provider, profile, 'piai')
  // Remove the credential first: if the profile write then fails, the provider
  // is still visible and the whole operation stays retryable.
  if (body.removeKey === true && ref !== undefined) await removeKeyAt(ctx, ref)
  await requireSettings(ctx).mutate(PI_AI, [{ op: 'unset', path: [...entry.settingsPath] }], descriptor.revision)
  return { state: await describeState(ctx) }
}

/**
 * Merge incoming editable rows over the stored rows, preserving every field the
 * page does not edit (compat switches, compat headers, system-prompt modes, …).
 * @param {'piai'|'deepseek'|'account'|'unknown'} kind - adapter family.
 * @param {unknown} input - model rows from the page.
 * @param {object[]|undefined} existing - effective model rows.
 * @param {string|undefined} api - route protocol, for Gemini reasoning rules.
 * @returns {object[]} model rows ready for settings.
 */
function materializeModels(kind, input, existing, api) {
  if (!Array.isArray(input) || input.length === 0) throw new PageFailure('models_required', 'At least one model is required')
  const existingById = new Map((Array.isArray(existing) ? existing : []).filter(isRecord).map(model => [model.id, model]))
  const seen = new Set()
  const models = []
  for (const candidate of input) {
    if (!isRecord(candidate)) throw new PageFailure('invalid_model', 'Every model row must be an object')
    const id = requiredString(candidate.id, 'model id')
    if (id.length > 200 || /\s/.test(id)) throw new PageFailure('invalid_model', `model id "${id}" is not usable`)
    if (seen.has(id)) throw new PageFailure('duplicate_model', `model "${id}" is listed twice`)
    seen.add(id)
    const base = existingById.get(id) ?? {}
    const next = { ...base, id }
    setModelField(next, 'name', optionalString(candidate.name))
    setModelField(next, 'description', optionalString(candidate.description))
    setModelField(next, 'contextWindow', optionalPositiveInt(candidate.contextWindow))
    setModelField(next, 'maxTokens', optionalPositiveInt(candidate.maxTokens))
    const modalities = arrayOf(candidate.input).filter(value => MODALITIES.includes(value))
    if (kind === 'deepseek') {
      if (modalities.length === 0) throw new PageFailure('invalid_model', `model "${id}" needs at least one input type`)
      next.inputModalities = [...new Set(modalities)]
      delete next.input
    } else {
      if (modalities.length === 0) delete next.input
      else next.input = [...new Set(modalities)]
      const mode = candidate.reasoningMode === undefined ? 'inherit' : candidate.reasoningMode
      if (mode === 'inherit') delete next.reasoningEfforts
      else if (mode === 'off') next.reasoningEfforts = false
      else if (mode === 'custom') {
        const efforts = normalizeEfforts(candidate.reasoningEfforts, stringOf(api))
        next.reasoningEfforts = efforts
      } else throw new PageFailure('invalid_model', `model "${id}" has an unknown reasoning mode`)
    }
    models.push(next)
  }
  return models
}

/** Set or delete one optional model field. */
function setModelField(model, key, value) {
  if (value === undefined) delete model[key]
  else model[key] = value
}

/**
 * Validate and detach a reasoning-effort map.
 * @param {unknown} input - candidate map.
 * @param {string|undefined} api - route protocol.
 * @returns {Record<string, string|null>} normalized map.
 */
function normalizeEfforts(input, api) {
  if (!isRecord(input)) throw new PageFailure('invalid_reasoning', 'The reasoning levels must be an object')
  const entries = Object.entries(input)
  if (entries.length === 0) throw new PageFailure('invalid_reasoning', 'Declare at least one reasoning level')
  if (!entries.some(([level]) => level !== 'off')) throw new PageFailure('invalid_reasoning', 'Keep at least one level besides off')
  const normalized = {}
  for (const [level, raw] of entries) {
    if (!ALL_LEVELS.includes(level)) throw new PageFailure('invalid_reasoning', `unknown reasoning level "${level}"`)
    if (api === GEMINI && !GEMINI_LEVELS.includes(level)) {
      throw new PageFailure('invalid_reasoning', 'Gemini accepts only minimal, low, medium, and high')
    }
    if (level === 'off') {
      const value = raw === undefined || raw === null || raw === '' ? null : String(raw)
      if (api === GEMINI) throw new PageFailure('invalid_reasoning', 'Gemini has no off level')
      normalized.off = value
      continue
    }
    if (typeof raw !== 'string' || raw.trim() === '') {
      throw new PageFailure('invalid_reasoning', `level "${level}" needs an API value`)
    }
    if (api === GEMINI && raw !== level) {
      throw new PageFailure('invalid_reasoning', 'Gemini levels are sent under their own names')
    }
    normalized[level] = raw
  }
  return normalized
}

/** Add a set/unset path op only when the value actually changes. */
function setOptional(ops, base, key, next, current) {
  if (next === current) return
  if (next === undefined) ops.push({ op: 'unset', path: [...base, key] })
  else ops.push({ op: 'set', path: [...base, key], value: next })
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Read one declared user settings namespace or fail with a page error. */
function requireSettings(ctx) {
  const settings = ctx.get('settings')
  if (settings === undefined) throw new PageFailure('missing_settings', 'The settings service is unavailable', 503)
  return settings
}

/** Find one configurable directory entry, including a just-saved route. */
function findEntry(ctx, provider) {
  try {
    const found = ctx.llm.listConfigurableProviders().find(entry => entry.provider === provider)
    if (found !== undefined) return found
  } catch {
    // Fall through to the stored profile for a route the adapter has not
    // registered yet.
  }
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === PI_AI)
  const profile = descriptor === undefined ? undefined : getPath(descriptor.value, ['providers', provider])
    ?? getPath(descriptor.user, ['providers', provider])
  if (!isRecord(profile)) return undefined
  return {
    provider,
    displayName: stringOf(profile.displayName) ?? provider,
    settingsNs: PI_AI,
    settingsPath: ['providers', provider],
    declared: stringOf(profile.api) !== undefined,
    defaultBaseURL: stringOf(profile.baseURL),
  }
}

/** Find one dormant catalog provider. */
function findDirectoryEntry(ctx, provider) {
  return findEntry(ctx, provider)
}

/** The credential reference a route uses when its profile names none. */
function credentialRefFor(provider, profile, kind) {
  if (kind === 'account') return undefined
  const named = stringOf(profile?.apiKeyEnv)
  if (named !== undefined) return named
  if (provider === DEEPSEEK_PROVIDER) return 'DEEPSEEK_API_KEY'
  return deriveKeyRef(provider)
}

/** Derive the conventional credential reference for a route. */
function deriveKeyRef(provider) {
  return `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`
}

/** Store one non-empty key. */
async function storeKey(ctx, ref, key) {
  if (ref === undefined) throw new PageFailure('missing_credential_ref', 'This provider has no credential reference')
  const credentials = ctx.get('credentials')
  if (credentials === undefined) throw new PageFailure('missing_credentials', 'The credentials service is unavailable', 503)
  try {
    await credentials.set(ref, key)
  } catch (error) {
    throw new PageFailure('credential_write_failed', `The provider configuration was saved, but the API key was not: ${error instanceof Error ? error.message : String(error)}`, 500)
  }
}

/** Remove one stored key; absence is a successful no-op. */
async function removeKeyAt(ctx, ref) {
  const credentials = ctx.get('credentials')
  if (credentials === undefined) throw new PageFailure('missing_credentials', 'The credentials service is unavailable', 503)
  try {
    await credentials.unset(ref)
  } catch (error) {
    throw new PageFailure('credential_write_failed', `The API key could not be removed: ${error instanceof Error ? error.message : String(error)}`, 500)
  }
}

/** Resolve a provider's effective profile and credential reference for key actions. */
function keyRoute(ctx, provider) {
  const entry = findEntry(ctx, provider)
  const descriptor = readSettings(ctx).list.find(candidate => candidate.ns === PI_AI)
  if (descriptor === undefined) throw new PageFailure('missing_settings', 'The pi-ai settings section is unavailable')
  const profile = entry === undefined ? undefined : profileOf(descriptor, entry)
  const kind = entry !== undefined && entry.provider === DEEPSEEK_PROVIDER ? 'deepseek' : 'piai'
  return { entry, profile, ref: credentialRefFor(provider, profile, kind) }
}

/** Write one key as the provider's active credential. */
async function enableKey(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const key = requiredKey(body.key)
  const { ref } = keyRoute(ctx, provider)
  await storeKey(ctx, ref, key)
  return { ref }
}

/** Remove the provider's active credential. */
async function disableKey(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const { ref } = keyRoute(ctx, provider)
  if (ref !== undefined) await removeKeyAt(ctx, ref)
  return { ref }
}

/** Join a base URL and one path without doubling the slash. */
function joinBase(baseURL, path) {
  return baseURL.replace(/\/+$/u, '') + '/' + path
}

/**
 * Read the provider's stored credential value for the settings page.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request with provider.
 * @returns {Promise<object>} the reference and its plaintext value, or null.
 */
async function revealKey(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const { ref } = keyRoute(ctx, provider)
  if (ref === undefined) return { ref: undefined, value: null }
  const credentials = ctx.get('credentials')
  if (credentials === undefined) throw new PageFailure('missing_credentials', 'The credentials service is unavailable', 503)
  const resolved = await credentials.resolve(ref)
  return { ref, value: typeof resolved?.value === 'string' ? resolved.value : null }
}

/**
 * Test one key by asking the provider's own model-listing endpoint.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} body - page request with provider, baseURL, api, key.
 * @returns {Promise<object>} probe result; a refused key is a business result, not a page failure.
 */
async function testKey(ctx, body) {
  const provider = requiredString(body.provider, 'provider')
  const key = requiredKey(body.key)
  const route = keyRoute(ctx, provider)
  const baseURL = firstString(body.baseURL, route.profile?.baseURL, route.entry?.defaultBaseURL, KNOWN_BASE_URLS[provider])
  if (baseURL === undefined) throw new PageFailure('missing_base_url', 'No API base URL to test against')
  const api = firstString(body.api, route.profile?.api, inferApi(provider, baseURL))
  const started = Date.now()
  try {
    const found = await ctx.llm.discoverModels(PI_AI, {
      baseURL,
      ...api === undefined ? {} : { api },
      apiKey: key,
    }, AbortSignal.timeout(20000))
    return { ok: true, models: Array.isArray(found) ? found.length : 0, latencyMs: Date.now() - started }
  } catch (error) {
    return { ok: false, status: 0, message: error instanceof Error ? error.message : String(error), latencyMs: Date.now() - started }
  }
}

/** The protocol a provider likely speaks when its profile does not name one. */
function inferApi(provider, baseURL) {
  if (provider === 'google' || provider === 'google-vertex' || /generativelanguage|aiplatform/.test(baseURL ?? '')) return GEMINI
  if (provider === 'anthropic' || /anthropic\.com/.test(baseURL ?? '') || /\/(anthropic|claude)(\/|$)/.test(baseURL ?? '')) return 'anthropic-messages'
  return 'openai-completions'
}

/** Parse a positive integer, or undefined. */
function positiveInt(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value
  return undefined
}

/** Parse an optional positive integer from a page draft. */
function optionalPositiveInt(value) {
  if (value === undefined || value === null || value === '') return undefined
  const number = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isInteger(number) || number <= 0) throw new PageFailure('invalid_number', `"${String(value)}" is not a positive whole number`)
  return number
}

/** Parse a revision. */
function integerOrUndefined(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

/** A trimmed optional string. */
function optionalString(value) {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text === '' ? undefined : text
}

/** A required string. */
function requiredString(value, label) {
  const text = optionalString(value)
  if (text === undefined) throw new PageFailure('invalid_request', `${label} is required`)
  return text
}

/** A trimmed key, refusing an empty literal. */
function requiredKey(value) {
  const text = optionalString(value)
  if (text === undefined) throw new PageFailure('invalid_key', 'The API key is empty')
  return text
}

/** Validate an optional HTTP(S) endpoint. */
function optionalUrl(value) {
  const text = optionalString(value)
  if (text === undefined) return undefined
  return validatedUrl(text)
}

/** Validate a required HTTP(S) endpoint. */
function requiredUrl(value) {
  const text = requiredString(value, 'base URL')
  return validatedUrl(text)
}

/** Validate a URL and reject credentials, queries, and fragments. */
function validatedUrl(text) {
  let url
  try {
    url = new URL(text)
  } catch {
    throw new PageFailure('invalid_url', 'The endpoint must be an absolute HTTP(S) URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new PageFailure('invalid_url', 'The endpoint must use HTTP or HTTPS')
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') {
    throw new PageFailure('invalid_url', 'The endpoint must not contain credentials, a query, or a fragment')
  }
  return text.replace(/\/+$/, '')
}

/** Validate an optional protocol identifier. */
function optionalApi(value) {
  const text = optionalString(value)
  if (text === undefined) return undefined
  if (!PROTOCOLS.includes(text)) throw new PageFailure('invalid_protocol', `unknown protocol "${text}"`)
  return text
}

/** Validate a required protocol identifier. */
function requiredApi(value) {
  const api = optionalApi(value)
  if (api === undefined) throw new PageFailure('invalid_protocol', 'Choose an API protocol')
  return api
}

/** Validate an optional reasoning effort against an allowed list. */
function optionalEffort(value, allowed) {
  const text = optionalString(value)
  if (text === undefined) return undefined
  if (!allowed.includes(text)) throw new PageFailure('invalid_effort', `reasoning effort must be one of ${allowed.join(', ')}`)
  return text
}

/** Normalize a string array, dropping unknown entries. */
function arrayOf(value) {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
}

/** Read a non-empty string, or undefined. */
function stringOf(value) {
  return typeof value === 'string' && value !== '' ? value : undefined
}

/** Read the first non-empty string. */
function firstString(...values) {
  for (const value of values) {
    const text = stringOf(value)
    if (text !== undefined) return text
  }
  return undefined
}

/** Read a path from a JSON object. */
function getPath(source, path) {
  let current = source
  for (const key of path) {
    if (!isRecord(current)) return undefined
    current = current[key]
  }
  return current
}

/** Whether a value is a plain record. */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Bound a promise so one slow provider cannot hold the whole page. */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error) => { clearTimeout(timer); reject(error) },
    )
  })
}
