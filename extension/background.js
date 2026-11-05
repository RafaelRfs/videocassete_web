// Observa as requisições de cada aba e guarda os manifestos de streaming (HLS .m3u8, DASH .mpd)
// e vídeos progressivos, junto com os cabeçalhos da sessão (cookie, referer, origin, authorization).
// O popup lê essa lista de chrome.storage.session.

const KEEP_HEADER = /^(cookie|referer|origin|user-agent|authorization|x-[\w-]+)$/i;
const SEGMENT_PATH = /\.(ts|m4s|m4a|m4v|aac|vtt|webvtt|key)$/i;
const SKIP_URL = /googlevideo\.com|\/videoplayback[?/]/i; // YouTube: endereços assinados, não reaproveitáveis
const RANGE_PIECE = /[?&](bytestart|byteend|range)=/i;      // Instagram/Facebook: pedaço de uma faixa (só vídeo ou só áudio)
const MAX_PER_TAB = 40;

const HOST = 'videocassete_web';   // nome do processo local registrado pelo instalador
const t = (key, ...subs) => (chrome.i18n.getMessage(key) || key)
  .replace(/\{(\d)\}/g, (m, i) => (subs[i] != null ? String(subs[i]) : m));
const LANG = chrome.i18n.getUILanguage();

// Chrome precisa de 'extraHeaders' para ver Cookie/Referer; o Firefox mostra tudo e recusa essa opção.
const EXTRA = chrome.webRequest.OnBeforeSendHeadersOptions && chrome.webRequest.OnBeforeSendHeadersOptions.EXTRA_HEADERS
  ? ['extraHeaders'] : [];

const pendingHeaders = new Map(); // requestId -> cabeçalhos da requisição
let queue = Promise.resolve();     // serializa as escritas no storage

function keepHeaders(list) {
  const out = {};
  for (const h of list || []) if (KEEP_HEADER.test(h.name)) out[h.name] = h.value;
  return out;
}

function header(list, name) {
  const h = (list || []).find(x => x.name.toLowerCase() === name);
  return h ? h.value : '';
}

function classify(details) {
  const url = details.url;
  if (SKIP_URL.test(url) || RANGE_PIECE.test(url) || url.startsWith('blob:') || url.startsWith('data:')) return null;
  const path = url.split(/[?#]/)[0].toLowerCase();
  const type = header(details.responseHeaders, 'content-type').toLowerCase();
  if (/mpegurl/.test(type) || path.endsWith('.m3u8')) return 'hls';
  if (/dash\+xml/.test(type) || path.endsWith('.mpd')) return 'dash';
  if (details.type === 'media' && /^video\/(mp4|webm|quicktime|x-matroska|x-flv)/.test(type) && !SEGMENT_PATH.test(path)) {
    const range = header(details.responseHeaders, 'content-range');
    const size = range.includes('/') ? Number(range.split('/')[1]) : Number(header(details.responseHeaders, 'content-length'));
    if (size > 2e6) return 'file';
  }
  return null;
}

function addStream(tabId, item) {
  queue = queue.then(async () => {
    const key = 'tab_' + tabId;
    const list = (await chrome.storage.session.get(key))[key] || [];
    const existing = list.find(s => s.url === item.url);
    if (existing) {
      existing.headers = item.headers; // cookies mais recentes
    } else {
      list.push(item);
      if (list.length > MAX_PER_TAB) list.shift();
    }
    await chrome.storage.session.set({ [key]: list });
    const count = new Set(list.map(s => s.url)).size;
    chrome.action.setBadgeText({ tabId, text: String(count) }).catch(() => {});
  }).catch(err => console.warn('addStream', err));
}

chrome.action.setBadgeBackgroundColor({ color: '#2f6fde' });

// Cabeçalhos que o player manda para cada servidor (ex.: token de autorização nos segmentos do
// SharePoint, diferente do que vai no manifesto). O worker repete os mesmos por servidor.
const hostHeaders = new Map();   // tabId -> { host: { headers, time } }
const hostHeadersSaved = new Map();
const AUTH_HEADER = /^(authorization|x-[\w-]+)$/i;

function rememberHostHeaders(tabId, url, headers) {
  if (!Object.keys(headers).some(k => AUTH_HEADER.test(k))) return;   // só interessa quem leva autenticação
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch (e) { return; }
  const perTab = hostHeaders.get(tabId) || {};
  perTab[host] = { headers, time: Date.now() };
  hostHeaders.set(tabId, perTab);
  const last = hostHeadersSaved.get(tabId) || 0;
  if (Date.now() - last > 5000) {   // persiste no máximo a cada 5 s (o service worker pode reiniciar)
    hostHeadersSaved.set(tabId, Date.now());
    chrome.storage.session.set({ ['hh_' + tabId]: perTab }).catch(() => {});
  }
}

chrome.webRequest.onBeforeSendHeaders.addListener(
  details => {
    if (details.tabId < 0) return;
    const headers = keepHeaders(details.requestHeaders);
    pendingHeaders.set(details.requestId, headers);
    setTimeout(() => pendingHeaders.delete(details.requestId), 60000);
    rememberHostHeaders(details.tabId, details.url, headers);
  },
  { urls: ['<all_urls>'], types: ['xmlhttprequest', 'media', 'other'] },
  ['requestHeaders', ...EXTRA]
);

chrome.webRequest.onHeadersReceived.addListener(
  details => {
    if (details.tabId < 0 || details.statusCode >= 400) return;
    const kind = classify(details);
    if (!kind) return;
    const headers = pendingHeaders.get(details.requestId) || {};
    const initiator = details.initiator || originOf(details.originUrl);   // Chrome: initiator; Firefox: originUrl
    if (!headers.Referer && !headers.referer && initiator) headers.Referer = initiator + '/';
    addStream(details.tabId, { url: details.url, kind, headers, time: Date.now() });
  },
  { urls: ['<all_urls>'], types: ['xmlhttprequest', 'media', 'other'] },
  ['responseHeaders', ...EXTRA]
);

function originOf(url) {
  try { return url ? new URL(url).origin : ''; } catch (e) { return ''; }
}

// Endereço novo na aba, inclusive sem recarregar (YouTube, Instagram): o que foi detectado antes não vale mais.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (!info.url) return;
  queue = queue.then(() => chrome.storage.session.remove(['tab_' + tabId, 'vast_' + tabId])).catch(() => {});
  chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
  // do player ficam só a fonte tocando e as pré-carregadas que nunca tocaram (o feed já criou a do próximo vídeo)
  const list = mseByTab.get(tabId);
  if (list) mseByTab.set(tabId, info.status === 'loading' && !list.some(p => p.playing) ? [] : list.filter(p => p.playing || !p.lastPlay));
});

chrome.tabs.onRemoved.addListener(tabId => {
  mseByTab.delete(tabId);
  queue = queue.then(() => chrome.storage.session.remove(['tab_' + tabId, 'hh_' + tabId, 'vast_' + tabId])).catch(() => {});
  hostHeaders.delete(tabId);
  hostHeadersSaved.delete(tabId);
});

// ---------------------------------------------------------------- gravação pela página
// popup -> record-start -> recorder.js na aba -> pedaços por runtime.connect -> host (connectNative) -> disco.
// O port nativo aberto mantém este service worker vivo enquanto houver gravação.

const sessions = new Map(); // jobId -> { tabId, frameId, contentPort, done, discard }
const pending = new Map();  // reqId -> resolve
let nativePortRef = null;
let reqSeq = 0;

function nativePort() {
  if (nativePortRef) return nativePortRef;
  nativePortRef = chrome.runtime.connectNative(HOST);
  nativePortRef.onMessage.addListener(msg => {
    const resolve = pending.get(msg.reqId);
    if (resolve) { pending.delete(msg.reqId); resolve(msg); }
  });
  nativePortRef.onDisconnect.addListener(() => {
    const err = chrome.runtime.lastError;
    nativePortRef = null;
    for (const resolve of pending.values()) resolve({ ok: false, error: (err && err.message) || t('hostClosed') });
    pending.clear();
    for (const s of sessions.values()) {
      try { s.contentPort && s.contentPort.postMessage({ type: 'stop', reason: t('hostClosed') }); } catch (e) { /* noop */ }
    }
    sessions.clear();
    for (const [cap, c] of captures) pageCmd(c.tabId, c.frameId, { cmd: 'mse-stop', cap });
    captures.clear();
  });
  return nativePortRef;
}

function nativeRequest(msg) {
  return new Promise(resolve => {
    const reqId = ++reqSeq;
    pending.set(reqId, resolve);
    try { nativePort().postMessage({ ...msg, reqId, lang: LANG }); } catch (e) { pending.delete(reqId); resolve({ ok: false, error: e.message }); }
  });
}

function nativeSend(msg) {
  try { nativePort().postMessage(msg); } catch (e) { /* o onDisconnect cuida */ }
}

function releaseNative() {
  if (nativePortRef && sessions.size === 0 && captures.size === 0) {
    nativePortRef.disconnect();
    nativePortRef = null;
  }
}

async function startRecording({ tabId, title, pageUrl, options }) {
  if ([...sessions.values()].some(s => s.tabId === tabId)) return { ok: false, error: t('recAlready') };
  // options.target = { frameId, index }: vídeo escolhido na lista "Vídeos na página"
  const target = options.target;
  const where = target ? { tabId, frameIds: [target.frameId] } : { tabId, allFrames: true };
  await chrome.scripting.executeScript({ target: where, files: ['recorder.js'] });
  const results = await chrome.scripting.executeScript({
    target: where,
    func: index => (window.__sdRecorder ? window.__sdRecorder.survey(index) : null),
    args: [target ? target.index : null],
  });
  const best = results.filter(r => r.result).sort((a, b) => b.result.area - a.result.area)[0];
  if (!best) return { ok: false, error: t('recNoVideo') };
  if (!best.result.mime) return { ok: false, error: t('recNoRecorder') };

  const resp = await nativeRequest({
    cmd: 'rec_start', title, url: pageUrl, ext: best.result.mime.startsWith('video/mp4') ? 'mp4' : 'webm',
    rate: Number(options.playbackRate) || 1, out_dir: options.outDir || '', duration: best.result.duration,
    post_short: options.postShort || 0, post_hevc: !!options.postHevc,
  });
  if (!resp.ok) { releaseNative(); return resp; }
  sessions.set(resp.id, { tabId, frameId: best.frameId, contentPort: null, done: false, discard: false, cancelled: false });
  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [best.frameId] },
    func: opts => { window.__sdRecorder.start(opts); return true; },
    args: [{ ...options, session: resp.id, videoIndex: target ? target.index : undefined }],
  });
  return { ok: true, id: resp.id, drmSuspect: best.result.mediaKeys };
}

async function finishRecording(jobId, discard, reason) {
  const s = sessions.get(jobId);
  if (!s || s.done) return;
  s.done = true;
  await nativeRequest({ cmd: 'rec_stop', id: jobId, discard: !!discard, cancelled: !!(discard && s.cancelled), reason: reason || '' });
  sessions.delete(jobId);
  releaseNative();
}

async function stopRecording(jobId, discard) {
  const s = sessions.get(jobId);
  if (!s) return { ok: false, error: t('recNotActive') };
  s.discard = !!discard;
  s.cancelled = !!discard;
  if (s.contentPort) s.contentPort.postMessage({ type: 'stop', reason: discard ? t('reasonCancelled') : t('reasonUserStop') });
  else await finishRecording(jobId, discard, t('reasonUserStop'));
  return { ok: true };
}

chrome.runtime.onConnect.addListener(port => {
  if (!port.name.startsWith('rec:')) return;
  const jobId = port.name.slice(4);
  const s = sessions.get(jobId);
  if (!s) { port.disconnect(); return; }
  s.contentPort = port;
  port.onMessage.addListener(msg => {
    if (msg.type === 'chunk') nativeSend({ cmd: 'rec_chunk', id: jobId, data: msg.data, pos: msg.pos, dur: msg.dur });
    else if (msg.type === 'status' || msg.type === 'started') nativeSend({ cmd: 'rec_status', id: jobId, note: msg.note || '', pos: msg.pos, dur: msg.dur || msg.duration });
    else if (msg.type === 'end') finishRecording(jobId, s.discard, msg.reason);
    else if (msg.type === 'error') finishRecording(jobId, true, msg.reason);
  });
  port.onDisconnect.addListener(() => finishRecording(jobId, s.discard, t('reasonTabClosed')));
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'record-start') {
    startRecording(msg).then(sendResponse, e => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (msg.type === 'record-stop') {
    stopRecording(msg.jobId, msg.discard).then(sendResponse, e => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (msg.type === 'record-active') {
    sendResponse([...sessions.keys()]);
  }
  if (msg.type === 'page-event' && sender && sender.tab) {
    onPageEvent(sender.tab.id, sender.frameId || 0, msg.event);
    return false;
  }
  if (msg.type === 'mse-list') {
    sendResponse(mseByTab.get(msg.tabId) || []);
    return false;
  }
  if (msg.type === 'vast-list') {
    chrome.storage.session.get('vast_' + msg.tabId).then(r => sendResponse(r['vast_' + msg.tabId] || []));
    return true;
  }
  if (msg.type === 'capture-start') {
    startCapture(msg).then(sendResponse, e => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (msg.type === 'capture-stop') {
    if (!captures.has(msg.jobId)) { sendResponse({ ok: false, error: t('capNotActive') }); return false; }
    finishCapture(msg.jobId, !!msg.discard, msg.discard ? t('reasonCancelled') : t('reasonUserStop')).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'capture-active') {
    sendResponse([...captures.keys()]);
    return false;
  }
  if (msg.type === 'adblock-set') {
    setAdblock(msg.site, msg.on).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'host-headers') {
    const mem = hostHeaders.get(msg.tabId);
    if (mem) sendResponse(mem);
    else chrome.storage.session.get('hh_' + msg.tabId).then(r => sendResponse(r['hh_' + msg.tabId] || {}));
    return true;
  }
  return false;
});

// ---------------------------------------------------------------- captura pelo player (MSE)
// page_hook.js (mundo da página) -> bridge.js -> aqui -> processo local (mse_*) -> disco.

const mseByTab = new Map();   // tabId -> [{ sess, frameId, tracks, dur, h, playing, lastPlay, adUi, drm, replaced, order }]
const captures = new Map();   // jobId -> { tabId, frameId, done }
const lastPlayingByTab = new Map();
let mseSeq = 0;

function pageCmd(tabId, frameId, cmd) {
  return Promise.resolve(chrome.tabs.sendMessage(tabId, { type: 'page-cmd', cmd }, { frameId })).catch(() => {});
}

function updateMse(tabId, frameId, sess, f) {
  const list = mseByTab.get(tabId) || [];
  let p = list.find(x => x.sess === sess);
  if (!p) {
    p = { sess, frameId, tracks: [], dur: -1, h: 0, playing: false, lastPlay: 0, adUi: false, drm: false, replaced: false, order: ++mseSeq };
    list.push(p);
  }
  f(p);
  mseByTab.set(tabId, list.slice(-12));
}

function onPageEvent(tabId, frameId, e) {
  switch (e.type) {
    case 'mse-session':
      updateMse(tabId, frameId, e.sess, p => { if (e.tracks && e.tracks.length) p.tracks = e.tracks; if (e.dur > 0) p.dur = e.dur; });
      break;
    case 'video': {
      const playing = e.ev === 'play' || e.ev === 'playing' ? true : (e.ev === 'pause' || e.ev === 'ended' || e.ev === 'emptied') ? false : null;
      if (playing) {
        const list = mseByTab.get(tabId) || [];
        for (const p of list) if (p.frameId === frameId && p.sess !== e.sess) p.playing = false;
        const prev = lastPlayingByTab.get(tabId);
        if (e.ev === 'playing' && prev && prev !== e.sess) {   // tocou primeiro e foi trocado: provável anúncio
          const old = list.find(p => p.sess === prev);
          if (old && old.dur > 0 && old.dur <= 120) old.replaced = true;
        }
        if (e.ev === 'playing') lastPlayingByTab.set(tabId, e.sess);
      }
      updateMse(tabId, frameId, e.sess, p => {
        if (e.dur > 0) p.dur = e.dur;
        if (e.h) p.h = e.h;
        if (e.ad && e.ev === 'playing') p.adUi = true;
        if (e.drm) p.drm = true;
        if (playing !== null) p.playing = playing;
        if (playing) p.lastPlay = Date.now();
      });
      break;
    }
    case 'vast':
      queue = queue.then(async () => {
        const key = 'vast_' + tabId;
        const old = (await chrome.storage.session.get(key))[key] || [];
        await chrome.storage.session.set({ [key]: [...new Set([...old, ...e.urls.map(u => u.split(/[?#]/)[0])])].slice(-200) });
      }).catch(() => {});
      break;
    case 'mse-chunk':
      if (captures.has(e.cap)) nativeSend({ cmd: 'mse_chunk', id: e.cap, kind: e.kind, init: !!e.init, data: e.data });
      break;
    case 'mse-abort':
      if (captures.has(e.cap)) nativeSend({ cmd: 'mse_abort', id: e.cap, kind: e.kind });
      break;
    case 'mse-armed':
    case 'mse-note':
      if (captures.has(e.cap)) nativeSend({ cmd: 'mse_status', id: e.cap, dur: e.dur || 0, note: e.note ? t(e.note) : '', lang: LANG });
      break;
    case 'mse-progress':
      if (!captures.has(e.cap)) break;
      nativeSend({ cmd: 'mse_progress', id: e.cap, t: e.t, dur: e.dur, ad: !!e.ad, own: e.own !== false, lang: LANG });
      if (e.ended || (e.own !== false && e.dur > 0 && e.t >= e.dur - 0.3)) finishCapture(e.cap, false, t('reasonVideoEnd'));
      break;
    case 'cmd-error':
      if (captures.has(e.id)) finishCapture(e.id, true, t(e.error));
      break;
  }
}

async function startCapture({ tabId, frameId, sess, title, pageUrl, options }) {
  const resp = await nativeRequest({
    cmd: 'mse_start', title, url: pageUrl, out_dir: options.outDir || '',
    post_short: options.postShort || 0, post_hevc: !!options.postHevc,
  });
  if (!resp.ok) { releaseNative(); return resp; }
  captures.set(resp.id, { tabId, frameId, done: false });
  await pageCmd(tabId, frameId, {
    cmd: 'mse-arm', cap: resp.id, sess, speed: Number(options.speed) || 2, fromStart: options.fromStart !== false, autoSkip: options.autoSkip !== false,
  });
  return { ok: true, id: resp.id };
}

async function finishCapture(jobId, discard, reason) {
  const c = captures.get(jobId);
  if (!c || c.done) return;
  c.done = true;
  pageCmd(c.tabId, c.frameId, { cmd: 'mse-stop', cap: jobId });
  await nativeRequest({ cmd: 'mse_stop', id: jobId, discard: !!discard, cancelled: reason === t('reasonCancelled'), reason: reason || '' });
  captures.delete(jobId);
  releaseNative();
}

// ---------------------------------------------------------------- bloqueio de anúncio (declarativeNetRequest)
// Uma regra dinâmica bloqueia os servidores de anúncio em todos os sites, menos nos que o usuário desligou.

const AD_HOSTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'imasdk.googleapis.com', 'googletagservices.com',
  'adservice.google.com', 'adservice.google.com.br', 'amazon-adsystem.com', 'adnxs.com', 'spotxchange.com', 'spotx.tv',
  'springserve.com', 'teads.tv', 'vidoomy.com', 'adsrvr.org', 'rubiconproject.com', 'pubmatic.com', 'openx.net',
  'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'smartadserver.com', 'advertising.com', 'adform.net',
  'yieldmo.com', '3lift.com', 'casalemedia.com', 'moatads.com', 'serving-sys.com', 'innovid.com', 'flashtalking.com',
  'aniview.com', 'vidazoo.com', 'primis.tech', 'connatix.com', 'sharethrough.com', 'adcolony.com', 'applovin.com',
  'adsafeprotected.com', 'doubleverify.com', 'imrworldwide.com', 'scorecardresearch.com', '2mdn.net', 'vdo.ai',
  'seedtag.com', 'richaudience.com',
];
const AD_RULE_ID = 1;

async function applyAdblockRule() {
  if (!chrome.declarativeNetRequest) return;   // navegador sem a API: segue sem bloqueio
  const { adblockOff = [] } = await chrome.storage.local.get('adblockOff');
  const rule = {
    id: AD_RULE_ID, priority: 1, action: { type: 'block' },
    condition: {
      requestDomains: AD_HOSTS,
      resourceTypes: ['sub_frame', 'script', 'xmlhttprequest', 'media', 'image', 'other', 'ping'],
      ...(adblockOff.length ? { excludedInitiatorDomains: adblockOff } : {}),
    },
  };
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [AD_RULE_ID], addRules: [rule] });
}

async function setAdblock(site, on) {
  const { adblockOff = [] } = await chrome.storage.local.get('adblockOff');
  const next = new Set(adblockOff);
  if (on) next.delete(site); else next.add(site);
  await chrome.storage.local.set({ adblockOff: [...next] });
  await applyAdblockRule();
}

for (const ev of [chrome.runtime.onInstalled, chrome.runtime.onStartup]) {
  if (ev) ev.addListener(() => { applyAdblockRule().catch(e => console.warn('adblock', e)); });
}
