// Mundo isolado, em todos os frames, antes da página: liga o page_hook.js (mundo da página, sem
// acesso a chrome.runtime) ao background da extensão.
(() => {
  if (window.__sdBridge) return;
  window.__sdBridge = true;

  // padrão ligado; a preferência salva chega logo depois (o page_hook lê a marca a cada chamada)
  const mark = on => { if (document.documentElement) document.documentElement.setAttribute('data-sd-h264', on ? '1' : '0'); };
  mark(true);
  try { chrome.storage.local.get('forceH264').then(r => mark(r.forceH264 !== false)).catch(() => {}); } catch (e) { /* noop */ }

  document.addEventListener('sd:to-ext', e => {
    let m;
    try { m = JSON.parse(e.detail); } catch (err) { return; }
    try { chrome.runtime.sendMessage({ type: 'page-event', event: m }).catch(() => {}); } catch (err) { /* extensão recarregada */ }
  });

  chrome.runtime.onMessage.addListener(msg => {
    if (msg && msg.type === 'page-cmd') {
      document.dispatchEvent(new CustomEvent('sd:to-page', { detail: JSON.stringify(msg.cmd) }));
    }
  });
})();
