chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
let tabId;
let panel;
let recordedTabId;
let pickingInReview = false;
const pickCss='::highlight(tiat-pick) { background: rgba(198,107,54,.4); } * { cursor: crosshair !important; }';
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'panel') return;
  panel = port;
  port.onDisconnect.addListener(() => { if (panel === port) { stop(); panel = undefined; } });
  port.onMessage.addListener(async message => {
    try {
      if (message.type === 'START_RECORDING') {
        const [tab] = await chrome.tabs.query({active:true, lastFocusedWindow:true});
        if (!tab?.id) throw new Error('No active tab is available.');
        tabId = recordedTabId = tab.id;
        await chrome.scripting.executeScript({target:{tabId, allFrames:true}, files:['content.js']});
        await chrome.scripting.executeScript({target:{tabId, allFrames:true}, world:'MAIN', files:['bridge.js']});
        port.postMessage({type:'STARTED'});
      } else if (message.type === 'STOP' || message.type === 'DISCARD') await stop();
      else if (message.type === 'PICK') { if (tabId === undefined) { if (recordedTabId === undefined) throw new Error('The recorded tab is unavailable.'); tabId=recordedTabId; pickingInReview=true; await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['content.js']}); } await chrome.scripting.insertCSS({target:{tabId,frameIds:[0]},css:pickCss}); await chrome.tabs.sendMessage(tabId, {type:'PICK'}, {frameId:0}); }
    } catch (error) { await stop(); port.postMessage({type:'ERROR', message:`Could not access this page or its frames: ${error.message}`}); }
  });
});
async function stop() {
  const id = tabId; tabId = undefined;
  if (id !== undefined) { try { await chrome.scripting.removeCSS({target:{tabId:id,frameIds:[0]},css:pickCss}); } catch {} try { await chrome.scripting.executeScript({target:{tabId:id, allFrames:true}, func:() => window.dispatchEvent(new Event('tiat-stop'))}); } catch {} }
}
chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.tab?.id !== tabId || !panel) return;
  if (['STEP','META','ANCHOR','ANCHOR_CANCELLED','FRAME_ERROR'].includes(message.type)) panel.postMessage(message);
  if (['ANCHOR','ANCHOR_CANCELLED'].includes(message.type)) chrome.scripting.removeCSS({target:{tabId,frameIds:[0]},css:pickCss}).catch(() => {});
  if (pickingInReview && ['ANCHOR','ANCHOR_CANCELLED'].includes(message.type)) { pickingInReview=false; stop(); }
});
chrome.tabs.onRemoved.addListener(id => { if (id === recordedTabId) { recordedTabId=undefined; tabId=undefined; panel?.postMessage({type:'ERROR',message:'The recorded tab was closed.'}); } });
