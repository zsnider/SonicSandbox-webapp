/* custom-tracks.js — shared "Upload Folder" playback for SonicSandbox games.
 *
 * Streams the user's own files from disk through one <audio> element instead of
 * decoding every file into memory up front. That keeps memory flat for big folders
 * of full-length songs, starts instantly, and makes seek/skip cheap.
 *
 *  - Files the browser can't play (e.g. AIFF in Chrome) are dropped at load time,
 *    so no round lands on a silent track.
 *  - The song keeps its position when a round stops and starts again; it only
 *    changes on Skip, or when it ends (then it moves to the next track).
 *
 * API (all games use the same calls):
 *   CustomTracks.load(fileList, onProgress) -> Promise<{ count, skipped: [names] }>
 *   CustomTracks.count / .index / .name
 *   CustomTracks.play(audioCtx, destNode)   connect + play from the current position
 *   CustomTracks.stop()                     pause + disconnect, keep position
 *   CustomTracks.pause() / .resume()        for the games' Pause button
 *   CustomTracks.seek(seconds)              relative seek
 *   CustomTracks.skip(delta)                previous / next track (from 0:00)
 *   CustomTracks.restart()                  back to 0:00 of the current track
 */
(() => {
  if (window.CustomTracks) return;
  const AUDIO_EXT = /\.(mp3|wav|ogg|oga|opus|aac|m4a|mp4|flac|webm|aif|aiff|caf)$/i;
  let tracks = [];          // [{ name, url }]
  let idx = 0;
  let el = null, node = null, nodeCtx = null, dest = null;
  let playing = false;
  let current = null;         // the live stand-in source node
  const hooked = new WeakSet();
  // Games pause by suspending the AudioContext; mirror that on the <audio> element so the song doesn't run on silently.
  function hook(ctx) {
    if (hooked.has(ctx)) return; hooked.add(ctx);
    ctx.addEventListener('statechange', () => {
      if (!el) return;
      if (ctx.state !== 'running') el.pause();
      else if (playing) el.play().catch(() => {});
    });
  }

  function ensureEl() {
    if (el) return el;
    el = new Audio();
    el.preload = 'auto';
    el.addEventListener('ended', () => { if (tracks.length) { setTrack((idx + 1) % tracks.length); if (playing) el.play().catch(() => {}); } });
    return el;
  }
  function setTrack(i) {
    idx = i;
    const t = tracks[idx]; if (!t) return;
    ensureEl();
    if (el._url !== t.url) { el.src = t.url; el._url = t.url; }
    el.currentTime = 0;
  }
  // Can this browser actually play the file? canPlayType first, then a real metadata load.
  function probe(file) {
    return new Promise(res => {
      const a = new Audio();
      const url = URL.createObjectURL(file);
      let done = false;
      const finish = ok => { if (done) return; done = true; a.removeAttribute('src'); try { a.load(); } catch (e) {} if (!ok) URL.revokeObjectURL(url); res(ok ? url : null); };
      a.preload = 'metadata';
      a.onloadedmetadata = () => finish(isFinite(a.duration) ? a.duration > 0.5 : true);
      a.onerror = () => finish(false);
      setTimeout(() => finish(false), 8000);
      a.src = url;
    });
  }

  const CT = {
    get count() { return tracks.length; },
    get index() { return idx; },
    get name() { return tracks[idx] ? tracks[idx].name : ''; },
    get element() { return ensureEl(); },

    async load(fileList, onProgress) {
      const files = Array.from(fileList || [])
        .filter(f => (f.type && f.type.startsWith('audio/')) || AUDIO_EXT.test(f.name))
        .sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, undefined, { numeric: true }));
      const ok = [], skipped = [];
      let n = 0;
      for (let i = 0; i < files.length; i += 4) {          // probe a few at a time
        const batch = files.slice(i, i + 4);
        const urls = await Promise.all(batch.map(probe));
        batch.forEach((f, j) => { if (urls[j]) ok.push({ name: f.name.replace(/\.[^.]+$/, ''), url: urls[j] }); else skipped.push(f.name); });
        n += batch.length; if (onProgress) onProgress(n, files.length);
      }
      if (!ok.length) return { count: 0, skipped };
      CT.stop();
      tracks.forEach(t => URL.revokeObjectURL(t.url));
      tracks = ok;
      setTrack(0);
      return { count: tracks.length, skipped };
    },

    play(ctx, destNode) {
      if (!tracks.length || !ctx || !destNode) return false;
      ensureEl();
      if (!node || nodeCtx !== ctx) { node = ctx.createMediaElementSource(el); nodeCtx = ctx; }
      try { node.disconnect(); } catch (e) {}
      node.connect(destNode); dest = destNode;
      if (!el._url) setTrack(idx);
      playing = true;
      el.play().catch(e => console.warn('Custom track play blocked:', e));
      return true;
    },
    stop() {
      playing = false;
      if (el) el.pause();
      if (node) { try { node.disconnect(); } catch (e) {} }
      dest = null;
    },
    pause() { if (el) el.pause(); },
    resume() { if (el && playing) el.play().catch(() => {}); },
    seek(sec) {
      if (!el || !tracks.length) return;
      const d = isFinite(el.duration) ? el.duration : Infinity;
      el.currentTime = Math.max(0, Math.min(d - 0.25, el.currentTime + sec));
    },
    skip(delta) {
      if (!tracks.length) return;
      setTrack(((idx + delta) % tracks.length + tracks.length) % tracks.length);
      if (playing) el.play().catch(() => {});
    },
    restart() { if (el) el.currentTime = 0; },

    // Drop-in stand-in for the AudioBufferSourceNode the games used for uploaded tracks:
    // connect()/start()/stop()/disconnect() drive the shared <audio> element, and the
    // start offset is ignored, because the element already holds the song position.
    source(ctx) {
      ensureEl(); hook(ctx);
      if (!node || nodeCtx !== ctx) { node = ctx.createMediaElementSource(el); nodeCtx = ctx; }
      try { node.disconnect(); } catch (e) {}
      if (!el._url && tracks.length) setTrack(idx);
      const p = {
        buffer: null, loop: true, onended: null, _live: true,
        connect(d) { if (p._live && current === p) node.connect(d); return d; },
        disconnect() { if (current === p) { try { node.disconnect(); } catch (e) {} } },
        start() { if (!p._live || current !== p) return; playing = true; if (ctx.state === 'running') el.play().catch(e => console.warn('Custom track play blocked:', e)); },
        stop() { if (!p._live) return; p._live = false; if (current === p) { playing = false; el.pause(); try { node.disconnect(); } catch (e) {} current = null; } },
      };
      current = p;
      return p;
    },
    // Placeholder entries so the games' existing `customBuffers.filter(Boolean).length` checks keep working.
    stubs() { return tracks.map(t => ({ duration: 1, name: t.name, _customTrack: true })); },
    get playing() { return playing; },
  };
  window.CustomTracks = CT;
})();
