import { renderJourneyMarkdown, placementDescription } from './shared/adapter.mjs';
import { lintExport } from './shared/privacy.mjs';
import { forkJourney } from './shared/rehydrate.mjs';
import { getExporters } from './shared/exporters.mjs';
const $=id=>document.getElementById(id), port=chrome.runtime.connect({name:'panel'});
let journey, currentNote, currentStep, noteIndex, anchor, kind;
const status=text=>$('status').textContent=text;
const show=id=>{for(const name of ['ready','recording','review']) $(name).hidden=name!==id; $('indicator').textContent=id==='recording'?'● Recording':'';};
const button=(text,action)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',action);return b;};
const description=s=>(s.op==='navigate'?`Opened ${s.routePattern || s.route}`:s.op==='fill'?`Entered text in ${s.target?.aria?.name || s.target?.flowId || 'a field'}`:`${s.op==='click'?'Clicked':s.op==='press'?'Pressed a key on':'Used'} ${s.target?.aria?.name || s.target?.flowId || s.target?.testId || 'an item'}`) + (s.op === 'navigate' ? '' : placementDescription(s.target?.within));
function openNote(step,index) { currentStep=step; noteIndex=index; currentNote=index===undefined?{text:''}:step.postIts[index]; kind=currentNote.kind; anchor=currentNote.anchor; $('note-text').value=currentNote.text; $('anchor-status').textContent=anchor?'Item selected':''; for(const b of $('tags').children) b.setAttribute('aria-pressed',String(b.dataset.kind===kind)); $('note-dialog').showModal(); $('note-text').focus(); }
function draw() {
  const live=$('live'), cards=$('cards'); live.replaceChildren(); cards.replaceChildren();
  for(const s of journey.steps) {
    const article=document.createElement('article'), heading=document.createElement('h3'); heading.textContent=description(s); article.append(heading);
    for(const [i,n] of (s.postIts || []).entries()) { const div=document.createElement('div'); div.className='note'; const p=document.createElement('p'); p.textContent=`📌 ${n.text || 'Empty note'}`; div.append(p,button('Edit',()=>openNote(s,i)),button('Delete',()=>{s.postIts.splice(i,1);draw();})); article.append(div); }
    if (!$('review').hidden) { const field=document.createElement('label'), input=document.createElement('input'); field.textContent=s.op==='navigate'?'Page path':'Item name'; input.value=s.op==='navigate'?(s.routePattern || s.route || ''):(s.target?.aria?.name || s.target?.flowId || s.target?.testId || ''); input.oninput=()=>{if(s.op==='navigate'){if(s.routePattern)s.routePattern=input.value;else s.route=input.value;}else if(s.target?.aria?.name!==undefined)s.target.aria.name=input.value;else if(s.target?.flowId!==undefined)s.target.flowId=input.value;else if(s.target?.testId!==undefined)s.target.testId=input.value;try{check();}catch{$('save').disabled=$('copy').disabled=true;}};field.append(input);article.append(field); }
    if (!$('review').hidden) article.append(button('Add note',()=>openNote(s)),button('Delete step',()=>{journey.steps=journey.steps.filter(x=>x!==s);draw();}),button('Fork from here',()=>{journey=forkJourney(journey,{id:`${journey.id}-fork`,title:`${journey.title} (fork)`,atStep:s.id});draw();}));
    ($('review').hidden?live:cards).append(article);
  }
  if (!$('review').hidden) check();
}
function check() {
  const summary=renderJourneyMarkdown(journey), result=lintExport(journey,summary); $('findings').replaceChildren();
  for(const f of [...result.blocking,...result.warnings]) { const label=document.createElement('label'); label.textContent=`${f.severity==='block'?'Blocked':'Review'}: ${f.message}`; const parts=f.path.replace(/^journey\.?/,'').replace(/\[(\d+)\]/g,'.$1').split('.').filter(Boolean); let owner=journey; for(const part of parts.slice(0,-1)) owner=owner?.[part]; const key=parts.at(-1); if(f.path.startsWith('journey.') && typeof owner?.[key]==='string') { const input=document.createElement('input'); input.value=owner[key]; input.onchange=()=>{owner[key]=input.value;draw();}; label.append(input); } $('findings').append(label); }
  if (!result.blocking.length && !result.warnings.length) $('findings').textContent='No issues found by local checks.';
  $('save').disabled=$('copy').disabled=!result.ok; $('json-preview').textContent=JSON.stringify(journey,null,2); $('summary-preview').textContent=summary;
  $('exporters').replaceChildren(...getExporters().map(x=>{const b=button(x.label,()=>x.export(journey,summary));b.disabled=!result.ok;return b;}));
}
$('start').onclick=()=>{journey={schema:'tiat-journey@1',id:'recording',title:'A recorded flow',provenance:{bridge:'dom-only',recordedAt:new Date().toISOString()},steps:[]};port.postMessage({type:'START_RECORDING'});show('recording');draw();};
$('stop').onclick=()=>{port.postMessage({type:'STOP'});show('review');$('title').value=journey.title;draw();};
$('add-note').onclick=()=>{if (!journey.steps.length) {status('Take a step before adding a note.');return;}openNote(journey.steps.at(-1));};
document.addEventListener('keydown',e=>{if(e.altKey && e.key.toLowerCase()==='n' && !$('recording').hidden){e.preventDefault();$('add-note').click();}});
for(const b of $('tags').children) b.onclick=()=>{kind=kind===b.dataset.kind?undefined:b.dataset.kind;for(const x of $('tags').children)x.setAttribute('aria-pressed',String(x.dataset.kind===kind));};
$('point').onclick=()=>{port.postMessage({type:'PICK'});$('anchor-status').textContent='Choose an item on the page. Press Escape to cancel.';};
$('save-note').onclick=()=>{const n={text:$('note-text').value,...(kind?{kind}:{}),...(anchor?{anchor}:{})}; currentStep.postIts ||= []; if(noteIndex===undefined)currentStep.postIts.push(n);else currentStep.postIts[noteIndex]=n;$('note-dialog').close();draw();};
$('title').oninput=e=>{journey.title=e.target.value;try{check();}catch{ $('save').disabled=$('copy').disabled=true; }};
$('business').oninput=e=>{journey.businessNote=e.target.value;check();};
$('save').onclick=()=>{if(!lintExport(journey,renderJourneyMarkdown(journey)).ok)return;const url=URL.createObjectURL(new Blob([JSON.stringify(journey,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`${journey.id}.tiat.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('copy').onclick=async()=>{if(!lintExport(journey,renderJourneyMarkdown(journey)).ok)return;try{await navigator.clipboard.writeText(renderJourneyMarkdown(journey));status('Summary copied.');}catch{status('Could not copy the summary.');}};
$('discard').onclick=()=>{port.postMessage({type:'DISCARD'});journey=undefined;show('ready');};
port.onMessage.addListener(m=>{if(m.type==='STEP' && journey && !$('recording').hidden){journey.steps.push({...m.step,id:`s${Math.max(0,...journey.steps.map(s=>Number(s.id.slice(1))) )+1}`});draw();}else if(m.type==='META' && journey){if(m.build)journey.provenance.recordedBuildId=m.build;if(m.bridge)journey.provenance.bridge=m.bridge;if(m.framework && journey.steps.length){const step=journey.steps.at(-1), previous=step.framework || {}; step.framework={...previous,...m.framework}; for(const key of ['ops','states','signals']) if(m.framework[key]) step.framework[key]=[...(previous[key] || []),...m.framework[key]];}}else if(m.type==='ANCHOR'){anchor=m.anchor;$('anchor-status').textContent='Item selected.';}else if(m.type==='FRAME_ERROR'){status(m.message);}else if(m.type==='ANCHOR_CANCELLED'){$('anchor-status').textContent='Selection cancelled.';}else if(m.type==='ERROR'){status(m.message);if(journey){show('review');draw();}else show('ready');}});
