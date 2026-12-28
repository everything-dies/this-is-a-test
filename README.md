# @everything-dies/this-is-a-test

**Also:** `@everything-dies/tiat` · **CLI:** `tiat`

[![CI](https://github.com/everything-dies/this-is-a-test/actions/workflows/ci.yml/badge.svg)](https://github.com/everything-dies/this-is-a-test/actions/workflows/ci.yml) ![Node >=22](https://img.shields.io/badge/node-%3E%3D22-339933) ![0 runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-blue) ![License MIT](https://img.shields.io/badge/license-MIT-blue)

Domain experts know which flows matter and why, including the bugs and counter-intuitive workarounds that a click alone cannot explain; developers own the fixtures and committed Playwright tests. A `.tiat.json` or `.journey.json` file is an **ephemeral capture and handoff protocol**: share it deliberately, never commit it to an application repository, and never run it at test runtime.

<p>
  <a href="https://github.com/everything-dies/this-is-a-test/releases/download/v0.2.0/demo.mp4">
    <img src="docs/demo-preview.gif" alt="this-is-a-test walkthrough on Stockroom: Side Panel capture with Post-its, tiat lint and generate, Playwright run on uninstrumented build, and drift detection" width="100%" />
  </a>
</p>

*[Watch full 1080p 60fps demo (`demo.mp4`)](https://github.com/everything-dies/this-is-a-test/releases/download/v0.2.0/demo.mp4) — captured live on [Stockroom](https://github.com/fernandocamargo/framework-demo).*

---

## The Closed Loop & 3-Layer Architecture

```mermaid
flowchart LR
  L0["Layer 0 · optional dbatc@1 bridge<br/>allowlisted framework context"] -->|optional context| L1
  L1["Layer 1 · tiat<br/>Chrome Side Panel + journey protocol"] -->|reviewed handoff| L2
  L2["Layer 2 · host-owned adapters<br/>registerExporter / Playwright deserializer"] -->|standalone spec| CI["Committed Playwright test + CI"]
  CI -->|drift report| Review["Review changes with domain experts"]
  Review -->|record or fork| L1
```

Each layer has its own boundary: capture works without the bridge, and exporters and the Playwright generator consume the protocol without prescribing where it goes. Core makes no Jira, Slack, or Linear assumptions. Generated specs use Playwright directly; neither this package nor a journey file is needed to run them.

## PMX: Chrome Side Panel & Blank-First Post-its

1. **Ready:** Run `tiat extension-path`, load that folder as an unpacked Chrome extension, open your app, and start recording.
2. **Recording:** Work through the flow. After a step, choose **+ Add note** for a blank Post-it; optionally point at an item and tag it **Why I did this**, **Looks wrong**, **Must work like this**, or **Must never happen**. Entered values are redacted.
3. **Review:** Edit the plain-English storyboard, add notes, remove stray steps, or fork from a step. **Check before sharing** previews the recording and summary and runs a local privacy check.
4. **Save / Copy:** Save the `.tiat.json` handoff or copy the summary. A host can add its own destination through the Layer-2 `registerExporter` hook.

A five-line storyboard might look like this:

```text
- s1: Opened /stock
- s2: Entered text in Search stock
- s3: Clicked Clear filters
  - 📌 Why I did this: "Clear filters first, or the new search misses archived stock."
- s4: Clicked Search on the first item
```

The input's value is absent, while the note preserves the reason for an otherwise puzzling click. Review names, routes, selectors, and notes too: they can contain sensitive information. The local heuristics behind **Check before sharing**, `tiat lint`, and `lintExport` block common credentials, emails, and full URLs and flag likely IDs and prices. They assist human review; they do not guarantee zero PII. Blocking findings prevent Side Panel save, copy, and exporter actions.

The Manifest V3 extension requests only `sidePanel`, `activeTab`, and `scripting`: no `tabs`, no `<all_urls>`, and no screenshots. Recording data stays in memory until saved.

## Zero Consumer ID Chore & Zero-Runtime Placement Taxonomy

A host can opt into a build transform that synthesizes static `data-flow-id`, `data-tiat-item`, and `data-tiat-empty` string literals from folder paths, forms and handlers, and `.map(...)` loops. Developers need not hand-author those attributes in `src/`; when such a transform is disabled it adds 0 B, and static attributes require no runtime JavaScript expressions when enabled. **This package consumes these attributes; it does not include that host build transform.** Without host instrumentation, capture still uses the other locator choices below, but list placement requires the list attributes.

The extension calculates placement lazily when an interaction occurs. For virtualized lists it reads `aria-posinset` / `aria-setsize`, or `aria-rowindex` with `aria-rowcount`, before falling back to matching rendered items.

| Placement | Storyboard wording | Generated Playwright scope |
| --- | --- | --- |
| `only` | on the only item | `toHaveCount(1)`, then `.first()` |
| `first` | on the first item | `.first()` |
| `last` | on the last item | `.last()` |
| `middle` | on item 2 of 4 | `.nth(1)`, with a comment suggesting a stable record filter |
| `empty` | on the empty state | scopes to `[data-tiat-empty="…"]` or an available ARIA locator |

An empty-state scope identifies the empty-state element; add an explicit assertion when the test needs to check it. Capture and Chrome conversion choose targets in the order `data-flow-id` → ARIA → `data-testid` / `name` → flagged CSS. XPath-only input is rejected unless conversion uses `--allow-fragile`; that marks the target for review, not as a usable XPath locator. **`tiat generate` defaults to ARIA-first Playwright locators**; use `--prefer-flow-id` to prefer flow IDs. Review flagged CSS and unresolved targets before committing generated tests.

## Quick Start

Requires Node.js 22 or newer and Playwright in the consuming project.

```sh
npm install -D @everything-dies/this-is-a-test
# Or: npm install -D @everything-dies/tiat

# Load the printed folder as an unpacked Chrome extension.
npx tiat extension-path

# Or convert an existing Chrome Recorder export.
npx tiat convert recording.json --out handoff.journey.json --md handoff.md --manifest recorder-manifest.json
npx tiat lint handoff.journey.json
npx tiat check-drift --manifest recorder-manifest.json --journeys handoff.journey.json
npx tiat generate handoff.journey.json --fixtures fixtures.json --out tests/flow.spec.ts
npx tiat check-drift --manifest recorder-manifest.json --specs tests/flow.spec.ts
```

Provide non-sensitive fixture values for redacted inputs. Converted recordings derive aliases from their targets; Side Panel redacted values may need an alias added to the handoff before generation. Review the generated spec and add meaningful assertions, then commit the spec and fixtures, not the handoff. Conversion strips origins, credentials, fragments, sensitive query keys, and entered values; the privacy review still matters.

## CLI Reference

| Command | Options | Purpose |
| --- | --- | --- |
| `tiat convert <chrome.json>` | `--out file`, `--md file`, `--manifest file`, `--build-id sha`, `--app name`, `--allow-fragile`, `--force` | Convert Chrome Recorder JSON; write the journey to stdout if `--out` is omitted. |
| `tiat lint <journey.json>` | — | Print local privacy findings as JSON; exit nonzero for blocking findings. |
| `tiat check-drift` | `--manifest file` (required), `--journeys files...`, `--specs files...`, `--previous-manifest file`, `--strict` | Compare handoffs and/or specs to a build manifest; fail on errors, or warnings too with `--strict`. |
| `tiat generate <journey.json>` | `--out file` (required), `--adapter file`, `--fixtures file`, `--prefer-flow-id`, `--prefer-aria`, `--allow-fragile`, `--allow-placeholders`, `--force` | Generate a standalone Playwright spec. ARIA is the default; `--prefer-flow-id` takes precedence. |
| `tiat fork <journey.json>` | `--at id`, `--id id`, `--title title`, `--out file` (all required), `--force` | Copy the journey through the selected step and record its lineage. |
| `tiat rehydrate <journey.json>` | `--base-url url`, `--out file` (required), `--manifest file`, `--fixtures file`, `--force` | Produce Chrome Recorder JSON from a journey. |
| `tiat extension-path` | — | Print the bundled extension directory. |

`tiat --help` and `tiat --version` are also available. Writes refuse to overwrite existing files unless `--force` is supplied. `--allow-placeholders` inserts `TODO_` values for unresolved fixtures; `--allow-fragile` permits reviewed handling of flagged targets, but a target still needs a usable locator.

## Build Manifest & Two-Way Drift Detection

A host build can supply a `tiat-manifest@1` manifest alongside its app. The minimum shape has `schema`, `app`, `buildId`, `routes`, and `targets`; each target needs a `kind` and `fingerprint`. For example:

```json
{
  "schema": "tiat-manifest@1",
  "app": "stockroom",
  "buildId": "abc123",
  "routes": { "/stock": {} },
  "targets": {
    "search": {
      "kind": "field",
      "route": "/stock",
      "role": "textbox",
      "accessibleName": "Search stock",
      "fingerprint": "v1"
    }
  },
  "lists": { "stock": { "route": "/stock", "itemKind": "row", "hasEmpty": true } }
}
```

```sh
# At handoff: compare the recording with the current build.
tiat check-drift --manifest recorder-manifest.json --journeys handoff.journey.json

# In CI: compare committed specs directly; no journey files in git.
tiat check-drift --manifest recorder-manifest.json --previous-manifest previous-manifest.json --specs tests/flow.spec.ts --strict
```

Missing routes and targets are errors; list IDs are checked when the current manifest has a nonempty `lists` map. With a previous manifest, changes to a referenced target's role, accessible name, route, or fingerprint produce warnings. A different recorded build is informational when references are intact. Generated spec headers preserve build, target, list, and route references, and the checker also scans flow-ID locators.

## Host Adapters

Adapters are ESM default exports that contribute source strings to the generated test. The consuming project owns the mocks and fixture values. For example, a Stockroom host can intercept its inventory request:

```js
// stockroom-adapter.mjs
export default {
  fixtures: { search: 'lamp' },
  beforeSteps: `  await page.route('**/api/stock', route => route.fulfill({
    json: [{ id: 'fixture-1', name: 'lamp' }]
  }));`,
};
```

For an ops portal with a known same-origin iframe, map the recorded frame index to a host locator:

```js
// ops-adapter.mjs
export default {
  fixtures: { search: 'lamp' },
  frameLocator: (root, index) => `${root}.frameLocator('iframe').nth(${index})`,
};
```

```sh
tiat generate handoff.journey.json --adapter ./ops-adapter.mjs --out tests/ops.spec.ts
```

The adapter can also provide `imports` and `afterSteps`. A target's `within` can use a row `flowId` and `matchTextAlias` to scope a dynamic row using a fixture. Frame capture is limited by frame access; inaccessible frames can have missing actions.

An integration running in the Side Panel's module context can register a Layer-2 exporter. This registry is in memory; registering in a separate Node process does not add a button to an already-running panel.

```js
import { registerExporter } from './shared/exporters.mjs';

const unregister = registerExporter({
  id: 'local-review',
  label: 'Prepare review',
  export(journey, summary) {
    return { journey, summary }; // Hand off to the host's own integration.
  },
});
// Call unregister() when the integration is removed.
```

## Programmatic API

The main package exports the following functions; the corresponding schema, adapter, drift, rehydrate, generate, and privacy subpaths are available as well. See the included TypeScript declarations for complete shapes and options.

| Area | Exports |
| --- | --- |
| Protocol | `validateJourney`, `validateManifest`, `hashManifest`, `hashJourney` |
| Capture | `convertChromeRecording`, `placementDescription`, `renderJourneyMarkdown` |
| Drift | `checkDrift`, `checkJourneyDrift`, `checkSpecDrift`, `formatDriftReport` |
| Playwright | `generatePlaywrightSpec`, `writePlaywrightSpec` |
| Handoff | `lintExport`, `forkJourney`, `toChromeRecording`, `registerExporter`, `getExporters` |

```js
import { convertChromeRecording, lintExport, generatePlaywrightSpec } from '@everything-dies/this-is-a-test';

const { journey, markdown, warnings } = convertChromeRecording(recording);
const review = lintExport(journey, markdown);
if (!review.ok) throw new Error('Review the handoff before sharing');
const spec = generatePlaywrightSpec(journey, { fixtures: { search: 'lamp' } });
```

## Bidirectional Re-hydration & Forking

Forking keeps the steps through the selected step and records the parent journey and fork point. Rehydration produces a Chrome Recorder file for further work, resolving values from fixtures and optionally refreshing selectors from a current manifest:

```sh
tiat fork handoff.journey.json --at s2 --id alternate-flow --title 'Alternate flow' --out fork.journey.json
tiat rehydrate fork.journey.json --base-url https://example.test --manifest recorder-manifest.json --fixtures fixtures.json --out replay.json
```

Use a credential-free HTTP(S) base URL. Rehydration needs fixtures for redacted values and a usable selector for each targeted step; it is a conversion to Recorder format, not a way to run the handoff as a test.

## The Name: The Nihilist Spasm Band — "This Is a Test"

[![The Nihilist Spasm Band — This Is a Test (¬x~x=x, 1985)](https://i.ytimg.com/vi/cLMFzSlbSFQ/hqdefault.jpg)](https://www.youtube.com/watch?v=cLMFzSlbSFQ)

> Listen on YouTube: **[Nihilist Spasm Band — "This Is A Test"](https://www.youtube.com/watch?v=cLMFzSlbSFQ)** · **[Full album: *¬x~x=x* (1985)](https://www.youtube.com/watch?v=MellkbL_td0)**

The name comes from **“This Is a Test,”** the Side A opening track of ***`¬x~x=x`*** (often indexed as *`7x~x=x`*), released in **1985** on Steven Stapleton's **United Dairies (`UD 016`)**, and later reissued on CD by Japan's **Alchemy Records (`ARCD-084`)**.

Recorded live at the **Forest City Gallery** in **London, Ontario, Canada**, in December 1984 / January 1985, it captures [The Nihilist Spasm Band](https://en.wikipedia.org/wiki/Nihilist_Spasm_Band): founded in 1965, pioneers of free improvisation and noise, famous for building their own instruments and rejecting rehearsed convention.

The title hides a mathematical Easter egg. **`¬x~x=x`** borrows German logician Gottlob Frege's notation for *“the unique object not identical with itself”*—an unexpectedly apt motto for a drift-checked test protocol whose job is to notice when an application stops being identical to what the user recorded.

## License

MIT. See [LICENSE](./LICENSE).
