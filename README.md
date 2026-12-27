# This Is a Test

A capture and handoff protocol for turning Chrome Side Panel recordings into standalone Playwright tests. The name credits The Nihilist Spasm Band and their *This Is a Test*, from the Canadian free-improvisation and noise pioneers.

`.journey.json` is a handoff file, not a runtime test format. Share it as an attachment, then generate and commit the standalone `.spec.ts`. Generated tests do not depend on this package or on a journey file.

Install with `npm install -D @everything-dies/this-is-a-test` or `npm install -D @everything-dies/tiat`. Node 22 or newer is required.

```sh
tiat convert recording.json --out handoff.journey.json --md handoff.md --manifest recorder-manifest.json
tiat check-drift --manifest recorder-manifest.json --journeys handoff.journey.json
tiat generate handoff.journey.json --fixtures fixtures.json --out tests/flow.spec.ts
tiat check-drift --manifest recorder-manifest.json --specs tests/flow.spec.ts
tiat fork handoff.journey.json --at s2 --id new-flow --title 'New flow' --out fork.journey.json
tiat rehydrate fork.journey.json --base-url https://example.test --fixtures fixtures.json --out replay.json
```

Conversion removes origins, credentials, fragments and sensitive query keys, and replaces entered values with aliases. Resolve those aliases with non-sensitive fixtures. Inspect handoffs before sharing: selectors, route paths and annotations may themselves contain sensitive data.

Generated locators prefer ARIA, then `data-flow-id`, test IDs and name attributes; use `--prefer-flow-id` to prefer flow IDs; CSS fallback requires review. XPath-only recordings are rejected unless quarantined with `--allow-fragile`. A manifest uses `tiat-manifest@1`, an app and build ID, route map, and target map with fingerprints. Drift checks accept incoming journeys or committed specs; supply `--previous-manifest` to detect changed fingerprints and accessibility properties.

`tiat --help` lists commands. See the TypeScript declarations for the manifest, journey, and adapter shapes.

## Build manifest and drift

Produce a `recorder-manifest.json` alongside your build. For example:

```json
{"schema":"tiat-manifest@1","app":"stockroom","buildId":"abc123","routes":{"/stock":{}},"targets":{"search":{"kind":"field","route":"/stock","role":"textbox","accessibleName":"Search stock","fingerprint":"v1"}}}
```

Run `check-drift --journeys` on incoming handoffs and `check-drift --specs` in CI on committed specs; CI does not need journey files. A missing target or route is an error. A changed target is a warning when a previous manifest is supplied; a different build is informational. `--strict` makes warnings fail CI. Spec headers preserve journey, build, and target metadata; locator references are also scanned.

## Host adapters

For Stockroom, supply fixture values as JSON and the generator uses an accessible role and name when available. An adapter is an ESM default export and can add setup or teardown without a runtime registry:

```js
// stockroom-adapter.mjs
export default {
  fixtures: { search: 'lamp' },
  beforeSteps: "  await page.goto('/stock');",
  afterSteps: "  await page.close();"
};
```

For an ops-portal iframe, map Recorder frame indexes to the host's frame locators:

```js
// ops-adapter.mjs
export default {
  frameLocator: (root, index) => `${root}.locator('iframe').nth(${index}).contentFrame()`,
  fixtures: { search: 'lamp' }
};
```

Use `tiat generate handoff.journey.json --adapter ./ops-adapter.mjs --out tests/ops.spec.ts`. A target's `within` can specify a row `flowId` and `matchTextAlias` to scope a dynamic row using a fixture. Generation fails for unresolved values or targets needing review unless explicitly allowed; `--force` permits overwriting an existing file.

## Side Panel and handoff

Run `tiat extension-path`, load that folder as an unpacked extension in Chrome, open the app you want to record, and select **This Is a Test**. Start recording, add blank-first Post-its as you go, and optionally tag or point at an item. Typed values are masked. Stop to edit the story, remove stray steps, fork, and review the exact recording and summary before sharing.

**Check before sharing** uses local heuristics to block common credentials, emails, and full URLs, and flags possible IDs and prices. These checks assist review and do not guarantee zero PII. Review every field before sharing. Run the same check locally with `tiat lint handoff.tiat.json`; blocking findings cause a nonzero exit. The `lintExport` API returns paths for blocking findings and warnings.

The workflow has three independent layers:

- **Layer 0:** An optional `dbatc@1` bridge provides allowlisted framework context. `provenance.bridge` is `dbatc@1` when present and `dom-only` otherwise; older journeys may omit it.
- **Layer 1:** The Chrome Side Panel captures and reviews the `tiat-journey@1` protocol. It uses only the active tab and keeps recording data in memory until a person saves it.
- **Layer 2:** Consumer exporters and Playwright deserializers turn handoffs into a team's chosen artifacts. `registerExporter({id, label, export(journey, summary)})` registers an in-memory adapter and returns an unregister function. `getExporters()` lists registered adapters.

Recordings are ephemeral handoffs: share them deliberately, never commit them to the application repository or execute them at runtime. Generated standalone tests can be committed. The CLI continues to import and export Chrome Recorder flows with `convert` and `rehydrate`.

## List placement

Opt-in build transforms compiler-synthesize `data-flow-id`, `data-tiat-item`, and `data-tiat-empty`; developers never invent or maintain these IDs in `src/`. Capture reads placement only when an interaction occurs, with no application runtime logic. It records `only`, `first`, `last`, `middle`, or `empty` without row text. WAI-ARIA `aria-posinset` and `aria-setsize`, or `aria-rowindex` and `aria-rowcount`, support virtualized lists.

Generated Playwright specs default to ARIA-first locators; use `--prefer-flow-id` to prefer compiler-synthesized selectors. List scopes use accessible locators when available and otherwise require the synthesized list attributes. Include a `lists` map in the manifest to check recorded list IDs for drift.
