
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = value => typeof value === 'string' && value.length > 0;
const fail = message => { throw new TypeError(message); };
const keys = (value, allowed, where) => { if (!object(value)) fail(`${where} must be an object`); for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${where}: unknown property ${key}`); };
const optionalString = (value, where) => { if (value !== undefined && typeof value !== 'string') fail(`${where} must be a string`); };
const path = (value, where) => { if (value !== undefined && (!Array.isArray(value) || value.some(n => !Number.isSafeInteger(n) || n < 0))) fail(`${where} must be an array of nonnegative integers`); };
const route = value => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !/[?#\\\s]/.test(value);
function target(t, where, inner = false) {
  keys(t, inner ? ['flowId','aria','matchTextAlias','list','placement','index','count'] : ['flowId','aria','testId','nameAttr','within','fallbackCss','confidence','needsReview'], where);
  for (const k of ['flowId','testId','nameAttr','fallbackCss','matchTextAlias']) optionalString(t[k], `${where}.${k}`);
  if (t.list !== undefined && !string(t.list)) fail(`${where}.list must be a non-empty string`);
  if (t.placement !== undefined && !['only','first','last','middle','empty'].includes(t.placement)) fail(`${where}.placement is invalid`);
  for (const k of ['index','count']) if (t[k] !== undefined && (!Number.isSafeInteger(t[k]) || t[k] < 0)) fail(`${where}.${k} must be a nonnegative integer`);
  if (t.aria !== undefined) { keys(t.aria, ['role','name'], `${where}.aria`); optionalString(t.aria.role, 'aria.role'); optionalString(t.aria.name, 'aria.name'); }
  if (t.within !== undefined) target(t.within, `${where}.within`, true);
  if (!inner && !['semantic','aria','testid','fragile'].includes(t.confidence)) fail(`${where}.confidence is invalid`);
  if (t.needsReview !== undefined && typeof t.needsReview !== 'boolean') fail(`${where}.needsReview must be boolean`);
}
export function validateJourney(j) {
  keys(j, ['schema','id','title','criticality','businessNote','provenance','parent','steps'], 'journey');
  if (j.schema !== 'tiat-journey@1' || !string(j.id) || !string(j.title)) fail('Invalid journey schema, id or title');
  if (j.criticality !== undefined && !['critical','high','normal'].includes(j.criticality)) fail('Invalid criticality');
  optionalString(j.businessNote, 'businessNote');
  keys(j.provenance, ['app','recordedBuildId','manifestHash','recordedAt','framePath','bridge'], 'provenance');
  for (const k of ['app','recordedBuildId','manifestHash','recordedAt']) optionalString(j.provenance[k], `provenance.${k}`);
  if (j.provenance.bridge !== undefined && !['dbatc@1','dom-only'].includes(j.provenance.bridge)) fail('Invalid bridge');
  path(j.provenance.framePath, 'provenance.framePath');
  if (j.parent !== undefined) { keys(j.parent, ['fromJourneyId','forkedAtStep'], 'parent'); if (!string(j.parent.fromJourneyId) || !string(j.parent.forkedAtStep)) fail('Invalid parent'); }
  if (!Array.isArray(j.steps)) fail('steps must be an array');
  const ids = new Set();
  for (const s of j.steps) {
    keys(s, ['id','op','route','routePattern','queryKeys','framePath','target','value','expect','framework','postIts'], 'step');
    if (!/^s[1-9]\d*$/.test(s.id) || ids.has(s.id)) fail('Invalid or duplicate step id'); ids.add(s.id);
    if (!['navigate','click','fill','select','press','waitFor'].includes(s.op)) fail('Invalid step op');
    if (s.route !== undefined && !route(s.route)) fail('route must be a relative pathname');
    if (s.routePattern !== undefined && !route(s.routePattern)) fail('Invalid routePattern');
    if (s.framework !== undefined) {
      keys(s.framework, ['stepId','routePattern','controlId','ops','states','signals'], 'framework');
      for (const k of ['stepId','routePattern','controlId']) optionalString(s.framework[k], `framework.${k}`);
      if (s.framework.routePattern !== undefined && !route(s.framework.routePattern)) fail('Invalid framework routePattern');
      for (const [field, allowed, required] of [['ops',['opId','method','status','aborted'],'opId'],['states',['chartId','stateBefore','stateAfter','eventType'],'chartId']]) if (s.framework[field] !== undefined) { if (!Array.isArray(s.framework[field])) fail(`framework.${field} must be an array`); for (const item of s.framework[field]) { keys(item,allowed,field); if (!string(item[required])) fail(`Invalid ${required}`); for (const k of allowed.filter(k => ![required,'status','aborted'].includes(k))) optionalString(item[k], k); if (item.status !== undefined && (!Number.isInteger(item.status) || item.status < 100 || item.status > 599)) fail('Invalid status'); if (item.aborted !== undefined && typeof item.aborted !== 'boolean') fail('Invalid aborted'); } }
      if (s.framework.signals !== undefined && (!Array.isArray(s.framework.signals) || s.framework.signals.some(x => !['dead_click','rage_click','fault'].includes(x)))) fail('Invalid signals');
    }
    if (s.postIts !== undefined) { if (!Array.isArray(s.postIts)) fail('postIts must be an array'); for (const note of s.postIts) { keys(note,['text','kind','anchor'],'postIt'); if (typeof note.text !== 'string') fail('postIt.text must be a string'); if (note.kind !== undefined && !['why-i-did-this','looks-wrong','must-work-like-this','must-never-happen'].includes(note.kind)) fail('Invalid postIt kind'); if (note.anchor !== undefined) { keys(note.anchor,['flowId','aria','testId','selector','within'],'anchor'); for (const k of ['flowId','testId','selector']) optionalString(note.anchor[k],k); if (note.anchor.within !== undefined) target(note.anchor.within,'anchor.within',true); if (note.anchor.aria !== undefined) { keys(note.anchor.aria,['role','name'],'anchor.aria'); for (const k of ['role','name']) optionalString(note.anchor.aria[k],k); } } } }
    if (s.op === 'navigate' && !route(s.route)) fail('navigate requires a route');
    if (s.queryKeys !== undefined && (!Array.isArray(s.queryKeys) || s.queryKeys.some(k => !string(k)))) fail('Invalid queryKeys');
    path(s.framePath, 'step.framePath');
    if (s.target !== undefined) target(s.target, 'target');
    if (s.value !== undefined) { keys(s.value, ['mode','alias','literal','kind'], 'value'); if (!['fixture','literal','redacted'].includes(s.value.mode)) fail('Invalid value mode'); for (const k of ['alias','literal']) optionalString(s.value[k], `value.${k}`); if (s.value.kind !== undefined && !['text','number','date','key'].includes(s.value.kind)) fail('Invalid value kind'); }
    if (s.expect !== undefined) { keys(s.expect, ['kind','target','alias','literal','count','note'], 'expect'); if (!['visible','hidden','text','count','url','note'].includes(s.expect.kind)) fail('Invalid expectation'); if (s.expect.target) target(s.expect.target, 'expect.target'); for (const k of ['alias','literal','note']) optionalString(s.expect[k], `expect.${k}`); if (s.expect.count !== undefined && (!Number.isSafeInteger(s.expect.count) || s.expect.count < 0)) fail('Invalid count'); }
  }
  return j;
}
export function validateManifest(m) {
  keys(m, ['schema','app','buildId','generatedAt','routes','targets','lists'], 'manifest');
  if (m.schema !== 'tiat-manifest@1' || !string(m.app) || !string(m.buildId) || !object(m.routes) || !object(m.targets)) fail('Invalid manifest');
  optionalString(m.generatedAt, 'generatedAt');
  for (const [r, v] of Object.entries(m.routes)) { if (!route(r)) fail('Invalid manifest route'); keys(v, ['folder','title'], 'route'); optionalString(v.folder, 'folder'); optionalString(v.title, 'title'); }
  for (const v of Object.values(m.targets)) { keys(v, ['kind','route','folder','form','field','handler','role','accessibleName','testId','fingerprint'], 'manifest target'); if (!['field','action','control','region','row'].includes(v.kind) || !string(v.fingerprint)) fail('Invalid manifest target'); for (const k of ['route','folder','form','field','handler','role','accessibleName','testId']) optionalString(v[k], k); if (v.route !== undefined && !route(v.route)) fail('Invalid target route'); }
  if (m.lists !== undefined) { if (!object(m.lists)) fail('lists must be an object'); for (const [id, v] of Object.entries(m.lists)) { if (!string(id)) fail('Invalid list id'); keys(v, ['route','folder','itemKind','hasEmpty'], 'manifest list'); for (const k of ['route','folder','itemKind']) optionalString(v[k], k); if (v.route !== undefined && !route(v.route)) fail('Invalid list route'); if (v.hasEmpty !== undefined && typeof v.hasEmpty !== 'boolean') fail('hasEmpty must be boolean'); } }
  return m;
}
const canonical = v => Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : object(v) ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v);
function sha256(text) {
  const bytes = [...new TextEncoder().encode(text)], bitLength = bytes.length * 8;
  bytes.push(128); while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bitLength / 2 ** (i * 8)) & 255);
  const primes = []; for (let n = 2; primes.length < 64; n++) if (primes.every(p => n % p)) primes.push(n);
  const h = primes.slice(0, 8).map(p => (Math.sqrt(p) % 1 * 2 ** 32) >>> 0);
  const k = primes.map(p => (Math.cbrt(p) % 1 * 2 ** 32) >>> 0);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < bytes.length; offset += 64) {
    const w = []; for (let i = 0; i < 16; i++) w[i] = (bytes[offset+i*4]<<24 | bytes[offset+i*4+1]<<16 | bytes[offset+i*4+2]<<8 | bytes[offset+i*4+3]) >>> 0;
    for (let i = 16; i < 64; i++) { const a=w[i-15], b=w[i-2]; w[i]=(w[i-16]+(rotr(a,7)^rotr(a,18)^(a>>>3))+w[i-7]+(rotr(b,17)^rotr(b,19)^(b>>>10)))>>>0; }
    let [a,b,c,d,e,f,g,x]=h;
    for (let i=0;i<64;i++) { const t1=(x+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+k[i]+w[i])>>>0, t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c)))>>>0; x=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0; }
    [a,b,c,d,e,f,g,x].forEach((v,i)=>h[i]=(h[i]+v)>>>0);
  }
  return h.map(v=>v.toString(16).padStart(8,'0')).join('');
}
export const hashManifest = m => sha256(canonical(validateManifest(m)));
export const hashJourney = j => sha256(canonical(validateJourney(j)));
