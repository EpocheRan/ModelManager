// Model manager: one Settings page for provider routes, live model discovery,
// model capabilities, and reasoning levels. The Host half owns settings,
// credentials, and adapter metadata; this half only renders and asks.
window.__ModuleLoader__.load({
  id: '@local/model-manager',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'model-manager'
    const API = '/api/model-manager'
    const SECTION_ID = 'model-manager'
    const GEMINI = 'google-generative-ai'
    const GEMINI_LEVELS = ['minimal', 'low', 'medium', 'high']
    const ALL_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']
    const DEEPSEEK_LEVELS = ['off', 'low', 'high', 'max']
    const PROTOCOLS = ['openai-completions', 'openai-responses', 'anthropic-messages', 'google-generative-ai']
    const ROUTE_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

    /** Whether the operating system's preferred languages name Chinese. */
    function systemPrefersChinese() {
      const tags = []
      try {
        if (typeof navigator === 'object' && navigator !== null) {
          if (Array.isArray(navigator.languages)) for (const tag of navigator.languages) tags.push(tag)
          if (typeof navigator.language === 'string') tags.push(navigator.language)
        }
      } catch {
        // A host without navigator keeps English.
      }
      return tags.some(tag => typeof tag === 'string' && /^zh\b/i.test(tag))
    }

    /** Copy lookup: Chinese only when the system asks for it, English otherwise. */
    function systemTranslator() {
      const dict = systemPrefersChinese() ? DICTS.zh : DICTS.en
      return key => {
        if (typeof dict[key] === 'string') return dict[key]
        if (typeof DICTS.en[key] === 'string') return DICTS.en[key]
        return key
      }
    }

    const DICTS = {
      en: {
        nav: 'Model manager',
        title: 'Model manager',
        lede: 'Manage providers, the models their endpoints actually serve, and each model\u2019s reasoning levels. Changes are saved through the settings service; you never edit cordis.patch.yml by hand.',
        loading: 'Reading providers\u2026',
        loadFailed: 'Could not read the model configuration',
        retry: 'Retry',
        requestFailed: 'Could not reach the local settings service.',
        unauthorized: 'Your session has expired. Refresh the page and try again.',
        unreadable: 'The settings service returned an unreadable answer.',
        readOnly: 'This profile is read-only.',
        settingsUnavailable: 'The settings service is unavailable, so changes cannot be saved.',
        providers: 'Providers',
        searchProviders: 'Search providers\u2026',
        addProvider: 'Add provider',
        noProviders: 'No providers are configured yet.',
        noMatch: 'No provider matches that search.',
        modelsCount: '{count} models',
        active: 'Active',
        inactive: 'Inactive',
        account: 'Account',
        custom: 'Custom',
        catalog: 'Catalog',
        emptyTitle: 'Choose a provider',
        emptyHint: 'Select a provider on the left, or add a new one.',
        connection: 'Connection',
        displayName: 'Display name',
        displayNameHint: 'The name shown in selectors and settings.',
        baseUrl: 'API base URL',
        baseUrlPlaceholder: 'Use the provider\u2019s default endpoint',
        protocol: 'API protocol',
        protocolCatalog: 'Decided by the installed catalog',
        apiKey: 'API key',
        keySaved: 'Saved',
        keyMasked: 'Saved {masked}',
        keyMissing: 'Not configured',
        providerNeedsKey: 'Key missing',
        keyFromEnv: 'Environment: {source}',
        keyPlaceholder: 'Enter a new key (leave blank to keep the saved one)',
        keyHint: 'The key is written to the credentials store; this page receives only a masked descriptor.',
        vaultTitle: 'Key manager',
        vaultHint: 'The active key is written to the credentials store; the other keys stay in this browser.',
        vaultEmpty: 'No managed keys yet; the saved credential above is in use.',
        vaultAdd: 'Add',
        vaultAddPlaceholder: 'Paste an API key',
        vaultAddLabel: 'Note (optional)',
        vaultReveal: 'Reveal',
        vaultHide: 'Hide',
        vaultCopy: 'Copy',
        vaultCopied: 'Copied',
        vaultEdit: 'Edit',
        vaultSave: 'Save',
        vaultCancel: 'Cancel',
        vaultRemove: 'Delete',
        vaultTest: 'Test',
        vaultTesting: 'Testing…',
        vaultActive: 'In use',
        vaultEnable: 'Use this key',
        vaultDisable: 'Stop using this key',
        vaultConfirmRemove: 'Delete this key?',
        vaultNoRef: 'This provider has no credential reference to write.',
        vaultEmptyKey: 'The key cannot be empty.',
        vaultTestOk: 'Passed',
        vaultTestFail: 'Failed',
        vaultManage: 'Key manager',
        vaultSubtitle: 'Several keys per provider; switch the active one and test connectivity.',
        keyCopy: 'Copy key',
        keyCopied: 'Copied',
        keyCopyFailed: 'No readable stored key for this provider.',
        keyNeedsRestart: 'The Host half of this plugin is still the old version. Restart DeepSeek Harness to activate it.',
        showKey: 'Show',
        hideKey: 'Hide',
        removeKey: 'Remove saved key',
        removeKeyPending: 'The saved key will be removed when you apply.',
        removeKeyHint: 'This deletes the stored value behind this reference and can affect other features using it.',
        deepseekEffort: 'Default reasoning effort',
        deepseekEffortHint: 'DeepSeek uses one route-level default; the model picker then offers off / low / high / max per model.',
        defaultReasoning: 'Default effort',
        defaultReasoningHint: 'Models of this provider start on this effort in the chat selector; only levels every model declares are offered.',
        defaultReasoningNone: 'Provider default',
        providerManaged: 'Managed by the built-in adapter',
        accountHint: 'DeepSeek account models come from the account service; sign-in owns the credential.',
        models: 'Models',
        syncModels: 'Sync models',
        syncing: 'Syncing\u2026',
        addModel: 'Add model',
        resetCatalog: 'Restore catalog',
        inherited: 'Inherited from catalog',
        explicit: 'Maintained manually',
        inheritedHint: 'Following the installed catalog. Editing a model or syncing turns this into an explicit list.',
        syncTitle: 'Sync models',
        syncTagAll: 'All',
        tagsExpand: 'Show all categories',
        tagsCollapse: 'Collapse categories',
        syncHint: 'Read the models this endpoint serves. Everything is selected by default; unchecking removes a model. Configured models the endpoint does not list stay.',
        syncSourceEndpoint: 'Source: live endpoint list',
        syncSourceCatalog: 'Source: installed catalog (the endpoint was unavailable or had no key)',
        syncSourceProvider: 'Source: the provider\u2019s own model list',
        syncSelectAll: 'Select all',
        syncClearAll: 'Clear all',
        syncApply: 'Update list',
        syncEmpty: 'The endpoint disclosed no models.',
        syncFailed: 'Sync failed',
        syncRemoveAll: 'Remove all models',
        syncRemoveAllConfirm: 'Confirm remove all',
        syncAdd: 'Add model',
        syncAdded: 'Added',
        keepOneModel: 'DSH requires at least one model; add one before closing.',
        autoSaveHint: 'Changes apply automatically.',
        autoSaveOn: 'All changes saved',
        autoSaving: 'Saving\u2026',
        retrySave: 'Retry',
        done: 'Done',
        manualAdd: 'Add manually',
        searchModels: 'Search models\u2026',
        noModels: 'No models yet.',
        noModelsHint: 'Use Sync models to read the endpoint, or add a model by hand.',
        modelId: 'Model ID',
        modelName: 'Display name',
        contextWindow: 'Context window',
        maxTokens: 'Max output',
        inputTypes: 'Input types',
        capText: 'Text',
        capImage: 'Image',
        capAudio: 'Audio',
        capVideo: 'Video',
        capDocument: 'Document',
        capTool: 'Tool calls',
        capReasoning: 'Reasoning',
        proxyTitle: 'Proxy',
        proxyHint: 'Model requests for this provider go through the proxy; switched off, they connect directly.',
        proxyProtocol: 'Proxy protocol',
        proxyHost: 'Proxy host',
        proxyPort: 'Proxy port',
        proxyTest: 'Test proxy',
        proxyTestOk: 'Proxy reachable',
        proxyTestFail: 'Proxy unreachable',
        inputTypesCatalogHint: 'DSH messages carry text and images only; audio, video, and documents come from the model catalog and are display-only.',
        text: 'Text',
        image: 'Image',
        reasoning: 'Reasoning levels',
        reasoningInherited: 'Inherit',
        reasoningCustom: 'Custom',
        reasoningOff: 'Do not declare',
        reasoningInheritHint: 'Inherit the installed catalog or the endpoint default.',
        reasoningOffHint: 'Declare no reasoning levels; the endpoint default decides.',
        reasoningCustomHint: 'Declare the levels this model offers and the API value sent for each.',
        reasoningLevels: 'Offered levels',
        reasoningLevel: 'Level',
        reasoningValue: 'API value',
        reasoningOffValue: 'Blank means send nothing',
        reasoningGeminiHint: 'Gemini accepts only minimal, low, medium, and high, and sends each under its own name. It has no off level.',
        reasoningAdd: 'Add level',
        probeLevels: 'Probe levels',
        probing: 'Probing…',
        probingHint: 'Sending one tiny request per level; this can take up to a minute.',
        probeNeedModel: 'Enter a model ID first.',
        probeLevelsHint: 'Sends one minimal request per candidate level; this may use a few tokens.',
        probeFailed: 'Probe failed',
        retryProbe: 'Retry probe',
        probeResults: 'Probe results',
        probeDeclared: 'Adapter knows:',
        probeAccepted: 'Accepted',
        probeRejected: 'Rejected',
        probeApply: 'Use accepted levels',
        probeCostHint: 'Each level sends one real request; its thinking tokens are billed to your account.',
        probeTokens: 'thinking {count} tok',
        reasoningRemove: 'Remove level',
        reasoningRequired: 'Keep at least one level besides off.',
        reasoningValueRequired: 'Every level needs a non-empty API value.',
        edit: 'Edit',
        collapse: 'Collapse',
        removeModel: 'Remove model',
        modelIdLocked: 'An existing model ID cannot be changed; remove and re-add it instead.',
        modelSourceConfigured: 'Configured',
        modelSourceCatalog: 'Catalog',
        modelSourceEndpoint: 'Endpoint',
        modelSourceManual: 'Manual',
        newModel: 'New model',
        save: 'Apply',
        saving: 'Applying\u2026',
        saved: 'Applied',
        cancel: 'Cancel',
        unsaved: 'Unsaved changes',
        discardDraft: 'This provider has unsaved changes. Discard them and switch?',
        saveFailed: 'Could not apply the changes',
        conflict: 'Another page changed this configuration. It has been reloaded; review your edits and try again.',
        invalidNumber: 'Capacity must be a positive whole number.',
        duplicateId: 'Model IDs must be unique.',
        emptyId: 'A model ID cannot be empty.',
        emptyModels: 'At least one model is required.',
        inputRequired: 'At least one input type is required.',
        keyGeminiRequired: 'The Gemini API protocol needs an API key.',
        invalidUrl: 'The endpoint must be an absolute HTTP(S) URL without a query, fragment, or credentials.',
        invalidRoute: 'Provider IDs use lowercase letters, digits, and hyphens, and start with a letter.',
        routeTaken: 'That Provider ID already exists.',
        catalogRoute: 'That ID belongs to an installed provider. Add it as a built-in provider instead.',
        notRemovable: 'This provider cannot be removed from the user layer.',
        deleteProvider: 'Delete provider',
        deleteTitle: 'Delete {name}',
        deleteHint: 'This removes the provider configuration and its model list from the user layer. The installed catalog itself is untouched.',
        deleteKeyToo: 'Also delete the saved API key',
        deleteConfirm: 'Delete',
        deleting: 'Deleting\u2026',
        addTitle: 'Add provider',
        addBuiltin: 'Built-in provider',
        addCustom: 'Custom API',
        addBuiltinHint: 'Choose an installed provider that is not configured yet. Sync its models right after adding it.',
        addCustomHint: 'Connect a relay, company gateway, or a provider absent from the catalog. Fetch the model list from the endpoint or enter an ID by hand.',
        providerId: 'Provider ID',
        providerIdHint: 'Permanent: requests, sessions, and credential references use it.',
        chooseBuiltin: 'Choose a provider',
        noAvailable: 'No unconfigured built-in providers are available.',
        add: 'Add',
        adding: 'Adding\u2026',
        create: 'Create',
        creating: 'Creating\u2026',
        fetchModels: 'Fetch models',
        fetching: 'Fetching\u2026',
        manualModel: 'Manual model ID',
        manualModelHint: 'If the endpoint does not list models, enter one ID here.',
        selectedModels: 'Selected models',
        modelsFound: '{count} models found',
        noCandidates: 'No models fetched yet.',
        customNeedsBase: 'Enter the API base URL.',
        customNeedsRoute: 'Enter a Provider ID.',
        customNeedsModels: 'Select at least one model.',
        close: 'Close',
        back: 'Back',
        source: 'Source',
        sourceEndpoint: 'Endpoint',
        sourceCatalog: 'Catalog',
        sourceConfigured: 'Configured',
        providerError: 'Provider configuration problem: ',
        footerHint: 'Changes are written through the settings service; there is no need to open or edit cordis.patch.yml.',
        refresh: 'Refresh',
        modelCount: '{count}',
        reasoningEffortDefault: 'Provider default',
        noKey: 'No key',
        keyReplace: 'A new key will replace the saved one.',
        keyNew: 'A new key will be saved.',
        selectProviderFirst: 'Select a provider first.',
        unknownProvider: 'This provider is managed by another adapter. Its models are read-only here.',
        deepseekModelReasoning: 'DeepSeek reasoning is controlled once on the route above.',
        inheritedLevels: 'Catalog: {levels}',
        editModel: 'Edit model',
        finishModel: 'Done',
        invalidReasoning: 'Check the reasoning levels.',
        copyId: 'Copy ID',
        copied: 'Copied',
      },
      zh: {
        nav: '模型管理',
        title: '模型管理',
        lede: '统一管理供应商、端点真实提供的模型，以及每个模型的推理档位。修改通过设置服务保存，不需要手动编辑 cordis.patch.yml。',
        loading: '正在读取供应商\u2026',
        loadFailed: '无法读取模型配置',
        retry: '重试',
        requestFailed: '无法连接到本地设置服务。',
        unauthorized: '登录状态已过期，请刷新页面后重试。',
        unreadable: '设置服务返回了无法读取的内容。',
        readOnly: '当前 profile 是只读的。',
        settingsUnavailable: '设置服务不可用，无法保存修改。',
        providers: '供应商',
        searchProviders: '搜索供应商\u2026',
        addProvider: '添加供应商',
        noProviders: '还没有配置供应商。',
        noMatch: '没有匹配的供应商。',
        modelsCount: '{count} 个模型',
        active: '已启用',
        inactive: '未激活',
        account: '账号',
        custom: '自定义',
        catalog: '内置',
        emptyTitle: '选择一个供应商',
        emptyHint: '从左侧选择供应商，或添加一个新的供应商。',
        connection: '连接',
        displayName: '显示名称',
        displayNameHint: '显示在选择器和设置页里的名称。',
        baseUrl: 'API 地址',
        baseUrlPlaceholder: '使用供应商默认地址',
        protocol: 'API 协议',
        protocolCatalog: '由已安装目录决定',
        apiKey: 'API 密钥',
        keySaved: '已保存',
        keyMasked: '已保存 {masked}',
        keyMissing: '未配置',
        providerNeedsKey: '未配置密钥',
        keyFromEnv: '来自环境变量：{source}',
        keyPlaceholder: '输入新密钥（留空保持不变）',
        keyHint: '密钥只写入凭据库；页面只会收到脱敏预览。',
        vaultTitle: '密钥管理',
        vaultHint: '启用的密钥写入凭据库，其余密钥只保存在本浏览器。',
        vaultEmpty: '还没有管理的密钥；上面保存的密钥正在使用。',
        vaultAdd: '添加',
        vaultAddPlaceholder: '粘贴 API 密钥',
        vaultAddLabel: '备注（可选）',
        vaultReveal: '明文',
        vaultHide: '隐藏',
        vaultCopy: '复制',
        vaultCopied: '已复制',
        vaultEdit: '编辑',
        vaultSave: '保存',
        vaultCancel: '取消',
        vaultRemove: '删除',
        vaultTest: '检测',
        vaultTesting: '检测中…',
        vaultActive: '使用中',
        vaultEnable: '启用这把密钥',
        vaultDisable: '停用这把密钥',
        vaultConfirmRemove: '删除这把密钥？',
        vaultNoRef: '该提供商没有可写入的密钥引用。',
        vaultEmptyKey: '密钥不能为空。',
        vaultTestOk: '通过',
        vaultTestFail: '失败',
        vaultManage: '密钥管理',
        vaultSubtitle: '每个供应商可保存多把密钥，切换启用并检测连通性。',
        keyCopy: '复制密钥',
        keyCopied: '已复制',
        keyCopyFailed: '没有可读取的已保存密钥。',
        keyNeedsRestart: '插件的宿主端还是旧版本，重启 DeepSeek Harness 后生效。',
        showKey: '显示',
        hideKey: '隐藏',
        removeKey: '移除已保存密钥',
        removeKeyPending: '应用后会移除已保存的密钥。',
        removeKeyHint: '这会删除该引用对应的密钥值，可能影响共用该引用的其他功能。',
        deepseekEffort: '默认推理强度',
        deepseekEffortHint: 'DeepSeek 由路由统一设置默认强度；模型选择器再按模型提供 off / low / high / max。',
        defaultReasoning: '默认档位',
        defaultReasoningHint: '聊天里选中该供应商的模型时默认使用这一档；只列出所有模型都声明的档位。',
        defaultReasoningNone: '服务商默认',
        providerManaged: '由内置适配器管理',
        accountHint: 'DeepSeek 账号的模型来自账号服务；密钥由登录管理。',
        models: '模型',
        syncModels: '同步模型',
        syncing: '同步中\u2026',
        addModel: '添加模型',
        resetCatalog: '恢复默认目录',
        inherited: '继承内置目录',
        explicit: '手动维护',
        inheritedHint: '当前跟随内置目录。编辑任意模型或同步后会转为显式列表。',
        syncTitle: '同步模型',
        syncTagAll: '全部',
        tagsExpand: '展开分类',
        tagsCollapse: '收起分类',
        syncHint: '从端点读取当前可用模型。默认全选；取消勾选会移除该模型；端点未列出的已配置模型会保留。',
        syncSourceEndpoint: '来源：端点实时列表',
        syncSourceCatalog: '来源：内置目录（端点不可用或未配置密钥）',
        syncSourceProvider: '来源：提供商自己的模型列表',
        syncSelectAll: '全选',
        syncClearAll: '取消全选',
        syncApply: '更新列表',
        syncEmpty: '端点没有返回任何模型。',
        syncFailed: '同步失败',
        syncRemoveAll: '移除全部模型',
        syncRemoveAllConfirm: '确认移除全部',
        syncAdd: '添加模型',
        syncAdded: '已添加',
        keepOneModel: 'DSH 至少需要一个模型；请至少添加一个后再关闭。',
        autoSaveHint: '修改会自动保存。',
        autoSaveOn: '已全部保存',
        autoSaving: '保存中\u2026',
        retrySave: '重试',
        done: '完成',
        manualAdd: '手动添加',
        searchModels: '搜索模型\u2026',
        noModels: '还没有模型。',
        noModelsHint: '点“同步模型”从端点读取，或手动添加模型。',
        modelId: '模型 ID',
        modelName: '显示名称',
        contextWindow: '上下文窗口',
        maxTokens: '最大输出',
        inputTypes: '输入类型',
        capText: '文本',
        capImage: '图片',
        capAudio: '音频',
        capVideo: '视频',
        capDocument: '文档',
        capTool: '工具调用',
        capReasoning: '推理',
        proxyTitle: '代理',
        proxyHint: '该供应商的模型请求走此代理；关闭则直连。',
        proxyProtocol: '代理协议',
        proxyHost: '代理地址',
        proxyPort: '代理端口',
        proxyTest: '测试代理',
        proxyTestOk: '代理可用',
        proxyTestFail: '代理不可用',
        inputTypesCatalogHint: 'DSH 的消息内容只支持文本与图片；音频、视频、文档来自模型目录，仅作展示。',
        text: '文本',
        image: '图片',
        reasoning: '推理档位',
        reasoningInherited: '继承',
        reasoningCustom: '自定义',
        reasoningOff: '不声明',
        reasoningInheritHint: '继承已安装目录或端点的默认推理能力。',
        reasoningOffHint: '不声明推理档位，由端点默认值决定。',
        reasoningCustomHint: '声明这个模型可选的档位，并指定每个档位发送的 API 值。',
        reasoningLevels: '可选档位',
        reasoningLevel: '档位',
        reasoningValue: 'API 值',
        reasoningOffValue: '留空表示不发送',
        reasoningGeminiHint: 'Gemini 只接受 minimal、low、medium、high，且每个值必须与档位同名；没有 off。',
        reasoningAdd: '添加档位',
        probeLevels: '探测档位',
        probing: '探测中…',
        probingHint: '正在逐个发送最小请求，最多需要一分钟。',
        probeNeedModel: '请先填写模型 ID。',
        probeLevelsHint: '会为每个候选档位发送一次最小请求，可能产生少量 token 费用。',
        probeFailed: '探测失败',
        retryProbe: '重试探测',
        probeResults: '探测结果',
        probeDeclared: '适配器已知：',
        probeAccepted: '可用',
        probeRejected: '不可用',
        probeApply: '使用可用档位',
        probeCostHint: '每档发送一条真实请求，思考令牌会计入你的账单。',
        probeTokens: '思考 {count} tok',
        reasoningRemove: '删除档位',
        reasoningRequired: '至少保留一个 off 以外的档位。',
        reasoningValueRequired: '每个档位都需要一个非空 API 值。',
        edit: '编辑',
        collapse: '收起',
        removeModel: '删除模型',
        modelIdLocked: '已有模型 ID 不能修改，请删除后重建。',
        modelSourceConfigured: '已配置',
        modelSourceCatalog: '目录',
        modelSourceEndpoint: '端点',
        modelSourceManual: '手动',
        newModel: '新模型',
        save: '应用',
        saving: '应用中\u2026',
        saved: '已应用',
        cancel: '取消',
        unsaved: '有未保存的修改',
        discardDraft: '当前供应商有未保存的修改，确定放弃并切换吗？',
        saveFailed: '应用修改失败',
        conflict: '配置已被其他页面修改，已重新加载；请检查后重试。',
        invalidNumber: '容量必须是正整数。',
        duplicateId: '模型 ID 不能重复。',
        emptyId: '模型 ID 不能为空。',
        emptyModels: '至少需要一个模型。',
        inputRequired: '至少需要一种输入类型。',
        keyGeminiRequired: 'Gemini 协议需要 API 密钥。',
        invalidUrl: 'API 地址必须是合法 HTTP(S) URL，且不能包含查询、片段或凭据。',
        invalidRoute: 'Provider ID 只能是小写字母、数字和连字符，且以字母开头。',
        routeTaken: '这个 Provider ID 已存在。',
        catalogRoute: '这个 ID 属于已安装的提供商，请改用“内置提供商”添加。',
        notRemovable: '这个供应商不能从用户层删除。',
        deleteProvider: '删除供应商',
        deleteTitle: '删除 {name}',
        deleteHint: '这会从用户层移除供应商配置和模型列表；内置目录本身不会被删除。',
        deleteKeyToo: '同时删除已保存的 API 密钥',
        deleteConfirm: '删除',
        deleting: '删除中\u2026',
        addTitle: '添加供应商',
        addBuiltin: '内置提供商',
        addCustom: '自定义 API',
        addBuiltinHint: '从已安装但尚未配置的提供商里选择一个；添加后可立即同步模型。',
        addCustomHint: '连接中转站、公司网关或目录里不存在的提供商。可以从端点获取模型，也可以手动填写模型 ID。',
        providerId: 'Provider ID',
        providerIdHint: '创建后不可修改；请求、会话和凭据引用都会使用它。',
        chooseBuiltin: '选择提供商',
        noAvailable: '没有可添加的内置提供商。',
        add: '添加',
        adding: '添加中\u2026',
        create: '创建',
        creating: '创建中\u2026',
        fetchModels: '获取模型',
        fetching: '获取中\u2026',
        manualModel: '手动模型 ID',
        manualModelHint: '如果端点没有返回列表，可以在这里填一个模型 ID。',
        selectedModels: '已选模型',
        modelsFound: '发现 {count} 个模型',
        noCandidates: '还没有获取模型。',
        customNeedsBase: '请填写 API 地址。',
        customNeedsRoute: '请填写 Provider ID。',
        customNeedsModels: '至少选择一个模型。',
        close: '关闭',
        back: '返回',
        source: '来源',
        sourceEndpoint: '端点',
        sourceCatalog: '目录',
        sourceConfigured: '已配置',
        providerError: '供应商配置有问题：',
        footerHint: '所有修改通过设置服务写入 DSH profile；不需要打开或编辑 cordis.patch.yml。',
        refresh: '刷新',
        modelCount: '{count}',
        reasoningEffortDefault: '提供方默认',
        noKey: '无密钥',
        keyReplace: '新密钥会替换已保存的密钥。',
        keyNew: '将保存一个新密钥。',
        selectProviderFirst: '请先选择一个供应商。',
        unknownProvider: '这个供应商由其他适配器管理，这里只能查看模型。',
        deepseekModelReasoning: 'DeepSeek 的推理档位由上方路由统一控制。',
        inheritedLevels: '目录：{levels}',
        editModel: '编辑模型',
        finishModel: '完成',
        invalidReasoning: '请检查推理档位。',
        copyId: '复制 ID',
        copied: '已复制',
      },
    }

    const STYLES = `
.mm-page { display:flex; flex-direction:column; gap:18px; box-sizing:border-box; height:100%; min-height:0; overflow:hidden; padding:2px 2px 8px; max-width:100%; color:var(--dsw-alias-label-primary); }
.mm-page { --mm-line:color-mix(in srgb, var(--dsw-alias-label-secondary) 34%, transparent); --mm-line-strong:color-mix(in srgb, var(--dsw-alias-label-secondary) 50%, transparent); }
.mm-page *, .mm-modal * { box-sizing:border-box; }
.mm-head { display:flex; flex-direction:column; gap:6px; }
.mm-title { margin:0; font-size:16px; line-height:24px; font-weight:500; }
.mm-lede { margin:0; font-size:13px; line-height:20px; color:var(--dsw-alias-label-secondary); }
.mm-banner { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:9px 12px; border:0.5px solid var(--mm-line); border-radius:10px; background:var(--dsw-alias-bg-layer-2); font-size:12px; line-height:18px; color:var(--dsw-alias-label-secondary); }
.mm-banner.error { border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); color:var(--dsw-alias-state-error-primary); }
.mm-banner.success { border-color:color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent); color:var(--dsw-alias-state-success-primary); }
.mm-shell { display:grid; grid-template-columns:clamp(180px, 22%, 240px) minmax(0, 1fr); gap:12px; align-items:stretch; flex:1 1 auto; min-height:0; overflow:hidden; }
.mm-sidebar { min-width:0; min-height:0; height:100%; display:flex; flex-direction:column; gap:10px; padding:10px; border:0.5px solid var(--mm-line); border-radius:14px; background:var(--dsw-alias-bg-layer-1); }
.mm-side-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.mm-side-title { font-size:12px; line-height:18px; font-weight:500; color:var(--dsw-alias-label-secondary); text-transform:uppercase; letter-spacing:.04em; }
.mm-search { position:relative; }
.mm-search svg { position:absolute; left:9px; top:50%; transform:translateY(-50%); color:var(--dsw-alias-label-secondary); pointer-events:none; }
.mm-search .mm-input { width:100%; height:34px; padding-left:30px; }
.mm-provider-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:3px; flex:1 1 auto; min-height:0; max-height:none; overflow:auto; overscroll-behavior:contain; }
.mm-provider { width:100%; display:flex; align-items:center; gap:9px; padding:8px; border:0.5px solid transparent; border-radius:10px; background:transparent; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.mm-provider:hover { background:var(--dsw-alias-bg-layer-2); }
.mm-provider.is-selected { background:var(--dsw-alias-bg-layer-2); border-color:var(--mm-line); }
.mm-provider-copy { min-width:0; flex:1 1 auto; display:flex; flex-direction:column; gap:1px; }
.mm-provider-name { font-size:13px; line-height:19px; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.mm-provider-id { font-size:11px; line-height:16px; color:var(--dsw-alias-label-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.mm-provider-count { flex:none; font-size:11px; line-height:16px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.mm-mark { flex:none; display:inline-flex; align-items:center; justify-content:center; border-radius:9px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2); border:0.5px solid var(--mm-line); overflow:hidden; }
.mm-mark img { display:block; width:64%; height:64%; object-fit:contain; }
.mm-tone-0 { color:var(--dsw-alias-brand-primary); }
.mm-tone-1 { color:var(--dsw-alias-state-success-primary); }
.mm-tone-2 { color:var(--dsw-alias-state-warn-primary); }
.mm-tone-3 { color:var(--dsw-alias-state-error-primary); }
.mm-tone-4 { color:var(--dsw-alias-label-primary); }
.mm-tone-5 { color:var(--dsw-alias-label-secondary); }
.mm-dot { flex:none; width:7px; height:7px; border-radius:50%; background:var(--dsw-alias-state-idle-primary); }
.mm-dot.on { background:var(--dsw-alias-state-success-primary); }
.mm-dot.warn { background:var(--dsw-alias-state-warn-primary); }
.mm-dot.off { background:var(--dsw-alias-state-idle-primary); }
.mm-side-add { width:100%; height:34px; }
.mm-detail { display:flex; flex-direction:column; gap:16px; min-width:0; min-height:0; height:100%; overflow-y:auto; overscroll-behavior:contain; padding-right:2px; }
.mm-card { display:flex; flex-direction:column; gap:14px; padding:16px; border:0.5px solid var(--mm-line); border-radius:14px; background:var(--dsw-alias-bg-layer-1); }
.mm-card-head { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
.mm-card-title { margin:0; font-size:14px; line-height:20px; font-weight:500; }
.mm-card-meta { font-size:12px; line-height:18px; color:var(--dsw-alias-label-secondary); }
.mm-actions { display:flex; align-items:center; gap:6px; margin-left:auto; flex-wrap:wrap; }
.mm-detail-head { display:flex; align-items:flex-start; gap:12px; flex-wrap:wrap; }
.mm-detail-identity { display:flex; align-items:center; gap:10px; min-width:0; }
.mm-detail-name { font-size:15px; line-height:23px; font-weight:500; }
.mm-detail-id { font-size:12px; line-height:18px; color:var(--dsw-alias-label-secondary); }
.mm-tags { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
.mm-tag { display:inline-flex; align-items:center; gap:3px; padding:1px 6px; border:0.5px solid var(--mm-line-strong); border-radius:999px; font-size:11px; line-height:16px; color:var(--dsw-alias-label-secondary); white-space:nowrap; }
.mm-tag.brand { color:var(--dsw-alias-brand-primary); border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent); }
.mm-tag.success { color:var(--dsw-alias-state-success-primary); border-color:color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent); }
.mm-tag.warn { color:var(--dsw-alias-state-warn-primary); border-color:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, transparent); }
.mm-tag.error { color:var(--dsw-alias-state-error-primary); border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); }
.mm-field { display:flex; flex-direction:column; gap:5px; min-width:0; }
.mm-label { font-size:12px; line-height:18px; font-weight:500; color:var(--dsw-alias-label-secondary); }
.mm-hint { margin:0; font-size:11px; line-height:17px; color:var(--dsw-alias-label-secondary); }
.mm-error { margin:0; font-size:12px; line-height:18px; color:var(--dsw-alias-state-error-primary); }
.mm-success { margin:0; font-size:12px; line-height:18px; color:var(--dsw-alias-state-success-primary); }
.mm-input, .mm-select { width:100%; min-width:0; height:34px; padding:0 10px; border:0.5px solid var(--mm-line-strong); border-radius:9px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; line-height:18px; outline:none; }
.mm-input::placeholder { color:var(--dsw-alias-label-secondary); }
.mm-input:focus, .mm-select:focus { border-color:var(--dsw-alias-brand-primary); box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.mm-input:disabled, .mm-select:disabled { opacity:.55; cursor:default; }
.mm-select { appearance:none; -webkit-appearance:none; padding-right:30px; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23888f96' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); background-repeat:no-repeat; background-position:right 18px center; background-size:14px 14px; }
.mm-grid2 { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; }
.mm-grid3 { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:12px; }
.mm-key-row { display:flex; gap:6px; align-items:center; }
.mm-key-row .mm-input { flex:1 1 auto; }
.mm-key-status { display:flex; align-items:center; gap:6px; flex-wrap:wrap; font-size:11px; line-height:17px; color:var(--dsw-alias-label-secondary); }
.mm-button { box-sizing:border-box; display:inline-flex; align-items:center; justify-content:center; gap:5px; height:32px; padding:0 11px; border:0.5px solid var(--mm-line-strong); border-radius:9px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; line-height:18px; cursor:pointer; white-space:nowrap; }
.mm-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
.mm-button:disabled { opacity:.45; cursor:default; }
.mm-button.primary { background:var(--dsw-alias-brand-primary); border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-label-primary-foreground); }
.mm-button.primary:hover:not(:disabled) { background:var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary)); }
.mm-button.ghost { border-color:transparent; color:var(--dsw-alias-label-secondary); }
.mm-button.ghost:hover:not(:disabled) { color:var(--dsw-alias-label-primary); }
.mm-button.danger { border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color:var(--dsw-alias-state-error-primary); }
.mm-button.danger:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.mm-button.small { height:27px; padding:0 8px; font-size:11px; }
.mm-icon-button { display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; padding:0; border:0.5px solid transparent; border-radius:8px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
.mm-icon-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.mm-icon-button:disabled { opacity:.4; cursor:default; }
.mm-models { display:flex; flex-direction:column; gap:8px; }
.mm-model { border:0.5px solid var(--mm-line); border-radius:11px; background:var(--dsw-alias-bg-layer-2); overflow:hidden; }
.mm-model-head { display:flex; align-items:center; gap:9px; flex-wrap:wrap; padding:9px 10px; }
.mm-model-main { min-width:0; flex:1 1 130px; display:flex; flex-direction:column; gap:2px; }
.mm-model-name { font-size:13px; line-height:19px; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mm-model-id { font-size:11px; line-height:16px; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mm-model-desc { font-size:11px; line-height:16px; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mm-model-badges { display:flex; align-items:center; gap:4px; flex-wrap:wrap; justify-content:flex-end; margin-left:auto; }
.mm-model-body { border-top:0.5px solid var(--mm-line); padding:12px; display:flex; flex-direction:column; gap:12px; background:var(--dsw-alias-bg-layer-1); }
.mm-model-foot { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.mm-reasoning { display:flex; flex-direction:column; gap:8px; border:0.5px solid var(--mm-line); border-radius:10px; padding:10px; background:var(--dsw-alias-bg-layer-2); }
.mm-reasoning-head { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
.mm-reasoning-row { display:grid; grid-template-columns:minmax(110px, 1fr) minmax(90px, 1fr) 28px; gap:6px; align-items:center; }
.mm-reasoning-value { width:100%; }
.mm-reasoning-empty { font-size:11px; line-height:17px; color:var(--dsw-alias-label-secondary); }
.mm-probe { display:flex; flex-direction:column; gap:7px; border-top:0.5px solid var(--mm-line); padding-top:8px; }
.mm-probe-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.mm-probe-list { display:flex; flex-direction:column; gap:4px; }
.mm-probe-row { display:grid; grid-template-columns:64px 15px minmax(0, 1fr); align-items:center; gap:6px; min-width:0; font-size:11px; line-height:17px; }
.mm-probe-row.is-ok { color:var(--dsw-alias-state-success-primary); }
.mm-probe-row.is-no { color:var(--dsw-alias-label-tertiary); }
.mm-probe-level { font-weight:600; color:var(--dsw-alias-label-primary); }
.mm-probe-note { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mm-probe-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.mm-probe-button { margin-left:auto; }
.mm-empty { display:flex; flex-direction:column; align-items:center; gap:8px; padding:28px 16px; text-align:center; color:var(--dsw-alias-label-secondary); }
.mm-empty-title { font-size:14px; line-height:20px; color:var(--dsw-alias-label-primary); }
.mm-empty-text { margin:0; font-size:12px; line-height:18px; max-width:340px; }
.mm-footer { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding-top:2px; }
.mm-footer-note { flex:1 1 220px; font-size:11px; line-height:17px; color:var(--dsw-alias-label-secondary); }
.mm-modal-backdrop { position:fixed; inset:0; z-index:1200; display:flex; align-items:center; justify-content:center; padding:24px; background:var(--dsw-alias-bg-mask-1, color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent)); backdrop-filter:var(--dsw-mask-blur, blur(2px)); }
.mm-modal { display:flex; flex-direction:column; width:min(560px, 100%); max-height:min(82vh, 760px); border:0.5px solid var(--mm-line); border-radius:16px; background:var(--dsw-alias-bg-layer-1); box-shadow:0 18px 60px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); }
.mm-modal.wide { width:min(720px, 100%); }
.mm-modal-head { display:flex; align-items:center; gap:10px; padding:15px 18px 10px; }
.mm-modal-title { margin:0; flex:1 1 auto; font-size:14px; line-height:20px; font-weight:500; }
.mm-modal-body { display:flex; flex-direction:column; gap:12px; padding:0 18px 12px; overflow:auto; }
.mm-modal-foot { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:10px 18px 16px; border-top:0.5px solid var(--mm-line); }
.mm-option { display:flex; align-items:center; gap:9px; padding:7px 8px; border:0.5px solid transparent; border-radius:9px; cursor:pointer; }
.mm-option:hover { background:var(--dsw-alias-bg-layer-2); }
.mm-option.is-selected { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.mm-option input { width:14px; height:14px; accent-color:var(--dsw-alias-brand-primary); }
.mm-option-copy { min-width:0; flex:1 1 auto; display:flex; flex-direction:column; gap:1px; }
.mm-option-name { font-size:12px; line-height:18px; }
.mm-option-id { font-size:10px; line-height:15px; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mm-option-meta { flex:none; font-size:10px; color:var(--dsw-alias-label-secondary); }
.mm-candidate-list { display:flex; flex-direction:column; gap:2px; max-height:280px; overflow:auto; margin:0; padding:0; list-style:none; }
.mm-segmented { display:inline-flex; padding:2px; border:0.5px solid var(--mm-line-strong); border-radius:9px; background:var(--dsw-alias-bg-layer-2); }
.mm-segmented button { border:0; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; line-height:18px; padding:5px 10px; border-radius:7px; cursor:pointer; }
.mm-segmented button[aria-selected="true"] { background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); box-shadow:0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); }
.mm-tab-panel { display:flex; flex-direction:column; gap:12px; }
.mm-check { display:inline-flex; align-items:center; gap:6px; font-size:12px; color:var(--dsw-alias-label-secondary); }
.mm-check input { accent-color:var(--dsw-alias-brand-primary); }
.mm-spinner { width:14px; height:14px; border:2px solid color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); border-top-color:var(--dsw-alias-brand-primary); border-radius:50%; animation:mm-spin .8s linear infinite; }
@keyframes mm-spin { to { transform:rotate(360deg); } }
.mm-drawer-layer { position:fixed; inset:0; z-index:1300; overflow:hidden; pointer-events:none; }
.mm-drawer-mask { position:absolute; inset:0; background:var(--dsw-alias-bg-mask-1, color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent)); backdrop-filter:var(--dsw-mask-blur, blur(2px)); pointer-events:auto; }
.mm-drawer { position:absolute; top:0; right:0; bottom:0; width:min(440px, 100%); display:flex; flex-direction:column; border-left:0.5px solid var(--mm-line); background:var(--dsw-alias-bg-layer-2); box-shadow:-18px 0 48px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); pointer-events:auto; will-change:transform; }
.mm-drawer.wide { width:min(560px, 100%); }
.mm-drawer-layer.is-ready .mm-drawer { animation:mm-drawer-in .24s cubic-bezier(.2,.8,.2,1) both; }
.mm-drawer-layer.is-ready .mm-drawer-mask { animation:mm-fade-in .16s ease-out both; }
.mm-drawer-head { display:flex; align-items:flex-start; gap:10px; padding:18px 18px 12px; border-bottom:0.5px solid var(--mm-line); }
.mm-drawer-title-wrap { min-width:0; flex:1 1 auto; display:flex; flex-direction:column; gap:2px; }
.mm-drawer-title { margin:0; font-size:15px; line-height:22px; font-weight:500; }
.mm-drawer-subtitle { margin:0; font-size:11px; line-height:17px; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mm-drawer-body { flex:1 1 auto; min-height:0; overflow:auto; padding:16px 18px; display:flex; flex-direction:column; gap:14px; }
.mm-drawer-foot { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:12px 18px 16px; border-top:0.5px solid var(--mm-line); }
.mm-model-actions { display:inline-flex; align-items:center; gap:2px; flex:none; }
.mm-drawer .mm-model-body { border:0; padding:0; background:transparent; }
@keyframes mm-drawer-in { from { transform:translateX(100%); } to { transform:translateX(0); } }
@keyframes mm-fade-in { from { opacity:0; } to { opacity:1; } }
@media (max-width: 520px) {
  .mm-drawer, .mm-drawer.wide { width:100vw; }
}
@media (max-width: 720px) {
  .mm-page { height:auto; min-height:0; overflow:visible; }
  .mm-shell { grid-template-columns:1fr; overflow:visible; }
  .mm-sidebar { height:auto; }
  .mm-provider-list { max-height:230px; }
  .mm-detail { height:auto; overflow:visible; padding-right:0; }
  .mm-grid2, .mm-grid3 { grid-template-columns:1fr; }
}
`

    /** Global shell adjustment: the Settings panel gets more room while this plugin is active. */
    const GLOBAL_STYLES = `
@media (min-width: 768px) {
  [data-shortcut-modal="settings"],
  [role="dialog"][data-shortcut-modal="settings"] {
    width:calc(100vw - 48px) !important;
    max-width:calc(100vw - 48px) !important;
    height:min(920px, calc(100vh - 2 * max(24px, var(--dsh-frame-overlay-top, 24px)))) !important;
  }
  [data-shortcut-modal="settings"] > div:last-child > *,
  [data-shortcut-modal="settings"] > div:last-child > * > *,
  [data-shortcut-modal="settings"] > div:last-child > * > * > *,
  [data-shortcut-modal="settings"] > div:last-child > * > * > * > * {
    max-width:none !important;
  }
}
`

    const PROVIDER_LOGOS = {
      deepseek: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjNTc4NkZFIiByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+RGVlcFNlZWs8L3RpdGxlPjxwYXRoIGQ9Ik0yMy43NDggNC42NTFjLS4yNTQtLjEyNC0uMzY0LjExMy0uNTEyLjIzMy0uMDUxLjA0LS4wOTQuMDktLjEzNy4xMzctLjM3Mi4zOTctLjgwNi42NTctMS4zNzMuNjI2LS44MjktLjA0Ni0xLjUzNy4yMTQtMi4xNjMuODQ4LS4xMzMtLjc4Mi0uNTc1LTEuMjQ4LTEuMjQ3LTEuNTQ4LS4zNTItLjE1NS0uNzA4LS4zMTEtLjk1NS0uNjUtLjE3Mi0uMjQtLjIxOS0uNTA5LS4zMDUtLjc3NC0uMDU1LS4xNi0uMTEtLjMyMy0uMjkzLS4zNS0uMi0uMDMxLS4yNzguMTM2LS4zNTYuMjc2LS4zMTMuNTcyLS40MzQgMS4yMDItLjQyMiAxLjg0LjAyNyAxLjQzNi42MzMgMi41OCAxLjgzOCAzLjM5My4xMzcuMDk0LjE3Mi4xODcuMTI5LjMyMy0uMDgyLjI4LS4xOC41NTMtLjI2Ni44MzMtLjA1NS4xNzktLjEzNy4yMTgtLjMyOC4xNGE1LjUgNS41IDAgMCAxLTEuNzM3LTEuMTc5Yy0uODU3LS44MjgtMS42MzEtMS43NDMtMi41OTctMi40NmExMiAxMiAwIDAgMC0uNjg5LS40N2MtLjk4NS0uOTU3LjEzLTEuNzQzLjM4Ny0xLjgzNi4yNy0uMDk4LjA5NC0uNDMzLS43NzgtLjQyOC0uODcyLjAwMy0xLjY3LjI5NS0yLjY4Ny42ODVhMyAzIDAgMCAxLS40NjUuMTM2IDkuNiA5LjYgMCAwIDAtMi44ODMtLjEwMWMtMS44ODUuMjEtMy4zOSAxLjEtNC40OTcgMi42MjJDLjA4MiA4Ljc3Ni0uMjMxIDEwLjg1NC4xNTIgMTMuMDJjLjQwMyAyLjI4NCAxLjU2OCA0LjE3NSAzLjM2IDUuNjUzIDEuODU3IDEuNTMzIDMuOTk3IDIuMjg0IDYuNDM4IDIuMTQgMS40ODItLjA4NSAzLjEzMi0uMjg0IDQuOTk0LTEuODYuNDcuMjM0Ljk2Mi4zMjggMS43OC4zOTguNjI5LjA1OCAxLjIzNS0uMDMxIDEuNzA1LS4xMjkuNzM1LS4xNTUuNjg0LS44MzYuNDE4LS45NjEtMi4xNTUtMS4wMDQtMS42ODItLjU5NS0yLjExMi0uOTI2IDEuMDk1LTEuMjk1IDIuNzY4LTMuNTk4IDMuMjg0LTYuNzMzLjA1LS4zNDYuMTE1LS44MzQuMTA4LTEuMTE0LS4wMDQtLjE3MS4wMzUtLjIzOC4yMy0uMjU3YTQuMiA0LjIgMCAwIDAgMS41NDUtLjQ3NWMxLjM5Ny0uNzYzIDEuOTYtMi4wMTYgMi4wOTMtMy41MTcuMDItLjIzLS4wMDQtLjQ2Ny0uMjQ3LS41ODhNMTEuNTggMTguMTY4Yy0yLjA4OC0xLjY0Mi0zLjEwMS0yLjE4My0zLjUyLTIuMTYtLjM5LjAyNC0uMzIuNDcyLS4yMzQuNzYzLjA5LjI4OC4yMDcuNDg3LjM3MS43NC4xMTQuMTY3LjE5Mi40MTYtLjExMy42MDMtLjY3My40MTYtMS44NDItLjE0LTEuODk3LS4xNjgtMS4zNjEtLjgwMS0yLjUtMS44Ni0zLjMwMS0zLjMwNi0uNzc1LTEuMzkzLTEuMjI1LTIuODg4LTEuMjk5LTQuNDgyLS4wMi0uMzg1LjA5NC0uNTIyLjQ3Ny0uNTkyYTQuNyA0LjcgMCAwIDEgMS41My0uMDM4YzIuMTMxLjMxMSAzLjk0NiAxLjI2NCA1LjQ2NyAyLjc3NC44NjguODYgMS41MjUgMS44ODcgMi4yMDIgMi44OS43MiAxLjA2NiAxLjQ5NCAyLjA4MiAyLjQ4IDIuOTE1LjM0OC4yOTEuNjI2LjUxMy44OTIuNjc3LS44MDIuMDktMi4xNC4xMDktMy4wNTUtLjYxNXptMS4wMDEtNi40NGEuMzA2LjMwNiAwIDAgMSAuNDE1LS4yODcuMy4zIDAgMCAxIC4xMTMuMDc0LjMuMyAwIDAgMSAuMDg2LjIxNGMwIC4xNy0uMTM2LjMwNy0uMzA4LjMwN2EuMzAzLjMwMyAwIDAgMS0uMzA2LS4zMDdtMy4xMSAxLjU5NmMtLjIuMDgxLS40LjE1MS0uNTkxLjE2YTEuMjUgMS4yNSAwIDAgMS0uNzk4LS4yNTRjLS4yNzQtLjIzLS40Ny0uMzU4LS41NTEtLjc1OGExLjcgMS43IDAgMCAxIC4wMTUtLjU4OGMuMDctLjMyNy0uMDA3LS41MzctLjIzOC0uNzI3LS4xODgtLjE1Ni0uNDI2LS4xOTktLjY4OS0uMTk5YS42LjYgMCAwIDEtLjI1NC0uMDc4LjI1My4yNTMgMCAwIDEtLjExNC0uMzU4IDEgMSAwIDAgMSAuMTkyLS4yMWMuMzU2LS4yMDIuNzY3LS4xMzYgMS4xNDYuMDE2LjM1Mi4xNDQuNjE4LjQwOCAxLjAwMS43ODIuMzkyLjQ1MS40NjIuNTc2LjY4NS45MTUuMTc2LjI2NC4zMzYuNTM2LjQ0Ni44NDguMDY2LjE5NC0uMDIuMzUzLS4yNS40NSIvPjwvc3ZnPg==',
      moonshot: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjMDAwMDAwIiByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+TW9vbnNob3QgQUk8L3RpdGxlPjxwYXRoIGQ9Im0xLjA1MyAxNi45MSA5LjUzOCAyLjU1YTIxIDIwLjk4MSAwIDAgMCAuMDYgMi4wMzFsNS45NTYgMS41OTJhMTIgMTEuOTkgMCAwIDEtMTUuNTU0LTYuMTcybS0xLjAyLTUuNzkgMTEuMzUyIDMuMDM1YTIxIDIwLjk4MSAwIDAgMC0uNDY5IDIuMDFsMTAuODE3IDIuODlhMTIgMTEuOTkgMCAwIDEtMS44NDUgMi4wMDRMLjY1OCAxNS45MThhMTIgMTEuOTkgMCAwIDEtLjYyNS00Ljc5Nm0xLjU5My01LjE0NkwxMy41NzMgOS4xN2EyMSAyMC45ODEgMCAwIDAtMS4wMSAxLjg3NGwxMS4yOTcgMy4wMmEyMSAyMC45ODEgMCAwIDEtLjY3IDIuMzYybC0xMS41NS0zLjA4N0wuMTI1IDEwLjI2YTEyIDExLjk5IDAgMCAxIDEuNDk5LTQuMjg1Wk02LjA2NyAxLjU4bDExLjI4NSAzLjAxNmEyMSAyMC45ODEgMCAwIDAtMS42ODggMS43MTlsNy44MjQgMi4wOTFhMjEgMjAuOTgxIDAgMCAxIC41MTMgMi42NjRMMi4xMDcgNS4yMThhMTIgMTEuOTkgMCAwIDEgMy45Ni0zLjYzOE0yMS42OCA0Ljg2NiA3LjIyMiAxLjAwM0ExMiAxMS45OSAwIDAgMSAyMS42OCA0Ljg2NiIvPjwvc3ZnPg==',
      anthropic: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjMTkxOTE5IiByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+QW50aHJvcGljPC90aXRsZT48cGF0aCBkPSJNMTcuMzA0MSAzLjU0MWgtMy42NzE4bDYuNjk2IDE2LjkxOEgyNFptLTEwLjYwODIgMEwwIDIwLjQ1OWgzLjc0NDJsMS4zNjkzLTMuNTUyN2g3LjAwNTJsMS4zNjkzIDMuNTUyOGgzLjc0NDJMMTAuNTM2MyAzLjU0MDlabS0uMzcxMiAxMC4yMjMyIDIuMjkxNC01Ljk0NTYgMi4yOTE0IDUuOTQ1NloiLz48L3N2Zz4=',
      openai: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjMTBBMzdGIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+T3BlbkFJPC90aXRsZT48cGF0aCBkPSJNOS4yMDUgOC42NTh2LTIuMjZjMC0uMTkuMDcyLS4zMzMuMjM4LS40MjhsNC41NDMtMi42MTZjLjYxOS0uMzU3IDEuMzU2LS41MjMgMi4xMTctLjUyMyAyLjg1NCAwIDQuNjYyIDIuMjEyIDQuNjYyIDQuNTY2IDAgLjE2NyAwIC4zNTctLjAyNC41NDdsLTQuNzEtMi43NTlhLjc5Ny43OTcgMCAwMC0uODU2IDBsLTUuOTcgMy40NzN6bTEwLjYwOSA4LjhWMTIuMDZjMC0uMzMzLS4xNDMtLjU3LS40MjktLjczN2wtNS45Ny0zLjQ3MyAxLjk1LTEuMTE4YS40MzMuNDMzIDAgMDEuNDc2IDBsNC41NDMgMi42MTdjMS4zMDkuNzYgMi4xODkgMi4zNzggMi4xODkgMy45NDggMCAxLjgwOC0xLjA3IDMuNDczLTIuNzYgNC4xNjN6TTcuODAyIDEyLjcwM2wtMS45NS0xLjE0MmMtLjE2Ny0uMDk1LS4yMzktLjIzOC0uMjM5LS40MjhWNS44OTljMC0yLjU0NSAxLjk1LTQuNDcyIDQuNTkxLTQuNDcyIDEgMCAxLjkyNy4zMzMgMi43MTIuOTI4TDguMjMgNS4wNjdjLS4yODUuMTY2LS40MjguNDA0LS40MjguNzM3djYuODk4ek0xMiAxNS4xMjhsLTIuNzk1LTEuNTd2LTMuMzNMMTIgOC42NThsMi43OTUgMS41N3YzLjMzTDEyIDE1LjEyOHptMS43OTYgNy4yM2MtMSAwLTEuOTI3LS4zMzItMi43MTItLjkyN2w0LjY4Ni0yLjcxMmMuMjg1LS4xNjYuNDI4LS40MDQuNDI4LS43Mzd2LTYuODk4bDEuOTc0IDEuMTQyYy4xNjcuMDk1LjIzOC4yMzguMjM4LjQyOHY1LjIzM2MwIDIuNTQ1LTEuOTc0IDQuNDcyLTQuNjE0IDQuNDcyem0tNS42MzctNS4zMDNsLTQuNTQ0LTIuNjE3Yy0xLjMwOC0uNzYxLTIuMTg4LTIuMzc4LTIuMTg4LTMuOTQ4QTQuNDgyIDQuNDgyIDAgMDE0LjIxIDYuMzI3djUuNDIzYzAgLjMzMy4xNDMuNTcxLjQyOC43MzhsNS45NDcgMy40NDktMS45NSAxLjExOGEuNDMyLjQzMiAwIDAxLS40NzYgMHptLS4yNjIgMy45Yy0yLjY4OCAwLTQuNjYyLTIuMDIxLTQuNjYyLTQuNTE5IDAtLjE5LjAyNC0uMzguMDQ3LS41N2w0LjY4NiAyLjcxYy4yODYuMTY3LjU3MS4xNjcuODU2IDBsNS45Ny0zLjQ0OHYyLjI2YzAgLjE5LS4wNy4zMzMtLjIzNy40MjhsLTQuNTQzIDIuNjE2Yy0uNjE5LjM1Ny0xLjM1Ni41MjMtMi4xMTcuNTIzem01Ljg5OSAyLjgzYTUuOTQ3IDUuOTQ3IDAgMDA1LjgyNy00Ljc1NkMyMi4yODcgMTguMzM5IDI0IDE1Ljg0IDI0IDEzLjI5NmMwLTEuNjY1LS43MTMtMy4yODItMS45OTgtNC40NDguMTE5LS41LjE5LS45OTkuMTktMS40OTggMC0zLjQwMS0yLjc1OS01Ljk0Ny01Ljk0Ni01Ljk0Ny0uNjQyIDAtMS4yNi4wOTUtMS44OC4zMUE1Ljk2MiA1Ljk2MiAwIDAwMTAuMjA1IDBhNS45NDcgNS45NDcgMCAwMC01LjgyNyA0Ljc1N0MxLjcxMyA1LjQ0NyAwIDcuOTQ1IDAgMTAuNDljMCAxLjY2Ni43MTMgMy4yODMgMS45OTggNC40NDgtLjExOS41LS4xOSAxLS4xOSAxLjQ5OSAwIDMuNDAxIDIuNzU5IDUuOTQ2IDUuOTQ2IDUuOTQ2LjY0MiAwIDEuMjYtLjA5NSAxLjg4LS4zMDlhNS45NiA1Ljk2IDAgMDA0LjE2MiAxLjcxM3oiPjwvcGF0aD48L3N2Zz4=',
      kimi: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPktpbWk8L3RpdGxlPjxwYXRoIGQ9Ik0yMS44NDYgMGExLjkyMyAxLjkyMyAwIDExMCAzLjg0NkgyMC4xNWEuMjI2LjIyNiAwIDAxLS4yMjctLjIyNlYxLjkyM0MxOS45MjMuODYxIDIwLjc4NCAwIDIxLjg0NiAweiIgZmlsbD0iIzE3ODNGRiI+PC9wYXRoPjxwYXRoIGQ9Ik0xMS4wNjUgMTEuMTk5bDcuMjU3LTcuMmMuMTM3LS4xMzYuMDYtLjQxLS4xMTYtLjQxSDE0LjNhLjE2NC4xNjQgMCAwMC0uMTE3LjA1MWwtNy44MiA3Ljc1NmMtLjEyMi4xMi0uMzAyLjAxMy0uMzAyLS4xNzlWMy44MmMwLS4xMjctLjA4My0uMjMtLjE4NS0uMjNIMy4xODZjLS4xMDMgMC0uMTg2LjEwMy0uMTg2LjIzVjE5Ljc3YzAgLjEyOC4wODMuMjMuMTg2LjIzaDIuNjljLjEwMyAwIC4xODYtLjEwMi4xODYtLjIzdi0zLjI1YzAtLjA2OS4wMjUtLjEzNS4wNjktLjE3OGwyLjQyNC0yLjQwNmEuMTU4LjE1OCAwIDAxLjIwNS0uMDIzbDYuNDg0IDQuNzcyYTcuNjc3IDcuNjc3IDAgMDAzLjQ1MyAxLjI4M2MuMTA4LjAxMi4yLS4wOTUuMi0uMjN2LTMuMDZjMC0uMTE3LS4wNy0uMjEyLS4xNjQtLjIyN2E1LjAyOCA1LjAyOCAwIDAxLTIuMDI3LS44MDdsLTUuNjEzLTQuMDY0Yy0uMTE3LS4wNzgtLjEzMi0uMjc5LS4wMjgtLjM4MXoiIGZpbGw9IiNFOEU4RTgiPjwvcGF0aD48L3N2Zz4=',
      minimax: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPk1pbmltYXg8L3RpdGxlPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1taW5pbWF4LV9SXzBfIiB4MT0iMCUiIHgyPSIxMDAuMTgyJSIgeTE9IjUwLjA1NyUiIHkyPSI1MC4wNTclIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjRTIxNjdFIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjRkU2MDNDIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHBhdGggZD0iTTE2LjI3OCAyYzEuMTU2IDAgMi4wOTMuOTI3IDIuMDkzIDIuMDd2MTIuNTAxYS43NC43NCAwIDAwLjc0NC43MDkuNzQuNzQgMCAwMC43NDMtLjcwOVY5LjA5OWEyLjA2IDIuMDYgMCAwMTIuMDcxLTIuMDQ5QTIuMDYgMi4wNiAwIDAxMjQgOS4xdjYuNTYxYS42NDkuNjQ5IDAgMDEtLjY1Mi42NDUuNjQ5LjY0OSAwIDAxLS42NTMtLjY0NVY5LjFhLjc2Mi43NjIgMCAwMC0uNzY2LS43NTguNzYyLjc2MiAwIDAwLS43NjYuNzU4djcuNDcyYTIuMDM3IDIuMDM3IDAgMDEtMi4wNDggMi4wMjYgMi4wMzcgMi4wMzcgMCAwMS0yLjA0OC0yLjAyNnYtMTIuNWEuNzg1Ljc4NSAwIDAwLS43ODgtLjc1My43ODUuNzg1IDAgMDAtLjc4OS43NTJsLS4wMDEgMTUuOTA0QTIuMDM3IDIuMDM3IDAgMDExMy40NDEgMjJhMi4wMzcgMi4wMzcgMCAwMS0yLjA0OC0yLjAyNlYxOC4wNGMwLS4zNTYuMjkyLS42NDUuNjUyLS42NDUuMzYgMCAuNjUyLjI4OS42NTIuNjQ1djEuOTM0YzAgLjI2My4xNDIuNTA2LjM3Mi42MzguMjMuMTMxLjUxNC4xMzEuNzQ0IDBhLjczNC43MzQgMCAwMC4zNzItLjYzOFY0LjA3YzAtMS4xNDMuOTM3LTIuMDcgMi4wOTMtMi4wN3ptLTUuNjc0IDBjMS4xNTYgMCAyLjA5My45MjcgMi4wOTMgMi4wN3YxMS41MjNhLjY0OC42NDggMCAwMS0uNjUyLjY0NS42NDguNjQ4IDAgMDEtLjY1Mi0uNjQ1VjQuMDdhLjc4NS43ODUgMCAwMC0uNzg5LS43OC43ODUuNzg1IDAgMDAtLjc4OS43OHYxNC4wMTNhMi4wNiAyLjA2IDAgMDEtMi4wNyAyLjA0OCAyLjA2IDIuMDYgMCAwMS0yLjA3MS0yLjA0OFY5LjFhLjc2Mi43NjIgMCAwMC0uNzY2LS43NTguNzYyLjc2MiAwIDAwLS43NjYuNzU4djMuOGEyLjA2IDIuMDYgMCAwMS0yLjA3MSAyLjA0OUEyLjA2IDIuMDYgMCAwMTAgMTIuOXYtMS4zNzhjMC0uMzU3LjI5Mi0uNjQ2LjY1Mi0uNjQ2LjM2IDAgLjY1My4yOS42NTMuNjQ2VjEyLjljMCAuNDE4LjM0My43NTcuNzY2Ljc1N3MuNzY2LS4zMzkuNzY2LS43NTdWOS4wOTlhMi4wNiAyLjA2IDAgMDEyLjA3LTIuMDQ4IDIuMDYgMi4wNiAwIDAxMi4wNzEgMi4wNDh2OC45ODRjMCAuNDE5LjM0My43NTguNzY3Ljc1OC40MjMgMCAuNzY2LS4zMzkuNzY2LS43NThWNC4wN2MwLTEuMTQzLjkzNy0yLjA3IDIuMDkzLTIuMDd6IiBmaWxsPSJ1cmwoI2xvYmUtaWNvbnMtbWluaW1heC1fUl8wXykiIGZpbGwtcnVsZT0ibm9uemVybyI+PC9wYXRoPjwvc3ZnPg==',
      meta: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPk1ldGE8L3RpdGxlPjxwYXRoIGQ9Ik02Ljg5NyA0aC0uMDI0bC0uMDMxIDIuNjE1aC4wMjJjMS43MTUgMCAzLjA0NiAxLjM1NyA1Ljk0IDYuMjQ2bC4xNzUuMjk3LjAxMi4wMiAxLjYyLTIuNDM4LS4wMTItLjAxOWE0OC43NjMgNDguNzYzIDAgMDAtMS4wOTgtMS43MTYgMjguMDEgMjguMDEgMCAwMC0xLjE3NS0xLjYyOUMxMC40MTMgNC45MzIgOC44MTIgNCA2Ljg5NiA0eiIgZmlsbD0idXJsKCNsb2JlLWljb25zLW1ldGEtMC1fUl8wXykiPjwvcGF0aD48cGF0aCBkPSJNNi44NzMgNEM0Ljk1IDQuMDEgMy4yNDcgNS4yNTggMi4wMiA3LjE3YTQuMzUyIDQuMzUyIDAgMDAtLjAxLjAxN2wyLjI1NCAxLjIzMS4wMTEtLjAxN2MuNzE4LTEuMDgzIDEuNjEtMS43NzQgMi41NjgtMS43ODVoLjAyMUw2Ljg5NiA0aC0uMDIzeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLW1ldGEtMS1fUl8wXykiPjwvcGF0aD48cGF0aCBkPSJNMi4wMTkgNy4xN2wtLjAxMS4wMTdDMS4yIDguNDQ3LjU5OCA5Ljk5NS4yNzQgMTEuNjY0bC0uMDA1LjAyMiAyLjUzNC42LjAwNC0uMDIyYy4yNy0xLjQ2Ny43ODYtMi44MjggMS40NTYtMy44NDVsLjAxMS0uMDE3TDIuMDIgNy4xN3oiIGZpbGw9InVybCgjbG9iZS1pY29ucy1tZXRhLTItX1JfMF8pIj48L3BhdGg+PHBhdGggZD0iTTIuODA3IDEyLjI2NGwtMi41MzMtLjYtLjAwNS4wMjJjLS4xNzcuOTE4LS4yNjcgMS44NTEtLjI2OSAyLjc4NnYuMDIzbDIuNTk4LjIzM3YtLjAyM2ExMi41OTEgMTIuNTkxIDAgMDEuMjEtMi40NHoiIGZpbGw9InVybCgjbG9iZS1pY29ucy1tZXRhLTMtX1JfMF8pIj48L3BhdGg+PHBhdGggZD0iTTIuNjc3IDE1LjUzN2E1LjQ2MiA1LjQ2MiAwIDAxLS4wNzktLjgxM3YtLjAyMkwwIDE0LjQ2OHYuMDI0YTguODkgOC44OSAwIDAwLjE0NiAxLjY1MmwyLjUzNS0uNTg1YTQuMTA2IDQuMTA2IDAgMDEtLjAwNC0uMDIyeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLW1ldGEtNC1fUl8wXykiPjwvcGF0aD48cGF0aCBkPSJNMy4yNyAxNi44OWMtLjI4NC0uMzEtLjQ4NC0uNzU2LS41ODktMS4zMjhsLS4wMDQtLjAyMS0yLjUzNS41ODUuMDA0LjAyMWMuMTkyIDEuMDEuNTY4IDEuODUgMS4xMDYgMi40ODdsLjAxNC4wMTcgMi4wMTgtMS43NDVhMi4xMDYgMi4xMDYgMCAwMS0uMDE1LS4wMTZ6IiBmaWxsPSJ1cmwoI2xvYmUtaWNvbnMtbWV0YS01LV9SXzBfKSI+PC9wYXRoPjxwYXRoIGQ9Ik0xMC43OCA5LjY1NGMtMS41MjggMi4zNS0yLjQ1NCAzLjgyNS0yLjQ1NCAzLjgyNS0yLjAzNSAzLjItMi43MzkgMy45MTctMy44NzEgMy45MTdhMS41NDUgMS41NDUgMCAwMS0xLjE4Ni0uNTA4bC0yLjAxNyAxLjc0NC4wMTQuMDE3QzIuMDEgMTkuNTE4IDMuMDU4IDIwIDQuMzU2IDIwYzEuOTYzIDAgMy4zNzQtLjkyOCA1Ljg4NC01LjMzbDEuNzY2LTMuMTNhNDEuMjgzIDQxLjI4MyAwIDAwLTEuMjI3LTEuODg2eiIgZmlsbD0iIzAwODJGQiI+PC9wYXRoPjxwYXRoIGQ9Ik0xMy41MDIgNS45NDZsLS4wMTYuMDE2Yy0uNC40My0uNzg2LjkwOC0xLjE2IDEuNDE2LjM3OC40ODMuNzY4IDEuMDI0IDEuMTc1IDEuNjMuNDgtLjc0My45MjgtMS4zNDUgMS4zNjctMS44MDdsLjAxNi0uMDE2LTEuMzgyLTEuMjR6IiBmaWxsPSJ1cmwoI2xvYmUtaWNvbnMtbWV0YS02LV9SXzBfKSI+PC9wYXRoPjxwYXRoIGQ9Ik0yMC45MTggNS43MTNDMTkuODUzIDQuNjMzIDE4LjU4MyA0IDE3LjIyNSA0Yy0xLjQzMiAwLTIuNjM3Ljc4Ny0zLjcyMyAxLjk0NGwtLjAxNi4wMTYgMS4zODIgMS4yNC4wMTYtLjAxN2MuNzE1LS43NDcgMS40MDgtMS4xMiAyLjE3Ni0xLjEyLjgyNiAwIDEuNi4zOSAyLjI3IDEuMDc1bC4wMTUuMDE2IDEuNTg5LTEuNDI1LS4wMTYtLjAxNnoiIGZpbGw9IiMwMDgyRkIiPjwvcGF0aD48cGF0aCBkPSJNMjMuOTk4IDE0LjEyNWMtLjA2LTMuNDY3LTEuMjctNi41NjYtMy4wNjQtOC4zOTZsLS4wMTYtLjAxNi0xLjU4OCAxLjQyNC4wMTUuMDE2YzEuMzUgMS4zOTIgMi4yNzcgMy45OCAyLjM2MSA2Ljk3MXYuMDIzaDIuMjkydi0uMDIyeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLW1ldGEtNy1fUl8wXykiPjwvcGF0aD48cGF0aCBkPSJNMjMuOTk4IDE0LjE1di0uMDIzaC0yLjI5MnYuMDIyYy4wMDQuMTQuMDA2LjI4Mi4wMDYuNDI0IDAgLjgxNS0uMTIxIDEuNDc0LS4zNjggMS45NWwtLjAxMS4wMjIgMS43MDggMS43ODIuMDEzLS4wMmMuNjItLjk2Ljk0Ni0yLjI5My45NDYtMy45MSAwLS4wODMgMC0uMTY1LS4wMDItLjI0N3oiIGZpbGw9InVybCgjbG9iZS1pY29ucy1tZXRhLTgtX1JfMF8pIj48L3BhdGg+PHBhdGggZD0iTTIxLjM0NCAxNi41MmwtLjAxMS4wMmMtLjIxNC40MDItLjUxOS42Ny0uOTE3Ljc4N2wuNzc4IDIuNDYyYTMuNDkzIDMuNDkzIDAgMDAuNDM4LS4xODIgMy41NTggMy41NTggMCAwMDEuMzY2LTEuMjE4bC4wNDQtLjA2NS4wMTItLjAyLTEuNzEtMS43ODR6IiBmaWxsPSJ1cmwoI2xvYmUtaWNvbnMtbWV0YS05LV9SXzBfKSI+PC9wYXRoPjxwYXRoIGQ9Ik0xOS45MiAxNy4zOTNjLS4yNjIgMC0uNDkyLS4wMzktLjcxOC0uMTRsLS43OTggMi41MjJjLjQ0OS4xNTMuOTI3LjIyMiAxLjQ2LjIyMi40OTIgMCAuOTQzLS4wNzMgMS4zNTItLjIxNWwtLjc4LTIuNDYyYy0uMTY3LjA1LS4zNDEuMDc1LS41MTcuMDczeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLW1ldGEtMTAtX1JfMF8pIj48L3BhdGg+PHBhdGggZD0iTTE4LjMyMyAxNi41MzRsLS4wMTQtLjAxNy0xLjgzNiAxLjkxNC4wMTYuMDE3Yy42MzcuNjgyIDEuMjQ2IDEuMTA1IDEuOTM3IDEuMzM3bC43OTctMi41MmMtLjI5MS0uMTI1LS41NzMtLjM1My0uOS0uNzMxeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLW1ldGEtMTEtX1JfMF8pIj48L3BhdGg+PHBhdGggZD0iTTE4LjMwOSAxNi41MTVjLS41NS0uNjQyLTEuMjMyLTEuNzEyLTIuMzAzLTMuNDRsLTEuMzk2LTIuMzM2LS4wMTEtLjAyLTEuNjIgMi40MzguMDEyLjAyLjk4OSAxLjY2OGMuOTU5IDEuNjEgMS43NCAyLjc3NCAyLjQ5MyAzLjU4NWwuMDE2LjAxNiAxLjgzNC0xLjkxNGEyLjM1MyAyLjM1MyAwIDAxLS4wMTQtLjAxN3oiIGZpbGw9InVybCgjbG9iZS1pY29ucy1tZXRhLTEyLV9SXzBfKSI+PC9wYXRoPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1tZXRhLTAtX1JfMF8iIHgxPSI3NS44OTclIiB4Mj0iMjYuMzEyJSIgeTE9Ijg5LjE5OSUiIHkyPSIxMi4xOTQlIj48c3RvcCBvZmZzZXQ9Ii4wNiUiIHN0b3AtY29sb3I9IiMwODY3REYiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjQ1LjM5JSIgc3RvcC1jb2xvcj0iIzA2NjhFMSI+PC9zdG9wPjxzdG9wIG9mZnNldD0iODUuOTElIiBzdG9wLWNvbG9yPSIjMDA2NEUwIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtbWV0YS0xLV9SXzBfIiB4MT0iMjEuNjclIiB4Mj0iOTcuMDY4JSIgeTE9Ijc1Ljg3NCUiIHkyPSIyMy45ODUlIj48c3RvcCBvZmZzZXQ9IjEzLjIzJSIgc3RvcC1jb2xvcj0iIzAwNjRERiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iOTkuODglIiBzdG9wLWNvbG9yPSIjMDA2NEUwIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtbWV0YS0yLV9SXzBfIiB4MT0iMzguMjYzJSIgeDI9IjYwLjg5NSUiIHkxPSI4OS4xMjclIiB5Mj0iMTYuMTMxJSI+PHN0b3Agb2Zmc2V0PSIxLjQ3JSIgc3RvcC1jb2xvcj0iIzAwNzJFQyI+PC9zdG9wPjxzdG9wIG9mZnNldD0iNjguODElIiBzdG9wLWNvbG9yPSIjMDA2NERGIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtbWV0YS0zLV9SXzBfIiB4MT0iNDcuMDMyJSIgeDI9IjUyLjE1JSIgeTE9IjkwLjE5JSIgeTI9IjE1Ljc0NSUiPjxzdG9wIG9mZnNldD0iNy4zMSUiIHN0b3AtY29sb3I9IiMwMDdDRjYiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ijk5LjQzJSIgc3RvcC1jb2xvcj0iIzAwNzJFQyI+PC9zdG9wPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJsb2JlLWljb25zLW1ldGEtNC1fUl8wXyIgeDE9IjUyLjE1NSUiIHgyPSI0Ny41OTElIiB5MT0iNTguMzAxJSIgeTI9IjM3LjAwNCUiPjxzdG9wIG9mZnNldD0iNy4zMSUiIHN0b3AtY29sb3I9IiMwMDdGRjkiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiMwMDdDRjYiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1tZXRhLTUtX1JfMF8iIHgxPSIzNy42ODklIiB4Mj0iNjEuOTYxJSIgeTE9IjEyLjUwMiUiIHkyPSI2My42MjQlIj48c3RvcCBvZmZzZXQ9IjcuMzElIiBzdG9wLWNvbG9yPSIjMDA3RkY5Ij48L3N0b3A+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjMDA4MkZCIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtbWV0YS02LV9SXzBfIiB4MT0iMzQuODA4JSIgeDI9IjYyLjMxMyUiIHkxPSI2OC44NTklIiB5Mj0iMjMuMTc0JSI+PHN0b3Agb2Zmc2V0PSIyNy45OSUiIHN0b3AtY29sb3I9IiMwMDdGRjgiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjkxLjQxJSIgc3RvcC1jb2xvcj0iIzAwODJGQiI+PC9zdG9wPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJsb2JlLWljb25zLW1ldGEtNy1fUl8wXyIgeDE9IjQzLjc2MiUiIHgyPSI1Ny42MDIlIiB5MT0iNi4yMzUlIiB5Mj0iOTguNTE0JSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzAwODJGQiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iOTkuOTUlIiBzdG9wLWNvbG9yPSIjMDA4MUZBIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtbWV0YS04LV9SXzBfIiB4MT0iNjAuMDU1JSIgeDI9IjM5Ljg4JSIgeTE9IjQuNjYxJSIgeTI9IjY5LjA3NyUiPjxzdG9wIG9mZnNldD0iNi4xOSUiIHN0b3AtY29sb3I9IiMwMDgxRkEiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiMwMDgwRjkiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1tZXRhLTktX1JfMF8iIHgxPSIzMC4yODIlIiB4Mj0iNjEuMDgxJSIgeTE9IjU5LjMyJSIgeTI9IjMzLjI0NCUiPjxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiMwMjdBRjMiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiMwMDgwRjkiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1tZXRhLTEwLV9SXzBfIiB4MT0iMjAuNDMzJSIgeDI9IjgyLjExMiUiIHkxPSI1MC4wMDElIiB5Mj0iNTAuMDAxJSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzAzNzdFRiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iOTkuOTQlIiBzdG9wLWNvbG9yPSIjMDI3OUYxIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtbWV0YS0xMS1fUl8wXyIgeDE9IjQwLjMwMyUiIHgyPSI3Mi4zOTQlIiB5MT0iMzUuMjk4JSIgeTI9IjU3LjgxMSUiPjxzdG9wIG9mZnNldD0iLjE5JSIgc3RvcC1jb2xvcj0iIzA0NzFFOSI+PC9zdG9wPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzAzNzdFRiI+PC9zdG9wPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJsb2JlLWljb25zLW1ldGEtMTItX1JfMF8iIHgxPSIzMi4yNTQlIiB4Mj0iNjguMDAzJSIgeTE9IjE5LjcxOSUiIHkyPSI4NC45MDglIj48c3RvcCBvZmZzZXQ9IjI3LjY1JSIgc3RvcC1jb2xvcj0iIzA4NjdERiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzA0NzFFOSI+PC9zdG9wPjwvbGluZWFyR3JhZGllbnQ+PC9kZWZzPjwvc3ZnPg==',
      mistral: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPk1pc3RyYWw8L3RpdGxlPjxwYXRoIGQ9Ik0zLjQyOCAzLjRoMy40Mjl2My40MjhIMy40MjhWMy40em0xMy43MTQgMGgzLjQzdjMuNDI4aC0zLjQzVjMuNHoiIGZpbGw9ImdvbGQiPjwvcGF0aD48cGF0aCBkPSJNMy40MjggNi44MjhoNi44NTd2My40MjlIMy40MjlWNi44Mjh6bTEwLjI4NiAwaDYuODU3djMuNDI5aC02Ljg1N1Y2LjgyOHoiIGZpbGw9IiNGRkFGMDAiPjwvcGF0aD48cGF0aCBkPSJNMy40MjggMTAuMjU4aDE3LjE0NHYzLjQyOEgzLjQyOHYtMy40Mjh6IiBmaWxsPSIjRkY4MjA1Ij48L3BhdGg+PHBhdGggZD0iTTMuNDI4IDEzLjY4NmgzLjQyOXYzLjQyOEgzLjQyOHYtMy40Mjh6bTYuODU4IDBoMy40Mjl2My40MjhoLTMuNDI5di0zLjQyOHptNi44NTYgMGgzLjQzdjMuNDI4aC0zLjQzdi0zLjQyOHoiIGZpbGw9IiNGQTUwMEYiPjwvcGF0aD48cGF0aCBkPSJNMCAxNy4xMTRoMTAuMjg2djMuNDI5SDB2LTMuNDI5em0xMy43MTQgMEgyNHYzLjQyOUgxMy43MTR2LTMuNDI5eiIgZmlsbD0iI0UxMDUwMCI+PC9wYXRoPjwvc3ZnPg==',
      qwen: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPlF3ZW48L3RpdGxlPjxwYXRoIGQ9Ik0xOS43MTMgMi44MjVoLTUuOTA3YzAtLjI1MS0uMDY2LS41MDMtLjE5Ni0uNzI4TDEyLjgxOS43MjhBMS40NiAxLjQ2IDAgMCAwIDExLjU1OSAwaC0xLjU4Yy0uNTIgMC0xIC4yNzUtMS4yNi43MjhsLTIuNDIgNC4xOWExLjQ1IDEuNDUgMCAwIDAgMCAxLjQ1M2wuNzkxIDEuMzdjLjI2LjQ0OC43NC43MjcgMS4yNi43MjdoMTEuMzZjLjUyIDAgMS0uMjc1IDEuMjYtLjcyOGwuNzktMS4zN2ExLjQ1IDEuNDUgMCAwIDAgMC0xLjQ1MWwtLjc5LTEuMzdhMS40NiAxLjQ2IDAgMCAwLTEuMjYtLjcyOHpNLjE5NSA5LjkwNWwyLjk1MSA1LjExNWExLjQ2IDEuNDYgMCAwIDAtLjUzMS41MzFsLS43OTEgMS4zN2ExLjQ1IDEuNDUgMCAwIDAgMCAxLjQ1MmwuNzkgMS4zN2MuMjYuNDQ4Ljc0LjcyNyAxLjI2LjcyN2g0Ljg0Yy41MiAwIDEtLjI3NSAxLjI2LS43MjhsLjc5LTEuMzdhMS40NSAxLjQ1IDAgMCAwIDAtMS40NTFMNS4wODYgNy4wODNhMS40NiAxLjQ2IDAgMCAwLTEuMjYtLjcyOGgtMS41OGMtLjUyIDAtMSAuMjc2LTEuMjYuNzI4bC0uNzkgMS4zN2ExLjQ1IDEuNDUgMCAwIDAgMCAxLjQ1Mm0xNS44ODggMTMuMzY3IDIuOTUxLTUuMTE1Yy4yMTcuMTI1LjQ2OS4xOTYuNzI4LjE5NmgxLjU4MmMuNTIgMCAxLS4yNzUgMS4yNi0uNzI4bC43OS0xLjM3YTEuNDUgMS40NSAwIDAgMCAwLTEuNDUxbC0yLjQyLTQuMTkxYTEuNDYgMS40NiAwIDAgMC0xLjI1OS0uNzI4aC0xLjU4MmMtLjUyIDAtMSAuMjc2LTEuMjU5LjcyOGwtNS42NzggOS44MzhhMS40NSAxLjQ1IDAgMCAwIDAgMS40NTJsLjc5IDEuMzdjLjI2LjQ0OC43NC43MjcgMS4yNi43MjdoMS41ODJjLjUyIDAgMS0uMjc1IDEuMjYtLjcyOHoiIGZpbGw9IiMwODJkZmYiPjwvcGF0aD48L3N2Zz4=',
      zai: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+Wi5haTwvdGl0bGU+PHBhdGggZD0iTTEyLjEwNSAyTDkuOTI3IDQuOTUzSC42NTNMMi44MyAyaDkuMjc2ek0yMy4yNTQgMTkuMDQ4TDIxLjA3OCAyMmgtOS4yNDJsMi4xNzQtMi45NTJoOS4yNDR6TTI0IDJMOS4yNjQgMjJIMEwxNC43MzYgMkgyNHoiPjwvcGF0aD48L3N2Zz4=',
      groq: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRjU1MDM2IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+R3JvcTwvdGl0bGU+PHBhdGggZD0iTTEyLjAzNiAyYy0zLjg1My0uMDM1LTcgMy03LjAzNiA2Ljc4MS0uMDM1IDMuNzgyIDMuMDU1IDYuODcyIDYuOTA4IDYuOTA3aDIuNDJ2LTIuNTY2aC0yLjI5MmMtMi40MDcuMDI4LTQuMzgtMS44NjYtNC40MDgtNC4yMy0uMDI5LTIuMzYyIDEuOTAxLTQuMjk4IDQuMzA4LTQuMzI2aC4xYzIuNDA3IDAgNC4zNTggMS45MTUgNC4zNjUgNC4yNzh2Ni4zMDVjMCAyLjM0Mi0xLjk0NCA0LjI1LTQuMzIzIDQuMjc5YTQuMzc1IDQuMzc1IDAgMDEtMy4wMzMtMS4yNTJsLTEuODUxIDEuODE4QTcgNyAwIDAwMTIuMDI5IDIyaC4wOTJjMy44MDMtLjA1NiA2Ljg1OC0zLjA4MyA2Ljg3OS02LjgxNnYtNi41QzE4LjkwNyA0Ljk2MyAxNS44MTcgMiAxMi4wMzYgMnoiPjwvcGF0aD48L3N2Zz4=',
      cerebras: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkNlcmVicmFzPC90aXRsZT48cGF0aCBjbGlwLXJ1bGU9ImV2ZW5vZGQiIGQ9Ik0xNC4xMjEgMi43MDFhOS4yOTkgOS4yOTkgMCAwMDAgMTguNTk4VjIyLjdjLTUuOTEgMC0xMC43LTQuNzkxLTEwLjctMTAuNzAxUzguMjEgMS4yOTkgMTQuMTIgMS4yOTlWMi43em00Ljc1MiAzLjY3N0E3LjM1MyA3LjM1MyAwIDEwOS40MiAxNy42NDNsLS45MDEgMS4wNzRhOC43NTQgOC43NTQgMCAwMS0xLjA4LTEyLjMzNCA4Ljc1NSA4Ljc1NSAwIDAxMTIuMzM1LTEuMDhsLS45MDEgMS4wNzV6bS0yLjI1NS44NDRhNS40MDcgNS40MDcgMCAwMC01LjA0OCA5LjU2M2wtLjY1NiAxLjI0YTYuODEgNi44MSAwIDAxNi4zNTgtMTIuMDQzbC0uNjU0IDEuMjR6TTE0LjEyIDguNTM5YTMuNDYgMy40NiAwIDEwMCA2LjkyMnYxLjQwMmE0Ljg2MyA0Ljg2MyAwIDAxMC05LjcyNnYxLjQwMnoiIGZpbGw9IiNGMTVBMjkiIGZpbGwtcnVsZT0iZXZlbm9kZCI+PC9wYXRoPjxwYXRoIGQ9Ik0xNS40MDcgMTAuODM2YTIuMjQgMi4yNCAwIDAwLS41MS0uNDA5IDEuMDg0IDEuMDg0IDAgMDAtLjU0NC0uMTUyYy0uMjU1IDAtLjQ4My4wNDctLjY4NC4xNGExLjU4IDEuNTggMCAwMC0uODQuOTEyYy0uMDc0LjIwMy0uMTEuNDE2LS4xMS42MzEgMCAuMjE4LjAzNi40My4xMS42MzFhMS41OTQgMS41OTQgMCAwMC44NC45MTNjLjIuMDkzLjQzLjE0LjY4NC4xNC4yMTYgMCAuNDE3LS4wNDYuNjAyLS4xMzUuMTg4LS4wOS4zNS0uMjI1LjQ3NS0uMzkybC45MjggMS4wMDZjLS4xNC4xNC0uMy4yNjEtLjQ4Mi4zNjNhMy4zNjcgMy4zNjcgMCAwMS0xLjA4My4zOGMtLjE3LjAyNi0uMzE3LjA0LS40NC4wNGEzLjMxNSAzLjMxNSAwIDAxLTEuMTgyLS4yMSAyLjgyNSAyLjgyNSAwIDAxLS45NjEtLjU5NyAyLjgxNiAyLjgxNiAwIDAxLS42NDQtLjkyOSAyLjk4NyAyLjk4NyAwIDAxLS4yMzgtMS4yMWMwLS40NDQuMDgtLjg0Ny4yMzgtMS4yMS4xNS0uMzUuMzY4LS42NjYuNjQzLS45MjkuMjc4LS4yNjEuNjA1LS40NjQuOTYyLS41OTZhMy4zMTUgMy4zMTUgMCAwMTEuMTgyLS4yMWMuMzU1IDAgLjcxMi4wNjggMS4wNzIuMjA0LjM2MS4xMzguNjg1LjM2Ljk0NC42NDlsLS45NjIuOTd6Ij48L3BhdGg+PC9zdmc+',
      fireworks: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkZpcmV3b3JrczwvdGl0bGU+PHBhdGggY2xpcC1ydWxlPSJldmVub2RkIiBkPSJNMTQuOCA1bC0yLjgwMSA2Ljc5NUw5LjE5NSA1SDcuMzk3bDMuMDcyIDcuNDI4YTEuNjQgMS42NCAwIDAwMy4wMzguMDAyTDE2LjU5OCA1SDE0Ljh6bTEuMTk2IDEwLjM1Mmw1LjEyNC01LjI0NC0uNjk5LTEuNjY5LTUuNTk2IDUuNzM5YTEuNjY0IDEuNjY0IDAgMDAtLjM0MyAxLjgwNyAxLjY0MiAxLjY0MiAwIDAwMS41MTYgMS4wMTJMMTYgMTdsOC0uMDItLjY5OS0xLjY2OS03LjMwMy4wNDFoLS4wMDJ6TTIuODggMTAuMTA0bC42OTktMS42NjkgNS41OTYgNS43MzljLjQ2OC40NzkuNjAzIDEuMTg5LjM0MyAxLjgwN2ExLjY0MyAxLjY0MyAwIDAxLTEuNTE2IDEuMDEybC04LS4wMTgtLjAwMi4wMDIuNjk5LTEuNjY5IDcuMzAzLjA0Mi01LjEyMi01LjI0NnoiIGZpbGw9IiM1MDE5QzUiIGZpbGwtcnVsZT0iZXZlbm9kZCI+PC9wYXRoPjwvc3ZnPg==',
      together: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPnRvZ2V0aGVyLmFpPC90aXRsZT48cGF0aCBkPSJNMjMuMTk3IDQuNTAzQTYgNiAwIDAwMTUgMi4zMDdhNS45NzMgNS45NzMgMCAwMC0yLjk5NSA0LjkzM2w1Ljk5Ni4wMDh2LjUxNWgtNS45OTZjLjAzOS45MzcuMjk4IDEuODcuOCAyLjc0YTYgNiAwIDEwMTAuMzktNnoiIGZpbGw9IiNFRjJDQzEiPjwvcGF0aD48cGF0aCBkPSJNLjgwNSA0LjVBNiA2IDAgMDAzIDEyLjY5N2E1Ljk3MiA1Ljk3MiAwIDAwNS43Ny4xMjdMNS43NzkgNy42MjdsLjQ0Ni0uMjU3IDIuOTk3IDUuMTkyQTYgNiAwIDEwLjgwNCA0LjV6IiBmaWxsPSIjQ0FBRUY1Ij48L3BhdGg+PHBhdGggZD0iTTEyIDIzLjg5NGE2IDYgMCAwMDUuOTk5LTZjMC0yLjEzLTEuMS0zLjk5Ni0yLjc3NS01LjA2bC0zLjAwNSA1LjE4OS0uNDQ0LS4yNTggMi45OTctNS4xOTJBNiA2IDAgMTAxMiAyMy44OTR6IiBmaWxsPSIjRkM0QzAyIj48L3BhdGg+PC9zdmc+',
      openrouter: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPk9wZW5Sb3V0ZXI8L3RpdGxlPjxwYXRoIGQ9Ik0xOC42NTQgMy44N2E1LjA4NyA1LjA4NyAwIDExMCAxMC4xNzRMMjMuNyAxOS4wOWMuNjQuNjQxLjE4NyAxLjczNy0uNzIgMS43MzdIOC40OGE4LjQ3OSA4LjQ3OSAwIDAxMC0xNi45NThoMTAuMTc1ek04LjQ3OSA3LjI2YTUuMDg3IDUuMDg3IDAgMTAwIDEwLjE3NiA1LjA4NyA1LjA4NyAwIDAwMC0xMC4xNzV6IiBmaWxsPSIjQzhGRjAwIj48L3BhdGg+PC9zdmc+',
      nvidia: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPk52aWRpYTwvdGl0bGU+PHBhdGggZD0iTTEwLjIxMiA4Ljk3NlY3LjYyYy4xMjctLjAxLjI1Ni0uMDE3LjM4OC0uMDIxIDMuNTk2LS4xMTcgNS45NTcgMy4xODQgNS45NTcgMy4xODRzLTIuNTQ4IDMuNjQ3LTUuMjgyIDMuNjQ3YTMuMjI3IDMuMjI3IDAgMDEtMS4wNjMtLjE3NXYtNC4xMDljMS40LjE3NCAxLjY4MS44MTIgMi41MjMgMi4yNThsMS44NzMtMS42MjdhNC45MDUgNC45MDUgMCAwMC0zLjY3LTEuODQ2IDYuNTk0IDYuNTk0IDAgMDAtLjcyOS4wNDRtMC00LjQ3NnYyLjAyNWMuMTMtLjAxLjI1OS0uMDE5LjM4OC0uMDI0IDUuMDAyLS4xNzQgOC4yNjEgNC4yMjYgOC4yNjEgNC4yMjZzLTMuNzQzIDQuNjktNy42NDMgNC42OWMtLjMzOCAwLS42NzUtLjAzMS0xLjAwNy0uMDkydjEuMjVjLjI3OC4wMzguNTU4LjA1Ny44MzguMDU3IDMuNjI5IDAgNi4yNTMtMS45MSA4Ljc5NC00LjE2OS40MjEuMzQ3IDIuMTQ2IDEuMTkzIDIuNTAxIDEuNTY0LTIuNDE2IDIuMDgzLTguMDQ4IDMuNzYzLTExLjI0IDMuNzYzLS4zMDggMC0uNjAzLS4wMi0uODk0LS4wNDhWMTkuNUgyNHYtMTVIMTAuMjF6bTAgOS43NTZ2MS4wNjhjLTMuMzU2LS42MTYtNC4yODctNC4yMS00LjI4Ny00LjIxYTcuMTczIDcuMTczIDAgMDE0LjI4Ny0yLjEzOHYxLjE3MmgtLjAwNWEzLjE4MiAzLjE4MiAwIDAwLTIuNTAyIDEuMTc4cy42MTUgMi4yNzYgMi41MDcgMi45MzFtLTUuOTYxLTMuM2MxLjQzNi0xLjkzNSAzLjYwNC0zLjE0OCA1Ljk2MS0zLjMzNlY2LjUyM0M1LjgxIDYuODg3IDIgMTAuNzIzIDIgMTAuNzIzczIuMTU4IDYuNDI3IDguMjEgNy4wMTV2LTEuMTY2QzUuNzcgMTYgNC4yNSAxMC45NTggNC4yNSAxMC45NThoLS4wMDJ6IiBmaWxsPSIjNzRCNzFCIiBmaWxsLXJ1bGU9Im5vbnplcm8iPjwvcGF0aD48L3N2Zz4=',
      huggingface: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkh1Z2dpbmdGYWNlPC90aXRsZT48cGF0aCBkPSJNMi4yNSAxMS41MzVjMC0zLjQwNyAxLjg0Ny02LjU1NCA0Ljg0NC04LjI1OGE5LjgyMiA5LjgyMiAwIDAxOS42ODcgMGMyLjk5NyAxLjcwNCA0Ljg0NCA0Ljg1MSA0Ljg0NCA4LjI1OCAwIDUuMjY2LTQuMzM3IDkuNTM1LTkuNjg3IDkuNTM1UzIuMjUgMTYuOCAyLjI1IDExLjUzNXoiIGZpbGw9IiNGRjlEMEIiPjwvcGF0aD48cGF0aCBkPSJNMTEuOTM4IDIwLjA4NmM0Ljc5NyAwIDguNjg3LTMuODI5IDguNjg3LTguNTUxIDAtNC43MjItMy44OS04LjU1LTguNjg3LTguNTUtNC43OTggMC04LjY4OCAzLjgyOC04LjY4OCA4LjU1IDAgNC43MjIgMy44OSA4LjU1IDguNjg4IDguNTV6IiBmaWxsPSIjRkZEMjFFIj48L3BhdGg+PHBhdGggZD0iTTExLjg3NSAxNS4xMTNjMi40NTcgMCAzLjI1LTIuMTU2IDMuMjUtMy4yNjMgMC0uNTc2LS4zOTMtLjM5NC0xLjAyMy0uMDg5LS41ODIuMjgzLTEuMzY1LjY3NS0yLjIyNC42NzUtMS43OTggMC0zLjI1LTEuNjkzLTMuMjUtLjU4NiAwIDEuMTA3Ljc5IDMuMjYzIDMuMjUgMy4yNjNoLS4wMDN6IiBmaWxsPSIjRkYzMjNEIj48L3BhdGg+PHBhdGggZD0iTTE0Ljc2IDkuMjFjLjMyLjEwOC40NDUuNzUzLjc2Ny41ODUuNDQ3LS4yMzMuNzA3LS43MDguNjU5LTEuMjA0YTEuMjM1IDEuMjM1IDAgMDAtLjg3OS0xLjA1OSAxLjI2MiAxLjI2MiAwIDAwLTEuMzMuMzk0Yy0uMzIyLjM4NC0uMzc3LjkyLS4xNCAxLjM2LjE1My4yODMuNjM4LS4xNzcuOTI1LS4wNzlsLS4wMDIuMDAzem0tNS44ODcgMGMtLjMyLjEwOC0uNDQ4Ljc1My0uNzY4LjU4NWExLjIyNiAxLjIyNiAwIDAxLS42NTgtMS4yMDRjLjA0OC0uNDk1LjM5NS0uOTEzLjg3OC0xLjA1OWExLjI2MiAxLjI2MiAwIDAxMS4zMy4zOTRjLjMyMi4zODQuMzc3LjkyLjE0IDEuMzYtLjE1Mi4yODMtLjY0LS4xNzctLjkyNS0uMDc5bC4wMDMuMDAzem0xLjEyIDUuMzRhMi4xNjYgMi4xNjYgMCAwMTEuMzI1LTEuMTA2Yy4wNy0uMDIuMTQ0LjA2LjIxOS4xNzFsLjE5Mi4zMDZjLjA2OS4xLjEzOS4xNzUuMjA5LjE3NS4wNzQgMCAuMTUtLjA3NC4yMjMtLjE3MmwuMjA1LS4zMDJjLjA4LS4xMS4xNTctLjE4OC4yMzQtLjE2NS41MzcuMTY4Ljk4Ni41MzYgMS4yNSAxLjAyNi45MzItLjcyNCAxLjI3NS0xLjkwNSAxLjI3NS0yLjYzMyAwLS41MDgtLjMwNi0uNDI2LS44MS0uMTlsLS42MTYuMjk2Yy0uNTIuMjQtMS4xNDguNDgtMS44MjQuNDgtLjY3NiAwLTEuMzAyLS4yNC0xLjgyMy0uNDhsLS41ODktLjI4M2MtLjUyLS4yNDgtLjgzOC0uMzQyLS44MzguMTc3IDAgLjcwMy4zMiAxLjgzMSAxLjE4NyAyLjU2bC4xOC4xNHoiIGZpbGw9IiMzQTNCNDUiPjwvcGF0aD48cGF0aCBkPSJNMTcuODEyIDEwLjM2NmEuODA2LjgwNiAwIDAwLjgxMy0uOGMwLS40NDEtLjM2NC0uOC0uODEzLS44YS44MDYuODA2IDAgMDAtLjgxMi44YzAgLjQ0Mi4zNjQuOC44MTIuOHptLTExLjYyNCAwYS44MDYuODA2IDAgMDAuODEyLS44YzAtLjQ0MS0uMzY0LS44LS44MTItLjhhLjgwNi44MDYgMCAwMC0uODEzLjhjMCAuNDQyLjM2NC44LjgxMy44ek00LjUxNSAxMy4wNzNjLS40MDUgMC0uNzY1LjE2Mi0xLjAxNy40NmExLjQ1NSAxLjQ1NSAwIDAwLS4zMzMuOTI1IDEuODAxIDEuODAxIDAgMDAtLjQ4NS0uMDc0Yy0uMzg3IDAtLjczNy4xNDYtLjk4NS40MDlhMS40MSAxLjQxIDAgMDAtLjIgMS43MjIgMS4zMDIgMS4zMDIgMCAwMC0uNDQ3LjY5NGMtLjA2LjIyMi0uMTIuNjkuMiAxLjE2NmExLjI2NyAxLjI2NyAwIDAwLS4wOTMgMS4yMzZjLjIzOC41MzMuODEuOTU4IDEuODkgMS40MDVsLjI0LjA5NmMuNzY4LjMgMS40NzMuNDkyIDEuNDc4LjQ5NC44OS4yNDMgMS44MDguMzc1IDIuNzMyLjM5NCAxLjQ2NSAwIDIuNTEzLS40NDMgMy4xMTUtMS4zMTQuOTMtMS4zNDIuODQyLTIuNTc1LS4yNzQtMy43NjNsLS4xNTEtLjE1NGMtLjY5Mi0uNjg0LTEuMTU1LTEuNjktMS4yNS0xLjkxMi0uMTk1LS42NTUtLjcxLTEuMzgzLTEuNTYyLTEuMzgzLS40Ni4wMDctLjg4OS4yMzMtMS4xNS42MDUtLjI1LS4zMS0uNDk1LS41NTMtLjcxNS0uNjk0YTEuODcgMS44NyAwIDAwLS45OTMtLjMxMnptMTQuOTcgMGMuNDA1IDAgLjc2Ny4xNjIgMS4wMTcuNDYuMjE2LjI2Mi4zMzMuNTg4LjMzMy45MjUuMTU4LS4wNDcuMzIyLS4wNzEuNDg3LS4wNzQuMzg4IDAgLjczOC4xNDYuOTg1LjQwOWExLjQxIDEuNDEgMCAwMS4yIDEuNzIyYy4yMi4xNzguMzc3LjQyMi40NDUuNjk0LjA2LjIyMi4xMi42OS0uMiAxLjE2Ni4yNDQuMzcuMjc5LjgzNi4wOTMgMS4yMzYtLjIzOC41MzMtLjgxLjk1OC0xLjg4OSAxLjQwNWwtLjIzOS4wOTZjLS43Ny4zLTEuNDc1LjQ5Mi0xLjQ4LjQ5NC0uODkuMjQzLTEuODA4LjM3NS0yLjczMi4zOTQtMS40NjUgMC0yLjUxMy0uNDQzLTMuMTE1LTEuMzE0LS45My0xLjM0Mi0uODQyLTIuNTc1LjI3NC0zLjc2M2wuMTUxLS4xNTRjLjY5NS0uNjg0IDEuMTU3LTEuNjkgMS4yNTItMS45MTIuMTk1LS42NTUuNzA4LTEuMzgzIDEuNTYtMS4zODMuNDYuMDA3Ljg4OS4yMzMgMS4xNS42MDUuMjUtLjMxLjQ5NS0uNTUzLjcxOC0uNjk0LjI0NC0uMTYyLjUyMy0uMjY1LjgxNC0uM2wuMTc2LS4wMTJ6IiBmaWxsPSIjRkY5RDBCIj48L3BhdGg+PHBhdGggZD0iTTkuNzg1IDIwLjEzMmMuNjg4LS45OTQuNjM4LTEuNzQtLjMwNS0yLjY2Ny0uOTQ1LS45MjgtMS40OTUtMi4yODgtMS40OTUtMi4yODhzLS4yMDUtLjc4OC0uNjcyLS43MTRjLS40NjguMDc0LS44MSAxLjI1LjE3IDEuOTcxLjk3Ny43MjEtLjE5NSAxLjIxLS41NzMuNTM0LS4zNzUtLjY3Ny0xLjQwNS0yLjQxNi0xLjk0LTIuNzUxLS41MzItLjMzMi0uOTA3LS4xNDgtLjc4Mi41NDEuMTI1LjY4NyAyLjM1NyAyLjM1IDIuMTQgMi43MDctLjIxOC4zNjItLjk4My0uNDItLjk4My0uNDJTMi45NTMgMTQuOSAyLjQzIDE1LjQ2Yy0uNTIuNTU4LjM5OCAxLjAyNiAxLjcgMS44MDMgMS4zMDguNzc4IDEuNDEuOTg1IDEuMjI1IDEuMjgtLjE4Ny4yOTUtMy4wNy0yLjEtMy4zNC0xLjA4My0uMjcgMS4wMTEgMi45NDMgMS4zMDQgMi43NDUgMi4wMDYtLjIuNy0yLjI2NS0xLjMyNC0yLjY4NS0uNTM3LS40MjUuNzkgMi45MTMgMS43MTggMi45NCAxLjcyNSAxLjA3NS4yNzYgMy44MTMuODU5IDQuNzctLjUyMnptNC40MzIgMGMtLjY4Ny0uOTk0LS42NC0xLjc0LjMwNS0yLjY2Ny45NDMtLjkyOCAxLjQ5My0yLjI4OCAxLjQ5My0yLjI4OHMuMjA1LS43ODguNjc1LS43MTRjLjQ2NS4wNzQuODA3IDEuMjUtLjE3IDEuOTcxLS45OC43MjEuMTk1IDEuMjEuNTcuNTM0LjM3Ny0uNjc3IDEuNDA3LTIuNDE2IDEuOTQtMi43NTEuNTMyLS4zMzIuOTEtLjE0OC43ODIuNTQxLS4xMjUuNjg3LTIuMzU1IDIuMzUtMi4xMzcgMi43MDcuMjE1LjM2Mi45OC0uNDIuOTgtLjQyUzIxLjA1IDE0LjkgMjEuNTcgMTUuNDZjLjUyLjU1OC0uMzk1IDEuMDI2LTEuNyAxLjgwMy0xLjMwOC43NzgtMS40MDguOTg1LTEuMjI1IDEuMjguMTg3LjI5NSAzLjA3LTIuMSAzLjM0LTEuMDgzLjI3IDEuMDExLTIuOTQgMS4zMDQtMi43NDMgMi4wMDYuMi43IDIuMjYzLTEuMzI0IDIuNjg1LS41MzcuNDIzLjc5LTIuOTEyIDEuNzE4LTIuOTQgMS43MjUtMS4wNzcuMjc2LTMuODE1Ljg1OS00Ljc3LS41MjJ6IiBmaWxsPSIjRkZEMjFFIj48L3BhdGg+PC9zdmc+',
      cloudflare: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkNsb3VkZmxhcmU8L3RpdGxlPjxwYXRoIGQ9Ik0xNi40OTMgMTcuNGMuMTM1LS41Mi4wOC0uOTgzLS4xNjEtMS4zMzgtLjIxNS0uMzI4LS41OTItLjUxOS0xLjA1LS41MTlsLTguNjYzLS4xMDlhLjE0OC4xNDggMCAwMS0uMTM1LS4wODJjLS4wMjctLjA1NC0uMDI3LS4xMDktLjAyNy0uMTYzLjAyNy0uMDgyLjEwOC0uMTY0LjE4OS0uMTY0bDguNzQ0LS4xMWMxLjA1LS4wNTQgMi4xNTMtLjkgMi41NTYtMS45MzdsLjUxMS0xLjMxYy4wMjctLjA1NS4wMjctLjExLjAyNy0uMTY0QzE3LjkyIDguOTEgMTUuNjYgNyAxMi45NDIgN2MtMi41MDMgMC00LjYyOCAxLjYzOC01LjM4MSAzLjkwM2EyLjQzMiAyLjQzMiAwIDAwLTEuODAzLS40OTFjLTEuMjEuMTA5LTIuMTUzIDEuMDkyLTIuMjg3IDIuMzItLjAyNy4zMjggMCAuNjI4LjA1NC45QzEuNTYgMTMuNjg4IDAgMTUuMzI2IDAgMTcuMzE5YzAgLjE5LjAyNy4zNTUuMDI3LjU0NSAwIC4wODIuMDguMTM3LjE2MS4xMzdoMTUuOTgzYy4wOCAwIC4xODgtLjA1NS4yMTUtLjE2NGwuMTA3LS40MzciIGZpbGw9IiNGMzgwMjAiPjwvcGF0aD48cGF0aCBkPSJNMTkuMjM4IDExLjc1aC0uMjQyYy0uMDU0IDAtLjEwOC4wNTQtLjEzNS4xMDlsLS4zNSAxLjJjLS4xMzQuNTItLjA4Ljk4My4xNjIgMS4zMzguMjE1LjMyOC41OTIuNTE4IDEuMDUuNTE4bDEuODU1LjExYy4wNTQgMCAuMTA4LjAyNy4xMzUuMDgyLjAyNy4wNTQuMDI3LjEwOS4wMjcuMTYzLS4wMjcuMDgyLS4xMDguMTY0LS4xODguMTY0bC0xLjkxLjExYy0xLjA1LjA1NC0yLjE1My45LTIuNTU3IDEuOTM3bC0uMTM0LjM1NWMtLjAyNy4wNTUuMDI2LjEzNy4xMDcuMTM3aDYuNTkyYy4wODEgMCAuMTYyLS4wNTUuMTYyLS4xMzcuMTA3LS40MS4xODgtLjg0Ni4xODgtMS4zMS0uMDI3LTIuNjItMi4xNTMtNC43NzctNC43NjItNC43NzciIGZpbGw9IiNGQ0FEMzIiPjwvcGF0aD48L3N2Zz4=',
      vertexai: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPlZlcnRleEFJPC90aXRsZT48cGF0aCBkPSJNMTEuOTk1IDIwLjIxNmExLjg5MiAxLjg5MiAwIDEwMCAzLjc4NSAxLjg5MiAxLjg5MiAwIDAwMC0zLjc4NXptMCAyLjgwNmEuOTI3LjkyNyAwIDExLjkyNy0uOTE0LjkxNC45MTQgMCAwMS0uOTI3LjkxNHoiIGZpbGw9IiM0Mjg1RjQiPjwvcGF0aD48cGF0aCBjbGlwLXJ1bGU9ImV2ZW5vZGQiIGQ9Ik0yMS42ODcgMTQuMTQ0Yy4yMzcuMDM4LjQ1Mi4xNi42MDUuMzQ0YS45NzguOTc4IDAgMDEtLjE4IDEuM2wtOC4yNCA2LjA4MmExLjg5MiAxLjg5MiAwIDAwLTEuMTQ3LTEuNTA4bDguMjgtNi4wOGEuOTkxLjk5MSAwIDAxLjY4Mi0uMTM4eiIgZmlsbD0iIzY2OURGNiIgZmlsbC1ydWxlPSJldmVub2RkIj48L3BhdGg+PHBhdGggY2xpcC1ydWxlPSJldmVub2RkIiBkPSJNMTAuMTIyIDIxLjg0MmwtOC4yMTctNi4wNjZhLjk1Mi45NTIgMCAwMS0uMjA2LTEuMjg3Ljk3OC45NzggMCAwMTEuMjg3LS4yMDZsOC4yOCA2LjA4YTEuODkzIDEuODkzIDAgMDAtMS4xNDQgMS40Nzl6IiBmaWxsPSIjQUVDQkZBIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjwvcGF0aD48cGF0aCBkPSJNNC4yNzMgNC40NzVhLjk3OC45NzggMCAwMS0uOTY1LS45NjVWMS4wOWEuOTc4Ljk3OCAwIDExMS45NDMgMHYyLjQyYS45NzguOTc4IDAgMDEtLjk3OC45NjV6TTQuMjQ3IDEzLjAzNGEuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek00LjI0NyAxMC4xOWEuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek00LjI0NyA3LjMzMmEuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2eiIgZmlsbD0iI0FFQ0JGQSI+PC9wYXRoPjxwYXRoIGQ9Ik0xOS43MTggNy4zMDdhLjk3OC45NzggMCAwMS0uOTY1LS45Nzl2LTIuNDJhLjk2NS45NjUgMCAwMTEuOTMgMHYyLjQyYS45NjQuOTY0IDAgMDEtLjk2NS45Nzl6TTE5Ljc0MyAxMy4wNDdhLjk3OC45NzggMCAxMDAtMS45NTYuOTc4Ljk3OCAwIDAwMCAxLjk1NnpNMTkuNzQzIDEwLjE1MWEuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek0xOS43NDMgMi4wNjhhLjk3OC45NzggMCAxMDAtMS45NTYuOTc4Ljk3OCAwIDAwMCAxLjk1NnoiIGZpbGw9IiM0Mjg1RjQiPjwvcGF0aD48cGF0aCBkPSJNMTEuOTk1IDE1LjkxN2EuOTc4Ljk3OCAwIDAxLS45NjUtLjk2NXYtMi40NTlhLjk3OC45NzggMCAwMTEuOTQzIDB2Mi40MzNhLjk3Ni45NzYgMCAwMS0uOTc4Ljk5MXpNMTEuOTk1IDE4Ljc2MmEuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek0xMS45OTUgMTAuNjRhLjk3OC45NzggMCAxMDAtMS45NTYuOTc4Ljk3OCAwIDAwMCAxLjk1NnpNMTEuOTk1IDcuNzgzYS45NzguOTc4IDAgMTAwLTEuOTU2Ljk3OC45NzggMCAwMDAgMS45NTZ6IiBmaWxsPSIjNjY5REY2Ij48L3BhdGg+PHBhdGggZD0iTTE1Ljg1NiAxMC4xNzdhLjk3OC45NzggMCAwMS0uOTY1LS45NjV2LTIuNDJhLjk3Ny45NzcgMCAwMTEuNzAyLS43NjMuOTc5Ljk3OSAwIDAxLjI0MS43NjN2Mi40MmEuOTc4Ljk3OCAwIDAxLS45NzguOTY1ek0xNS44NjkgNC45MTNhLjk3OC45NzggMCAxMDAtMS45NTYuOTc4Ljk3OCAwIDAwMCAxLjk1NnpNMTUuODY5IDE1Ljg1M2EuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek0xNS44NjkgMTIuOTk2YS45NzguOTc4IDAgMTAwLTEuOTU2Ljk3OC45NzggMCAwMDAgMS45NTZ6IiBmaWxsPSIjNDI4NUY0Ij48L3BhdGg+PHBhdGggZD0iTTguMTIxIDE1Ljg1M2EuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek04LjEyMSA3Ljc4M2EuOTc4Ljk3OCAwIDEwMC0xLjk1Ni45NzguOTc4IDAgMDAwIDEuOTU2ek04LjEyMSA0LjkxM2EuOTc4Ljk3OCAwIDEwMC0xLjk1Ny45NzguOTc4IDAgMDAwIDEuOTU3ek04LjEzNCAxMi45OTZhLjk3OC45NzggMCAwMS0uOTc4LS45NFY5LjYxMWEuOTY1Ljk2NSAwIDAxMS45MyAwdjIuNDQ1YS45NjYuOTY2IDAgMDEtLjk1Mi45NHoiIGZpbGw9IiNBRUNCRkEiPjwvcGF0aD48L3N2Zz4=',
      azureai: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkF6dXJlQUk8L3RpdGxlPjxwYXRoIGNsaXAtcnVsZT0iZXZlbm9kZCIgZD0iTTE2LjIzMyAwYy43MTMgMCAxLjM0NS41NTEgMS41NzIgMS4zMjkuMjI3Ljc3OCAxLjU1NSA1LjU5IDEuNTU1IDUuNTl2OS41NjJoLTQuODEzTDE0LjY0NSAwaDEuNTg4eiIgZmlsbD0idXJsKCNsb2JlLWljb25zLWF6dXJlLWFpLTAtX1JfMF8pIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjwvcGF0aD48cGF0aCBkPSJNMjMuMjk4IDcuNDdjMC0uMzQtLjI3NS0uNi0uNi0uNmgtMi44MzVhMy42MTcgMy42MTcgMCAwMC0zLjYxNCAzLjYxNXY1Ljk5NmgzLjQzNmEzLjYxNyAzLjYxNyAwIDAwMy42MTMtMy42MTRWNy40N3oiIGZpbGw9InVybCgjbG9iZS1pY29ucy1henVyZS1haS0xLV9SXzBfKSI+PC9wYXRoPjxwYXRoIGNsaXAtcnVsZT0iZXZlbm9kZCIgZD0iTTE2LjIzMyAwYS45ODIuOTgyIDAgMDAtLjk4OS45ODlsLS4wOTcgMTguMTk4QTQuODE0IDQuODE0IDAgMDExMC4zMzQgMjRIMS42YS41OTcuNTk3IDAgMDEtLjU2Ny0uNzk0bDctMTkuOTgxQTQuODE5IDQuODE5IDAgMDExMi41NyAwaDMuNjc5LS4wMTZ6IiBmaWxsPSJ1cmwoI2xvYmUtaWNvbnMtYXp1cmUtYWktMi1fUl8wXykiIGZpbGwtcnVsZT0iZXZlbm9kZCI+PC9wYXRoPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgaWQ9ImxvYmUtaWNvbnMtYXp1cmUtYWktMC1fUl8wXyIgeDE9IjE4LjI0MiIgeDI9IjE0LjE5MSIgeTE9IjE2LjgzNyIgeTI9Ii42MTYiPjxzdG9wIHN0b3AtY29sb3I9IiM3MTI1NzUiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii4wOSIgc3RvcC1jb2xvcj0iIzlBMjg4NCI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjE4IiBzdG9wLWNvbG9yPSIjQkYyQzkyIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuMjciIHN0b3AtY29sb3I9IiNEQTJFOUMiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii4zNCIgc3RvcC1jb2xvcj0iI0VCMzBBMiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjQiIHN0b3AtY29sb3I9IiNGMTMxQTUiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii41IiBzdG9wLWNvbG9yPSIjRUMzMEEzIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuNjEiIHN0b3AtY29sb3I9IiNERjJGOUUiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii43MiIgc3RvcC1jb2xvcj0iI0M5MkQ5NiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjgzIiBzdG9wLWNvbG9yPSIjQUEyQThBIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuOTUiIHN0b3AtY29sb3I9IiM4MzI2N0MiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiM3MTI1NzUiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgaWQ9ImxvYmUtaWNvbnMtYXp1cmUtYWktMS1fUl8wXyIgeDE9IjE5Ljc4MiIgeDI9IjE5Ljc4MiIgeTE9Ii4zNCIgeTI9IjIzLjIyMiI+PHN0b3Agc3RvcC1jb2xvcj0iI0RBN0VEMCI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjA4IiBzdG9wLWNvbG9yPSIjQjE3QkQ1Ij48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuMTkiIHN0b3AtY29sb3I9IiM4Nzc4REIiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii4zIiBzdG9wLWNvbG9yPSIjNjI3NkUxIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuNDEiIHN0b3AtY29sb3I9IiM0NTc0RTUiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii41NCIgc3RvcC1jb2xvcj0iIzJFNzJFOCI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjY3IiBzdG9wLWNvbG9yPSIjMUQ3MUVCIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuODEiIHN0b3AtY29sb3I9IiMxNDcxRUMiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxMTcxRUQiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgaWQ9ImxvYmUtaWNvbnMtYXp1cmUtYWktMi1fUl8wXyIgeDE9IjE4LjQwNCIgeDI9IjMuMjM2IiB5MT0iLjg1OSIgeTI9IjI1LjE4MyI+PHN0b3Agc3RvcC1jb2xvcj0iI0RBN0VEMCI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjA1IiBzdG9wLWNvbG9yPSIjQjc3QkQ0Ij48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuMTEiIHN0b3AtY29sb3I9IiM5MDc5REEiPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii4xOCIgc3RvcC1jb2xvcj0iIzZFNzdERiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjI1IiBzdG9wLWNvbG9yPSIjNTE3NUUzIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuMzMiIHN0b3AtY29sb3I9IiMzOTczRTciPjwvc3RvcD48c3RvcCBvZmZzZXQ9Ii40MiIgc3RvcC1jb2xvcj0iIzI3NzJFOSI+PC9zdG9wPjxzdG9wIG9mZnNldD0iLjU0IiBzdG9wLWNvbG9yPSIjMUE3MUVCIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIuNjgiIHN0b3AtY29sb3I9IiMxMzcxRUMiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxMTcxRUQiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48L3N2Zz4=',
      bedrock: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkJlZHJvY2s8L3RpdGxlPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1iZWRyb2NrLV9SXzBfIiB4MT0iODAlIiB4Mj0iMjAlIiB5MT0iMjAlIiB5Mj0iODAlIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjNjM1MEZCIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSI1MCUiIHN0b3AtY29sb3I9IiMzRDhGRkYiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiM5QUQ4RjgiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cGF0aCBkPSJNMTMuMDUgMTUuNTEzaDMuMDhjLjIxNCAwIC4zODkuMTc3LjM4OS4zOTR2MS44MmExLjcwNCAxLjcwNCAwIDAxMS4yOTYgMS42NjFjMCAuOTQzLS43NTUgMS43MDgtMS42ODUgMS43MDgtLjkzMSAwLTEuNjg2LS43NjUtMS42ODYtMS43MDggMC0uODA3LjU1NC0xLjQ4NCAxLjI5Ny0xLjY2MnYtMS40MjVoLTIuNjl2NC42NjNhLjM5NS4zOTUgMCAwMS0uMTg4LjMzOGwtMi42OSAxLjY0MWEuMzg1LjM4NSAwIDAxLS40MDUtLjAwMmwtNC45MjYtMy4wODZhLjM5NS4zOTUgMCAwMS0uMTg1LS4zMzZWMTYuM0wyLjE5NiAxNC44N0EuMzk1LjM5NSAwIDAxMiAxNC41NTVMMiAxNC41MjhWOS40MDZjMC0uMTQuMDczLS4yNy4xOTItLjM0bDIuNDY1LTEuNDYyVjQuNDQ4YzAtLjEyOS4wNjItLjI0OS4xNjUtLjMyMmwuMDIxLS4wMTRMOS43NyAxLjA1OGEuMzg1LjM4NSAwIDAxLjQwNyAwbDIuNjkgMS42NzVhLjM5NS4zOTUgMCAwMS4xODUuMzM2VjcuNmgzLjg1NlY1LjY4M2ExLjcwNCAxLjcwNCAwIDAxLTEuMjk2LTEuNjYyYzAtLjk0My43NTUtMS43MDggMS42ODUtMS43MDguOTMxIDAgMS42ODUuNzY1IDEuNjg1IDEuNzA4IDAgLjgwNy0uNTUzIDEuNDg0LTEuMjk2IDEuNjYydjIuMzExYS4zOTEuMzkxIDAgMDEtLjM4OS4zOTRoLTQuMjQ1djEuODA2aDYuNjI0YTEuNjkgMS42OSAwIDAxMS42NC0xLjMxM2MuOTMgMCAxLjY4NS43NjQgMS42ODUgMS43MDcgMCAuOTQzLS43NTQgMS43MDgtMS42ODUgMS43MDhhMS42OSAxLjY5IDAgMDEtMS42NC0xLjMxNEgxMy4wNXYxLjkzN2g0Ljk1M2wuOTE1IDEuMThhMS42NiAxLjY2IDAgMDEuODQtLjIyN2MuOTMxIDAgMS42ODUuNzY0IDEuNjg1IDEuNzA3IDAgLjk0My0uNzU0IDEuNzA4LTEuNjg1IDEuNzA4LS45MyAwLTEuNjg1LS43NjUtMS42ODUtMS43MDggMC0uMzQ2LjEwMi0uNjY4LjI3Ni0uOTM3bC0uNzI0LS45MzVIMTMuMDV2MS44MDZ6TTkuOTczIDEuODU2TDcuOTMgMy4xMjJWNi4wOWgtLjc3OFYzLjYwNEw1LjQzNSA0LjY2OXYyLjk0NWwyLjExIDEuMzZMOS43MTIgNy42MVY1LjMzNGguNzc4VjcuODNjMCAuMTM2LS4wNy4yNjMtLjE4NC4zMzVMNy45NjMgOS42Mzh2Mi4wODFsMS40MjIgMS4wMDktLjQ0Ni42NDYtMS40MDYtLjk5OC0xLjUzIDEuMDA1LS40MjMtLjY2IDEuNjA1LTEuMDU1di0xLjk5TDUuMDM4IDguMjlsLTIuMjYgMS4zNHYxLjY3NmwxLjk3Mi0xLjE4OS4zOTguNjc3LTIuMzcgMS40MjlWMTQuM2wyLjE2NiAxLjI1OCAyLjI3LTEuMzY4LjM5Ny42NzctMi4xNzYgMS4zMTFWMTkuM2wxLjg3NiAxLjE3NSAyLjM2NS0xLjQyNi4zOTguNjc4LTIuMDE3IDEuMjE2IDEuOTE4IDEuMjAxIDIuMjk4LTEuNDAzdi01Ljc4bC00Ljc1OCAyLjg5My0uNC0uNjc1IDUuMTU4LTMuMTM2VjMuMjg5TDkuOTcyIDEuODU2ek0xNi4xMyAxOC40N2EuOTEzLjkxMyAwIDAwLS45MDguOTJjMCAuNTA3LjQwNi45MTguOTA4LjkxOGEuOTEzLjkxMyAwIDAwLjkwNy0uOTE5LjkxMy45MTMgMCAwMC0uOTA3LS45MnptMy42My0zLjgxYS45MTMuOTEzIDAgMDAtLjkwOC45MmMwIC41MDguNDA2LjkyLjkwNy45MmEuOTEzLjkxMyAwIDAwLjkwOC0uOTIuOTEzLjkxMyAwIDAwLS45MDgtLjkyem0xLjU1NS00Ljk5YS45MTMuOTEzIDAgMDAtLjkwOC45MmMwIC41MDcuNDA3LjkxOC45MDguOTE4YS45MTMuOTEzIDAgMDAuOTA3LS45MTkuOTEzLjkxMyAwIDAwLS45MDctLjkyek0xNy4yOTYgMy4xYS45MTMuOTEzIDAgMDAtLjkwNy45MmMwIC41MDguNDA2LjkyLjkwNy45MmEuOTEzLjkxMyAwIDAwLjkwOC0uOTIuOTEzLjkxMyAwIDAwLS45MDgtLjkyeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLWJlZHJvY2stX1JfMF8pIiBmaWxsLXJ1bGU9Im5vbnplcm8iPjwvcGF0aD48L3N2Zz4=',
      antgroup: 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjFlbSIgc3R5bGU9ImZsZXg6bm9uZTtsaW5lLWhlaWdodDoxIiB2aWV3Qm94PSIwIDAgMjQgMjQiIHdpZHRoPSIxZW0iIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHRpdGxlPkFudEdyb3VwPC90aXRsZT48cGF0aCBkPSJNOS43OTcgNi4yODJhLjQ1MS40NTEgMCAwMS0uMzM2LS4zMTUgMS4wMTkgMS4wMTkgMCAwMTAtLjUwNWMuMTU2LS44Ni4zLTEuNzI1LjUwMS0yLjU3Ny4xNC0uNy40Mi0xLjM2Ny44MjMtMS45Ni4zMDUtLjQzMS43NS0uNzQ2IDEuMjYyLS44OS44NzctLjIxNyAxLjI0LjYyOS45MzcgMS4zNDgtLjI1OS41OTMtLjg3Ny45MTQtMS4zMzQgMS4zNDgtLjgzNS43OTUtMS4wOTYgMi4xNC0xLjMzNiAzLjIxMmEuNDI3LjQyNyAwIDAxLS4xODYuMjc3LjQzNy40MzcgMCAwMS0uMzMxLjA2MnoiIGZpbGw9InVybCgjbG9iZS1pY29ucy1hbnQtZ3JvdXAtMC1fUl8wXykiIHRyYW5zZm9ybT0idHJhbnNsYXRlKDMpIj48L3BhdGg+PHBhdGggZD0iTTYuMzM0IDQuNjcyYy4zMy0uMTIxLjY4Mi4xNDYuOTQ2LjI5Ny4yNzguMTQ1LjU4Ny4yMTkuOTAxLjIxNC4yMzEuMDEuNDY2IDAgLjY4OC4wMTggNC4wOTguMTc2IDcuNDg0IDMuMjIgOC4wNSA3LjIzNy41NjUgNC4wMTYtMS44NTIgNy44NTktNS43NDUgOS4xMzQtMy44OTQgMS4yNzYtOC4xNTMtLjM4LTEwLjEyNi0zLjkzNUE4LjMzOSA4LjMzOSAwIDAxMy4xMzMgNy4wODFjLjM0OC0uMjc4LjcxNi0uNTMgMS4xMDItLjc1NWE4LjQwNCA4LjQwNCAwIDAwMS4zMTgtLjc5Yy4yOC0uMjQzLjQ1LS43NDIuNzgxLS44NjR6bTQuNDA2IDIuMTVjLTIuODQxLjAwMy00Ljg5OCAyLjUzMy00LjYyOCA1LjY0Mi4yNyAzLjEwOSAyLjc4MSA1LjY0MSA1LjYxMyA1LjY2NSAyLjgzMi4wMjQgNC45MzItMi41MTIgNC42NTgtNS42NDQtLjI3My0zLjEzMy0yLjgwMi01LjY2Ni01LjY0My01LjY2M3ptLjM1Ny41N2E0LjcwNyA0LjcwNyAwIDAxMy4zMDQgMS40NDYgNS43MDMgNS43MDMgMCAwMTEuNjQzIDMuNDkgNC44NDEgNC44NDEgMCAwMS0xLjE0MSAzLjcwNXYuMDE1YTMuOTIzIDMuOTIzIDAgMDEtMi44MDggMS4zMDMgNC42NjQgNC42NjQgMCAwMS0zLjM2Ny0xLjM4NyA1LjY3OCA1LjY3OCAwIDAxLTEuNzEtMy41MTggNC44MzIgNC44MzIgMCAwMTEuMTQtMy43NTMgMy45MjMgMy45MjMgMCAwMTIuODEzLTEuM2guMTI2eiIgZmlsbD0idXJsKCNsb2JlLWljb25zLWFudC1ncm91cC0xLV9SXzBfKSIgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMykiPjwvcGF0aD48cGF0aCBkPSJNMi4zNDYgMi4wNTRhMS4yNiAxLjI2IDAgMDEuMzg0LS41OTQuODQyLjg0MiAwIDAxMS4xNjUuMTFjLjY5NC44Mi4xNjkgMi4wNzguMTQyIDMuMDIuMDEzLjgwNS4yMDggMS41OTcuNTcgMi4zMTguMDg0LjEzNC4xNDcuMjc5LjE4Ni40M2EuNTM5LjUzOSAwIDAxLS4zLjU3N2MtLjM0NS4xNy0uNTY4LS4xOS0uNzA5LS40NDYtLjMyNC0uNi0uNjE3LTEuMjE2LS44NzctMS44NDZhOC42OTggOC42OTggMCAwMS0uNjE4LTEuOTg3IDcuNTIzIDcuNTIzIDAgMDEtLjA1MS0uMzcgMy43MTcgMy43MTcgMCAwMS0uMDI0LS4zNCAyLjUwNiAyLjUwNiAwIDAxLjEzMi0uODcyeiIgZmlsbD0idXJsKCNsb2JlLWljb25zLWFudC1ncm91cC0yLV9SXzBfKSIgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMykiPjwvcGF0aD48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImxvYmUtaWNvbnMtYW50LWdyb3VwLTAtX1JfMF8iIHgxPSIzMS4zNzMlIiB4Mj0iNjEuMzY1JSIgeTE9Ijk1LjU1MSUiIHkyPSItLjM0OCUiPjxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiMwNkYiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjIwJSIgc3RvcC1jb2xvcj0iIzE2NzdGRiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzA0QTZGRiI+PC9zdG9wPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJsb2JlLWljb25zLWFudC1ncm91cC0xLV9SXzBfIiB4MT0iNC4zNjYlIiB4Mj0iOTQuMzU5JSIgeTE9IjY1Ljk4MiUiIHkyPSIzMi45MTglIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjMDZGIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIyMCUiIHN0b3AtY29sb3I9IiMxNjc3RkYiPjwvc3RvcD48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiMwNEE2RkYiPjwvc3RvcD48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0ibG9iZS1pY29ucy1hbnQtZ3JvdXAtMi1fUl8wXyIgeDE9IjU2LjI1NSUiIHgyPSI0NS45ODYlIiB5MT0iOTkuMjU3JSIgeTI9IjEuMzg0JSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzA2RiI+PC9zdG9wPjxzdG9wIG9mZnNldD0iMjAlIiBzdG9wLWNvbG9yPSIjMTY3N0ZGIj48L3N0b3A+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjMDRBNkZGIj48L3N0b3A+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PC9zdmc+',
      ling: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjMTQ0REZGIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+TGluZzwvdGl0bGU+PHBhdGggZD0iTTkuNTYxIDAuMDc0YTAuNDYgMC40NiAwIDAgMSAwLjUxNyAwLjAxMWwyLjg0OCAxLjM1N2EwLjIyMiAwLjIyMiAwIDAgMS0wLjAzMyAwLjM3NEM5LjAwOCAzLjkzIDYuNjYzIDUuOTk0IDUuNDMgNy45OTdjLTAuNzk4IDEuMjk2LTIuMjY0IDQuODMtMC45MzcgOC4wMiAxLjM3NSAzLjMwMSA0LjQ5IDQuNDkzIDYuNzk3IDQuNDkzIDEuNzQzIDAgMi45MjctMC41MjIgNC4xMy0xLjMzNCAzLjI2Mi0yLjIwNCAzLjYzOC02LjUwMyAxLjIxLTkuNDZhMTAgMTAgMCAwIDEgMi4yIDIuOTAyIDYuNSA2LjUgMCAwIDAtMC43Mi0xLjY2NGMtMC43Mi0xLjE3Ni0xLjY4OC0yLjE2My0zLjA1Ni0yLjg0OS0zLjA0NS0xLjUyNi05LjM5Ny0wLjc5LTEwLjM5NyA1Ljc4IDAuMS00LjU1NyAzLjEyNy03LjQxNiA1Ljg2OC04LjNhOS43IDkuNyAwIDAgMSA0LjY1NC0wLjMxNGMyLjAyOS0xLjYzOSA0LjI3Mi0yLjM3NiA1LjA3NS0yLjYwMWEwLjUzIDAuNTMgMCAwIDEgMC41MjIgMC4xMzdjMC4yMyAwLjIzIDAuNjMgMC42MzIgMS4xNDIgMS4xMzVoMC4wMDNjMC4xNTIgMC4xNSAwLjA3MyAwLjQxLTAuMTM4IDAuNDUtMS45NzQgMC4zOC0zLjMyMiAwLjc1NS00Ljc0NiAxLjQxMiAxLjcyNyAwLjY5OCAzLjIwNiAxLjkyIDQuMTA4IDMuNjA2YTAuMzY3IDAuMzY3IDAgMCAxLTAuMTk5IDAuNTJsLTEuMjA3IDAuNDM3YzEuMDYxIDEuOCAxLjMzNCA0LjAwNiAwLjgxMyA2LjI2Ni0wLjg4NCAzLjg0My0zLjg0NSA2LjU2Mi03LjYyNiA3LjIwOWE5LjUgOS41IDAgMCAxLTEuNzU2IDAuMTU3IDAuMzcgMC4zNyAwIDAgMS0wLjM2My0wLjM0MSAwLjM2IDAuMzYgMCAwIDEtMC4wNDMtMC4yNDVsMC4yMzEtMS4yOTVjLTEuMDU1LTAuMDc0LTIuMDQ1LTAuMjQ4LTMuMDM2LTAuNjQ4QzIuMDc3IDE5LjA5NCAxLjQ2IDEzLjI5NyAyLjMwNCA5Ljc4NSAzLjQgNS4yMyA2Ljc2NiAxLjc4IDkuNTYxIDAuMDc0Ij48L3BhdGg+PC9zdmc+',
      baseten: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+QmFzZXRlbjwvdGl0bGU+PHBhdGggZD0iTTIuMzE2IDQuOGgxNC42ODJ2NC44SDcuMzFhLjMwMi4zMDIgMCAwMC0uMzA4LjN2NC4yYzAgLjE3MS4xNC4zLjMwOC4zaDkuNjg4djQuOGgtNC42ODZhLjMwMi4zMDIgMCAwMC0uMzA4LjN2NC4yYzAgLjE3MS4xNDEuMy4zMDguM2g0LjM3OGEuMjk3LjI5NyAwIDAwLjMwOC0uM3YtNC41aDQuNjk0YS4zMDIuMzAyIDAgMDAuMzA4LS4zdi00LjJjMC0uMTcxLS4xNC0uMy0uMzA4LS4zaC00LjY5NFY5LjZoNC42OTRBLjMwMi4zMDIgMCAwMDIyIDkuM1Y1LjFjMC0uMTcxLS4xNC0uMy0uMzA4LS4zaC00LjY5NFYuM2MwLS4xNzEtLjE0LS4zLS4zMDgtLjNIMi4zMTZBLjMxLjMxIDAgMDAyIC4zdjQuMmMwIC4xNzEuMTQuMy4zMTYuM3oiPjwvcGF0aD48L3N2Zz4=',
      ollama: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+T2xsYW1hPC90aXRsZT48cGF0aCBkPSJNNy45MDUgMS4wOWMuMjE2LjA4NS40MTEuMjI1LjU4OC40MS4yOTUuMzA2LjU0NC43NDQuNzM0IDEuMjYzLjE5MS41MjIuMzE1IDEuMS4zNjIgMS42OGE1LjA1NCA1LjA1NCAwIDAxMi4wNDktLjYzNmwuMDUxLS4wMDRjLjg3LS4wNyAxLjczLjA4NyAyLjQ4LjQ3NC4xMDEuMDUzLjIuMTEuMjk3LjE3LjA1LS41NjkuMTcyLTEuMTM0LjM2LTEuNjQ0LjE5LS41Mi40MzktLjk1Ny43MzMtMS4yNjRhMS42NyAxLjY3IDAgMDEuNTg5LS40MWMuMjU3LS4xLjUzLS4xMTguNzk2LS4wNDIuNDAxLjExNC43NDUuMzY4IDEuMDE2LjczNy4yNDguMzM3LjQzNC43NjkuNTYxIDEuMjg3LjIzLjkzNC4yNyAyLjE2My4xMTUgMy42NDVsLjA1My4wNC4wMjYuMDE5Yy43NTcuNTc2IDEuMjg0IDEuMzk3IDEuNTYzIDIuMzUuNDM1IDEuNDg3LjIxNiAzLjE1NS0uNTM0IDQuMDg4bC0uMDE4LjAyMS4wMDIuMDAzYy40MTcuNzYyLjY3IDEuNTY3LjcyNCAyLjRsLjAwMi4wM2MuMDY0IDEuMDY1LS4yIDIuMTM3LS44MTQgMy4xOWwtLjAwNy4wMS4wMS4wMjRjLjQ3MiAxLjE1Ny42MiAyLjMyMi40MzggMy40ODZsLS4wMDYuMDM5YS42NTEuNjUxIDAgMDEtLjc0Ny41MzYuNjQ4LjY0OCAwIDAxLS41NC0uNzQyYy4xNjctMS4wMzMuMDEtMi4wNjktLjQ4LTMuMTIzYS42NDMuNjQzIDAgMDEuMDQtLjYxN2wuMDA0LS4wMDZjLjYwNC0uOTI0Ljg1NC0xLjgzLjgtMi43Mi0uMDQ2LS43NzktLjMyNS0xLjU0NC0uOC0yLjI3M2EuNjQ0LjY0NCAwIDAxLjE4LS44ODZsLjAwOS0uMDA2Yy4yNDMtLjE1OS40NjctLjU2NS41OC0xLjEyYTQuMjI5IDQuMjI5IDAgMDAtLjA5NS0xLjk3NGMtLjIwNS0uNy0uNTgtMS4yODQtMS4xMDUtMS42ODMtLjU5NS0uNDU0LTEuMzgzLS42NzMtMi4zOC0uNjFhLjY1My42NTMgMCAwMS0uNjMyLS4zNzFjLS4zMTQtLjY2NS0uNzcyLTEuMTQxLTEuMzQzLTEuNDM2YTMuMjg4IDMuMjg4IDAgMDAtMS43NzItLjMzMmMtMS4yNDUuMDk5LTIuMzQzLjgwMS0yLjY3IDEuNjg2YS42NTIuNjUyIDAgMDEtLjYxLjQyNWMtMS4wNjcuMDAyLTEuODkzLjI1Mi0yLjQ5Ny43MDMtLjUyMi4zOS0uODc4LjkzNS0xLjA2NiAxLjU4OGE0LjA3IDQuMDcgMCAwMC0uMDY4IDEuODg2Yy4xMTIuNTU4LjMzMSAxLjAyLjU4MiAxLjI2OWwuMDA4LjAwN2MuMjEyLjIwNy4yNTcuNTMuMTA5Ljc4NS0uMzYuNjIyLS42MjkgMS41NDktLjY3MyAyLjQ0LS4wNSAxLjAxOC4xODYgMS45MDIuNzE5IDIuNTM2bC4wMTYuMDE5YS42NDMuNjQzIDAgMDEuMDk1LjY5Yy0uNTc2IDEuMjM2LS43NTMgMi4yNTItLjU2MiAzLjA1MmEuNjUyLjY1MiAwIDAxLTEuMjY5LjI5OGMtLjI0My0xLjAxOC0uMDc4LTIuMTg0LjQ3My0zLjQ5OGwuMDE0LS4wMzUtLjAwOC0uMDEyYTQuMzM5IDQuMzM5IDAgMDEtLjU5OC0xLjMwOWwtLjAwNS0uMDE5YTUuNzY0IDUuNzY0IDAgMDEtLjE3Ny0xLjc4NWMuMDQ0LS45MS4yNzgtMS44NDIuNjIyLTIuNTlsLjAxMi0uMDI2LS4wMDItLjAwMmMtLjI5My0uNDE4LS41MS0uOTUzLS42My0xLjU0NWwtLjAwNS0uMDI0YTUuMzUyIDUuMzUyIDAgMDEuMDkzLTIuNDljLjI2Mi0uOTE1Ljc3Ny0xLjcwMSAxLjUzNi0yLjI2OS4wNi0uMDQ1LjEyMy0uMDkuMTg2LS4xMzItLjE1OS0xLjQ5My0uMTE5LTIuNzMuMTEyLTMuNjcuMTI3LS41MTguMzE0LS45NS41NjItMS4yODcuMjctLjM2OC42MTQtLjYyMiAxLjAxNS0uNzM3LjI2Ni0uMDc2LjU0LS4wNTkuNzk3LjA0MnptNC4xMTYgOS4wOWMuOTM2IDAgMS44LjMxMyAyLjQ0Ni44NTUuNjMuNTI3IDEuMDA1IDEuMjM1IDEuMDA1IDEuOTQgMCAuODg4LS40MDYgMS41OC0xLjEzMyAyLjAyMi0uNjIuMzc1LTEuNDUxLjU1Ny0yLjQwMy41NTctMS4wMDkgMC0xLjg3MS0uMjU5LTIuNDkzLS43MzQtLjYxNy0uNDctLjk2My0xLjEzLS45NjMtMS44NDUgMC0uNzA3LjM5OC0xLjQxNyAxLjA1Ni0xLjk0Ni42NjgtLjUzNyAxLjU1LS44NDkgMi40ODUtLjg0OXptMCAuODk2YTMuMDcgMy4wNyAwIDAwLTEuOTE2LjY1Yy0uNDYxLjM3LS43MjIuODM1LS43MjIgMS4yNSAwIC40MjguMjEuODI5LjYxIDEuMTM0LjQ1NS4zNDcgMS4xMjQuNTQ4IDEuOTQzLjU0OC43OTkgMCAxLjQ3My0uMTQ3IDEuOTMyLS40MjYuNDYzLS4yOC43LS42ODYuNy0xLjI1NyAwLS40MjMtLjI0Ni0uODktLjY4My0xLjI1Ni0uNDg0LS40MDUtMS4xNC0uNjQzLTEuODY0LS42NDN6bS42NjIgMS4yMWwuMDA0LjAwNGMuMTIuMTUxLjA5NS4zNy0uMDU2LjQ5bC0uMjkyLjIzdi40NDZhLjM3NS4zNzUgMCAwMS0uMzc2LjM3My4zNzUuMzc1IDAgMDEtLjM3Ni0uMzczdi0uNDZsLS4yNzEtLjIxOGEuMzQ3LjM0NyAwIDAxLS4wNTItLjQ5LjM1My4zNTMgMCAwMS40OTQtLjA1MWwuMjE1LjE3Mi4yMi0uMTc0YS4zNTMuMzUzIDAgMDEuNDkuMDUxem0tNS4wNC0xLjkxOWMuNDc4IDAgLjg2Ny4zOS44NjcuODcxYS44Ny44NyAwIDAxLS44NjguODcxLjg3Ljg3IDAgMDEtLjg2Ny0uODcuODcuODcgMCAwMS44NjctLjg3MnptOC43MDYgMGMuNDggMCAuODY4LjM5Ljg2OC44NzFhLjg3Ljg3IDAgMDEtLjg2OC44NzEuODcuODcgMCAwMS0uODY3LS44Ny44Ny44NyAwIDAxLjg2Ny0uODcyek03LjQ0IDIuM2wtLjAwMy4wMDJhLjY1OS42NTkgMCAwMC0uMjg1LjIzOGwtLjAwNS4wMDZjLS4xMzguMTg5LS4yNTguNDY3LS4zNDguODMyLS4xNy42OTItLjIxNiAxLjYzMS0uMTI0IDIuNzgyLjQzLS4xMjguODk5LS4yMDggMS40MDQtLjIzN2wuMDEtLjAwMS4wMTktLjAzNGMuMDQ2LS4wODIuMDk1LS4xNjEuMTQ4LS4yMzkuMTIzLS43NzEuMDIyLTEuNjkyLS4yNTMtMi40NDQtLjEzNC0uMzY0LS4yOTctLjY1LS40NTMtLjgxM2EuNjI4LjYyOCAwIDAwLS4xMDctLjA5TDcuNDQgMi4zem05LjE3NC4wNGwtLjAwMi4wMDFhLjYyOC42MjggMCAwMC0uMTA3LjA5Yy0uMTU2LjE2My0uMzIuNDUtLjQ1My44MTQtLjI5Ljc5NC0uMzg3IDEuNzc2LS4yMyAyLjU3MmwuMDU4LjA5Ny4wMDguMDE0aC4wM2E1LjE4NCA1LjE4NCAwIDAxMS40NjYuMjEyYy4wODYtMS4xMjQuMDM4LTIuMDQzLS4xMjgtMi43MjItLjA5LS4zNjUtLjIxLS42NDMtLjM0OS0uODMybC0uMDA0LS4wMDZhLjY1OS42NTkgMCAwMC0uMjg1LS4yMzloLS4wMDR6Ij48L3BhdGg+PC9zdmc+',
      xiaomi: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRkY2OTAwIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+WGlhb21pTWlNbzwvdGl0bGU+PHBhdGggZD0iTS45NTggMTUuOTM2YS40NTkuNDU5IDAgMDEuNDU5LjQ0djIuNzI5YS40Ni40NiAwIDAxLS45MTggMHYtMi43MjlhLjQ1OS40NTkgMCAwMS40NTktLjQ0em00LjgxNC0yLjAzNWEuNDYuNDYgMCAwMS41NTMuNDV2NC43NTRhLjQ1OC40NTggMCAxMS0uOTE4IDBWMTUuNDhMMy43NCAxNy4yMDJhLjQ2Mi40NjIgMCAwMS0uNjU1LjAxNi40NjIuNDYyIDAgMDEtLjA2NS0uMDgyTC42MjggMTQuNjdhLjQ1OS40NTkgMCAwMS42NTgtLjYzN2wyLjEyNCAyLjE4NyAyLjEyNy0yLjE4OGEuNDYuNDYgMCAwMS4yMzUtLjEzem0yLjA2OC4wMDRhLjQ2LjQ2IDAgMDEuNDU4LjQ0NXY0Ljc1NWEuNDYuNDYgMCAwMS0uNDU4LjQ1OC40NTkuNDU5IDAgMDEtLjQ1OC0uNDU4VjE0LjM1YS40NTkuNDU5IDAgMDEuNDU4LS40NDV6bTEuOTczIDIuMDE0YS40Ni40NiAwIDAxLjQ2LjQ1N3YyLjcyOWEuNDYuNDYgMCAwMS0uNzg0LjMyNC40Ni40NiAwIDAxLS4xMzQtLjMyNHYtMi43MjlhLjQ2LjQ2IDAgMDEuNDU4LS40NTh6bS4wMDItMi4wNDVhLjQ1OC40NTggMCAwMS4zMjguMTU3bDIuMTI3IDIuMTkgMi4xMjUtMi4xOWEuNDU5LjQ1OSAwIDAxLjc4NC4zMTh2NC43NTZhLjQ2LjQ2IDAgMDEtLjQ1NS40NTguNDYuNDYgMCAwMS0uNDU4LS40NThWMTUuNDhsLTEuNjY3IDEuNzIzYS40Ni40NiAwIDAxLS42NS4wMDhsLS4wMDUtLjAwNWMwLS4wMDItLjAwMi0uMDAyLS4wMDQtLjAwM2wtMi40NTUtMi41MzRhLjQ2LjQ2IDAgMDEtLjAwOC0uNjY3LjQ2MS40NjEgMCAwMS4zMzgtLjEyOHptNi43OTcgMS4yMDZhLjQ2LjQ2IDAgMDEuNTMuNjUxQTEuOTY2IDEuOTY2IDAgMDAxOS44MSAxOC40YS40NjIuNDYyIDAgMDEuNjIzLjE4LjQ2LjQ2IDAgMDEtLjE4MS42MjQgMi44NjMgMi44NjMgMCAwMS0xLjM4LjM1M2wtLjE0Mi0uMDA0YTIuODggMi44OCAwIDAxLTIuMzkzLTQuMjYzLjQ2MS40NjEgMCAwMS4yNzQtLjIxem0uODY0LS45MzFhMi44ODQgMi44ODQgMCAwMTMuOTE1IDMuOTE0LjQ2LjQ2IDAgMDEtLjQwMi4yNGwtLjA1Ny0uMDA0YS40NTguNDU4IDAgMDEtLjE2NC0uMDU1LjQ2LjQ2IDAgMDEtLjE4Mi0uNjIyIDEuOTY3IDEuOTY3IDAgMDAtMi42NjktMi42Ny40NTkuNDU5IDAgMTEtLjQ0MS0uODAzek05LjU5IDYuMzY4YzEuNDgxIDAgMS42OTYgMS4yMDIgMS42OTYgMS42NTR2Mi42NDhoLS45MTd2LS40MzJjLS4yNi4zNDYtLjc5Mi41MzUtMS4zNi41MzUtLjEzMyAwLTEuMjg5LS4wMy0xLjM4NC0xLjEzNi0uMDgyLS45MzIuNjc1LTEuNjEgMi4wNTMtMS42MWguNjkxYzAtLjU2My0uMzY3LS44ODYtLjk4My0uODg2LS40NC4wMTMtLjg2NC4xNzQtMS4yLjQ1OGwtLjM2LS42NjRjLjQ4NC0uMzc5IDEuMDEyLS41NjcgMS43NjQtLjU2N3ptNC40MjcuMWMxLjI2MyAwIDIuMDgyLjk3IDIuMDgzIDIuMTUgMCAxLjE4MS0uODI0IDIuMTU0LTIuMDgzIDIuMTU0LTEuMjYgMC0yLjA4NC0uOTcyLTIuMDg0LTIuMTUyIDAtMS4xOC44Mi0yLjE1MyAyLjA4NC0yLjE1M3ptNi44MDEuMDE1Yy42OCAwIDEuMjAyLjQ2NSAxLjE5NyAxLjU0OHYyLjY0MkgyMS4xVjguMjljMC0uMzEyLS4wMDItLjk4LS42My0uOThzLS42MjguNjY3LS42MjguODM4djIuNTI0aC0uODlWOC4xNDhjMC0uMTctLjAwMS0uODM4LS42My0uODM4LS42MjggMC0uNjI4LjY2OC0uNjI4Ljk4djIuMzgzaC0uOTE3di00LjAzaC45MTdWN2ExLjIyIDEuMjIgMCAwMS45NDctLjUxNmMuMzk4IDAgLjc2LjE5My45ODIuNjg2YTEuMzIxIDEuMzIxIDAgMDExLjE5NS0uNjg2em0tMTguMDkzLjg3MmwxLjQ1Ny0xLjc3Mkg1LjMyTDMuMzExIDguMDdsMi4xNCAyLjYwMkg0LjI0TDIuNzI1IDguNzk2IDEuMjEgMTAuNjcySDBMMi4xMzggOC4wNy4xMyA1LjU4M2gxLjEzOGwxLjQ1OCAxLjc3MnptNC4xNDkgMy4zMTdoLS45MTZWNi42NDRoLjkxNnY0LjAyOHptMTYuOTkgMGgtLjkxNlY2LjY0NGguOTE2djQuMDI4ek05LjkyNSA4LjcxYy0xLjA1NSAwLTEuMzU5LjQxMi0xLjMyNi43NDIuMDMyLjMyOS4zMjQuNTM3Ljc1Ny41MzdhMS4wMTMgMS4wMTMgMCAwMDEuMDE0LS45NjhsLjAwMi0uMzFoLS40NDd6TTE0LjAxOCA3LjNjLS42NjMgMC0xLjE4NC40ODctMS4xODQgMS4zMiAwIC44MzIuNTIgMS4zMiAxLjE4NCAxLjMyLjY2MiAwIDEuMTgyLS40OSAxLjE4Mi0xLjMyIDAtLjgzMi0uNTItMS4zMi0xLjE4Mi0xLjMyek02LjQxNyA1LjAwMWEuNTY4LjU2OCAwIDAxLjU4Ny41ODIuNTg4LjU4OCAwIDAxLTEuMTc1IDBBLjU3LjU3IDAgMDE2LjQxNyA1em0xNi45OTEgMGEuNTcuNTcgMCAwMS41OTIuNTgyLjU4OC41ODggMCAwMS0xLjE3NCAwIC41Ny41NyAwIDAxLjM1Ny0uNTQyLjU3Mi41NzIgMCAwMS4yMjUtLjA0eiI+PC9wYXRoPjwvc3ZnPg==',
      vercel: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+VmVyY2VsPC90aXRsZT48cGF0aCBkPSJNMTIgMGwxMiAyMC43ODVIMEwxMiAweiI+PC9wYXRoPjwvc3ZnPg==',
      githubcopilot: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjODk1N0U1IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+R2l0aHViQ29waWxvdDwvdGl0bGU+PHBhdGggZD0iTTE5LjI0NSA1LjM2NGMxLjMyMiAxLjM2IDEuODc3IDMuMjE2IDIuMTEgNS44MTcuNjIyIDAgMS4yLjEzNSAxLjU5Mi42NTRsLjczLjk2NGMuMjEuMjc4LjMyMy42MS4zMjMuOTU1djIuNjJjMCAuMzM5LS4xNzMuNjY5LS40NTMuODY4QzIwLjIzOSAxOS42MDIgMTYuMTU3IDIxLjUgMTIgMjEuNWMtNC42IDAtOS4yMDUtMi41ODMtMTEuNTQ3LTQuMjU4LS4yOC0uMi0uNDUyLS41My0uNDUzLS44Njh2LTIuNjJjMC0uMzQ1LjExMy0uNjc5LjMyMS0uOTU2bC43My0uOTYzYy4zOTItLjUxNy45NzQtLjY1NCAxLjU5My0uNjU0bC4wMjktLjI5N2MuMjUtMi40NDYuODEtNC4yMTMgMi4wODItNS41MiAyLjQ2MS0yLjU0IDUuNzEtMi44NTEgNy4xNDYtMi44NjRoLjE5OGMxLjQzNi4wMTMgNC42ODUuMzIzIDcuMTQ2IDIuODY0em0tNy4yNDQgNC4zMjhjLS4yODQgMC0uNjEzLjAxNi0uOTYyLjA1LS4xMjMuNDQ3LS4zMDUuODUtLjU3IDEuMTA4LTEuMDUgMS4wMjMtMi4zMTYgMS4xOC0yLjk5NCAxLjE4LS42MzggMC0xLjMwNi0uMTMtMS44NTEtLjQ2NC0uNTE2LjE2NS0xLjAxMi40MDMtMS4wNDQuOTk2YTY1Ljg4MiA2NS44ODIgMCAwMC0uMDYzIDIuODg0bC0uMDAyLjQ4Yy0uMDAyLjU2My0uMDA1IDEuMTI2LS4wMTMgMS42OS4wMDIuMzI2LjIwNC42My41MS43NjUgMi40ODIgMS4xMDIgNC44MyAxLjY1NyA2Ljk5IDEuNjU3IDIuMTU2IDAgNC41MDQtLjU1NSA2Ljk4NS0xLjY1N2EuODU0Ljg1NCAwIDAwLjUxLS43NjZjLjAzLTEuNjgyLjAwNi0zLjM3Mi0uMDc2LTUuMDUzLS4wMzEtLjU5Ni0uNTI4LS44My0xLjA0Ni0uOTk2LS41NDYuMzMzLTEuMjEyLjQ2NC0xLjg1LjQ2NC0uNjc3IDAtMS45NDItLjE1Ny0yLjk5My0xLjE4LS4yNjYtLjI1OC0uNDQ3LS42NjEtLjU3LTEuMTA4LS4zMi0uMDMyLS42NC0uMDQ5LS45Ni0uMDV6bS0yLjUyNSA0LjAxM2MuNTM5IDAgLjk3Ni40MjYuOTc2Ljk1djEuNzUzYzAgLjUyNS0uNDM3Ljk1LS45NzYuOTVhLjk2NC45NjQgMCAwMS0uOTc2LS45NXYtMS43NTJjMC0uNTI1LjQzNy0uOTUxLjk3Ni0uOTUxem01IDBjLjUzOSAwIC45NzYuNDI2Ljk3Ni45NXYxLjc1M2MwIC41MjUtLjQzNy45NS0uOTc2Ljk1YS45NjQuOTY0IDAgMDEtLjk3Ni0uOTV2LTEuNzUyYzAtLjUyNS40MzctLjk1MS45NzYtLjk1MXpNNy42MzUgNS4wODdjLTEuMDUuMTAyLTEuOTM1LjQzOC0yLjM4NS45MDYtLjk3NSAxLjAzNy0uNzY1IDMuNjY4LS4yMSA0LjIyNC40MDUuMzk0IDEuMTcuNjU3IDEuOTk1LjY1N2guMDljLjY0OS0uMDEzIDEuNzg1LS4xNzYgMi43My0xLjExLjQzNS0uNDEuNzA1LTEuNDMzLjY3NS0yLjQ3LS4wMy0uODM0LS4yNy0xLjUyLS42My0xLjgxMy0uMzktLjMzNi0xLjI3NS0uNDgyLTIuMjY1LS4zOTR6bTYuNDY1LjM5NGMtLjM2LjI5Mi0uNi45OC0uNjMgMS44MTMtLjAzIDEuMDM3LjI0IDIuMDYuNjc1IDIuNDcuOTY4Ljk1NyAyLjEzNiAxLjEwNCAyLjc3NiAxLjExaC4wNDRjLjgyNSAwIDEuNTktLjI2MyAxLjk5NS0uNjU3LjU1NS0uNTU2Ljc2NS0zLjE4Ny0uMjEtNC4yMjQtLjQ1LS40NjgtMS4zMzUtLjgwNC0yLjM4NS0uOTA2LS45OS0uMDg4LTEuODc1LjA1OC0yLjI2NS4zOTR6TTEyIDcuNjE1Yy0uMjQgMC0uNTI1LjAxNS0uODQuMDQ0LjAzLjE2LjA0NS4zMzYuMDYuNTI2bC0uMDAxLjE1OWEyLjk0IDIuOTQgMCAwMS0uMDE0LjI1Yy4yMjUtLjAyMi40MjUtLjAyNy42MTItLjAyOGguMzY2Yy4xODcgMCAuMzg3LjAwNi42MTIuMDI4LS4wMTUtLjE0Ni0uMDE1LS4yNzctLjAxNS0uNDA5LjAxNS0uMTkuMDMtLjM2NS4wNi0uNTI2YTkuMjkgOS4yOSAwIDAwLS44NC0uMDQ0eiI+PC9wYXRoPjwvc3ZnPg==',
      opencode: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+b3BlbmNvZGU8L3RpdGxlPjxwYXRoIGQ9Ik0xNiA2SDh2MTJoOFY2em00IDE2SDRWMmgxNnYyMHoiPjwvcGF0aD48L3N2Zz4=',
      xai: 'data:image/svg+xml;base64,PHN2ZyBmaWxsPSIjRThFOEU4IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGhlaWdodD0iMWVtIiBzdHlsZT0iZmxleDpub25lO2xpbmUtaGVpZ2h0OjEiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjFlbSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+R3JvazwvdGl0bGU+PHBhdGggZD0iTTYuNDY5IDguNzc2TDE2LjUxMiAyM2gtNC40NjRMMi4wMDUgOC43NzZINi40N3ptLS4wMDQgNy45bDIuMjMzIDMuMTY0TDYuNDY3IDIzSDJsNC40NjUtNi4zMjR6TTIyIDIuNTgyVjIzaC0zLjY1OVY3Ljc2NEwyMiAyLjU4MnpNMjIgMWwtOS45NTIgMTQuMDk1LTIuMjMzLTMuMTYzTDE3LjUzMyAxSDIyeiI+PC9wYXRoPjwvc3ZnPg==',
      google: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0OCA0OCI+PHBhdGggZmlsbD0iI0VBNDMzNSIgZD0iTTI0IDkuNWMzLjU0IDAgNi43MSAxLjIyIDkuMjEgMy42bDYuODUtNi44NUMzNS45IDIuMzggMzAuNDcgMCAyNCAwIDE0LjYyIDAgNi41MSA1LjM4IDIuNTYgMTMuMjJsNy45OCA2LjE5QzEyLjQzIDEzLjcyIDE3Ljc0IDkuNSAyNCA5LjV6Ii8+PHBhdGggZmlsbD0iIzQyODVGNCIgZD0iTTQ2Ljk4IDI0LjU1YzAtMS41Ny0uMTUtMy4wOS0uMzgtNC41NUgyNHY5LjAyaDEyLjk0Yy0uNTggMi45Ni0yLjI2IDUuNDgtNC43OCA3LjE4bDcuNzMgNmM0LjUxLTQuMTggNy4wOS0xMC4zNiA3LjA5LTE3LjY1eiIvPjxwYXRoIGZpbGw9IiNGQkJDMDUiIGQ9Ik0xMC41MyAyOC41OWMtLjQ4LTEuNDUtLjc2LTIuOTktLjc2LTQuNTlzLjI3LTMuMTQuNzYtNC41OWwtNy45OC02LjE5Qy45MiAxNi40NiAwIDIwLjEyIDAgMjRjMCAzLjg4LjkyIDcuNTQgMi41NiAxMC43OGw3Ljk3LTYuMTl6Ii8+PHBhdGggZmlsbD0iIzM0QTg1MyIgZD0iTTI0IDQ4YzYuNDggMCAxMS45My0yLjEzIDE1Ljg5LTUuODFsLTcuNzMtNmMtMi4xNSAxLjQ1LTQuOTIgMi4zLTguMTYgMi4zLTYuMjYgMC0xMS41Ny00LjIyLTEzLjQ3LTkuOTFsLTcuOTggNi4xOUM2LjUxIDQyLjYyIDE0LjYyIDQ4IDI0IDQ4eiIvPjwvc3ZnPg==',
    }
    /** Locale face captured at activation. */
    let localeFace

    /** A failure the page can localize. */
    class PageFailure extends Error {
      constructor(code, detail) {
        super(detail ?? code)
        this.code = code
      }
    }

    /**
     * Call one Host action.
     * @param {object} message - action payload.
     * @returns {Promise<object>} Host answer.
     */
    async function callHost(message, timeoutMs = 30000) {
      let response
      try {
        response = await fetch(API, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(message),
          credentials: 'same-origin',
          signal: AbortSignal.timeout(timeoutMs),
        })
      } catch (error) {
        throw new PageFailure('network', String(error instanceof Error ? error.message : error))
      }
      if (response.status === 401 || response.status === 403) throw new PageFailure('unauthorized')
      const text = await response.text().catch(() => '')
      let value
      try {
        value = JSON.parse(text)
      } catch {
        throw new PageFailure('unreadable', `HTTP ${response.status}`)
      }
      if (value.ok === false) throw new PageFailure(typeof value.code === 'string' ? value.code : 'business', String(value.error ?? 'request failed'))
      if (!response.ok) throw new PageFailure('http', `HTTP ${response.status}`)
      return value
    }

    /**
     * Localize a failure.
     * @param {(key: string, params?: object) => string} t - translator.
     * @param {unknown} failure - caught failure.
     * @param {string} fallbackKey - action-specific dictionary key.
     * @returns {string} one sentence.
     */
    const FAILURE_KEYS = {
      invalid_url: 'invalidUrl',
      invalid_route: 'invalidRoute',
      route_taken: 'routeTaken',
      catalog_route: 'catalogRoute',
      not_removable: 'notRemovable',
      key_required: 'keyGeminiRequired',
      models_required: 'emptyModels',
      duplicate_model: 'duplicateId',
      invalid_reasoning: 'invalidReasoning',
      invalid_number: 'invalidNumber',
      credential_write_failed: 'saveFailed',
      missing_settings: 'settingsUnavailable',
      missing_credentials: 'settingsUnavailable',
    }

    function describeFailure(t, failure, fallbackKey) {
      if (failure instanceof PageFailure) {
        if (failure.code === 'unauthorized') return t('unauthorized')
        if (failure.code === 'network') return t('requestFailed')
        if (failure.code === 'conflict') return t('conflict')
        if (failure.code === 'unreadable') return t('unreadable')
        const mapped = FAILURE_KEYS[failure.code]
        if (mapped !== undefined) return t(mapped)
        if (failure.message !== '' && failure.message !== failure.code) return failure.message
      }
      if (failure instanceof Error && failure.message !== '') return failure.message
      return t(fallbackKey)
    }

    /** Translate with `{name}` placeholders. */
    function withParams(t, key, params) {
      let text = t(key)
      for (const [name, value] of Object.entries(params ?? {})) text = text.split(`{${name}}`).join(String(value))
      return text
    }

    /** Compact token counts. */
    function formatCount(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—'
      if (value >= 1_000_000) return `${Number((value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1))}M`
      if (value >= 1_000) return `${Number((value / 1_000).toFixed(value % 1_000 === 0 ? 0 : 1))}K`
      return String(Math.round(value))
    }

    /** Whether two visible labels would repeat the same text. */
    function sameText(left, right) {
      return String(left ?? '').trim().toLowerCase() === String(right ?? '').trim().toLowerCase()
    }

    /** Protocol label for the page. */
    function protocolLabel(t, api) {
      switch (api) {
        case 'openai-completions': return 'OpenAI Chat Completions'
        case 'openai-responses': return 'OpenAI Responses'
        case 'anthropic-messages': return 'Anthropic Messages'
        case 'google-generative-ai': return 'Gemini API'
        default: return t('protocolCatalog')
      }
    }

    /** Render an icon path. */
    function icon(children, size = 16) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      }, ...children)
    }

    const SearchIcon = ({ size = 14 }) => icon([h('circle', { cx: 11, cy: 11, r: 6.5 }), h('path', { d: 'm16 16 4.5 4.5' })], size)
    const PlusIcon = ({ size = 14 }) => icon([h('path', { d: 'M12 5v14M5 12h14' })], size)
    const SyncIcon = ({ size = 14 }) => icon([h('path', { d: 'M20 11a8 8 0 0 0-14.2-4.8L4 8' }), h('path', { d: 'M4 4v4h4' }), h('path', { d: 'M4 13a8 8 0 0 0 14.2 4.8L20 16' }), h('path', { d: 'M20 20v-4h-4' })], size)
    const CloseIcon = ({ size = 14 }) => icon([h('path', { d: 'm6 6 12 12M18 6 6 18' })], size)
    const TrashIcon = ({ size = 14 }) => icon([h('path', { d: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5' })], size)
    const EyeIcon = ({ size = 14 }) => icon([h('path', { d: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z' }), h('circle', { cx: 12, cy: 12, r: 2.6 })], size)
    const CheckIcon = ({ size = 14 }) => icon([h('path', { d: 'm5 12 4.2 4.2L19 6.5' })], size)
    const CopyIcon = ({ size = 14 }) => icon([h('rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }), h('path', { d: 'M5 15V6a2 2 0 0 1 2-2h9' })], size)
    const PencilIcon = ({ size = 14 }) => icon([h('path', { d: 'M4 20h4l10-10a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5 4 20Z' }), h('path', { d: 'm13.5 7.5 3 3' })], size)
    const EyeOffIcon = ({ size = 14 }) => icon([h('path', { d: 'M3 3l18 18' }), h('path', { d: 'M10.6 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.4 3.1M6.3 6.8A17.3 17.3 0 0 0 2.5 12S6 18 12 18a9.3 9.3 0 0 0 3.3-.6' }), h('path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' })], size)
    const PulseIcon = ({ size = 14 }) => icon([h('path', { d: 'M2.5 12h4.1l2.3-6.2 4 12.4 2.3-6.2h4.3' })], size)
    const TextTypeIcon = ({ size = 16 }) => icon([h('path', { d: 'M5 5.5h14M12 5.5V19' })], size)
    const ImageTypeIcon = ({ size = 16 }) => icon([
      h('rect', { x: 3.5, y: 5, width: 17, height: 14, rx: 2 }),
      h('circle', { cx: 8.5, cy: 9.5, r: 1.5 }),
      h('path', { d: 'm4.5 17 5-5 3.5 3.5 2.5-2.5 4.5 4.5' }),
    ], size)
    const ChevronDownIcon = ({ size = 14 }) => icon([h('path', { d: 'm6 9 6 6 6-6' })], size)
    const ChevronUpIcon = ({ size = 14 }) => icon([h('path', { d: 'm6 15 6-6 6 6' })], size)
    const AudioIcon = ({ size = 13 }) => icon([h('path', { d: 'M4 10v4M8 7v10M12 4.5v15M16 7v10M20 10v4' })], size)
    const VideoIcon = ({ size = 13 }) => icon([h('rect', { x: 3, y: 6.5, width: 12, height: 11, rx: 2 }), h('path', { d: 'm15 12 6-3.5v11L15 16' })], size)
    const DocumentIcon = ({ size = 13 }) => icon([h('path', { d: 'M7 3.5h7l4 4V20.5H7z' }), h('path', { d: 'M14 3.5V8h4' })], size)
    const WrenchIcon = ({ size = 13 }) => icon([h('path', { d: 'M14.7 6.3a4 4 0 0 1 5 5L11 20H6v-5l8.7-8.7Z' })], size)
    const BulbIcon = ({ size = 13 }) => icon([h('path', { d: 'M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z' })], size)
    const KeyIcon = ({ size = 14 }) => icon([h('circle', { cx: 8, cy: 15, r: 3.2 }), h('path', { d: 'm10.3 12.7 8.2-8.2M15 8l2 2M17 6l2 2' })], size)
    const SettingsIcon = ({ size = 15 }) => icon([
      h('circle', { cx: 12, cy: 12, r: 3.1 }),
      h('path', { d: 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z' }),
    ], size)
    const MinusIcon = ({ size = 15 }) => icon([h('path', { d: 'M5 12h14' })], size)
    const ProbeIcon = ({ size = 14 }) => icon([
      h('circle', { cx: 11, cy: 11, r: 5.5 }),
      h('path', { d: 'm15 15 4.5 4.5M11 8.2v5.6M8.2 11h5.6' }),
    ], size)

    /** A small chip. */
    function Tag({ children, tone: tagTone = '', title }) {
      return h('span', { className: `mm-tag ${tagTone}`, title }, children)
    }

    /** A labelled control. */
    function Field({ label, hint, children }) {
      return h('div', { className: 'mm-field' },
        h('span', { className: 'mm-label' }, label),
        children,
        hint === undefined ? null : h('p', { className: 'mm-hint' }, hint),
      )
    }

    /** A modal shell with Escape and backdrop dismissal. */
    function Modal({ title, children, footer, onClose, wide = false, closeLabel = 'Close' }) {
      const ref = useRef(null)
      const closeRef = useRef(onClose)
      closeRef.current = onClose
      useEffect(() => {
        const previous = document.activeElement
        const onKey = (event) => {
          if (event.key === 'Escape') { event.preventDefault(); closeRef.current() }
        }
        document.addEventListener('keydown', onKey)
        const timer = setTimeout(() => {
          const first = ref.current?.querySelector('.mm-modal-body input:not([disabled]), .mm-modal-body select:not([disabled]), .mm-modal-body button:not([disabled])')
          const fallback = ref.current?.querySelector('.mm-modal-head button:not([disabled])')
          ;(first ?? fallback)?.focus?.()
        }, 0)
        return () => {
          document.removeEventListener('keydown', onKey)
          clearTimeout(timer)
          if (typeof HTMLElement !== 'undefined' && previous instanceof HTMLElement && previous.isConnected) previous.focus?.()
        }
      }, [])
      const trapFocus = event => {
        if (event.key !== 'Tab' || ref.current === null) return
        const focusable = [...ref.current.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
      return h('div', {
        className: 'mm-modal-backdrop',
        onMouseDown: event => { if (event.target === event.currentTarget) onClose() },
      }, h('div', {
        className: `mm-modal ${wide ? 'wide' : ''}`, ref, role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
        onKeyDown: trapFocus,
      },
        h('div', { className: 'mm-modal-head' },
          h('h3', { className: 'mm-modal-title' }, title),
          h('button', { type: 'button', className: 'mm-icon-button', 'aria-label': closeLabel, onClick: onClose }, h(CloseIcon, { size: 19 })),
        ),
        h('div', { className: 'mm-modal-body' }, children),
        footer === undefined ? null : h('div', { className: 'mm-modal-foot' }, footer),
      ))
    }

    /** A right-to-left drawer with the same focus and Escape rules as a modal. */
    function Drawer({ title, subtitle, children, footer, onClose, wide = false, closeLabel = 'Close' }) {
      const ref = useRef(null)
      const closeRef = useRef(onClose)
      const [frame, setFrame] = useState(null)
      closeRef.current = onClose
      useEffect(() => {
        const panel = ref.current?.closest('[data-shortcut-modal="settings"]')
        const options = panel?.lastElementChild ?? panel
        const detail = ref.current?.closest('.mm-page')?.querySelector('.mm-detail') ?? options
        const measure = () => {
          if (options === undefined || options === null || detail === undefined || detail === null) return
          const vertical = options.getBoundingClientRect()
          const horizontal = detail.getBoundingClientRect()
          setFrame({ top: vertical.top, left: horizontal.left, width: horizontal.width, height: vertical.height })
        }
        measure()
        const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
        observer?.observe(options ?? document.documentElement)
        observer?.observe(detail ?? document.documentElement)
        window.addEventListener('resize', measure)
        return () => {
          observer?.disconnect()
          window.removeEventListener('resize', measure)
        }
      }, [])
      useEffect(() => {
        const previous = document.activeElement
        const onKey = event => {
          if (event.key === 'Escape') { event.preventDefault(); closeRef.current() }
        }
        document.addEventListener('keydown', onKey)
        const timer = setTimeout(() => {
          const first = ref.current?.querySelector('.mm-drawer-body input:not([disabled]), .mm-drawer-body select:not([disabled]), .mm-drawer-body button:not([disabled])')
          const fallback = ref.current?.querySelector('.mm-drawer-head button:not([disabled])')
          ;(first ?? fallback)?.focus?.()
        }, 0)
        return () => {
          document.removeEventListener('keydown', onKey)
          clearTimeout(timer)
          if (typeof HTMLElement !== 'undefined' && previous instanceof HTMLElement && previous.isConnected) previous.focus?.()
        }
      }, [])
      const trapFocus = event => {
        if (event.key !== 'Tab' || ref.current === null) return
        const focusable = [...ref.current.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
      return h('div', {
        className: `mm-drawer-layer${frame === null ? '' : ' is-ready'}`,
        style: frame === null ? { visibility: 'hidden' } : {
          top: `${frame.top}px`,
          left: `${frame.left}px`,
          width: `${frame.width}px`,
          height: `${frame.height}px`,
        },
      },
        h('div', { className: 'mm-drawer-mask', onMouseDown: onClose }),
        h('aside', {
          ref, className: `mm-drawer ${wide ? 'wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
          onKeyDown: trapFocus,
        },
          h('div', { className: 'mm-drawer-head' },
            h('div', { className: 'mm-drawer-title-wrap' },
              h('h3', { className: 'mm-drawer-title' }, title),
              subtitle === undefined ? null : h('p', { className: 'mm-drawer-subtitle' }, subtitle),
            ),
            h('button', { type: 'button', className: 'mm-icon-button', 'aria-label': closeLabel, onClick: onClose }, h(CloseIcon, { size: 19 })),
          ),
          h('div', { className: 'mm-drawer-body' }, children),
          footer === undefined ? null : h('div', { className: 'mm-drawer-foot' }, footer),
        ),
      )
    }

    const PROVIDER_LOGO_KEYS = {
      'deepseek-official': 'deepseek',
      'deepseek-account': 'deepseek',
      'deepseek': 'deepseek',
      'google': 'google',
      'google-vertex': 'vertexai',
      'moonshotai-cn': 'moonshot',
      'moonshotai': 'moonshot',
      'kimi-coding': 'kimi',
      'anthropic': 'anthropic',
      'openai': 'openai',
      'openai-codex': 'openai',
      'minimax': 'minimax',
      'minimax-cn': 'minimax',
      'meta': 'meta',
      'mistral': 'mistral',
      'qwen': 'qwen',
      'qwen-token-plan': 'qwen',
      'qwen-token-plan-cn': 'qwen',
      'qwen-token-plan-individual': 'qwen',
      'zai': 'zai',
      'zai-coding-cn': 'zai',
      'groq': 'groq',
      'cerebras': 'cerebras',
      'fireworks': 'fireworks',
      'together': 'together',
      'openrouter': 'openrouter',
      'nvidia': 'nvidia',
      'huggingface': 'huggingface',
      'cloudflare-ai-gateway': 'cloudflare',
      'cloudflare-workers-ai': 'cloudflare',
      'amazon-bedrock': 'bedrock',
      'azure': 'azureai',
      'ant-ling': 'ling',
      'baseten': 'baseten',
      'ollama': 'ollama',
      'xai': 'xai',
      'xiaomi-token-plan-ams': 'xiaomi',
      'xiaomi-token-plan-cn': 'xiaomi',
      'xiaomi-token-plan-sgp': 'xiaomi',
      'vercel-ai-gateway': 'vercel',
      'github-copilot': 'githubcopilot',
      'opencode': 'opencode',
      'opencode-go': 'opencode',
    }

    /** A provider logo tile, with a neutral server glyph for routes without one. */
    function Mark({ provider, size = 28 }) {
      const logo = PROVIDER_LOGOS[PROVIDER_LOGO_KEYS[provider] ?? provider]
      return h('span', {
        className: 'mm-mark',
        style: { width: `${size}px`, height: `${size}px` },
        'aria-hidden': 'true',
      }, logo === undefined
        ? h('svg', {
          width: Math.round(size * 0.56), height: Math.round(size * 0.56), viewBox: '0 0 24 24',
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        },
          h('rect', { x: 4, y: 4, width: 16, height: 6, rx: 2 }),
          h('rect', { x: 4, y: 14, width: 16, height: 6, rx: 2 }),
          h('circle', { cx: 8, cy: 7, r: 0.9, fill: 'currentColor', stroke: 'none' }),
          h('circle', { cx: 8, cy: 17, r: 0.9, fill: 'currentColor', stroke: 'none' }),
        )
        : h('img', { src: logo, alt: '', draggable: 'false' }))
    }

    /** Determine the visual provider status. */
    function providerDot(provider) {
      if (!provider.active) return 'off'
      if (provider.kind === 'account') return 'on'
      if (provider.credentialRef === undefined) return 'on'
      if (provider.credential?.configured === true) return 'on'
      if (provider.nativeAuth !== undefined && provider.nativeAuth.env.length === 0) return 'on'
      return 'warn'
    }

    /** Turn one Host model row into an editable draft row. */
    function modelDraft(model) {
      return {
        id: model.id,
        name: model.name ?? '',
        description: model.description,
        contextWindow: model.contextWindow === undefined ? '' : String(model.contextWindow),
        maxTokens: model.maxTokens === undefined ? '' : String(model.maxTokens),
        input: Array.isArray(model.input) ? [...model.input] : [],
        reasoningMode: model.reasoningMode ?? 'inherit',
        reasoningEfforts: model.reasoningEfforts === undefined ? {} : { ...model.reasoningEfforts },
        reasoning: model.reasoning,
        source: model.source ?? 'catalog',
        configured: model.configured === true,
      }
    }

    /** A blank model row. */
    function blankModel() {
      return {
        id: '', name: '', description: undefined, contextWindow: '', maxTokens: '', input: ['text', 'image'],
        reasoningMode: 'inherit', reasoningEfforts: {}, reasoning: undefined,
        source: 'manual', configured: false,
      }
    }

    /** Turn one Host provider row into an editable draft. */
    function providerDraft(provider) {
      return {
        displayName: provider.profile?.displayName ?? '',
        baseURL: provider.profile?.baseURL ?? '',
        api: provider.api ?? provider.profile?.api ?? '',
        defaultReasoning: provider.profile?.reasoning ?? '',
        reasoningEffort: provider.profile?.reasoningEffort ?? '',
        modelsMode: provider.modelsMode ?? 'inherit',
        models: (provider.models ?? []).map(modelDraft),
      }
    }

    /** The levels a model may declare for this protocol. */
    function allowedLevels(api) {
      if (api === GEMINI) return GEMINI_LEVELS
      return ALL_LEVELS
    }

    /** Human-readable reasoning badges for a draft row. */
    function reasoningLabels(model) {
      if (model.reasoningMode === 'custom') {
        return Object.keys(model.reasoningEfforts ?? {})
      }
      if (model.reasoningMode === 'off') return []
      return (model.reasoning?.efforts ?? []).map(effort => effort.id)
    }

    /**
     * Validate one draft before a write.
     * @returns {string|undefined} dictionary key of the first problem.
     */
    function validateDraft(provider, draft) {
      const api = provider.kind === 'piai' ? draft.api : provider.api
      if (draft.modelsMode !== 'inherit') {
        if (draft.models.length === 0) return 'emptyModels'
        const seen = new Set()
        for (const model of draft.models) {
          const id = model.id.trim()
          if (id === '') return 'emptyId'
          if (seen.has(id)) return 'duplicateId'
          seen.add(id)
          for (const field of ['contextWindow', 'maxTokens']) {
            if (model[field] === '') continue
            const number = Number(model[field])
            if (!Number.isInteger(number) || number <= 0) return 'invalidNumber'
          }
          if (provider.kind === 'deepseek' && (!Array.isArray(model.input) || model.input.length === 0)) return 'inputRequired'
          if (provider.kind !== 'piai' || model.reasoningMode !== 'custom') continue
          const entries = Object.entries(model.reasoningEfforts ?? {})
          if (entries.length === 0 || !entries.some(([level]) => level !== 'off')) return 'reasoningRequired'
          for (const [level, value] of entries) {
            if (!ALL_LEVELS.includes(level)) return 'invalidReasoning'
            if (api === GEMINI && !GEMINI_LEVELS.includes(level)) return 'reasoningGeminiHint'
            if (api === GEMINI && value !== level) return 'reasoningGeminiHint'
            if (level !== 'off' && (typeof value !== 'string' || value.trim() === '')) return 'reasoningValueRequired'
          }
        }
      } else if (provider.declared || provider.kind !== 'piai') {
        return 'emptyModels'
      }
      if (provider.kind === 'piai' && provider.declared && draft.modelsMode === 'inherit') return 'emptyModels'
      return undefined
    }

    /** Build the model rows sent to the Host. */
    function wireModels(draft) {
      return draft.models.map(model => ({
        id: model.id.trim(),
        name: model.name.trim(),
        description: model.description,
        contextWindow: model.contextWindow === '' ? undefined : model.contextWindow,
        maxTokens: model.maxTokens === '' ? undefined : model.maxTokens,
        input: model.input,
        reasoningMode: model.reasoningMode,
        reasoningEfforts: model.reasoningMode === 'custom' ? model.reasoningEfforts : undefined,
      }))
    }

    /** Apply provider/model changes through the Host. */
    async function requestSave(provider, draft, baseline, keyDraft, removeKey) {
      const values = {}
      if (provider.kind === 'piai') {
        if (draft.displayName.trim() !== (baseline.displayName ?? '').trim()) values.displayName = draft.displayName.trim() || null
        if (draft.baseURL.trim() !== (baseline.baseURL ?? '').trim()) values.baseURL = draft.baseURL.trim() || null
        if (provider.declared && draft.api !== (baseline.api ?? '')) values.api = draft.api || null
        if ((draft.defaultReasoning ?? '') !== (baseline.defaultReasoning ?? '')) values.defaultReasoning = draft.defaultReasoning || null
      } else if (provider.kind === 'deepseek') {
        if (draft.baseURL.trim() !== (baseline.baseURL ?? '').trim()) values.baseURL = draft.baseURL.trim() || null
        if (draft.reasoningEffort !== (baseline.reasoningEffort ?? '')) values.reasoningEffort = draft.reasoningEffort || null
      }
      const modelsDirty = draft.modelsMode !== baseline.modelsMode
        || JSON.stringify(draft.models) !== JSON.stringify(baseline.models)
      return callHost({
        action: 'save',
        provider: provider.id,
        revision: provider.revision,
        values,
        modelsDirty,
        modelsMode: draft.modelsMode,
        models: modelsDirty ? wireModels(draft) : [],
        ...keyDraft.trim() === '' ? {} : { key: keyDraft.trim() },
        ...removeKey ? { removeKey: true } : {},
      })
    }

    /** Page shell. */
    function ModelManager(props) {
      const { t, locale } = props
      const [, forceLocale] = useState(0)
      useEffect(() => {
        if (locale === undefined) return undefined
        return locale.subscribe(() => forceLocale(value => value + 1))
      }, [locale])

      const [snapshot, setSnapshot] = useState(null)
      const [status, setStatus] = useState({ kind: 'loading' })
      const [selectedId, setSelectedId] = useState(null)
      const [query, setQuery] = useState('')
      const [draft, setDraft] = useState(null)
      const [baseline, setBaseline] = useState(null)
      const [keyDraft, setKeyDraft] = useState('')
      const [removeKey, setRemoveKey] = useState(false)
      const [revealKey, setRevealKey] = useState(false)
      const [saving, setSaving] = useState(false)
      const [saved, setSaved] = useState(false)
      const [saveError, setSaveError] = useState(undefined)
      const [autoPaused, setAutoPaused] = useState(false)
      const [editingModel, setEditingModel] = useState(null)
      const [addOpen, setAddOpen] = useState(false)
      const [deleteOpen, setDeleteOpen] = useState(false)
      const [syncOpen, setSyncOpen] = useState(false)

      const skipResetRef = useRef(false)
      const draftRef = useRef(null)
      const baselineRef = useRef(null)
      const selectedRef = useRef(null)
      const keyRef = useRef('')
      const removeKeyRef = useRef(false)
      const savingRef = useRef(false)
      const autoPausedRef = useRef(false)
      const autoTimerRef = useRef()
      const autoSaveRef = useRef(null)
      draftRef.current = draft
      baselineRef.current = baseline
      keyRef.current = keyDraft
      removeKeyRef.current = removeKey
      autoPausedRef.current = autoPaused

      const load = useCallback(async (selectAfter) => {
        setStatus(current => current.kind === 'ready' ? { ...current, refreshing: true } : { kind: 'loading' })
        try {
          const answer = await callHost({ action: 'state' })
          setSnapshot(answer)
          setStatus({ kind: 'ready' })
          if (selectAfter !== undefined) setSelectedId(selectAfter)
        } catch (error) {
          setStatus({ kind: 'error', message: describeFailure(t, error, 'loadFailed') })
        }
      }, [t])

      useEffect(() => { void load() }, [load])

      const providers = snapshot?.providers ?? []
      const selected = providers.find(provider => provider.id === selectedId) ?? null
      selectedRef.current = selected

      const [capabilities, setCapabilities] = useState({})
      useEffect(() => {
        const ids = (selected?.models ?? []).map(model => model.id).filter(id => typeof id === 'string' && id !== '')
        if (ids.length === 0) { setCapabilities({}); return undefined }
        let cancelled = false
        void callHost({ action: 'capabilities', provider: selected.id, models: ids }, 45000)
          .then(answer => { if (!cancelled) setCapabilities(answer.capabilities ?? {}) })
          .catch(() => { if (!cancelled) setCapabilities({}) })
        return () => { cancelled = true }
      }, [selected?.id, selected?.models])

      useEffect(() => {
        if (providers.length === 0) { setSelectedId(null); return }
        if (providers.some(provider => provider.id === selectedId)) return
        const preferred = providers.find(provider => provider.id === 'deepseek-official') ?? providers[0]
        setSelectedId(preferred.id)
      }, [providers, selectedId])

      useEffect(() => {
        if (skipResetRef.current) {
          skipResetRef.current = false
          return
        }
        if (selected === null) {
          setDraft(null)
          setBaseline(null)
          return
        }
        const next = providerDraft(selected)
        setDraft(next)
        setBaseline(next)
        setKeyDraft('')
        setRemoveKey(false)
        setRevealKey(false)
        setSaveError(undefined)
        setAutoPaused(false)
        setEditingModel(null)
      }, [selectedId, snapshot])

      useEffect(() => {
        if (!saved) return undefined
        const timer = setTimeout(() => setSaved(false), 3200)
        return () => clearTimeout(timer)
      }, [saved])

      const dirty = useMemo(() => {
        if (draft === null || baseline === null) return false
        return JSON.stringify(draft) !== JSON.stringify(baseline) || keyDraft.trim() !== '' || removeKey
      }, [draft, baseline, keyDraft, removeKey])

      useEffect(() => {
        if (!dirty) return undefined
        const warn = event => { event.preventDefault(); event.returnValue = '' }
        window.addEventListener('beforeunload', warn)
        return () => window.removeEventListener('beforeunload', warn)
      }, [dirty])

      const visibleProviders = useMemo(() => {
        const needle = query.trim().toLowerCase()
        if (needle === '') return providers
        return providers.filter(provider =>
          provider.displayName.toLowerCase().includes(needle) || provider.id.toLowerCase().includes(needle))
      }, [providers, query])

      const selectProvider = async provider => {
        if (provider.id === selectedId) return
        if (dirty) {
          setAutoPaused(false)
          const persisted = await autoSaveRef.current?.()
          if (persisted === false && !window.confirm(t('discardDraft'))) return
        }
        setSelectedId(provider.id)
        setEditingModel(null)
        setSyncOpen(false)
        setSaved(false)
        setSaveError(undefined)
      }

      const patchDraft = patch => {
        setSaveError(undefined)
        setAutoPaused(false)
        setDraft(current => current === null ? current : { ...current, ...patch })
      }
      const patchModel = (index, patch, markExplicit = true) => {
        setSaveError(undefined)
        setAutoPaused(false)
        setDraft(current => {
          if (current === null) return current
          const models = current.models.map((model, at) => at === index ? { ...model, ...patch } : model)
          return { ...current, models, modelsMode: markExplicit ? 'explicit' : current.modelsMode }
        })
      }
      const changeKey = value => { setKeyDraft(value); setSaveError(undefined); setAutoPaused(false) }
      const changeRemoveKey = value => { setRemoveKey(value); setSaveError(undefined); setAutoPaused(false) }

      const applyState = (state, selectAfter) => {
        setSnapshot(state)
        setStatus({ kind: 'ready' })
        if (selectAfter !== undefined) setSelectedId(selectAfter)
      }

      const autoSave = useCallback(async () => {
        const currentSelected = selectedRef.current
        const currentDraft = draftRef.current
        const currentBaseline = baselineRef.current
        if (currentSelected === null || currentDraft === null || currentBaseline === null) return false
        if (savingRef.current || (currentSelected.kind !== 'piai' && currentSelected.kind !== 'deepseek')) return false
        const problem = validateDraft(currentSelected, currentDraft)
        if (problem !== undefined) {
          setAutoPaused(true)
          setSaveError(t(problem))
          return false
        }
        if (currentSelected.kind === 'piai' && currentDraft.api === GEMINI
          && currentSelected.credential?.configured !== true && keyRef.current.trim() === '') {
          setAutoPaused(true)
          setSaveError(t('keyGeminiRequired'))
          return false
        }
        if (currentSelected.kind === 'piai' && currentSelected.declared && currentDraft.modelsMode === 'inherit') {
          setAutoPaused(true)
          setSaveError(t('emptyModels'))
          return false
        }
        const sentDraft = structuredClone(currentDraft)
        const sentKey = keyRef.current.trim()
        const sentRemove = removeKeyRef.current
        savingRef.current = true
        setSaving(true)
        setSaved(false)
        setSaveError(undefined)
        try {
          const answer = await requestSave(currentSelected, sentDraft, currentBaseline, sentKey, sentRemove)
          skipResetRef.current = true
          setSnapshot(answer.state)
          setBaseline(sentDraft)
          if (keyRef.current.trim() === sentKey) setKeyDraft('')
          if (removeKeyRef.current === sentRemove) setRemoveKey(false)
          setSaveError(undefined)
          setAutoPaused(false)
          setSaved(true)
          return true
        } catch (error) {
          setAutoPaused(true)
          if (error instanceof PageFailure && (error.code === 'conflict' || error.code === 'credential_write_failed')) {
            await load(currentSelected.id)
            setSaveError(error.code === 'conflict' ? t('conflict') : describeFailure(t, error, 'saveFailed'))
          } else {
            setSaveError(describeFailure(t, error, 'saveFailed'))
          }
          return false
        } finally {
          savingRef.current = false
          setSaving(false)
        }
      }, [load, t])
      autoSaveRef.current = autoSave

      useEffect(() => {
        if (!dirty || autoPaused || saving || selected === null || draft === null || snapshot?.writable === false) return undefined
        if (selected.kind !== 'piai' && selected.kind !== 'deepseek') return undefined
        clearTimeout(autoTimerRef.current)
        autoTimerRef.current = setTimeout(() => { void autoSaveRef.current?.() }, 600)
        return () => { clearTimeout(autoTimerRef.current) }
      }, [dirty, autoPaused, saving, selected, draft, keyDraft, removeKey, snapshot?.writable])

      const probeModelReasoning = useCallback(async (modelId) => {
        const provider = selectedRef.current
        if (provider === null) throw new PageFailure('missing_provider', 'Select a provider first')
        return callHost({
          action: 'probe-reasoning',
          provider: provider.id,
          model: modelId,
        }, 180000)
      }, [])

      const added = (state, route) => {
        setAddOpen(false)
        applyState(state, route)
        setSaved(false)
        setAutoPaused(false)
        setEditingModel(null)
        setSyncOpen(false)
      }

      const deleted = state => {
        setDeleteOpen(false)
        applyState(state)
        setSaved(false)
        setAutoPaused(false)
        setEditingModel(null)
        setSyncOpen(false)
      }

      const removeModelAt = index => {
        const current = draftRef.current
        if (current === null) return
        if (current.models.length <= 1) {
          setAutoPaused(true)
          setSaveError(t('keepOneModel'))
          return
        }
        setSaveError(undefined)
        setAutoPaused(false)
        setDraft(state => state === null ? state : {
          ...state,
          modelsMode: 'explicit',
          models: state.models.filter((_model, at) => at !== index),
        })
        setEditingModel(currentIndex => currentIndex === null ? null : currentIndex === index ? null : currentIndex > index ? currentIndex - 1 : currentIndex)
      }

      const closeModelDrawer = () => {
        const index = editingModel
        setEditingModel(null)
        const model = index === null ? undefined : draftRef.current?.models[index]
        if (model !== undefined && model.id.trim() === '') {
          setDraft(state => state === null ? state : { ...state, models: state.models.filter((_entry, at) => at !== index) })
          setAutoPaused(false)
          return
        }
        if (dirty) void autoSaveRef.current?.()
      }

      const addSyncedModel = candidate => {
        setAutoPaused(false)
        setSaveError(undefined)
        setDraft(current => {
          if (current === null) return current
          if (current.models.some(model => model.id === candidate.id)) return current
          const kept = current.models.filter(model => model.id.trim() !== '')
          return {
            ...current,
            modelsMode: 'explicit',
            models: [...kept, modelDraft({ ...candidate, source: 'endpoint', configured: false })],
          }
        })
      }

      const removeAllModels = () => {
        setAutoPaused(true)
        setSaveError(t('keepOneModel'))
        setEditingModel(null)
        setDraft(current => current === null ? current : { ...current, modelsMode: 'explicit', models: [] })
      }

      const closeSyncDrawer = () => {
        if (draftRef.current !== null && draftRef.current.models.length === 0
          && baselineRef.current !== null && baselineRef.current.models.length > 0) {
          setDraft(baselineRef.current)
          setAutoPaused(false)
          setSaveError(t('keepOneModel'))
        } else if (dirty) {
          void autoSaveRef.current?.()
        }
        setSyncOpen(false)
      }

      const flushPending = async () => {
        if (!dirty) return true
        setAutoPaused(false)
        return (await autoSaveRef.current?.()) !== false
      }

      if (status.kind === 'loading' && snapshot === null) {
        return h('div', { className: 'mm-page' }, h('style', null, STYLES),
          h('div', { className: 'mm-empty' }, h('span', { className: 'mm-spinner' }), h('p', { className: 'mm-empty-text' }, t('loading'))))
      }
      if (status.kind === 'error' && snapshot === null) {
        return h('div', { className: 'mm-page' }, h('style', null, STYLES),
          h('div', { className: 'mm-banner error' }, status.message, h('button', { type: 'button', className: 'mm-button small', onClick: () => { void load() } }, t('retry'))))
      }

      return h('div', { className: 'mm-page' },
        h('style', null, STYLES),
        snapshot?.settingsError === undefined ? null : h('div', { className: 'mm-banner error' }, t('settingsUnavailable'), ' ', snapshot.settingsError),
        snapshot?.writable === false ? h('div', { className: 'mm-banner' }, t('readOnly')) : null,
        saved ? h('div', { className: 'mm-banner success', role: 'status', 'aria-live': 'polite' }, t('saved')) : null,
        saveError === undefined ? null : h('div', { className: 'mm-banner error', role: 'alert' }, saveError),
        status.kind === 'error' ? h('div', { className: 'mm-banner error', role: 'alert' }, status.message) : null,
        h('div', { className: 'mm-shell' },
          h('aside', { className: 'mm-sidebar' },
            h('div', { className: 'mm-side-head' },
              h('span', { className: 'mm-side-title' }, t('providers')),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '4px' } },
                h('span', { className: 'mm-card-meta' }, String(providers.length)),
                h('button', {
                  type: 'button', className: 'mm-icon-button', title: t('refresh'), 'aria-label': t('refresh'),
                  onClick: () => {
                    void (async () => {
                      if (await flushPending()) void load(selectedId ?? undefined)
                    })()
                  },
                }, h(SyncIcon, { size: 14 })),
              ),
            ),
            h('div', { className: 'mm-search' }, h(SearchIcon), h('input', {
              className: 'mm-input', type: 'search', value: query, placeholder: t('searchProviders'),
              'aria-label': t('searchProviders'), onChange: event => setQuery(event.target.value),
            })),
            h('ul', { className: 'mm-provider-list' },
              visibleProviders.length === 0
                ? h('li', { className: 'mm-hint', style: { padding: '8px 4px' } }, providers.length === 0 ? t('noProviders') : t('noMatch'))
                : visibleProviders.map(provider => h('li', { key: provider.id },
                  h('button', {
                    type: 'button', className: `mm-provider ${provider.id === selectedId ? 'is-selected' : ''}`,
                    'aria-current': provider.id === selectedId ? 'true' : undefined,
                    onClick: () => selectProvider(provider),
                  },
                    h(Mark, { provider: provider.id, size: 28 }),
                    h('span', { className: 'mm-provider-copy' },
                      h('span', { className: 'mm-provider-name' }, provider.displayName),
                      sameText(provider.displayName, provider.id) ? null : h('span', { className: 'mm-provider-id' }, provider.id),
                    ),
                    h('span', { className: 'mm-provider-count' }, withParams(t, 'modelsCount', { count: provider.models.length })),
                    h('span', {
                      className: `mm-dot ${providerDot(provider)}`,
                      role: 'img',
                      'aria-label': providerDot(provider) === 'on' ? t('active') : providerDot(provider) === 'warn' ? t('keyMissing') : t('inactive'),
                      title: providerDot(provider) === 'on' ? t('active') : providerDot(provider) === 'warn' ? t('keyMissing') : t('inactive'),
                    }),
                  ),
                )),
            ),
            h('button', {
              type: 'button', className: 'mm-button mm-side-add',
              onClick: () => {
                void (async () => {
                  if (await flushPending()) setAddOpen(true)
                })()
              },
              disabled: snapshot?.writable === false,
            }, h(PlusIcon), t('addProvider')),
          ),
          h('div', { className: 'mm-detail' },
            selected === null
              ? h('div', { className: 'mm-card' }, h('div', { className: 'mm-empty' },
                h(Mark, { size: 42 }),
                h('span', { className: 'mm-empty-title' }, t('emptyTitle')),
                h('p', { className: 'mm-empty-text' }, t('emptyHint')),
              ))
              : h(ProviderDetail, {
                provider: selected, draft, dirty, saving, saved, saveError,
                keyDraft, removeKey, revealKey, capabilities,
                writable: snapshot?.writable !== false,
                onKey: changeKey, onReveal: setRevealKey, onRemoveKey: changeRemoveKey,
                onPatch: patchDraft, onPatchModel: patchModel,
                onEditModel: index => setEditingModel(index),
                onRemoveModel: index => removeModelAt(index),
                onSync: () => setSyncOpen(true),
                onDelete: () => setDeleteOpen(true),
                onManualAdd: () => {
                  const index = draft === null ? 0 : draft.models.length
                  setAutoPaused(true)
                  setDraft(current => current === null ? current : { ...current, modelsMode: 'explicit', models: [...current.models, blankModel()] })
                  setEditingModel(index)
                },
                onRetry: () => { setAutoPaused(false); void autoSaveRef.current?.() },
                onFlush: () => { if (dirty) void autoSaveRef.current?.() },
                vault: props.vault,
                onRefresh: () => { void load() },
                t,
              }),
          ),
        ),
        editingModel !== null && draft !== null && draft.models[editingModel] !== undefined
          ? h(ModelSettingsDrawer, {
            model: draft.models[editingModel], index: editingModel,
            provider: selected, api: draft.api, canEdit: snapshot?.writable !== false,
            capabilities,
            saving, saveError,
            t, onPatch: patch => patchModel(editingModel, patch), onRemove: () => removeModelAt(editingModel),
            onProbe: modelId => probeModelReasoning(modelId),
            onClose: () => closeModelDrawer(),
          })
          : null,
        addOpen ? h(AddDialog, { snapshot, t, onClose: () => setAddOpen(false), onAdded: added }) : null,
        syncOpen && selected !== null ? h(SyncDialog, {
          provider: selected, draft, keyDraft, t, saving, saveError,
          currentIds: draft === null ? [] : draft.models.map(model => model.id),
          onClose: () => closeSyncDrawer(),
          onAdd: candidate => addSyncedModel(candidate),
          onRemoveAll: () => removeAllModels(),
        }) : null,
        deleteOpen && selected !== null ? h(DeleteDialog, {
          provider: selected, t, onClose: () => setDeleteOpen(false), onDeleted: deleted,
        }) : null,
      )
    }

    // ---------------------------------------------------------------------
    // Key vault: several keys per provider, kept in this browser; the active
    // one is mirrored into the credential store through the Host route.
    // ---------------------------------------------------------------------

    const VAULT_STORE_KEY = 'dsh.modelManager.keys.v1'

    function vaultRead() {
      try {
        const raw = localStorage.getItem(VAULT_STORE_KEY)
        if (raw === null) return {}
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' && parsed.providers && typeof parsed.providers === 'object' ? parsed.providers : {}
      } catch {
        return {}
      }
    }

    function vaultWrite(providers) {
      try {
        localStorage.setItem(VAULT_STORE_KEY, JSON.stringify({ providers }))
      } catch {
        // Quota or private mode: the manager still works for this page.
      }
    }

    function vaultMask(value) {
      if (typeof value !== 'string' || value.length === 0) return ''
      if (value.length <= 10) return value.slice(0, 2) + '••••' + value.slice(-2)
      return value.slice(0, 4) + '••••••••' + value.slice(-4)
    }

    function vaultId() {
      try {
        return crypto.randomUUID()
      } catch {
        return String(Date.now()) + Math.random().toString(16).slice(2)
      }
    }

    /** Snapshot store behind the key manager block. */
    function createKeyVault() {
      let state = { keys: vaultRead(), tests: {}, toast: null }
      const listeners = new Set()
      const emit = () => { for (const listener of [...listeners]) { try { listener() } catch { /* listener failure */ } } }
      const commit = (patch) => { state = Object.assign({}, state, patch); emit() }
      const subscribe = (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } }
      const getSnapshot = () => state
      const setKeys = (providerId, next) => {
        const keys = Object.assign({}, state.keys)
        if (next.length === 0) delete keys[providerId]
        else keys[providerId] = next
        vaultWrite(keys)
        commit({ keys })
      }
      const setToast = (message) => {
        commit({ toast: message })
        if (message) setTimeout(() => { if (state.toast === message) commit({ toast: null }) }, 5000)
      }
      const setTest = (providerId, entryId, result) => {
        commit({ tests: Object.assign({}, state.tests, { [providerId + ':' + entryId]: result }) })
      }
      return {
        subscribe,
        getSnapshot,
        setKeys,
        setToast,
        setTest,
        keysOf: providerId => state.keys[providerId] || [],
      }
    }

    function useVault(vault) {
      const [snapshot, setSnapshot] = useState(vault.getSnapshot())
      useEffect(() => vault.subscribe(() => setSnapshot(vault.getSnapshot())), [vault])
      return snapshot
    }

    /**
     * One provider's key manager: add, reveal, copy, edit, delete, choose the
     * active key, and test one key against the provider endpoint.
     */
    function KeyVault(props) {
      const { provider, draft, t, vault, disabled, onChanged } = props
      const state = useVault(vault)
      const [draftKey, setDraftKey] = useState('')
      const [draftLabel, setDraftLabel] = useState('')
      const [revealed, setRevealed] = useState({})
      const [copiedId, setCopiedId] = useState('')
      const [editing, setEditing] = useState(null)
      const providerId = provider.id
      const list = state.keys[providerId] || []
      const ref = provider.credentialRef

      useEffect(() => {
        if (ref === undefined) return undefined
        if (vault.keysOf(providerId).some(item => item.active === true)) return undefined
        let cancelled = false
        void (async () => {
          try {
            const answer = await callHost({ action: 'key-reveal', provider: providerId })
            const value = answer.value
            if (cancelled || typeof value !== 'string' || value === '') return
            const existing = vault.keysOf(providerId)
            if (existing.some(item => item.value === value)) {
              vault.setKeys(providerId, existing.map(item => item.value === value ? Object.assign({}, item, { active: true }) : item))
              return
            }
            vault.setKeys(providerId, [...existing, { id: vaultId(), label: '', value, active: true }])
          } catch (error) {
            if (error instanceof PageFailure && /unknown action/i.test(error.message)) vault.setToast(t('keyNeedsRestart'))
          }
        })()
        return () => { cancelled = true }
      }, [])

      const current = () => vault.keysOf(providerId)

      const copy = (entry) => {
        const done = () => {
          setCopiedId(entry.id)
          setTimeout(() => { setCopiedId(value => value === entry.id ? '' : value) }, 1400)
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(entry.value).then(done).catch(() => {})
          return
        }
        try {
          const area = document.createElement('textarea')
          area.value = entry.value
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          document.execCommand('copy')
          document.body.removeChild(area)
          done()
        } catch {
          // Clipboard unavailable.
        }
      }

      const enable = async (entry) => {
        try {
          await callHost({ action: 'key-enable', provider: providerId, key: entry.value })
          vault.setKeys(providerId, current().map(item => Object.assign({}, item, { active: item.id === entry.id })))
          if (typeof onChanged === 'function') onChanged()
        } catch (error) {
          vault.setToast(describeFailure(t, error, 'saveFailed'))
        }
      }

      const disable = async (entry) => {
        try {
          await callHost({ action: 'key-disable', provider: providerId })
          vault.setKeys(providerId, current().map(item => item.id === entry.id ? Object.assign({}, item, { active: false }) : item))
          if (typeof onChanged === 'function') onChanged()
        } catch (error) {
          vault.setToast(describeFailure(t, error, 'saveFailed'))
        }
      }

      const remove = async (entry) => {
        if (!window.confirm(t('vaultConfirmRemove'))) return
        if (entry.active === true) {
          try {
            await callHost({ action: 'key-disable', provider: providerId })
          } catch {
            // Keep the local removal even when the credential was already gone.
          }
        }
        vault.setKeys(providerId, current().filter(item => item.id !== entry.id))
        if (entry.active === true && typeof onChanged === 'function') onChanged()
      }

      const update = async (entry, patch) => {
        vault.setKeys(providerId, current().map(item => item.id === entry.id ? Object.assign({}, item, patch) : item))
        if (entry.active === true && typeof patch.value === 'string' && patch.value !== entry.value) {
          try {
            await callHost({ action: 'key-enable', provider: providerId, key: patch.value })
          } catch (error) {
            vault.setToast(describeFailure(t, error, 'saveFailed'))
          }
        }
      }

      const add = () => {
        const value = draftKey.trim()
        if (value === '') {
          vault.setToast(t('vaultEmptyKey'))
          return
        }
        const entry = { id: vaultId(), label: draftLabel.trim(), value, active: false }
        vault.setKeys(providerId, [...current(), entry])
        setDraftKey('')
        setDraftLabel('')
        if (list.length === 0) void enable(entry)
      }

      const runTest = async (entry) => {
        vault.setTest(providerId, entry.id, { phase: 'busy' })
        try {
          const answer = await callHost({
            action: 'key-test',
            provider: providerId,
            baseURL: draft === null || draft === undefined ? '' : draft.baseURL,
            api: draft === null || draft === undefined ? '' : draft.api,
            key: entry.value,
          })
          const result = answer.result ?? {}
          if (result.ok === false) {
            const status = result.status ? 'HTTP ' + String(result.status) : ''
            vault.setTest(providerId, entry.id, {
              phase: 'fail',
              message: [status, result.message].filter(Boolean).join(' · ') || t('vaultTestFail'),
            })
          } else {
            const models = typeof result.models === 'number' ? String(result.models) + ' models · ' : ''
            vault.setTest(providerId, entry.id, { phase: 'ok', message: models + String(result.latencyMs ?? 0) + 'ms' })
          }
        } catch (error) {
          vault.setTest(providerId, entry.id, { phase: 'fail', message: describeFailure(t, error, 'vaultTestFail') })
        }
      }

      const row = (entry) => {
        const isActive = entry.active === true
        const shown = revealed[entry.id] === true
        const test = state.tests[providerId + ':' + entry.id]
        if (editing !== null && editing.id === entry.id) {
          return h('div', { key: entry.id, className: 'mm-key-row', style: { flexWrap: 'wrap' } },
            h('input', {
              className: 'mm-input', value: editing.value, 'aria-label': t('apiKey'),
              onChange: event => setEditing(Object.assign({}, editing, { value: event.target.value })),
            }),
            h('input', {
              className: 'mm-input', style: { flex: '0 1 120px' }, value: editing.label, placeholder: t('vaultAddLabel'), 'aria-label': t('vaultAddLabel'),
              onChange: event => setEditing(Object.assign({}, editing, { label: event.target.value })),
            }),
            h('button', {
              type: 'button', className: 'mm-button small',
              onClick: () => {
                const value = editing.value.trim()
                if (value === '') {
                  vault.setToast(t('vaultEmptyKey'))
                  return
                }
                void update(entry, { value, label: editing.label.trim() })
                setEditing(null)
              },
            }, t('vaultSave')),
            h('button', { type: 'button', className: 'mm-button small ghost', onClick: () => setEditing(null) }, t('vaultCancel')),
          )
        }
        return h('div', { key: entry.id, className: 'mm-key-row', style: { flexWrap: 'wrap' } },
          h('button', {
            type: 'button', className: 'mm-icon-button',
            title: isActive ? t('vaultDisable') : t('vaultEnable'),
            'aria-label': isActive ? t('vaultDisable') : t('vaultEnable'),
            'aria-pressed': isActive,
            style: { color: isActive ? 'var(--dsw-alias-state-success-primary)' : 'inherit' },
            onClick: () => { void (isActive ? disable(entry) : enable(entry)) },
          }, isActive ? '●' : '○'),
          h('span', {
            style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '12px', flex: '1 1 160px', overflow: 'hidden', textOverflow: 'ellipsis' },
          }, shown ? entry.value : vaultMask(entry.value)),
          entry.label === '' ? null : h('span', { className: 'mm-hint' }, entry.label),
          isActive ? h(Tag, { tone: 'success' }, t('vaultActive')) : null,
          h('button', {
            type: 'button', className: 'mm-icon-button',
            title: shown ? t('vaultHide') : t('vaultReveal'),
            'aria-label': shown ? t('vaultHide') : t('vaultReveal'),
            onClick: () => {
              const next = Object.assign({}, revealed)
              if (shown) delete next[entry.id]
              else next[entry.id] = true
              setRevealed(next)
            },
          }, shown ? h(EyeOffIcon, { size: 17 }) : h(EyeIcon, { size: 17 })),
          h('button', {
            type: 'button', className: 'mm-icon-button',
            title: t('vaultCopy'), 'aria-label': t('vaultCopy'),
            onClick: () => copy(entry),
          }, copiedId === entry.id ? h(CheckIcon, { size: 17 }) : h(CopyIcon, { size: 17 })),
          h('button', {
            type: 'button', className: 'mm-icon-button',
            title: t('vaultEdit'), 'aria-label': t('vaultEdit'),
            onClick: () => setEditing({ id: entry.id, value: entry.value, label: entry.label }),
          }, h(PencilIcon, { size: 17 })),
          h('button', {
            type: 'button', className: 'mm-icon-button',
            title: t('vaultTest'), 'aria-label': t('vaultTesting'),
            disabled: test !== undefined && test.phase === 'busy',
            onClick: () => { void runTest(entry) },
          }, h(PulseIcon, { size: 17 })),
          h('button', {
            type: 'button', className: 'mm-icon-button', title: t('vaultRemove'), 'aria-label': t('vaultRemove'),
            disabled: disabled === true, onClick: () => { void remove(entry) },
          }, h(TrashIcon, { size: 17 })),
          test === undefined || test.phase === 'busy' || test.message === ''
            ? null
            : h('span', { className: test.phase === 'ok' ? 'mm-hint' : 'mm-error', style: { flexBasis: '100%' } },
              (test.phase === 'ok' ? '✓ ' : '✗ ') + test.message),
        )
      }

      return h('div', { className: 'mm-vault' },
        ref === undefined ? h('p', { className: 'mm-hint' }, t('vaultNoRef')) : null,
        list.length === 0 ? h('p', { className: 'mm-hint' }, t('vaultEmpty')) : list.map(row),
        ref === undefined ? null : h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', marginTop: '8px' } },
          h('input', {
            className: 'mm-input', style: { flex: '1 1 auto', minWidth: 0, width: 'auto' }, value: draftKey, placeholder: t('vaultAddPlaceholder'), 'aria-label': t('apiKey'),
            onChange: event => setDraftKey(event.target.value),
            onKeyDown: event => { if (event.key === 'Enter') add() },
          }),
          h('input', {
            className: 'mm-input', style: { flex: '0 0 110px', width: '110px' }, value: draftLabel, placeholder: t('vaultAddLabel'), 'aria-label': t('vaultAddLabel'),
            onChange: event => setDraftLabel(event.target.value),
          }),
          h('button', { type: 'button', className: 'mm-button small', style: { flex: '0 0 auto' }, disabled: disabled === true, onClick: add }, t('vaultAdd')),
        ),
        state.toast === null ? null : h('p', { className: 'mm-error' }, state.toast),
      )
    }

    /** One provider's full editor. */
    /** Per-provider proxy switch, address, and connectivity test. */
    function ProxySection({ provider, t }) {
      const [config, setConfig] = useState(null)
      const [test, setTest] = useState({ phase: 'idle' })
      const [saving, setSaving] = useState(false)
      const timer = useRef()
      useEffect(() => {
        let cancelled = false
        setConfig(null)
        setTest({ phase: 'idle' })
        void callHost({ action: 'proxy-state' }, 15000)
          .then(answer => {
            if (cancelled) return
            setConfig(answer.providers?.[provider.id] ?? { enabled: false, protocol: 'http', host: '', port: '' })
          })
          .catch(() => {
            if (!cancelled) setConfig({ enabled: false, protocol: 'http', host: '', port: '' })
          })
        return () => { cancelled = true }
      }, [provider.id])
      useEffect(() => () => clearTimeout(timer.current), [])
      if (config === null) return null
      const save = (next) => {
        setConfig(next)
        setTest({ phase: 'idle' })
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          setSaving(true)
          void callHost({ action: 'proxy-save', provider: provider.id, proxy: next }, 15000)
            .catch(() => {})
            .finally(() => setSaving(false))
        }, 500)
      }
      const patchConfig = values => save({ ...config, ...values })
      const runTest = async () => {
        setTest({ phase: 'busy' })
        try {
          const answer = await callHost({ action: 'proxy-test', provider: provider.id, proxy: config }, 30000)
          const result = answer.result ?? {}
          setTest(result.ok === true
            ? { phase: 'ok', latencyMs: result.latencyMs, status: result.status }
            : { phase: 'fail', message: result.message })
        } catch (error) {
          setTest({ phase: 'fail', message: describeFailure(t, error, 'proxyTestFail') })
        }
      }
      const enabled = config.enabled === true
      const ready = enabled && String(config.host ?? '') !== '' && Number(config.port) > 0
      const dot = test.phase === 'ok'
        ? 'var(--dsw-alias-state-success-primary)'
        : 'var(--dsw-alias-state-error-primary)'
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '7px', paddingTop: '12px', borderTop: '1px dashed var(--mm-line)' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
          h('span', { className: 'mm-label', style: { marginRight: '2px' } }, t('proxyTitle')),
          h('button', {
            type: 'button', role: 'switch', 'aria-checked': enabled, 'aria-label': t('proxyTitle'),
            onClick: () => patchConfig({ enabled: !enabled }),
            style: {
              position: 'relative', width: '38px', height: '22px', padding: 0, cursor: 'pointer', flex: 'none',
              borderRadius: '11px', border: '0.5px solid var(--mm-line-strong)',
              background: enabled ? 'var(--dsw-alias-brand-primary)' : 'transparent',
            },
          }, h('span', {
            'aria-hidden': 'true',
            style: {
              position: 'absolute', top: '2px', left: enabled ? '18px' : '2px', width: '16px', height: '16px',
              borderRadius: '50%', transition: 'left .15s ease',
              background: enabled ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-secondary)',
            },
          })),
          h('select', {
            className: 'mm-select', style: { width: '104px' }, value: config.protocol, 'aria-label': t('proxyProtocol'),
            disabled: !enabled, onChange: event => patchConfig({ protocol: event.target.value }),
          },
            h('option', { value: 'http' }, 'HTTP'),
            h('option', { value: 'socks5' }, 'SOCKS5'),
          ),
          h('input', {
            className: 'mm-input', style: { flex: '1 1 150px', width: 'auto', minWidth: '120px' },
            value: config.host ?? '', placeholder: '127.0.0.1', 'aria-label': t('proxyHost'), disabled: !enabled,
            onChange: event => patchConfig({ host: event.target.value.trim() }),
          }),
          h('input', {
            className: 'mm-input', style: { width: '84px', flex: 'none' }, value: String(config.port ?? ''),
            placeholder: '10809', inputMode: 'numeric', 'aria-label': t('proxyPort'), disabled: !enabled,
            onChange: event => patchConfig({ port: Number(event.target.value.replace(/[^0-9]/g, '')) || '' }),
          }),
          h('button', {
            type: 'button', className: 'mm-icon-button', title: t('proxyTest'), 'aria-label': t('proxyTest'),
            disabled: !ready || test.phase === 'busy', onClick: () => { void runTest() },
          }, h(PulseIcon, { size: 16 })),
          h('span', {
            role: 'img',
            'aria-label': test.phase === 'ok' ? t('proxyTestOk') : t('proxyTestFail'),
            title: test.phase === 'ok'
              ? t('proxyTestOk') + (test.latencyMs === undefined ? '' : ' · ' + String(test.latencyMs) + 'ms')
              : (test.message ?? t('proxyTestFail')),
            style: { width: '9px', height: '9px', borderRadius: '50%', flex: 'none', background: dot },
          }),
        ),
        test.phase === 'fail' && test.message !== undefined ? h('p', { className: 'mm-error' }, test.message) : null,
        h('p', { className: 'mm-hint' }, saving ? t('saving') : t('proxyHint')),
      )
    }

    function ProviderDetail(props) {
      const { provider, draft, dirty, saving, saved, saveError, keyDraft, removeKey, revealKey, writable, t } = props
      const [vaultOpen, setVaultOpen] = useState(false)
      const [keyCopied, setKeyCopied] = useState(false)
      const [keyNotice, setKeyNotice] = useState(undefined)
      if (draft === null) return null
      const account = provider.kind === 'account'
      const deepseek = provider.kind === 'deepseek'
      const piai = provider.kind === 'piai'
      const known = piai || deepseek
      const canEdit = writable && known
      const keyConfigured = provider.credential?.configured === true
      const routeLevels = (() => {
        if (provider.kind !== 'piai') return []
        const rows = draft.modelsMode === 'explicit' ? draft.models : (provider.models ?? [])
        let common = null
        for (const model of rows) {
          const levels = reasoningLabels(model)
          common = common === null ? new Set(levels) : new Set([...common].filter(level => levels.includes(level)))
        }
        return common === null ? [] : ALL_LEVELS.filter(level => common.has(level))
      })()
      const keyStatus = removeKey
        ? t('removeKeyPending')
        : keyDraft !== ''
          ? (keyConfigured ? t('keyReplace') : t('keyNew'))
          : keyConfigured
            ? (provider.credential?.source === 'file' && provider.credential?.masked !== undefined
              ? withParams(t, 'keyMasked', { masked: provider.credential.masked })
              : provider.credential?.source === undefined ? t('keySaved') : withParams(t, 'keyFromEnv', { source: provider.credential.source }))
            : t('keyMissing')
      const removeStoredKey = async () => {
        if (!window.confirm(t('removeKey') + '?')) return
        try {
          await callHost({ action: 'key-disable', provider: provider.id })
          props.onRemoveKey(false)
          props.onKey('')
          if (typeof props.onRefresh === 'function') props.onRefresh()
        } catch (error) {
          setKeyNotice(describeFailure(t, error, 'saveFailed'))
        }
      }
      const copyStoredKey = async () => {
        try {
          const answer = await callHost({ action: 'key-reveal', provider: provider.id })
          const value = answer.value
          if (typeof value !== 'string' || value === '') {
            setKeyNotice(t('keyCopyFailed'))
            return
          }
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(value)
          } else {
            const area = document.createElement('textarea')
            area.value = value
            area.style.position = 'fixed'
            area.style.opacity = '0'
            document.body.appendChild(area)
            area.select()
            document.execCommand('copy')
            document.body.removeChild(area)
          }
          setKeyNotice(undefined)
          setKeyCopied(true)
          setTimeout(() => setKeyCopied(false), 1400)
        } catch (error) {
          const message = describeFailure(t, error, 'keyCopyFailed')
          setKeyNotice(/unknown action/i.test(message) ? t('keyNeedsRestart') : message)
        }
      }
      return h(React.Fragment, null,
        h('div', { className: 'mm-detail-head' },
          h(Mark, { provider: provider.id, size: 42 }),
          h('div', { className: 'mm-detail-identity' },
            h('div', null,
              h('div', { className: 'mm-detail-name' }, provider.displayName),
              sameText(provider.displayName, provider.id) ? null : h('div', { className: 'mm-detail-id' }, provider.id),
              h('div', { className: 'mm-tags', style: { marginTop: '6px' } },
                (() => {
                  const status = providerDot(provider)
                  if (status === 'off') return h(Tag, null, t('inactive'))
                  if (status === 'warn') return h(Tag, { tone: 'warn' }, t('providerNeedsKey'))
                  return h(Tag, { tone: 'success' }, t('active'))
                })(),
                h(Tag, null, account ? t('account') : deepseek ? t('providerManaged') : piai && provider.declared ? t('custom') : t('catalog')),
                h(Tag, null, withParams(t, 'modelsCount', { count: draft.models.length })),
              ),
            ),
          ),
          h('div', { className: 'mm-actions' },
            provider.removable ? h('button', { type: 'button', className: 'mm-button danger', disabled: !writable, onClick: props.onDelete }, t('deleteProvider')) : null,
          ),
        ),
        provider.error === undefined ? null : h('div', { className: 'mm-banner error' }, t('providerError'), provider.error),
        account ? h('div', { className: 'mm-card' }, h('p', { className: 'mm-hint' }, t('accountHint'))) : null,
        !known && !account ? h('div', { className: 'mm-banner' }, t('unknownProvider')) : null,
        known && h('section', { className: 'mm-card' },
          h('div', { className: 'mm-card-head' }, h('h3', { className: 'mm-card-title' }, t('connection'))),
          piai ? h('div', { className: 'mm-grid2' },
            h(Field, { label: t('displayName'), hint: t('displayNameHint') },
              h('input', { className: 'mm-input', value: draft.displayName, placeholder: provider.id, 'aria-label': t('displayName'), disabled: !canEdit, onBlur: props.onFlush, onChange: event => props.onPatch({ displayName: event.target.value }) }),
            ),
            h(Field, { label: t('baseUrl'), hint: provider.defaultBaseURL === undefined ? undefined : provider.defaultBaseURL },
              h('input', { className: 'mm-input', value: draft.baseURL, placeholder: provider.defaultBaseURL ?? t('baseUrlPlaceholder'), 'aria-label': t('baseUrl'), disabled: !canEdit, onBlur: props.onFlush, onChange: event => props.onPatch({ baseURL: event.target.value }) }),
            ),
          ) : null,
          deepseek ? h('div', { className: 'mm-grid2' },
            h(Field, { label: t('baseUrl'), hint: provider.defaultBaseURL },
              h('input', { className: 'mm-input', value: draft.baseURL, placeholder: provider.defaultBaseURL ?? '', 'aria-label': t('baseUrl'), disabled: !canEdit, onBlur: props.onFlush, onChange: event => props.onPatch({ baseURL: event.target.value }) }),
            ),
            h(Field, { label: t('deepseekEffort'), hint: t('deepseekEffortHint') },
              h('select', { className: 'mm-select', value: draft.reasoningEffort, 'aria-label': t('deepseekEffort'), disabled: !canEdit, onChange: event => props.onPatch({ reasoningEffort: event.target.value }) },
                h('option', { value: '' }, t('reasoningEffortDefault')),
                ...DEEPSEEK_LEVELS.map(level => h('option', { key: level, value: level }, level)),
              ),
            ),
          ) : null,
          piai ? h('div', { className: 'mm-grid2' },
            h(Field, { label: t('protocol') },
              provider.declared
                ? h('select', { className: 'mm-select', value: draft.api, 'aria-label': t('protocol'), disabled: !canEdit, onBlur: props.onFlush, onChange: event => props.onPatch({ api: event.target.value }) },
                  ...PROTOCOLS.map(api => h('option', { key: api, value: api }, protocolLabel(t, api))))
                : h('select', {
                  className: 'mm-select', value: provider.api ?? '', 'aria-label': t('protocol'),
                  title: t('protocolCatalog'), disabled: true,
                }, h('option', { value: provider.api ?? '' }, protocolLabel(t, provider.api))),
            ),
            h(Field, { label: t('defaultReasoning'), hint: t('defaultReasoningHint') },
              h('select', {
                className: 'mm-select', value: draft.defaultReasoning ?? '', 'aria-label': t('defaultReasoning'),
                disabled: !canEdit || routeLevels.length === 0,
                onChange: event => props.onPatch({ defaultReasoning: event.target.value }),
              },
                h('option', { value: '' }, t('defaultReasoningNone')),
                ...routeLevels.map(level => h('option', { key: level, value: level }, level)),
              ),
            ),
          ) : null,
          account ? null : h(Field, { label: t('apiKey') },
            h('div', { className: 'mm-key-row' },
              h('div', { style: { position: 'relative', flex: '1 1 auto', minWidth: 0 } },
                keyConfigured && !removeKey && keyDraft === ''
                  ? h('span', {
                    title: t('keySaved'),
                    'aria-label': t('keySaved'),
                    role: 'img',
                    style: { position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', width: '9px', height: '9px', borderRadius: '50%', background: 'var(--dsw-alias-state-success-primary)', pointerEvents: 'none' },
                  })
                  : null,
                h('input', {
                  className: 'mm-input', type: revealKey ? 'text' : 'password', value: keyDraft,
                  style: keyConfigured && !removeKey && keyDraft === '' ? { paddingLeft: '27px' } : undefined,
                  placeholder: keyConfigured ? (provider.credential?.masked ?? '••••') : t('keyPlaceholder'),
                  'aria-label': t('apiKey'), onBlur: props.onFlush,
                  disabled: !canEdit || removeKey, onChange: event => { props.onKey(event.target.value); if (event.target.value !== '') props.onRemoveKey(false) },
                  autoComplete: 'off', spellCheck: false,
                }),
              ),
              h('button', { type: 'button', className: 'mm-icon-button', title: revealKey ? t('hideKey') : t('showKey'), 'aria-label': revealKey ? t('hideKey') : t('showKey'), disabled: keyDraft === '', onClick: () => props.onReveal(!revealKey) }, h(EyeIcon, { size: 17 })),
              h('button', {
                type: 'button', className: 'mm-icon-button',
                title: keyCopied ? t('keyCopied') : t('keyCopy'),
                'aria-label': t('keyCopy'),
                onClick: () => { void copyStoredKey() },
              }, keyCopied ? h(CheckIcon, { size: 17 }) : h(CopyIcon, { size: 17 })),
              keyConfigured && !removeKey && provider.credential?.writable === true
                ? h('button', {
                  type: 'button', className: 'mm-icon-button', title: t('removeKey'), 'aria-label': t('removeKey'), disabled: !canEdit,
                  onClick: () => { void removeStoredKey() },
                }, h(TrashIcon, { size: 17 }))
                : null,
              h('button', { type: 'button', className: 'mm-button small', onClick: () => setVaultOpen(true) }, t('vaultManage')),
            ),
            keyConfigured && !removeKey && keyDraft === ''
              ? null
              : h('div', { className: 'mm-key-status' },
                h(KeyIcon, { size: 13 }),
                h('span', null, keyStatus),
                removeKey ? h('button', { type: 'button', className: 'mm-button small ghost', onClick: () => props.onRemoveKey(false) }, t('cancel')) : null,
              ),
            removeKey ? h('p', { className: 'mm-hint' }, t('removeKeyHint')) : null,
            keyNotice === undefined ? null : h('p', { className: 'mm-hint' }, keyNotice),
          ),
          known ? h(ProxySection, { provider, t }) : null,
          !writable ? h('p', { className: 'mm-hint' }, t('readOnly')) : null,
        ),
        vaultOpen ? h(Drawer, {
          title: t('vaultTitle'),
          subtitle: t('vaultSubtitle'),
          wide: true,
          onClose: () => setVaultOpen(false),
        }, h(KeyVault, { provider, draft, t, vault: props.vault, disabled: !canEdit, onChanged: props.onRefresh })) : null,
        h(ModelList, { ...props, provider, draft, readOnly: !canEdit, capabilities: props.capabilities }),
        h('div', { className: 'mm-footer' },
          h('span', { className: 'mm-footer-note' }, t('autoSaveHint')),
          h('span', {
            className: saveError === undefined ? 'mm-hint' : 'mm-error',
            role: saveError === undefined ? undefined : 'alert',
          }, saveError ?? (saving ? t('saving') : saved ? t('saved') : dirty ? t('autoSaving') : t('autoSaveOn'))),
          saveError === undefined ? null : h('button', {
            type: 'button', className: 'mm-button small', disabled: saving,
            onClick: props.onRetry,
          }, t('retrySave')),
        ),
      )
    }

    /** The model list card. */
    function ModelList(props) {
      const { provider, draft, readOnly, t } = props
      const models = draft.models
      const canEdit = !readOnly && provider.kind !== 'unknown'
      const inherited = draft.modelsMode === 'inherit'
      return h('section', { className: 'mm-card' },
        h('div', { className: 'mm-card-head' },
          h('h3', { className: 'mm-card-title' }, t('models')),
          h('span', { className: 'mm-card-meta' }, String(models.length)),
          h('div', { className: 'mm-actions' },
            provider.kind !== 'account' && provider.kind !== 'unknown'
              ? h('button', { type: 'button', className: 'mm-button small', disabled: !canEdit, onClick: props.onSync }, h(SyncIcon), t('syncModels'))
              : null,
            canEdit
              ? h('button', { type: 'button', className: 'mm-button small', onClick: props.onManualAdd }, h(PlusIcon), t('manualAdd'))
              : null,
          ),
        ),
        inherited ? h('p', { className: 'mm-hint' }, t('inheritedHint')) : null,
        models.length === 0
          ? h('div', { className: 'mm-empty' }, h('p', { className: 'mm-empty-title' }, t('noModels')), h('p', { className: 'mm-empty-text' }, t('noModelsHint')))
          : h('div', { className: 'mm-models' }, models.map((model, index) => h(ModelRow, {
            key: `${model.id || 'new'}:${index}`, model, index, provider, api: draft.api, t, readOnly: !canEdit,
            capabilities: props.capabilities,
            onEdit: () => props.onEditModel(index),
            onRemove: () => props.onRemoveModel(index),
          }))),
      )
    }

    /** Capability chips for one model row: models.dev facts when known, adapter input otherwise. */
    function capabilityBadges(model, caps, t) {
      const badges = []
      const add = (key, Icon, title) => badges.push(h(Tag, { key, title }, h(Icon, { size: 12 })))
      const input = Array.isArray(caps?.input) && caps.input.length > 0
        ? caps.input
        : (Array.isArray(model.input) ? model.input : [])
      if (input.includes('text')) add('text', TextTypeIcon, t('capText'))
      if (input.includes('image')) add('image', ImageTypeIcon, t('capImage'))
      if (input.includes('audio')) add('audio', AudioIcon, t('capAudio'))
      if (input.includes('video')) add('video', VideoIcon, t('capVideo'))
      if (input.includes('pdf') || input.includes('document')) add('document', DocumentIcon, t('capDocument'))
      if (caps?.toolCall === true) add('tool', WrenchIcon, t('capTool'))
      if (caps?.reasoning === true && reasoningLabels(model).length === 0) add('reasoning', BulbIcon, t('capReasoning'))
      return badges
    }

    /** One model row: capabilities, then the settings and remove controls at the far right. */
    function ModelRow(props) {
      const { model, provider, readOnly, t } = props
      const currentLevels = reasoningLabels(model)
      const canEdit = !readOnly
      return h('div', { className: 'mm-model' },
        h('div', { className: 'mm-model-head' },
          h(Mark, { provider: provider.id, size: 26 }),
          h('div', { className: 'mm-model-main' },
            h('span', { className: 'mm-model-name' }, model.name || model.id || t('newModel')),
            model.name !== '' && model.id !== '' && !sameText(model.name, model.id) ? h('span', { className: 'mm-model-id' }, model.id) : null,
            model.description === undefined ? null : h('span', { className: 'mm-model-desc' }, model.description),
          ),
          h('div', { className: 'mm-model-badges' },
            model.contextWindow !== '' ? h(Tag, null, `Ctx ${formatCount(Number(model.contextWindow))}`) : null,
            model.maxTokens !== '' ? h(Tag, null, `Out ${formatCount(Number(model.maxTokens))}`) : null,
            ...capabilityBadges(model, props.capabilities?.[model.id], t),
            currentLevels.length > 0 ? h(Tag, { tone: 'brand' }, currentLevels.join(' / ')) : null,
            model.source === 'configured' ? h(Tag, { tone: 'success' }, t('modelSourceConfigured')) : null,
          ),
          canEdit
            ? h('div', { className: 'mm-model-actions' },
              h('button', {
                type: 'button', className: 'mm-icon-button', title: t('editModel'), 'aria-label': `${t('editModel')} ${model.name || model.id}`,
                onClick: props.onEdit,
              }, h(SettingsIcon, { size: 16 })),
              h('button', {
                type: 'button', className: 'mm-icon-button', title: t('removeModel'), 'aria-label': `${t('removeModel')} ${model.name || model.id}`,
                onClick: props.onRemove,
              }, h(MinusIcon, { size: 16 })),
            )
            : null,
        ),
      )
    }

    /** The model editor used inside the right-to-left drawer. */
    function ModelEditor({ model, provider, api, levels, canEdit, t, onPatch, onProbe, capabilities }) {
      const catalogInput = capabilities?.[model.id]?.input
      const extraInputs = (Array.isArray(catalogInput) ? catalogInput : []).filter(kind => kind !== 'text' && kind !== 'image')
      const EXTRA_INPUT_ICONS = { audio: AudioIcon, video: VideoIcon, pdf: DocumentIcon, document: DocumentIcon }
      const extraInputTitle = kind => kind === 'audio' ? t('capAudio') : kind === 'video' ? t('capVideo') : t('capDocument')
      const [probe, setProbe] = useState({ status: 'idle' })
      useEffect(() => { setProbe({ status: 'idle' }) }, [model.id])
      const runProbe = async () => {
        if (onProbe === undefined || model.id.trim() === '') return
        setProbe({ status: 'running' })
        try {
          const answer = await onProbe(model.id)
          setProbe({ status: 'ready', data: answer })
        } catch (error) {
          setProbe({ status: 'error', error: describeFailure(t, error, 'probeFailed') })
        }
      }
      const applyProbe = () => {
        if (probe.status !== 'ready') return
        const supported = probe.data.results.filter(result => result.ok).map(result => result.level)
        const current = model.reasoningEfforts ?? {}
        const efforts = {}
        for (const level of supported) {
          if (level === 'none') {
            if (!supported.includes('off')) efforts.off = current.off !== undefined ? current.off : 'none'
            continue
          }
          if (level === 'off') {
            efforts.off = current.off !== undefined ? current.off : null
            continue
          }
          efforts[level] = current[level] !== undefined ? current[level] : level
        }
        if (Object.keys(efforts).length === 0) return
        onPatch({ reasoningMode: 'custom', reasoningEfforts: efforts })
      }
      const setMode = mode => {
        if (mode === 'custom') {
          const inherited = (model.reasoning?.efforts ?? []).map(effort => effort.id).filter(level => levels.includes(level))
          const suggested = inherited.length > 0 ? inherited : (api === GEMINI ? ['low', 'medium', 'high'] : ['low', 'medium', 'high'])
          const efforts = Object.keys(model.reasoningEfforts ?? {}).length > 0
            ? model.reasoningEfforts
            : Object.fromEntries(suggested.filter(level => levels.includes(level)).map(level => [level, level]))
          onPatch({ reasoningMode: 'custom', reasoningEfforts: efforts })
          return
        }
        onPatch({ reasoningMode: mode })
      }
      const entries = Object.entries(model.reasoningEfforts ?? {})
      const used = new Set(entries.map(([level]) => level))
      const available = levels.filter(level => !used.has(level))
      const addLevel = () => {
        const level = available[0]
        if (level === undefined) return
        onPatch({ reasoningMode: 'custom', reasoningEfforts: { ...model.reasoningEfforts, [level]: level === 'off' ? null : level } })
      }
      const setLevel = (index, nextLevel) => {
        const next = Object.entries(model.reasoningEfforts ?? {}).map((entry, at) =>
          at === index ? [nextLevel, nextLevel === 'off' ? null : nextLevel] : entry)
        onPatch({ reasoningMode: 'custom', reasoningEfforts: Object.fromEntries(next) })
      }
      const setValue = (index, value) => {
        const next = Object.entries(model.reasoningEfforts ?? {}).map((entry, at) =>
          at === index ? [entry[0], value === '' ? (entry[0] === 'off' ? null : '') : value] : entry)
        onPatch({ reasoningMode: 'custom', reasoningEfforts: Object.fromEntries(next) })
      }
      const removeLevel = index => {
        const next = Object.entries(model.reasoningEfforts ?? {}).filter((_entry, at) => at !== index)
        onPatch({ reasoningMode: 'custom', reasoningEfforts: Object.fromEntries(next) })
      }
      return h('div', { className: 'mm-model-body' },
        h('div', { className: 'mm-grid2' },
          h(Field, { label: t('modelId'), hint: model.configured ? t('modelIdLocked') : undefined },
            h('input', { className: 'mm-input', value: model.id, disabled: !canEdit || model.configured, placeholder: 'model-id', 'aria-label': t('modelId'), onChange: event => onPatch({ id: event.target.value }) }),
          ),
          h(Field, { label: t('modelName') },
            h('input', { className: 'mm-input', value: model.name, disabled: !canEdit, placeholder: model.id || t('modelName'), 'aria-label': t('modelName'), onChange: event => onPatch({ name: event.target.value }) }),
          ),
        ),
        h('div', { className: 'mm-grid2' },
          h(Field, { label: t('contextWindow') },
            h('input', { className: 'mm-input', value: model.contextWindow, disabled: !canEdit, inputMode: 'numeric', placeholder: '1048576', 'aria-label': t('contextWindow'), onChange: event => onPatch({ contextWindow: event.target.value }) }),
          ),
          h(Field, { label: t('maxTokens') },
            h('input', { className: 'mm-input', value: model.maxTokens, disabled: !canEdit, inputMode: 'numeric', placeholder: '32768', 'aria-label': t('maxTokens'), onChange: event => onPatch({ maxTokens: event.target.value }) }),
          ),
        ),
        h(Field, { label: t('inputTypes'), hint: extraInputs.length === 0 ? undefined : t('inputTypesCatalogHint') },
          extraInputs.length === 0 ? null : h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
            extraInputs.map(kind => h(Tag, { key: kind, title: extraInputTitle(kind) }, h(EXTRA_INPUT_ICONS[kind] ?? DocumentIcon, { size: 12 }))),
          ),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            [['text', TextTypeIcon], ['image', ImageTypeIcon]].map(([kind, Icon]) => h('button', {
              key: kind,
              type: 'button',
              className: 'mm-button small' + (model.input.includes(kind) ? ' primary' : ''),
              'aria-pressed': model.input.includes(kind),
              title: kind === 'text' ? t('text') : t('image'),
              'aria-label': kind === 'text' ? t('text') : t('image'),
              disabled: !canEdit,
              onClick: () => {
                const next = model.input.includes(kind)
                  ? model.input.filter(value => value !== kind)
                  : [...new Set([...model.input, kind])]
                onPatch({ input: next })
              },
            }, h(Icon, { size: 16 }))),
          ),
        ),
        provider.kind === 'piai'
          ? h('div', { className: 'mm-reasoning' },
            h('div', { className: 'mm-reasoning-head' },
              h('span', { className: 'mm-label' }, t('reasoning')),
              h('select', {
                className: 'mm-select', style: { width: '170px' }, value: model.reasoningMode, 'aria-label': t('reasoning'), disabled: !canEdit,
                onChange: event => setMode(event.target.value),
              },
                h('option', { value: 'inherit' }, t('reasoningInherited')),
                h('option', { value: 'off' }, t('reasoningOff')),
                h('option', { value: 'custom' }, t('reasoningCustom')),
              ),
              onProbe === undefined
                ? null
                : h('button', {
                  type: 'button', className: 'mm-button small mm-probe-button',
                  disabled: !canEdit || model.id.trim() === '' || probe.status === 'running',
                  title: model.id.trim() === '' ? t('probeNeedModel') : t('probeLevelsHint'),
                  onClick: runProbe,
                }, h(ProbeIcon), probe.status === 'running' ? t('probing') : t('probeLevels')),
            ),
            model.reasoningMode === 'custom'
              ? h(React.Fragment, null,
                entries.length === 0 ? h('p', { className: 'mm-reasoning-empty' }, t('reasoningRequired')) : null,
                entries.map(([level, value], index) => h('div', { key: `${level}:${index}`, className: 'mm-reasoning-row' },
                  h('select', { className: 'mm-select', value: level, 'aria-label': `${t('reasoningLevel')} ${index + 1}`, disabled: !canEdit, onChange: event => setLevel(index, event.target.value) },
                    levels.filter(choice => choice === level || !used.has(choice)).map(choice => h('option', { key: choice, value: choice }, choice)),
                  ),
                  h('input', {
                    className: 'mm-input mm-reasoning-value', value: value ?? '', disabled: !canEdit || level === 'off' || api === GEMINI,
                    placeholder: level === 'off' ? t('reasoningOffValue') : level,
                    'aria-label': `${t('reasoningValue')} ${level}`,
                    onChange: event => setValue(index, event.target.value),
                  }),
                  h('button', { type: 'button', className: 'mm-icon-button', disabled: !canEdit, title: t('reasoningRemove'), 'aria-label': t('reasoningRemove'), onClick: () => removeLevel(index) }, h(TrashIcon)),
                )),
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                  h('button', { type: 'button', className: 'mm-button small', disabled: !canEdit || available.length === 0, onClick: addLevel }, h(PlusIcon), t('reasoningAdd')),
                  h('span', { className: 'mm-hint' }, api === GEMINI ? t('reasoningGeminiHint') : t('reasoningCustomHint')),
                ),
              )
              : h('p', { className: 'mm-hint' },
                model.reasoningMode === 'off'
                  ? t('reasoningOffHint')
                  : model.reasoning?.efforts?.length > 0
                    ? withParams(t, 'inheritedLevels', { levels: model.reasoning.efforts.map(effort => effort.id).join(' / ') })
                    : t('reasoningInheritHint'),
              ),
            probe.status === 'idle'
              ? null
              : h('div', { className: 'mm-probe' },
                probe.status === 'running'
                  ? h('p', { className: 'mm-hint' }, t('probingHint'))
                  : probe.status === 'error'
                    ? h(React.Fragment, null,
                      h('p', { className: 'mm-error', role: 'alert' }, probe.error),
                      h('button', { type: 'button', className: 'mm-button small', onClick: runProbe }, t('retryProbe')),
                    )
                    : h(React.Fragment, null,
                      h('div', { className: 'mm-probe-head' },
                        h('span', { className: 'mm-label' }, t('probeResults')),
                        h('button', { type: 'button', className: 'mm-icon-button', title: t('close'), 'aria-label': t('close'), onClick: () => setProbe({ status: 'idle' }) }, h(CloseIcon)),
                      ),
                      Array.isArray(probe.data.declared) && probe.data.declared.length > 0
                        ? h('p', { className: 'mm-hint' }, `${t('probeDeclared')} ${probe.data.declared.join(' / ')}`)
                        : null,
                      h('div', { className: 'mm-probe-list' },
                        probe.data.results.map(result => h('div', {
                          key: result.level, className: `mm-probe-row ${result.ok ? 'is-ok' : 'is-no'}`,
                        },
                          h('span', { className: 'mm-probe-level' }, result.level),
                          result.ok ? h(CheckIcon) : h(CloseIcon),
                          h('span', { className: 'mm-probe-note', title: result.error }, result.ok
                            ? (typeof result.reasoningTokens === 'number'
                              ? t('probeAccepted') + ' · ' + withParams(t, 'probeTokens', { count: result.reasoningTokens })
                              : t('probeAccepted'))
                            : (result.error ?? t('probeRejected'))),
                        )),
                      ),
                      h('div', { className: 'mm-probe-actions' },
                        h('button', {
                          type: 'button', className: 'mm-button small primary',
                          disabled: !probe.data.results.some(result => result.ok),
                          onClick: applyProbe,
                        }, t('probeApply')),
                        h('span', { className: 'mm-hint' }, t('probeCostHint')),
                      ),
                    ),
              ),
          )
          : h('p', { className: 'mm-hint' }, t('deepseekModelReasoning')),
      )
    }

    /** The right-to-left drawer around one model's editor. */
    function ModelSettingsDrawer({ model, provider, api, canEdit, saving, saveError, t, onPatch, onRemove, onProbe, onClose, capabilities }) {
      return h(Drawer, {
        title: model.name || model.id || t('newModel'),
        subtitle: sameText(model.name, model.id) ? undefined : (model.id || t('manualAdd')),
        onClose, closeLabel: t('close'),
        footer: h(React.Fragment, null,
          canEdit
            ? h('button', { type: 'button', className: 'mm-button danger', onClick: onRemove }, h(TrashIcon), t('removeModel'))
            : null,
          h('span', {
            className: saveError === undefined ? 'mm-footer-note' : 'mm-error',
            role: saveError === undefined ? undefined : 'alert',
          }, saveError ?? (saving ? t('saving') : t('autoSaveHint'))),
          h('button', { type: 'button', className: 'mm-button primary', onClick: onClose }, t('done')),
        ),
      }, h(ModelEditor, {
        model, provider, api, levels: allowedLevels(api), canEdit, t, onPatch, onProbe, capabilities,
      }))
    }

    /** Add-provider dialog. */
    function AddDialog({ snapshot, t, onClose, onAdded }) {
      const [tab, setTab] = useState('builtin')
      const [query, setQuery] = useState('')
      const [selectedBuiltin, setSelectedBuiltin] = useState(snapshot.available[0]?.id ?? '')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(undefined)
      const [custom, setCustom] = useState({ route: '', displayName: '', baseURL: '', api: PROTOCOLS[0] })
      const [candidates, setCandidates] = useState([])
      const [selected, setSelected] = useState(new Set())
      const [manualId, setManualId] = useState('')
      const [fetching, setFetching] = useState(false)
      const [source, setSource] = useState(undefined)
      const [warning, setWarning] = useState(undefined)
      const patchCustom = patch => {
        setCustom(current => ({ ...current, ...patch }))
        if ('baseURL' in patch || 'api' in patch) {
          setCandidates([])
          setSelected(new Set())
          setSource(undefined)
          setWarning(undefined)
          setError(undefined)
        }
      }
      const available = snapshot.available.filter(provider => {
        const needle = query.trim().toLowerCase()
        return needle === '' || provider.name.toLowerCase().includes(needle) || provider.id.toLowerCase().includes(needle)
      })
      const chosen = snapshot.available.find(provider => provider.id === selectedBuiltin)
      const customModels = [...new Map([
        ...candidates.filter(candidate => selected.has(candidate.id)),
        ...manualId.trim() === '' ? [] : [{ id: manualId.trim(), name: manualId.trim() }],
      ].map(model => [model.id, model])).values()]
      const customReady = ROUTE_PATTERN.test(custom.route) && custom.baseURL.trim() !== '' && customModels.length > 0
      const addBuiltin = async () => {
        if (chosen === undefined || busy) return
        setBusy(true); setError(undefined)
        try {
          const answer = await callHost({ action: 'add', mode: 'catalog', provider: chosen.id })
          onAdded(answer.state, chosen.id)
        } catch (failure) {
          setError(describeFailure(t, failure, 'saveFailed'))
        } finally {
          setBusy(false)
        }
      }
      const fetchCustom = async () => {
        if (fetching) return
        if (custom.baseURL.trim() === '') { setError(t('customNeedsBase')); return }
        setFetching(true); setError(undefined); setWarning(undefined)
        setCandidates([]); setSelected(new Set()); setSource(undefined)
        try {
          const answer = await callHost({
            action: 'discover', live: true, baseURL: custom.baseURL.trim(), api: custom.api,
          })
          setCandidates(answer.models ?? [])
          setSelected(new Set((answer.models ?? []).map(model => model.id)))
          setSource(answer.source)
          setWarning(answer.warning)
          if ((answer.models ?? []).length === 0) setError(t('syncEmpty'))
        } catch (failure) {
          setCandidates([]); setSelected(new Set()); setSource(undefined)
          setError(describeFailure(t, failure, 'syncFailed'))
        } finally {
          setFetching(false)
        }
      }
      const createCustom = async () => {
        if (!customReady || busy) return
        setBusy(true); setError(undefined)
        try {
          const answer = await callHost({
            action: 'add', mode: 'custom', provider: custom.route.trim(), displayName: custom.displayName.trim(),
            baseURL: custom.baseURL.trim(), api: custom.api,
            models: customModels.map(model => ({
              id: model.id,
              name: model.name,
              description: model.description,
              contextWindow: model.contextWindow,
              maxTokens: model.maxTokens,
              input: model.input,
              reasoningMode: 'inherit',
            })),
          })
          onAdded(answer.state, custom.route.trim())
        } catch (failure) {
          setError(describeFailure(t, failure, 'saveFailed'))
        } finally {
          setBusy(false)
        }
      }
      return h(Modal, {
        title: t('addTitle'), onClose: onClose, wide: true, closeLabel: t('close'),
        footer: tab === 'builtin'
          ? h(React.Fragment, null,
            h('button', { type: 'button', className: 'mm-button', onClick: onClose }, t('cancel')),
            h('button', { type: 'button', className: 'mm-button primary', disabled: chosen === undefined || busy, onClick: () => { void addBuiltin() } }, busy ? t('adding') : t('add')),
          )
          : h(React.Fragment, null,
            h('button', { type: 'button', className: 'mm-button', onClick: onClose }, t('cancel')),
            h('button', { type: 'button', className: 'mm-button primary', disabled: !customReady || busy, onClick: () => { void createCustom() } }, busy ? t('creating') : t('create')),
          ),
      }, h('div', { className: 'mm-segmented', role: 'tablist' },
        h('button', { type: 'button', role: 'tab', 'aria-selected': tab === 'builtin' ? 'true' : 'false', onClick: () => setTab('builtin') }, t('addBuiltin')),
        h('button', { type: 'button', role: 'tab', 'aria-selected': tab === 'custom' ? 'true' : 'false', onClick: () => setTab('custom') }, t('addCustom')),
      ),
        error === undefined ? null : h('div', { className: 'mm-banner error' }, error),
        tab === 'builtin' ? h('div', { className: 'mm-tab-panel' },
          h('p', { className: 'mm-hint' }, t('addBuiltinHint')),
          h('div', { className: 'mm-search' }, h(SearchIcon), h('input', { className: 'mm-input', type: 'search', value: query, placeholder: t('searchProviders'), 'aria-label': t('searchProviders'), onChange: event => setQuery(event.target.value) })),
          available.length === 0 ? h('p', { className: 'mm-hint' }, t('noAvailable')) : h('div', { className: 'mm-candidate-list', style: { maxHeight: '260px' } },
            available.map(provider => h('button', {
              key: provider.id, type: 'button', className: `mm-option ${provider.id === selectedBuiltin ? 'is-selected' : ''}`,
              onClick: () => setSelectedBuiltin(provider.id),
            },
              h(Mark, { provider: provider.id, size: 26 }),
              h('span', { className: 'mm-option-copy' }, h('span', { className: 'mm-option-name' }, provider.name),
                sameText(provider.name, provider.id) ? null : h('span', { className: 'mm-option-id' }, provider.id)),
              provider.id === selectedBuiltin ? h(CheckIcon) : null,
            )),
          ),
        ) : h('div', { className: 'mm-tab-panel' },
          h('p', { className: 'mm-hint' }, t('addCustomHint')),
          h('div', { className: 'mm-grid2' },
            h(Field, { label: t('providerId'), hint: t('providerIdHint') },
              h('input', { className: 'mm-input', value: custom.route, placeholder: 'my-gateway', 'aria-label': t('providerId'), onChange: event => patchCustom({ route: event.target.value }) }),
            ),
            h(Field, { label: t('displayName') },
              h('input', { className: 'mm-input', value: custom.displayName, placeholder: 'My gateway', 'aria-label': t('displayName'), onChange: event => patchCustom({ displayName: event.target.value }) }),
            ),
          ),
          h(Field, { label: t('baseUrl') },
            h('input', { className: 'mm-input', value: custom.baseURL, placeholder: 'https://gateway.example/v1', 'aria-label': t('baseUrl'), onChange: event => patchCustom({ baseURL: event.target.value }) }),
          ),
          h(Field, { label: t('protocol') },
            h('select', { className: 'mm-select', value: custom.api, 'aria-label': t('protocol'), onChange: event => patchCustom({ api: event.target.value }) },
              ...PROTOCOLS.map(api => h('option', { key: api, value: api }, protocolLabel(t, api)))),
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
            h('button', { type: 'button', className: 'mm-button', disabled: fetching || custom.baseURL.trim() === '', onClick: () => { void fetchCustom() } }, fetching ? h('span', { className: 'mm-spinner' }) : h(SyncIcon), fetching ? t('fetching') : t('fetchModels')),
            source === undefined ? null : h('span', { className: 'mm-hint' }, source === 'endpoint' ? t('syncSourceEndpoint') : t('syncSourceCatalog')),
          ),
          warning === undefined ? null : h('div', { className: 'mm-banner' }, warning),
          candidates.length === 0 ? h('p', { className: 'mm-hint' }, t('noCandidates')) : h(React.Fragment, null,
            h('div', { className: 'mm-card-head' }, h('span', { className: 'mm-label' }, withParams(t, 'modelsFound', { count: candidates.length })), h('div', { className: 'mm-actions' },
              h('button', { type: 'button', className: 'mm-button small', onClick: () => setSelected(new Set(candidates.map(model => model.id))) }, t('syncSelectAll')),
              h('button', { type: 'button', className: 'mm-button small', onClick: () => setSelected(new Set()) }, t('syncClearAll')),
            )),
            h('div', { className: 'mm-candidate-list' }, candidates.map(candidate => h('label', { key: candidate.id, className: 'mm-option' },
              h('input', { type: 'checkbox', checked: selected.has(candidate.id), onChange: () => setSelected(current => {
                const next = new Set(current)
                if (next.has(candidate.id)) next.delete(candidate.id); else next.add(candidate.id)
                return next
              }) }),
              h('span', { className: 'mm-option-copy' }, h('span', { className: 'mm-option-name' }, candidate.name ?? candidate.id), h('span', { className: 'mm-option-id' }, candidate.id)),
              candidate.contextWindow === undefined ? null : h('span', { className: 'mm-option-meta' }, formatCount(candidate.contextWindow)),
            ))),
          ),
          h(Field, { label: t('manualModel'), hint: t('manualModelHint') },
            h('input', { className: 'mm-input', value: manualId, placeholder: 'model-id', 'aria-label': t('manualModel'), onChange: event => setManualId(event.target.value) }),
          ),
          customModels.length === 0 ? h('p', { className: 'mm-hint' }, t('customNeedsModels')) : h('p', { className: 'mm-hint' }, withParams(t, 'modelsFound', { count: customModels.length })),
        ),
      )
    }

    /** Sync dialog. */
    function SyncDialog({ provider, draft = { baseURL: '', api: '' }, keyDraft = '', currentIds = [], saving, saveError, t, onClose, onAdd, onRemoveAll }) {
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState(undefined)
      const [candidates, setCandidates] = useState([])
      const [query, setQuery] = useState('')
      const [activeTag, setActiveTag] = useState('all')
      const [tagsExpanded, setTagsExpanded] = useState(false)
      const [source, setSource] = useState(undefined)
      const [warning, setWarning] = useState(undefined)
      const [removeAllArmed, setRemoveAllArmed] = useState(false)
      const load = useCallback(async () => {
        setLoading(true); setError(undefined); setWarning(undefined)
        setCandidates([]); setSource(undefined); setActiveTag('all'); setTagsExpanded(false)
        try {
          const answer = await callHost({
            action: 'discover', provider: provider.id, live: true,
            ...draft.baseURL.trim() === '' ? {} : { baseURL: draft.baseURL.trim() },
            ...draft.api === '' ? {} : { api: draft.api },
            ...keyDraft.trim() === '' ? {} : { apiKey: keyDraft.trim() },
          })
          setCandidates(answer.models ?? [])
          setSource(answer.source)
          setWarning(answer.warning)
        } catch (failure) {
          setError(describeFailure(t, failure, 'syncFailed'))
        } finally {
          setLoading(false)
        }
      }, [provider.id, draft.baseURL, draft.api, keyDraft, t])
      useEffect(() => { void load() }, [load])
      const added = useMemo(() => new Set(currentIds), [currentIds])
      const categories = useMemo(() => {
        const counts = new Map()
        for (const candidate of candidates) {
          const id = String(candidate.id ?? '').toLowerCase()
          const match = /^([a-z]+)([0-9]+(?:\.[0-9]+)?)?/i.exec(id)
          if (match === null) continue
          counts.set(match[1], (counts.get(match[1]) ?? 0) + 1)
          if (match[2] !== undefined) {
            const variant = match[1] + match[2]
            counts.set(variant, (counts.get(variant) ?? 0) + 1)
          }
        }
        return [
          { key: 'all', count: candidates.length },
          ...[...counts.entries()]
            .filter(([, count]) => count >= 2)
            .sort((left, right) => left[0].localeCompare(right[0]))
            .map(([key, count]) => ({ key, count })),
        ]
      }, [candidates])
      const visible = candidates.filter(candidate => {
        const id = String(candidate.id ?? '').toLowerCase()
        if (activeTag !== 'all' && !id.startsWith(activeTag)) return false
        const needle = query.trim().toLowerCase()
        return needle === '' || id.includes(needle) || String(candidate.name ?? '').toLowerCase().includes(needle)
      })
      return h(Drawer, {
        title: t('syncTitle'), subtitle: provider.displayName, onClose, wide: true, closeLabel: t('close'),
        footer: h('button', { type: 'button', className: 'mm-button', onClick: onClose }, t('done')),
      },
        h('div', { className: 'mm-card-head' },
          h('p', { className: 'mm-hint', style: { flex: '1 1 180px', margin: 0 } }, t('syncHint')),
          h('button', {
            type: 'button', className: `mm-button small ${removeAllArmed ? 'danger' : ''}`,
            disabled: currentIds.length === 0,
            onClick: () => {
              if (!removeAllArmed) { setRemoveAllArmed(true); return }
              setRemoveAllArmed(false)
              onRemoveAll()
            },
          }, removeAllArmed ? t('syncRemoveAllConfirm') : t('syncRemoveAll')),
        ),
        error === undefined ? null : h('div', { className: 'mm-banner error' }, error),
        saveError === undefined ? null : h('div', { className: 'mm-banner error', role: 'alert' }, saveError),
        saving ? h('p', { className: 'mm-hint' }, t('saving')) : null,
        warning === undefined ? null : h('div', { className: 'mm-banner' }, warning),
        source === undefined
          ? null
          : h('p', { className: 'mm-hint' }, source === 'endpoint' ? t('syncSourceEndpoint') : source === 'provider' ? t('syncSourceProvider') : t('syncSourceCatalog')),
        categories.length <= 1 ? null : h('div', { style: { display: 'flex', alignItems: 'flex-start', gap: '6px', margin: '2px 0 8px' } },
          h('div', {
            style: {
              flex: '1 1 auto', minWidth: 0, display: 'flex', gap: '6px',
              flexWrap: tagsExpanded ? 'wrap' : 'nowrap', overflow: tagsExpanded ? 'visible' : 'hidden',
            },
          },
            categories.map(category => h('button', {
              key: category.key,
              type: 'button',
              className: 'mm-button small' + (activeTag === category.key ? ' primary' : ''),
              'aria-pressed': activeTag === category.key,
              style: { flex: '0 0 auto', height: '26px', borderRadius: '999px', whiteSpace: 'nowrap' },
              onClick: () => setActiveTag(category.key),
            },
              category.key === 'all' ? t('syncTagAll') : category.key,
              h('span', { style: { opacity: 0.45, margin: '0 3px' }, 'aria-hidden': 'true' }, '|'),
              String(category.count),
            )),
          ),
          h('button', {
            type: 'button', className: 'mm-icon-button',
            title: tagsExpanded ? t('tagsCollapse') : t('tagsExpand'),
            'aria-label': tagsExpanded ? t('tagsCollapse') : t('tagsExpand'),
            'aria-expanded': tagsExpanded,
            onClick: () => setTagsExpanded(value => !value),
          }, tagsExpanded ? h(ChevronUpIcon, { size: 16 }) : h(ChevronDownIcon, { size: 16 })),
        ),
        h('div', { className: 'mm-search' }, h(SearchIcon), h('input', {
          className: 'mm-input', type: 'search', value: query, placeholder: t('searchModels'),
          'aria-label': t('searchModels'), onChange: event => setQuery(event.target.value),
        })),
        loading ? h('div', { className: 'mm-empty' }, h('span', { className: 'mm-spinner' }), h('p', { className: 'mm-empty-text' }, t('syncing'))) : null,
        loading ? null : h(React.Fragment, null,
          visible.length === 0 ? h('p', { className: 'mm-hint' }, t('syncEmpty')) : h('div', { className: 'mm-candidate-list' },
            visible.map(candidate => h('div', { key: candidate.id, className: 'mm-option' },
              h('span', { className: 'mm-option-copy' },
                h('span', { className: 'mm-option-name' }, candidate.name ?? candidate.id),
                h('span', { className: 'mm-option-id' }, candidate.id),
              ),
              candidate.contextWindow === undefined ? null : h('span', { className: 'mm-option-meta' }, formatCount(candidate.contextWindow)),
              candidate.reasoning?.efforts?.length > 0
                ? h('span', { className: 'mm-option-meta' }, candidate.reasoning.efforts.map(effort => effort.id).join('/'))
                : null,
              added.has(candidate.id)
                ? h('span', { className: 'mm-tag success' }, h(CheckIcon), t('syncAdded'))
                : h('button', {
                  type: 'button', className: 'mm-icon-button', title: t('syncAdd'), 'aria-label': `${t('syncAdd')} ${candidate.id}`,
                  onClick: () => onAdd(candidate),
                }, h(PlusIcon, { size: 16 })),
            )),
          ),
        ),
        loading ? null : h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
          h('span', { className: 'mm-hint' }, withParams(t, 'modelsFound', { count: candidates.length })),
          h('button', { type: 'button', className: 'mm-button small ghost', onClick: () => { void load() } }, t('retry')),
        ),
      )
    }

    /** Delete dialog. */
    function DeleteDialog({ provider, t, onClose, onDeleted }) {
      const [removeKey, setRemoveKey] = useState(false)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(undefined)
      const confirm = async () => {
        if (busy) return
        setBusy(true); setError(undefined)
        try {
          const answer = await callHost({ action: 'delete', provider: provider.id, removeKey })
          onDeleted(answer.state)
        } catch (failure) {
          setError(describeFailure(t, failure, 'saveFailed'))
        } finally {
          setBusy(false)
        }
      }
      return h(Modal, {
        title: withParams(t, 'deleteTitle', { name: provider.displayName }), onClose, closeLabel: t('close'),
        footer: h(React.Fragment, null,
          h('button', { type: 'button', className: 'mm-button', onClick: onClose }, t('cancel')),
          h('button', { type: 'button', className: 'mm-button danger', disabled: busy, onClick: () => { void confirm() } }, busy ? t('deleting') : t('deleteConfirm')),
        ),
      },
        h('p', { className: 'mm-hint' }, t('deleteHint')),
        provider.credential?.configured === true
          ? h('label', { className: 'mm-check' },
            h('input', { type: 'checkbox', checked: removeKey, onChange: event => setRemoveKey(event.target.checked) }),
            t('deleteKeyToo'),
          )
          : null,
        error === undefined ? null : h('div', { className: 'mm-banner error' }, error),
      )
    }

    /** Navigation icon for the Settings section. */
    function SectionIcon({ size = 18, active = false }) {
      return icon([
        h('path', { d: 'm12 3 8 4.5-8 4.5-8-4.5L12 3Z', fill: active ? 'currentColor' : 'none' }),
        h('path', { d: 'm4 12.2 8 4.5 8-4.5' }),
        h('path', { d: 'm4 16.7 8 4.5 8-4.5' }),
      ], size)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        localeFace = ctx.locale
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.modelManager = 'settings-width'
          style.textContent = GLOBAL_STYLES
          document.head.append(style)
          return () => { style.remove() }
        }, 'model-manager: wider settings panel')
        ctx.effect(() => ctx.locale.register(NS, { en: DICTS.en, zh: DICTS.zh }), 'model-manager: copy dictionaries')
        // English is the base language; Chinese is shown only when the system
        // asks for it, whatever the stored interface preference is.
        const t = systemTranslator()
        const vault = createKeyVault()
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: SECTION_ID,
          order: 12,
          label: () => t('nav'),
          inject: () => ({ t, locale: localeFace, vault }),
        }, ModelManager))
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: SECTION_ID,
          order: 12,
        }, SectionIcon))
      },
    }
  },
})
