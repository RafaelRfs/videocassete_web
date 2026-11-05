// Roda no "mundo" da página (world: MAIN), antes dos scripts dela, em todos os frames.
// Porte do hook.js do app Android (Stream Downloader Android): captura MSE (os bytes que o player entrega ao SourceBuffer),
// respostas VAST/VMAP, eventos dos <video> e interface de anúncio. Conversa com a extensão pelo
// bridge.js (mundo isolado) através de eventos no document com texto JSON.
(() => {
  if (window.__sdPageHook) return;
  window.__sdPageHook = true;

  const send = (type, data) => {
    try { document.dispatchEvent(new CustomEvent('sd:to-ext', { detail: JSON.stringify(Object.assign({ type }, data)) })); } catch (e) { /* noop */ }
  };
  function b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const sendBin = (header, u8) => send(header.type, Object.assign(header, { data: b64(u8) }));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const abs = u => { try { return new URL(String(u), location.href).href; } catch (e) { return String(u); } };

  // ---- comandos da extensão
  const handlers = {};
  document.addEventListener('sd:to-page', e => {
    let m;
    try { m = JSON.parse(e.detail); } catch (err) { return; }
    const h = handlers[m.cmd];
    if (h) Promise.resolve().then(() => h(m)).catch(err => send('cmd-error', { cmd: m.cmd, id: m.cap || '', error: String((err && err.message) || err) }));
  });

  // ---- VAST/VMAP: as URLs de mídia do anúncio
  const MEDIA_CT = /mpegurl|dash\+xml|^video\//i;
  const XMLISH = /xml|text\/plain/i;
  const VASTISH = /vast|vmap|adtag|\/ads?[\/?]|doubleclick|ad_?server|imasdk/i;
  function checkVast(url, text) {
    if (!text || (text.indexOf('<VAST') < 0 && text.indexOf('VMAP') < 0)) return;
    const urls = [];
    const grab = re => { let m; while ((m = re.exec(text))) urls.push(abs(m[1].trim())); };
    grab(/<MediaFile[^>]*>\s*(?:<!\[CDATA\[)?\s*([^\s<\]]+)/gi);
    grab(/<(?:VAST)?AdTagURI[^>]*>\s*(?:<!\[CDATA\[)?\s*([^\s<\]]+)/gi);
    if (urls.length) send('vast', { urls });
  }
  const ofetch = window.fetch;
  if (ofetch) {
    window.fetch = function (input) {
      const url = abs(input && input.url ? input.url : input);
      const p = ofetch.apply(this, arguments);
      p.then(r => {
        try {
          const ct = r.headers.get('content-type') || '';
          const len = Number(r.headers.get('content-length')) || 0;
          if ((XMLISH.test(ct) || VASTISH.test(url)) && !MEDIA_CT.test(ct) && (!len || len < 2e6)) {
            r.clone().text().then(t => checkVast(url, t)).catch(() => {});
          }
        } catch (e) { /* noop */ }
      }, () => {});
      return p;
    };
  }
  const XP = XMLHttpRequest.prototype;
  const xOpen = XP.open, xSend = XP.send;
  XP.open = function (m, u) { this.__sdUrl = abs(u); return xOpen.apply(this, arguments); };
  XP.send = function () {
    const x = this;
    x.addEventListener('load', () => {
      try {
        const ct = x.getResponseHeader('content-type') || '';
        const url = x.responseURL || x.__sdUrl;
        if (MEDIA_CT.test(ct) || !(XMLISH.test(ct) || VASTISH.test(url))) return;
        if (x.responseType === '' || x.responseType === 'text') checkVast(url, x.responseText);
        else if (x.responseType === 'document' && x.responseXML) checkVast(url, new XMLSerializer().serializeToString(x.responseXML));
      } catch (e) { /* noop */ }
    });
    return xSend.apply(this, arguments);
  };

  // ---- anúncio na interface do player (só o player deste vídeo, não a página toda)
  const AD_STATE = '.ad-showing, .ad-interrupting, .jw-flag-ads, .vjs-ad-playing, .vjs-ad-loading, .ima-ad-playing';
  const AD_UI = '.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .videoAdUi, .ima-ad-container video, [class*="ad-overlay"], [class*="AdOverlay"]';
  function adUi(v) {
    try {
      if (!v) return false;
      if (v.closest(AD_STATE)) return true;
      const p = v.closest('.html5-video-player, .jwplayer, .video-js, [class*="player"], [class*="Player"]');
      return !!(p && (p.matches(AD_STATE) || p.querySelector(AD_UI)));
    } catch (e) { return false; }
  }
  const SKIP_SEL = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .videoAdUiSkipButton, [class*="skip-ad"], [class*="skipAd"], [class*="SkipAd"]';
  function clickSkip() {
    try {
      let b = document.querySelector(SKIP_SEL);
      if (!b) b = [...document.querySelectorAll('button, [role="button"]')].find(x => /^(pular|skip|ignorar)( an[uú]ncio| ad| ads)?/i.test((x.innerText || '').trim()));
      if (b && b.offsetParent !== null) { b.click(); return true; }
    } catch (e) { /* noop */ }
    return false;
  }

  // ---- MSE
  const MS = window.MediaSource;
  const sessions = new Map();
  const blobToSess = new Map();
  let capture = null;
  const fid = Math.random().toString(36).slice(2, 10);

  // "Pedir só H.264/AAC": o bridge marca data-sd-h264 no <html>; lido a cada chamada, então a ordem entre os scripts não importa
  const forceH264 = () => document.documentElement && document.documentElement.getAttribute('data-sd-h264') === '1';
  if (MS) {
    const BAD = /vp0?9|vp8|av01|opus|vorbis|webm|ec-3|ac-3/i;
    const oIs = MS.isTypeSupported.bind(MS);
    MS.isTypeSupported = t => !(forceH264() && BAD.test(String(t))) && oIs(t);
    const oCan = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (t) { return forceH264() && BAD.test(String(t)) ? '' : oCan.call(this, t); };
    const mc = navigator.mediaCapabilities;
    if (mc && mc.decodingInfo) {
      const oDec = mc.decodingInfo.bind(mc);
      mc.decodingInfo = c => {
        const ct = ((c && c.video && c.video.contentType) || '') + ' ' + ((c && c.audio && c.audio.contentType) || '');
        return forceH264() && BAD.test(ct) ? Promise.resolve({ supported: false, smooth: false, powerEfficient: false }) : oDec(c);
      };
    }
  }

  function sessOf(ms) {
    if (!ms.__sd) {
      ms.__sd = { id: fid + '-' + Math.random().toString(36).slice(2, 7), ms, tracks: [], blob: '', armedCap: null };
      sessions.set(ms.__sd.id, ms.__sd);
      if (sessions.size > 12) sessions.delete(sessions.keys().next().value);
    }
    return ms.__sd;
  }
  const msDuration = s => { try { return isFinite(s.ms.duration) ? s.ms.duration : -1; } catch (e) { return -1; } };
  const videoOf = s => [...document.querySelectorAll('video, audio')].find(v => s.blob && (v.currentSrc === s.blob || v.src === s.blob)) || null;
  const announce = s => send('mse-session', { sess: s.id, tracks: s.tracks.map(t => t.mime), dur: msDuration(s) });
  const u8of = d => (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
  function isInit(u) {
    if (u.length < 8) return false;
    if (u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf && u[3] === 0xa3) return true;
    const box = String.fromCharCode(u[4], u[5], u[6], u[7]);
    return box === 'ftyp' || box === 'moov';
  }

  // Cópia do que o player já entregou antes do clique, com teto: "Capturar" pega desde o começo
  // sem mexer no buffer do player (Shorts e reels chegam inteiros antes do clique).
  const RETAIN_MAX = 96 * 1048576;
  const retained = [];
  let retainedBytes = 0;
  function retain(t, u, init) {
    const item = { t, u: u.slice(), init };
    t.chunks.push(item);
    retained.push(item);
    retainedBytes += u.byteLength;
    while (retainedBytes > RETAIN_MAX && retained.length) {
      const old = retained.shift();
      retainedBytes -= old.u.byteLength;
      const i = old.t.chunks.indexOf(old);
      if (i >= 0) old.t.chunks.splice(i, 1);
      if (!old.init) old.t.lostStart = true;
    }
  }
  function onAppend(t, data) {
    const u = u8of(data);
    const init = isInit(u);
    if (init) t.init = u.slice();
    if (t.armed) sendBin({ type: 'mse-chunk', cap: t.cap, kind: t.kind, init }, u);
    else retain(t, u, init);
  }

  if (MS) {
    const oURL = URL.createObjectURL;
    URL.createObjectURL = function (obj) {
      const u = oURL.apply(this, arguments);
      try { if (obj instanceof MS) { const s = sessOf(obj); s.blob = u; blobToSess.set(u, s); announce(s); } } catch (e) { /* noop */ }
      return u;
    };
    const oAdd = MS.prototype.addSourceBuffer;
    MS.prototype.addSourceBuffer = function (mime) {
      const sb = oAdd.apply(this, arguments);
      try {
        const s = sessOf(this);
        const t = { kind: /^audio/i.test(mime) ? 'audio' : 'video', mime: String(mime), init: null, sb, armed: false, cap: null, chunks: [], lostStart: false };
        sb.__sd = t;
        s.tracks.push(t);
        if (s.armedCap) { t.armed = true; t.cap = s.armedCap; }
        announce(s);
      } catch (e) { /* noop */ }
      return sb;
    };
    const SBP = window.SourceBuffer && window.SourceBuffer.prototype;
    if (SBP) {
      const oApp = SBP.appendBuffer;
      SBP.appendBuffer = function (data) {
        try { if (this.__sd) onAppend(this.__sd, data); } catch (e) { /* noop */ }
        return oApp.apply(this, arguments);
      };
      const oAbort = SBP.abort;
      SBP.abort = function () {
        try { const t = this.__sd; if (t && t.armed) send('mse-abort', { cap: t.cap, kind: t.kind }); } catch (e) { /* noop */ }
        return oAbort.apply(this, arguments);
      };
    }
  }

  function armSession(s, cap) {
    s.armedCap = cap;
    let lost = false;
    for (const t of s.tracks) {
      t.armed = true;
      t.cap = cap;
      const first = t.chunks[0];
      if (t.init && !(first && first.init)) sendBin({ type: 'mse-chunk', cap, kind: t.kind, init: true }, t.init);
      for (const c of t.chunks) sendBin({ type: 'mse-chunk', cap, kind: t.kind, init: c.init }, c.u);
      for (const c of t.chunks) { const i = retained.indexOf(c); if (i >= 0) { retained.splice(i, 1); retainedBytes -= c.u.byteLength; } }
      t.chunks = [];
      if (t.lostStart) lost = true;
    }
    return lost;
  }
  function playingSession() {
    const vids = [...document.querySelectorAll('video')].filter(v => !v.paused && blobToSess.get(v.currentSrc || v.src || ''));
    vids.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return rb.width * rb.height - ra.width * ra.height; });
    return vids.length ? blobToSess.get(vids[0].currentSrc || vids[0].src) : null;
  }
  const waitIdle = sb => new Promise(r => { if (!sb.updating) r(); else sb.addEventListener('updateend', () => r(), { once: true }); });
  async function clearBuffer(s) {
    if (s.ms.readyState !== 'open') return;
    for (const t of s.tracks) {
      try {
        await waitIdle(t.sb);
        if (t.sb.buffered.length) { t.sb.remove(0, Infinity); await waitIdle(t.sb); }
      } catch (e) { /* o player pode ter trocado o buffer */ }
    }
  }
  function seek(v, to) {
    return new Promise(r => {
      const done = () => r();
      v.addEventListener('seeked', done, { once: true });
      try { v.currentTime = to; } catch (e) { r(); }
      setTimeout(done, 8000);
    });
  }

  handlers['mse-arm'] = async m => {
    let s = sessions.get(m.sess);
    let v = s && videoOf(s);
    if (!s || !v) {
      const p = playingSession();
      if (p) { s = p; v = videoOf(p); send('mse-note', { cap: m.cap, note: 'capSwitched' }); }
    }
    if (!s) throw new Error('capNoPlayer');
    if (capture) handlers['mse-stop']({ cap: capture.cap });
    capture = {
      cap: m.cap, sess: s.id, dur: v && isFinite(v.duration) ? v.duration : msDuration(s),
      speed: Number(m.speed) || 1, video: v, autoSkip: !!m.autoSkip, lastT: 0, peak: 0,
      prevRate: v ? v.playbackRate : 1, prevMuted: v ? v.muted : false, prevLoop: v ? v.loop : false, timer: null,
    };
    const lostStart = armSession(s, m.cap);
    if (v) {
      v.loop = false;   // Shorts/reels repetem sem parar: sem isso o fim nunca chega
      if (m.fromStart && v.currentTime > 1) {
        if (lostStart) await clearBuffer(s);   // o começo se perdeu: força o player a baixar de novo
        await seek(v, 0);
      }
      v.muted = true;
      try { v.playbackRate = capture.speed; } catch (e) { /* noop */ }
      try { await v.play(); } catch (e) { /* noop */ }
    }
    capture.timer = setInterval(tick, 500);
    send('mse-armed', { cap: m.cap, dur: capture.dur });
  };

  function tick() {
    const c = capture;
    if (!c) return;
    const v = c.video || (sessions.get(c.sess) && videoOf(sessions.get(c.sess)));
    if (!v) return;
    c.video = v;
    const ad = adUi(v);
    if (ad && c.autoSkip) clickSkip();
    if (!ad && v.playbackRate !== c.speed) { try { v.playbackRate = c.speed; } catch (e) { /* noop */ } }
    if (v.paused && !v.ended) v.play().catch(() => {});
    const playing = blobToSess.get(v.currentSrc || v.src || '');
    const own = !!(playing && playing.armedCap === c.cap);   // quem toca é a fonte capturada, não um anúncio em outra fonte
    const dur = own && isFinite(v.duration) ? v.duration : c.dur;
    const t = v.currentTime;
    let ended = own && v.ended;
    if (own) {
      if (dur > 0 && c.peak > dur * 0.8 && t + 1 < c.lastT) ended = true;   // o player repetiu o vídeo
      c.peak = Math.max(c.peak, t);
      c.lastT = t;
    }
    send('mse-progress', { cap: c.cap, t, dur, ad, own, ended });
  }

  function follow(v, s) {
    const c = capture;
    if (!c || s.armedCap || v !== c.video) return;
    const d = msDuration(s) > 0 ? msDuration(s) : (isFinite(v.duration) ? v.duration : -1);
    if (d > 0 && c.dur > 0 && Math.abs(d - c.dur) < 3) {
      armSession(s, c.cap);
      c.sess = s.id;
      send('mse-note', { cap: c.cap, note: 'capFollowed' });
    }
  }

  handlers['mse-stop'] = m => {
    for (const s of sessions.values()) {
      if (s.armedCap === m.cap) { s.armedCap = null; for (const t of s.tracks) { t.armed = false; t.cap = null; } }
    }
    const c = capture;
    if (c && c.cap === m.cap) {
      clearInterval(c.timer);
      const v = c.video;
      if (v) { try { v.playbackRate = c.prevRate; v.muted = c.prevMuted; v.loop = c.prevLoop; } catch (e) { /* noop */ } }
      capture = null;
    }
  };

  // ---- <video>: qual fonte está tocando, duração e anúncio
  ['play', 'playing', 'pause', 'loadedmetadata', 'durationchange', 'encrypted', 'ended', 'emptied'].forEach(ev => {
    document.addEventListener(ev, e => {
      const v = e.target;
      if (!(v instanceof HTMLMediaElement)) return;
      const now = Date.now();
      if (ev === 'durationchange' && v.__sdLast && now - v.__sdLast < 1000) return;
      v.__sdLast = now;
      const src = v.currentSrc || v.src || '';
      const s = blobToSess.get(src);
      if (s && (ev === 'loadedmetadata' || ev === 'durationchange' || ev === 'playing')) follow(v, s);
      if (!s) return;
      send('video', {
        ev, sess: s.id, dur: isFinite(v.duration) ? v.duration : -1, h: v.videoHeight || 0,
        ad: adUi(v), drm: ev === 'encrypted' || !!v.mediaKeys,
      });
      if (ev === 'ended' && capture && capture.video === v && s.armedCap === capture.cap) {
        send('mse-progress', { cap: capture.cap, t: v.currentTime, dur: v.duration, ad: false, own: true, ended: true });
      }
    }, true);
  });
})();
