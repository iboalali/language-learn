// Plays voice clips without a noticeable delay: clips are decoded ahead of time and start at the first audible sample.
const Player = (() => {
  const MAX_CLIPS = 24;
  const IDLE_MS = 20000;
  const SILENCE = 0.01;
  const LEAD_IN = 0.02;
  const clips = new Map();
  let context = null;
  let idleTimer = null;

  // An audio context takes a moment to start, so this runs as soon as a finger touches the screen.
  // It is suspended again when idle, because a running one uses battery.
  function wake() {
    if (!window.AudioContext) return;
    context ||= new AudioContext({ latencyHint: 'interactive' });
    if (context.state !== 'running') context.resume().catch(() => {});
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => context.suspend().catch(() => {}), IDLE_MS);
  }

  function audibleStart(buffer) {
    const samples = buffer.getChannelData(0);
    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    const first = samples.findIndex((s) => Math.abs(s) > peak * SILENCE);
    return Math.max(0, first / buffer.sampleRate - LEAD_IN);
  }

  async function decode(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const data = await response.arrayBuffer();
    const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(data);
    return { buffer, offset: audibleStart(buffer) };
  }

  function load(url) {
    const clip = clips.get(url) || { ready: null };
    clips.delete(url);
    clips.set(url, clip);
    if (clips.size > MAX_CLIPS) clips.delete(clips.keys().next().value);
    clip.loading ||= decode(url).then(
      (ready) => (clip.ready = ready),
      (err) => {
        if (clips.get(url) === clip) clips.delete(url);
        throw err;
      }
    );
    return clip;
  }

  function preload(urls) {
    for (const url of urls) if (url) load(url).loading.catch(() => {});
  }

  // Calls back with the loudness from 0 to 1 for as long as the source plays.
  function follow(source, onLevel, isPlaying) {
    const meter = new AnalyserNode(context, { fftSize: 1024 });
    const samples = new Float32Array(meter.fftSize);
    source.connect(meter);
    const measure = () => {
      if (!isPlaying()) return;
      meter.getFloatTimeDomainData(samples);
      onLevel(Math.min(1, Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length) * 6));
      requestAnimationFrame(measure);
    };
    measure();
  }

  // Calls onEnd when the clip has played, or onFail when it cannot be played. Neither is called after stop().
  function play(url, onEnd, onFail, onLevel) {
    let stopped = false;
    let source = null;
    let element = null;

    function start({ buffer, offset }) {
      if (stopped) return;
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        stopped = true;
        onEnd();
      };
      if (onLevel) follow(source, onLevel, () => !stopped);
      source.start(0, offset);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => context.suspend().catch(() => {}), buffer.duration * 1000 + IDLE_MS);
    }

    // Some recordings are in a format that only an audio element can play.
    function playElement() {
      if (stopped) return;
      const fail = () => {
        if (stopped) return;
        stopped = true;
        onFail();
      };
      element = new Audio(url);
      element.onended = onEnd;
      element.onerror = fail;
      element.play().catch(fail);
    }

    // Without this, the mute switch of an iPhone also silences the clips.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    wake();
    if (context) {
      const clip = load(url);
      if (clip.ready) start(clip.ready);
      else clip.loading.then(start).catch(playElement);
    } else {
      playElement();
    }

    return {
      stop() {
        stopped = true;
        if (source) {
          source.onended = null;
          source.stop();
        }
        element?.pause();
      },
    };
  }

  return { wake, preload, play };
})();
