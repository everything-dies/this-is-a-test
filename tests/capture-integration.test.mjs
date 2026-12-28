import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {generatePlaywrightSpec, lintExport, checkDrift, renderJourneyMarkdown, placementDescription, forkJourney, getExporters} from '../src/index.mjs';

function harness() {
  const handlers={}, listeners={}, sent=[];
  class Element {
    constructor(tag, attrs={}, parent=null, text='') { this.tagName=tag.toUpperCase(); this.attrs=attrs; this.parentElement=parent; this.textContent=text; this.ownerDocument=document; this.type=attrs.type; }
    getAttribute(key) { return this.attrs[key] ?? null; }
    hasAttribute(key) { return key in this.attrs; }
    closest(selector) {
      for (let e=this; e; e=e.parentElement) {
        if (selector === '[data-tiat-item]' && e.hasAttribute('data-tiat-item') || selector === '[data-tiat-empty]' && e.hasAttribute('data-tiat-empty') || selector === '[aria-rowcount]' && e.hasAttribute('aria-rowcount')) return e;
        if (selector.startsWith('[data-flow-id],') && (e.hasAttribute('data-flow-id') || ['BUTTON','INPUT','SELECT','TEXTAREA'].includes(e.tagName) || e.tagName === 'A' && e.hasAttribute('href') || ['button','link','combobox','checkbox','radio','switch','tab','menuitem','searchbox','textbox'].includes(e.getAttribute('role')))) return e;
      }
      return null;
    }
  }
  const document={addEventListener:(name,fn)=>handlers[name]=fn,querySelectorAll:()=>[],querySelector:()=>null,getElementById:id=>document.ids[id],ids:{}};
  const window={addEventListener:(name,fn)=>listeners[name]=fn,postMessage:data=>listeners.message({source:window,data})}; window.top=window;
  const chrome={runtime:{sendMessage:m=>{sent.push(m);return Promise.resolve();},onMessage:{addListener(){},removeListener(){}}}};
  const context={window,document,chrome,Element,AbortController,CSS:{escape:x=>x},location:{pathname:'/orders'},setInterval:()=>1,clearInterval(){}};
  runInNewContext(readFileSync('extension/content.js','utf8'),context);
  return {Element,document,window,handlers,sent,context};
}
const plain = x => JSON.parse(JSON.stringify(x));

test('capture resolves nested controls, roles, names and list placement',()=>{
  const h=harness(), {Element,handlers,sent,document}=h;
  const click=el=>{handlers.click({target:el});return plain(sent.at(-1).step);};
  const button=new Element('button',{'data-flow-id':'save'},null,'Save');
  assert.deepEqual(click(new Element('span',{},button)).target.aria,{role:'button',name:'Save'});
  assert.equal(click(new Element('svg',{},button)).target.flowId,'save');
  const link=new Element('a',{href:'/orders'},null,'Orders');
  assert.deepEqual(click(new Element('svg',{},link)).target.aria,{role:'link',name:'Orders'});
  assert.equal(click(new Element('span',{},link)).target.aria.role,'link');
  for (const [type,role] of Object.entries({search:'searchbox',checkbox:'checkbox',radio:'radio',submit:'button',button:'button',reset:'button',email:'textbox'})) assert.equal(click(new Element('input',{type,'aria-label':'Field'})).target.aria.role,role);
  document.ids.label={textContent:'Search orders'};
  assert.deepEqual(click(new Element('input',{type:'search','aria-labelledby':'label'})).target.aria,{role:'searchbox',name:'Search orders'});
  assert.equal(click(new Element('input',{placeholder:'Find'})).target.aria.name,'Find');
  const select=new Element('select',{'aria-label':'Status'}); handlers.change({target:select});
  assert.equal(sent.at(-1).step.op,'select'); assert.equal(sent.at(-1).step.target.aria.role,'combobox');
  const parent=new Element('ul'), item=new Element('li',{'data-tiat-item':'orders'},parent), sibling=new Element('li',{'data-tiat-item':'orders'},parent); parent.querySelectorAll=()=>[item,sibling];
  const scoped=new Element('button',{'data-flow-id':'save'},item,'Save');
  const step=click(new Element('span',{},scoped));
  assert.deepEqual(step.target.within.aria,{role:'listitem',name:''});
  const spec=generatePlaywrightSpec({schema:'tiat-journey@1',id:'j',title:'Journey',provenance:{},steps:[{...step,id:'s1'}]});
  assert.match(spec,/getByRole\("listitem", \{ name: "" \}\)\.first\(\)/); assert.doesNotMatch(spec,/data-tiat-item/);
  for (const [tag,role] of [['tr','row'],['option','option']]) { item.tagName=tag.toUpperCase(); assert.equal(click(scoped).target.within.aria.role,role); }
});

test('content and bridge flow through side panel export, lint, generation and drift', async()=>{
  const h=harness(), {Element,document,window,handlers,sent,context}=h;
  const elements={};
  class PanelElement {
    constructor(id) { this.id=id; this.children=[]; this.hidden=false; this.dataset={}; this.value=''; this.textContent=''; }
    append(...items){this.children.push(...items);} replaceChildren(...items){this.children=items;} setAttribute(){} addEventListener(){} click(){this.onclick?.();} focus(){} showModal(){} close(){}
  }
  document.getElementById=id=>elements[id] ||= new PanelElement(id);
  document.createElement=tag=>new PanelElement(tag);
  let receive, saved;
  const port={postMessage(){},onMessage:{addListener:fn=>receive=fn}};
  context.chrome.runtime.connect=()=>port;
  context.URL={createObjectURL:blob=>{saved=blob;return 'blob:test';},revokeObjectURL(){}};
  Object.assign(context,{Blob,Date,navigator:{clipboard:{}},setTimeout(){},renderJourneyMarkdown,placementDescription,lintExport,forkJourney,getExporters});
  runInNewContext(readFileSync('extension/sidepanel.mjs','utf8').replace(/^import .*;\n/gm,''),context);
  elements.start.click();
  for(const message of sent) receive(message);
  handlers.click({target:new Element('button',{'data-flow-id':'save'},null,'Save')}); receive(sent.at(-1));
  let bridgeCallback; window.__framework={tiat:{subscribe:fn=>{bridgeCallback=fn;}}};
  runInNewContext(readFileSync('extension/bridge.js','utf8'),context);
  bridgeCallback({controlId:'save',ops:[{opId:'save',method:'POST',status:200}]}); receive(sent.at(-1));
  elements.stop.click(); elements.save.click();
  const journey=JSON.parse(await saved.text());
  assert.equal(journey.provenance.bridge,'dbatc@1'); assert.equal(journey.steps.at(-1).framework.controlId,'save');
  assert(lintExport(journey,renderJourneyMarkdown(journey)).ok);
  const spec=generatePlaywrightSpec(journey); assert.match(spec,/getByRole\("button"/);
  const manifest={schema:'tiat-manifest@1',app:'a',buildId:'1',routes:{'/orders':{}},targets:{save:{kind:'action',fingerprint:'1'}}};
  assert(checkDrift({journeys:[journey],specs:[spec],manifest}).ok);
});
