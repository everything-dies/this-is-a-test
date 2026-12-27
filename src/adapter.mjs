import { validateJourney, validateManifest, hashManifest } from './schema.mjs';
const sensitive = /token|auth|key|secret|session|email|code|password|jwt/i;
const alias = s => (s || 'value').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'value';
const kind = v => /^\d+(\.\d+)?$/.test(v) ? 'number' : /^\d{4}-\d\d-\d\d$/.test(v) ? 'date' : 'text';
function parseTarget(selectors, allowFragile, warnings) {
  if (!Array.isArray(selectors)) throw new TypeError('Step requires selectors');
  const all = selectors.flat(Infinity).filter(x => typeof x === 'string').map(s => s.replace(/^(?:pierce\/)+/, '')); 
  for (const [re, field, confidence] of [[/\[data-flow-id=["']([^"']+)["']\]/, 'flowId', 'semantic'], [/^aria\/(.*?)(?:\[role=["']([^"']+)["']\])?$/, 'aria', 'aria'], [/\[data-testid=["']([^"']+)["']\]/, 'testId', 'testid'], [/\[name=["']([^"']+)["']\]/, 'nameAttr', 'testid']]) {
    for (const s of all) { const m = s.match(re); if (m) { const result = field === 'aria' ? { aria: { name: m[1], ...(m[2] ? {role:m[2]} : {}) }, confidence } : { [field]: m[1], confidence }; if (field === 'flowId') { const a=all.map(x=>x.match(/^aria\/(.*?)(?:\[role=["']([^"']+)["']\])?$/)).find(Boolean); if (a) result.aria={name:a[1], ...(a[2] ? {role:a[2]} : {})}; } return result; } }
  }
  const css = all.find(s => !s.startsWith('xpath/') && !s.startsWith('//') && !s.startsWith('pierce/') && !s.startsWith('text/'));
  if (!css && !allowFragile) throw new Error('XPath-only or unsupported selector: add a semantic selector or use --allow-fragile and review the step');
  warnings.push('Fragile or unsupported selector requires review');
  return { ...(css ? {fallbackCss:css} : {}), confidence:'fragile', needsReview:true };
}
export function convertChromeRecording(recording, options = {}) {
  if (typeof recording === 'string') { if (new TextEncoder().encode(recording).length > 2 * 1024 * 1024) throw new Error('Recording exceeds 2 MiB'); recording = JSON.parse(recording); }
  else if (new TextEncoder().encode(JSON.stringify(recording)).length > 2 * 1024 * 1024) throw new Error('Recording exceeds 2 MiB');
  if (!recording || typeof recording.title !== 'string' || !Array.isArray(recording.steps)) throw new TypeError('Recording must have a title and steps');
  if (options.manifest) validateManifest(options.manifest);
  const warnings = [], steps = [];
  for (const raw of recording.steps) {
    if (!raw || typeof raw.type !== 'string') throw new TypeError('Invalid recording step');
    if (raw.type === 'setViewport' || raw.type === 'keyUp') continue;
    const op = ({navigate:'navigate',click:'click',doubleClick:'click',change:'fill',keyDown:'press',waitForElement:'waitFor'})[raw.type];
    if (!op) throw new Error(`Unsupported Chrome step: ${raw.type}`);
    const s = { id:`s${steps.length + 1}`, op };
    if (raw.frame !== undefined) s.framePath = raw.frame;
    if (op === 'navigate') { const u = new URL(raw.url, 'https://placeholder.invalid'); s.route = u.pathname; const q = [...new Set([...u.searchParams.keys()].filter(k => !sensitive.test(k)))]; if (q.length) s.queryKeys = q; }
    else if (op !== 'press' || raw.selectors) s.target = parseTarget(raw.selectors, options.allowFragile, warnings);
    if (op === 'fill') s.value = { mode:'redacted', kind:kind(String(raw.value ?? '')), alias:alias(s.target?.flowId || s.target?.aria?.name || s.target?.nameAttr || s.target?.testId) };
    if (op === 'press') { const key = String(raw.key ?? ''); s.value = /^(Enter|Tab|Escape|Backspace|Delete|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Home|End|PageUp|PageDown)$/.test(key) ? { mode:'literal', kind:'key', literal:key } : { mode:'redacted', kind:'key', alias:'key' }; }
    steps.push(s);
  }
  const journey = { schema:'tiat-journey@1', id:options.id || alias(recording.title), title:recording.title, provenance:{ bridge:'dom-only', ...(options.app ? {app:options.app} : {}), ...(options.buildId || options.manifest?.buildId ? {recordedBuildId:options.buildId || options.manifest.buildId} : {}), ...(options.manifest ? {manifestHash:hashManifest(options.manifest)} : {}) }, steps };
  validateJourney(journey); return { journey, warnings, markdown:renderJourneyMarkdown(journey) };
}
export function placementDescription(within) {
  if (!within?.placement) return '';
  if (within.placement === 'middle') return within.index === undefined ? ' on a middle item' : ` on item ${within.index + 1}${within.count === undefined ? '' : ` of ${within.count}`}`;
  return ` on the ${{only:'only item', first:'first item', last:'last item', empty:'empty state'}[within.placement]}`;
}
export function renderJourneyMarkdown(journey) {
  validateJourney(journey);
  const label = s => s.target?.aria?.name || s.target?.flowId || s.target?.testId || s.target?.nameAttr || 'item';
  const story = journey.steps.map(s => {
    const action = s.op === 'navigate' ? `Opened ${s.routePattern || s.route}` : s.op === 'fill' ? `Entered text in ${label(s)}` : s.op === 'click' ? `Clicked ${label(s)}` : `${s.op} ${label(s)}`;
    return `- ${s.id}: ${action}${s.op === 'navigate' ? '' : placementDescription(s.target?.within)}${(s.postIts || []).map(n => `\n  - 📌 **${n.kind ? n.kind.replaceAll('-', ' ').replace(/^./, c => c.toUpperCase()) : 'Note'}:** ${JSON.stringify(n.text)}`).join('')}`;
  }).join('\n');
  const details = journey.steps.filter(s => s.framework && (s.framework.ops?.length || s.framework.states?.length)).map(s => `- ${s.id}: ${[...(s.framework.ops || []).map(o => `Operation ${o.method || ''} ${o.opId}${o.status ? ` (${o.status})` : ''}`.trim()), ...(s.framework.states || []).map(x => `State ${x.chartId}: ${x.stateBefore || '?'} → ${x.stateAfter || '?'}${x.eventType ? ` (${x.eventType})` : ''}`)].join('; ')}`).join('\n');
  return `# ${journey.title}\n\n${journey.businessNote ? `${journey.businessNote}\n\n` : ''}${story}\n${details ? `\n<details>\n<summary>Technical details</summary>\n\n${details}\n\n</details>\n` : ''}`;
}
