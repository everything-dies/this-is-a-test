import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateJourney, validateManifest, renderJourneyMarkdown, generatePlaywrightSpec, checkJourneyDrift, checkSpecDrift} from '../src/index.mjs';
import {placementDescription} from '../src/adapter.mjs';
const journey = within => ({schema:'tiat-journey@1',id:'j',title:'Journey',provenance:{},steps:[{id:'s1',op:'click',target:{flowId:'delete',aria:{role:'button',name:'Delete'},confidence:'semantic',within}}]});
const manifest = {schema:'tiat-manifest@1',app:'a',buildId:'b',routes:{},targets:{delete:{kind:'action',fingerprint:'1'}},lists:{orders:{route:'/orders',folder:'orders',itemKind:'row',hasEmpty:true}}};

test('placement and list schema validate strict types',()=>{
  for(const placement of ['only','first','last','middle','empty']) validateJourney(journey({list:'orders',placement,index:0,count:1}));
  for(const within of [{placement:'other'},{list:''},{index:-1},{index:1.5},{count:-1},{count:'1'}]) assert.throws(()=>validateJourney(journey(within)));
  validateManifest(manifest);
  for(const lists of [[],{'':{}},{x:{hasEmpty:'yes'}},{x:{extra:true}},{x:{route:'bad'}}]) assert.throws(()=>validateManifest({...manifest,lists}));
  const j=journey({list:'orders',placement:'first'}); j.steps[0].postIts=[{text:'note',anchor:{within:{list:'orders',placement:'last'}}}]; validateJourney(j);
});

test('capture determines placement and includes it on steps and anchors',()=>{
  const code=readFileSync('extension/content.js','utf8'), handlers={}, sent=[]; let receive;
  class Element { constructor(attrs={},parent=null){this.attrs=attrs;this.parentElement=parent;this.tagName='BUTTON';this.textContent='Delete';} getAttribute(k){return this.attrs[k] ?? null;} hasAttribute(k){return k in this.attrs;} closest(selector){for(let e=this;e;e=e.parentElement) if(selector==='[data-tiat-empty]' && e.attrs['data-tiat-empty']!==undefined || selector==='[data-tiat-item]' && e.attrs['data-tiat-item']!==undefined || selector==='[aria-rowcount]' && e.attrs['aria-rowcount']!==undefined) return e; return null;} }
  const document={addEventListener:(name,fn)=>handlers[name]=fn,querySelectorAll:()=>[],querySelector:()=>null};
  const window={addEventListener:()=>{}}; window.top=window;
  const chrome={runtime:{sendMessage:m=>{sent.push(m);return Promise.resolve();},onMessage:{addListener:fn=>receive=fn,removeListener:()=>{}}}};
  runInNewContext(code,{window,document,chrome,Element,AbortController,CSS:{escape:x=>x},location:{pathname:'/'},setInterval:()=>1,clearInterval:()=>{}});
  const capture = el => {handlers.click({target:el}); return JSON.parse(JSON.stringify(sent.at(-1).step.target.within));};
  const parent=new Element(); const rows=Array.from({length:3},()=>new Element({'data-tiat-item':'orders'},parent)); parent.querySelectorAll=()=>rows;
  assert.deepEqual(rows.map(capture),[{list:'orders',placement:'first',index:0,count:3},{list:'orders',placement:'middle',index:1,count:3},{list:'orders',placement:'last',index:2,count:3}]);
  parent.querySelectorAll=()=>[rows[0]]; assert.deepEqual(capture(rows[0]),{list:'orders',placement:'only',index:0,count:1});
  rows[0].attrs['aria-posinset']='4'; rows[0].attrs['aria-setsize']='10'; assert.deepEqual(capture(rows[0]),{list:'orders',placement:'middle',index:3,count:10});
  rows[0].attrs['aria-posinset']='invalid'; rows[0].attrs['aria-rowindex']='10'; parent.attrs['aria-rowcount']='10'; assert.deepEqual(capture(rows[0]),{list:'orders',placement:'last',index:9,count:10});
  const empty=new Element({'data-tiat-empty':'orders'}); const child=new Element({},empty); assert.deepEqual(capture(child),{list:'orders',placement:'empty',count:0});
  receive({type:'PICK'}); handlers.click({target:child,preventDefault(){},stopImmediatePropagation(){}}); assert.deepEqual(JSON.parse(JSON.stringify(sent.at(-1).anchor.within)),{list:'orders',placement:'empty',count:0});
});

test('story and side panel share placement wording',()=>{
  for(const [placement,wording] of Object.entries({only:'on the only item',first:'on the first item',last:'on the last item',middle:'on item 2 of 4',empty:'on the empty state'})) {
    const within={list:'orders',placement,index:1,count:4}; assert.equal(placementDescription(within),` ${wording}`); assert.match(renderJourneyMarkdown(journey(within)),new RegExp(wording));
  }
  assert.equal(placementDescription({placement:'middle',index:1}),' on item 2');
  assert.match(readFileSync('extension/sidepanel.mjs','utf8'),/placementDescription\(s\.target\?\.within\)/);
});

test('generation defaults to ARIA and emits placement scopes',()=>{
  const j=journey({list:'orders',placement:'first',aria:{role:'row',name:'Order'}});
  assert.match(generatePlaywrightSpec(j),/getByRole\("row".*\.first\(\)\.getByRole\("button"/);
  assert.match(generatePlaywrightSpec(j,{preferAria:false}),/data-tiat-item.*\.first\(\).*data-flow-id/);
  for(const [placement,pattern] of Object.entries({only:/toHaveCount\(1\)[\s\S]*\.first\(\)/,first:/\.first\(\)/,last:/\.last\(\)/,middle:/Positional match \(item 2 of 4\)[\s\S]*\.nth\(1\)/,empty:/data-tiat-empty/})) {
    j.steps[0].target.within={list:'orders',placement,index:1,count:4}; assert.match(generatePlaywrightSpec(j),pattern);
  }
  j.steps[0].target.within={list:'orders',placement:'middle'}; assert.throws(()=>generatePlaywrightSpec(j),/index/);
});

test('CLI flag and missing list drift',()=>{
  const j=journey({list:'orders',placement:'first'}); assert(checkJourneyDrift(j,manifest).ok); j.steps[0].target.within.list='missing'; assert(checkJourneyDrift(j,manifest).errors.some(x=>x.code==='list_missing')); assert(checkJourneyDrift(j,{...manifest,lists:{}}).ok); assert(checkSpecDrift(generatePlaywrightSpec(j),manifest).errors.some(x=>x.code==='list_missing'));
  const dir=mkdtempSync(join(tmpdir(),'tiat-placement-')); try {const input=join(dir,'j.json'),out=join(dir,'spec.ts'); writeFileSync(input,JSON.stringify(j)); const result=spawnSync(process.execPath,['src/cli.mjs','generate',input,'--out',out,'--prefer-flow-id'],{encoding:'utf8'}); assert.equal(result.status,0,result.stderr); assert.match(readFileSync(out,'utf8'),/data-flow-id/);} finally {rmSync(dir,{recursive:true,force:true});}
});
