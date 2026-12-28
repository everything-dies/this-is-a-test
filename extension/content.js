(() => {
  if (window.__tiatCapture) return;
  const controller = new AbortController(), signal = controller.signal;
  window.__tiatCapture = true;
  let picking = false;
  const clearHighlight = () => CSS.highlights?.delete('tiat-pick');
  const send = message => { try { chrome.runtime.sendMessage(message).catch(() => {}); } catch {} };
  const detectPlacement = el => {
    const empty = el.closest('[data-tiat-empty]');
    if (empty) { const list = empty.getAttribute('data-tiat-empty'); return list ? {list, placement:'empty', count:0} : undefined; }
    const item = el.closest('[data-tiat-item]');
    if (!item) return;
    const list = item.getAttribute('data-tiat-item');
    if (!list) return;
    const positive = value => /^[1-9]\d*$/.test(value || '') && Number.isSafeInteger(Number(value)) ? Number(value) : 0;
    let pos = positive(item.getAttribute('aria-posinset')), count = positive(item.getAttribute('aria-setsize'));
    if (!pos || !count || pos > count) { pos = positive(item.getAttribute('aria-rowindex')); count = positive(item.closest('[aria-rowcount]')?.getAttribute('aria-rowcount')); }
    let index;
    if (pos && count && pos <= count) index = pos - 1;
    else { const siblings = [...(item.parentElement || item.ownerDocument).querySelectorAll(`[data-tiat-item="${CSS.escape(list)}"]`)]; index = siblings.indexOf(item); count = siblings.length; if (index < 0) return; }
    const role = item.getAttribute('role') || ({LI:'listitem',TR:'row',OPTION:'option'}[item.tagName]);
    const aria = ['listitem','row','option'].includes(role) ? {role, name:''} : undefined;
    return {list, ...(aria ? {aria} : {}), placement:count === 1 ? 'only' : index === 0 ? 'first' : index === count - 1 ? 'last' : 'middle', index, count};
  };
  const target = el => {
    if (!(el instanceof Element)) return {confidence:'fragile', needsReview:true};
    const within=detectPlacement(el);
    const flowId=el.getAttribute('data-flow-id'), testId=el.getAttribute('data-testid'), nameAttr=el.getAttribute('name');
    const inputRole = {search:'searchbox',checkbox:'checkbox',radio:'radio',submit:'button',button:'button',reset:'button'};
    const role=el.getAttribute('role') || (el.tagName === 'INPUT' ? inputRole[el.type] || 'textbox' : ({BUTTON:'button',A:el.hasAttribute('href') ? 'link' : undefined,SELECT:'combobox',TEXTAREA:'textbox'}[el.tagName]));
    const name=el.getAttribute('aria-label') || el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-labelledby')?.split(/\s+/).map(id => el.ownerDocument.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ') || el.getAttribute('placeholder') || (['BUTTON','A'].includes(el.tagName) && !el.hasAttribute('data-tiat-item') && !el.hasAttribute('data-tiat-empty') ? el.textContent?.trim() : '');
    const aria = name ? {name:name.slice(0,200), ...(role ? {role} : {})} : undefined;
    if (flowId) return {flowId, ...(within ? {within} : {}), ...(aria ? {aria} : {}), confidence:'semantic'};
    if (aria) return {aria, ...(within ? {within} : {}), confidence:'aria'};
    if (testId || nameAttr) return {...(testId ? {testId} : {nameAttr}), ...(within ? {within} : {}), confidence:'testid'};
    return {fallbackCss:el.tagName.toLowerCase(), ...(within ? {within} : {}), confidence:'fragile', needsReview:true};
  };
  let framePath=[]; try { let w=window; while(w !== w.top) { const parent=w.parent; const frames=[...parent.document.querySelectorAll('iframe')]; const index=frames.indexOf(w.frameElement); if(index < 0) throw new Error(); framePath.unshift(index); w=parent; } } catch { send({type:'FRAME_ERROR',message:'A frame could not be accessed; its actions may be missing.'}); return; }
  const emit = (op, el, extra={}) => send({type:'STEP', step:{op, target:target(el), ...(framePath.length ? {framePath} : {}), ...extra}});
  if (window === window.top) for (const frame of document.querySelectorAll('iframe')) { try { if (!frame.contentDocument) throw new Error(); } catch { send({type:'FRAME_ERROR',message:'A frame could not be accessed; its actions may be missing.'}); break; } }
  document.addEventListener('click', e => {
    const el = e.target instanceof Element ? e.target.closest('[data-flow-id], button, a[href], input, select, textarea, [role="button"], [role="link"], [role="combobox"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"], [role="searchbox"], [role="textbox"]') || e.target : e.target;
    if (picking) { e.preventDefault(); e.stopImmediatePropagation(); const t=target(el); send({type:'ANCHOR',anchor:{...(t.within ? {within:t.within} : {}), ...(t.flowId ? {flowId:t.flowId} : {}), ...(t.aria ? {aria:t.aria} : {}), ...(t.testId ? {testId:t.testId} : {}), ...(t.fallbackCss ? {selector:t.fallbackCss} : {})}}); picking=false; clearHighlight(); return; }
    emit('click',el);
  }, {capture:true,signal});
  document.addEventListener('change', e => { if (e.target.tagName === 'INPUT' && (e.target.type === 'checkbox' || e.target.type === 'radio')) return; emit(e.target.tagName === 'SELECT' ? 'select' : 'fill',e.target,{value:{mode:'redacted',kind:'text'}}); }, {capture:true,signal});
  document.addEventListener('submit', e => emit('press',e.target,{value:{mode:'literal',kind:'key',literal:'Enter'}}), {capture:true,signal});
  document.addEventListener('keydown', e => { if (picking && e.key === 'Escape') { picking=false; clearHighlight(); send({type:'ANCHOR_CANCELLED'}); } else if (!picking && ['Enter','Escape'].includes(e.key)) emit('press',e.target,{value:{mode:'literal',kind:'key',literal:e.key}}); }, {capture:true,signal});
  document.addEventListener('pointermove', e => { if (!picking || !(e.target instanceof Element) || !CSS.highlights) return; const range=document.createRange(); range.selectNode(e.target); CSS.highlights.set('tiat-pick',new Highlight(range)); }, {signal});
  const receive = message => { if (message.type === 'PICK') picking=true; };
  chrome.runtime.onMessage.addListener(receive);
  let route=location.pathname;
  const timer=setInterval(() => { if (route !== location.pathname) { route=location.pathname; send({type:'STEP',step:{op:'navigate',route,...(framePath.length ? {framePath} : {})}}); } }, 500);
  send({type:'META',build:document.querySelector('meta[name="recorder-build"]')?.content});
  if (window.top === window) send({type:'STEP',step:{op:'navigate',route}});
  window.addEventListener('message', e => {
    if (e.source !== window || e.data?.source !== 'tiat-bridge') return;
    const v=e.data, clean = {};
    for (const k of ['stepId','routePattern','controlId']) if (typeof v.meta?.[k] === 'string' && (k !== 'routePattern' || /^\/(?!\/)[^?#\\\s]*$/.test(v.meta[k]))) clean[k]=v.meta[k].slice(0,500);
    for (const [k, fields] of [['ops',['opId','method','status','aborted']],['states',['chartId','stateBefore','stateAfter','eventType']]]) if (Array.isArray(v.meta?.[k])) clean[k]=v.meta[k].slice(0,50).map(x => Object.fromEntries(fields.filter(f => typeof x?.[f] === (f === 'status' ? 'number' : f === 'aborted' ? 'boolean' : 'string')).map(f => [f,x[f]]))).filter(x => typeof x[k === 'ops' ? 'opId' : 'chartId'] === 'string');
    if (Array.isArray(v.meta?.signals)) clean.signals=v.meta.signals.filter(x => ['dead_click','rage_click','fault'].includes(x));
    send({type:'META',bridge:'dbatc@1',framework:clean});
  }, {signal});
  window.addEventListener('tiat-stop', () => { controller.abort(); clearInterval(timer); clearHighlight(); chrome.runtime.onMessage.removeListener(receive); delete window.__tiatCapture; }, {once:true});
})();
