// Recordings made on this device, stored in IndexedDB as WAV blobs keyed like "ar/apple".
const Recordings = (() => {
  const DB_NAME = 'first-words';
  const STORE = 'recordings';
  const SAMPLE_RATE = 24000;
  const MAX_SECONDS = 10;
  // The press that starts a recording knocks on the microphone, so the first moment is thrown away.
  const LEAD_SECONDS = 0.5;
  const urls = new Map();
  let dbPromise = null;

  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function request(mode, fn) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function setUrl(key, blob) {
    if (urls.has(key)) URL.revokeObjectURL(urls.get(key));
    if (blob) urls.set(key, URL.createObjectURL(blob));
    else urls.delete(key);
  }

  async function load() {
    if (!window.indexedDB) return;
    const [keys, blobs] = await Promise.all([
      request('readonly', (s) => s.getAllKeys()),
      request('readonly', (s) => s.getAll()),
    ]);
    keys.forEach((key, i) => setUrl(key, blobs[i]));
  }

  async function save(key, blob) {
    await request('readwrite', (s) => s.put(blob, key));
    setUrl(key, blob);
    navigator.storage?.persist?.();
  }

  async function remove(key) {
    await request('readwrite', (s) => s.delete(key));
    setUrl(key, null);
  }

  function url(key) {
    return urls.get(key) || null;
  }

  function supported() {
    return Boolean(window.indexedDB && window.MediaRecorder && navigator.mediaDevices?.getUserMedia);
  }

  // Starts the microphone and resolves when it is time to speak. The returned stop() resolves to the recording, trimmed of silence.
  async function capture() {
    if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
      MediaRecorder.isTypeSupported?.(t)
    );
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const done = new Promise((resolve) => {
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        resolve(new Blob(chunks, { type: recorder.mimeType || type || 'audio/webm' }));
      };
    });
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, LEAD_SECONDS * 1000));
    const timer = setTimeout(() => stop(), MAX_SECONDS * 1000);

    async function stop() {
      clearTimeout(timer);
      if (recorder.state !== 'inactive') recorder.stop();
      const raw = await done;
      try {
        return await trimToWav(raw);
      } catch {
        return raw;
      }
    }
    return { stop, done };
  }

  async function trimToWav(blob) {
    const decoder = new AudioContext();
    let decoded;
    try {
      decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
    } finally {
      decoder.close();
    }

    const frames = Math.ceil(decoded.duration * SAMPLE_RATE);
    const offline = new OfflineAudioContext(1, frames, SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0).subarray(LEAD_SECONDS * SAMPLE_RATE);

    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    const threshold = Math.max(0.02, peak * 0.08);
    let first = samples.findIndex((s) => Math.abs(s) > threshold);
    let last = samples.length - 1;
    while (last > 0 && Math.abs(samples[last]) <= threshold) last--;
    if (first < 0) first = 0;
    const pad = Math.round(0.12 * SAMPLE_RATE);
    const start = Math.max(0, first - pad);
    const end = Math.min(samples.length, last + pad);

    const gain = peak > 0 ? Math.min(0.9 / peak, 4) : 1;
    return encodeWav(samples.subarray(start, end), gain);
  }

  function encodeWav(samples, gain) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const text = (offset, s) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    samples.forEach((s, i) => {
      const v = Math.max(-1, Math.min(1, s * gain));
      view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    });
    return new Blob([buffer], { type: 'audio/wav' });
  }

  const EXTENSIONS = { 'audio/wav': 'wav', 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/ogg': 'ogg' };
  const BACKUP_PATH = /(?:^|\/)([a-z]{2})\/([\w-]+)\.(wav|webm|mp4|ogg)$/;

  // A backup is a ZIP with one audio file per recording: "ar/apple.wav", "ar/category-fruits.wav".
  async function exportBackup() {
    const [keys, blobs] = await Promise.all([
      request('readonly', (s) => s.getAllKeys()),
      request('readonly', (s) => s.getAll()),
    ]);
    const files = keys.map((key, i) => ({
      name: `${key.replace(':', '-')}.${EXTENSIONS[blobs[i].type.split(';')[0]] || 'webm'}`,
      blob: blobs[i],
    }));
    return { count: files.length, blob: await Zip.write(files) };
  }

  // Adds the backup's recordings, replacing recordings of the same word and language. Returns how many it restored.
  async function importBackup(file) {
    const isZip = (await file.slice(0, 2).text()) === 'PK';
    const recordings = isZip ? await readZip(file) : await readJson(file);
    if (!recordings.length) throw new Error('not a backup');
    for (const { key, blob } of recordings) await save(key, blob);
    return recordings.length;
  }

  async function readZip(file) {
    const recordings = [];
    for (const { name, bytes } of await Zip.read(file)) {
      const [, language, id, extension] = name.match(BACKUP_PATH) || [];
      if (!LANGUAGES[language]) continue;
      recordings.push({
        key: `${language}/${id.replace(/^category-/, 'category:')}`,
        blob: new Blob([bytes], { type: `audio/${extension}` }),
      });
    }
    return recordings;
  }

  // Backups can also be JSON: { app, recordings: [{ key, audio }] }, with audio as a data: URL.
  async function readJson(file) {
    const backup = JSON.parse(await file.text());
    if (backup?.app !== DB_NAME || !Array.isArray(backup.recordings)) throw new Error('not a backup');
    const valid = backup.recordings.filter(
      ({ key, audio }) => typeof key === 'string' && typeof audio === 'string' && audio.startsWith('data:audio/')
    );
    return Promise.all(valid.map(async ({ key, audio }) => ({ key, blob: await (await fetch(audio)).blob() })));
  }

  return { load, save, remove, url, supported, capture, exportBackup, importBackup, MAX_SECONDS };
})();
