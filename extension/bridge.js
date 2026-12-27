(() => {
  const bridge=window.__framework?.tiat;
  if (!bridge || typeof bridge.subscribe !== 'function') return;
  const send = value => {
    const meta={};
    for (const key of ['stepId','routePattern','controlId']) if (typeof value?.[key] === 'string') meta[key]=value[key].slice(0,500);
    for (const [key, fields] of [['ops',['opId','method','status','aborted']],['states',['chartId','stateBefore','stateAfter','eventType']]]) if (Array.isArray(value?.[key])) meta[key]=value[key].slice(0,50).map(item=>Object.fromEntries(fields.filter(field => typeof item?.[field] === (field === 'status' ? 'number' : field === 'aborted' ? 'boolean' : 'string')).map(field=>[field,item[field]])));
    if (Array.isArray(value?.signals)) meta.signals=value.signals.filter(x=>['dead_click','rage_click','fault'].includes(x));
    window.postMessage({source:'tiat-bridge',meta}, '*');
  };
  send({});
  const unsubscribe=bridge.subscribe(send);
  window.addEventListener('tiat-stop', () => { if (typeof unsubscribe === 'function') unsubscribe(); }, {once:true});
})();
