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
- Inside the model reasoning editor, **Probe levels** sends one minimal request
  per candidate (`off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`,
  `none`) through the active route and lists what it accepts. Accepted levels
  can be applied in one click. It uses a few tokens, and levels rejected by the
  adapter's preflight are reported without reaching the provider.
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
