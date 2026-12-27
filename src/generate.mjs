import { writeFileSync } from 'node:fs';
import { validateJourney } from './schema.mjs';
const q = JSON.stringify;
function selector(t, root, preferAria) {
  if (!t) throw new Error('Step needs a target');
  if (t.needsReview) throw new Error('Target needs review');
  if (t.aria?.role && (preferAria || !t.flowId)) return `${root}.getByRole(${q(t.aria.role)}, { name: ${q(t.aria.name || '')} })`;
  if (t.aria?.name && (preferAria || !t.flowId)) return `${root}.getByLabel(${q(t.aria.name)})`;
  if (t.flowId) return `${root}.locator(${q(`[data-flow-id=${q(t.flowId)}]`)})`;
  if (t.testId) return `${root}.getByTestId(${q(t.testId)})`;
  if (t.nameAttr) return `${root}.locator(${q(`[name=${q(t.nameAttr)}]`)})`;
  if (t.fallbackCss) return `${root}.locator(${q(t.fallbackCss)})`;
  throw new Error('Target has no usable locator');
}
function locator(t, root, options) {
  if (t?.needsReview && !options.allowFragile) throw new Error('Target needs review');
  if (t?.within) { const w = {...t.within, confidence:'semantic'}; root = selector(w, root, options.preferAria); if (w.matchTextAlias) { const v = options.fixtures?.[w.matchTextAlias]; if (v === undefined) throw new Error(`Missing fixture ${w.matchTextAlias}`); root += `.filter({ hasText: ${q(v)} })`; } }
  return selector(t && {...t, needsReview:false}, root, options.preferAria);
}
export function generatePlaywrightSpec(journey, options = {}) {
  validateJourney(journey);
  const adapter = options.adapter || {}, fixtures = {...adapter.fixtures, ...options.fixtures}; options = {...options, fixtures};
  const targets = [];
  const collect = t => { if (t?.flowId && !targets.includes(t.flowId)) targets.push(t.flowId); if (t?.within?.flowId && !targets.includes(t.within.flowId)) targets.push(t.within.flowId); };
  const lines = [];
  for (const s of journey.steps) {
    collect(s.target); collect(s.expect?.target); if (s.framework?.controlId && !targets.includes(s.framework.controlId)) targets.push(s.framework.controlId);
    const comment = value => String(value).replace(/[\r\n\u2028\u2029]/g, ' ');
    for (const note of s.postIts || []) lines.push(`  // Post-it [${note.kind || 'note'}]: ${comment(note.text)}${note.kind === 'must-work-like-this' ? ' — add assertion' : ''}`);
    for (const op of s.framework?.ops || []) lines.push(`  // Observed op: ${comment([op.method, op.opId].filter(Boolean).join(' '))}${op.status ? ` (${op.status})` : ''}`);
    let root = 'page'; for (const index of s.framePath || journey.provenance.framePath || []) root = adapter.frameLocator ? adapter.frameLocator(root, index) : `${root}.locator('iframe').nth(${index}).contentFrame()`;
    const value = v => { if (!v) throw new Error(`Missing value at ${s.id}`); if (v.mode === 'literal') return v.literal ?? ''; if (v.alias && Object.hasOwn(fixtures, v.alias)) return fixtures[v.alias]; if (options.allowPlaceholders) return `TODO_${v.alias || 'value'}`; throw new Error(`Unresolved fixture ${v.alias || s.id}`); };
    if (s.op === 'navigate') lines.push(`  await page.goto(${q(s.route)});`);
    else if (s.op === 'press' && !s.target) lines.push(`  await page.keyboard.press(${q(value(s.value))});`);
    else { const l = locator(s.target, root, options); if (s.op === 'click') lines.push(`  await ${l}.click();`); if (s.op === 'fill') lines.push(`  await ${l}.fill(${q(String(value(s.value)))});`); if (s.op === 'select') lines.push(`  await ${l}.selectOption(${q(String(value(s.value)))});`); if (s.op === 'press') lines.push(`  await ${l}.press(${q(value(s.value))});`); if (s.op === 'waitFor') lines.push(`  await ${l}.waitFor();`); }
    if (s.expect) { const e = s.expect; if (e.kind === 'url' && e.literal === undefined && (e.alias === undefined || fixtures[e.alias] === undefined)) throw new Error(`Unresolved expectation at ${s.id}`); if (e.kind === 'note') lines.push(`  // ${String(e.note || '').replace(/[\r\n]/g, ' ')}`); else if (e.kind === 'url') lines.push(`  await expect(page).toHaveURL(${q(e.literal ?? fixtures[e.alias])});`); else { const l = locator(e.target || s.target, root, options); const method = {visible:'toBeVisible',hidden:'toBeHidden',text:'toHaveText',count:'toHaveCount'}[e.kind]; const arg = e.kind === 'count' ? e.count : e.kind === 'text' ? (e.literal ?? fixtures[e.alias]) : undefined; if ((e.kind === 'count' || e.kind === 'text') && arg === undefined) throw new Error(`Unresolved expectation at ${s.id}`); lines.push(`  await expect(${l}).${method}(${arg === undefined ? '' : q(arg)});`); } }
  }
  const safe = s => String(s).replace(/[\r\n]/g, ' ');
  return `// @tiat-journey: ${safe(journey.id)}\n// @tiat-recorded-build: ${safe(journey.provenance.recordedBuildId || '')}\n// @tiat-targets: ${JSON.stringify(targets)}\n// @tiat-routes: ${JSON.stringify([...new Set(journey.steps.filter(s => s.route).map(s => s.routePattern || s.framework?.routePattern || s.route))])}\nimport { test, expect } from '@playwright/test';\n${adapter.imports || ''}\ntest(${q(journey.title)}, async ({ page }) => {\n${adapter.beforeSteps || ''}\n${lines.join('\n')}\n${adapter.afterSteps || ''}\n});\n`;
}
export function writePlaywrightSpec(path, content, {force = false} = {}) { writeFileSync(path, content, {flag:force ? 'w' : 'wx'}); }
