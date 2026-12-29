// Listens until someone has spoken, then repeats it in a higher or deeper voice and listens again.
// The sound stays in this page's memory. It is never saved or sent.
const Parrot = (() => {
  const PITCH_KEY = 'parrot-pitch';
  // In semitones, compared with the voice it hears.
  const PITCH_RANGE = { min: -8, max: 12, standard: 7 };
  const MAX_SECONDS = 10;
  const SILENCE_SECONDS = 0.5;
  // Kept from before the voice was noticed, so the first sound of a word is not cut off.
  const LEAD_SECONDS = 0.3;
  const TAIL_SECONDS = 0.2;
  // A tap on the phone is louder than the room but much shorter than a word.
  const MIN_VOICE_SECONDS = 0.13;
  // The press that opens the page knocks on the microphone, and the room echoes for a moment after playback.
  const DEAF_AFTER_START = 0.5;
  const DEAF_AFTER_PLAYBACK = 0.3;

  function supported() {
    return Boolean(window.AudioWorkletNode && navigator.mediaDevices?.getUserMedia);
  }

  // Makes the sound longer by the factor without changing its pitch. It overlaps short pieces, each taken where it best continues the one before.
  function stretch(input, factor, rate) {
    const hop = Math.round(rate * 0.02);
    const reach = Math.round(rate * 0.0125);
    const length = Math.round(input.length * factor);
    const output = new Float32Array(length + 2 * hop);
    const fade = Float32Array.from({ length: 2 * hop }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / hop));
    const at = (i) => input[i] || 0;

    function likeness(a, b, step) {
      let product = 0;
      let energy = 1e-9;
      for (let i = 0; i < hop; i += step) {
        const x = at(a + i);
        product += x * at(b + i);
        energy += x * x;
      }
      return product / Math.sqrt(energy);
    }

    function closest(center, span, step, next) {
      let best = center;
      let most = -Infinity;
      for (let start = center - span; start <= center + span; start += step) {
        const score = likeness(start, next, step);
        if (score > most) {
          most = score;
          best = start;
        }
      }
      return best;
    }

    let start = 0;
    for (let out = 0; out < length; out += hop) {
      if (out) start = closest(closest(Math.round(out / factor), reach, 4, start + hop), 3, 1, start + hop);
      for (let i = 0; i < 2 * hop; i++) output[out + i] += at(start + i) * fade[i];
    }
    return output.subarray(0, length);
  }

  function join(blocks) {
    const size = blocks[0].length;
    const samples = new Float32Array(blocks.length * size);
    blocks.forEach((block, i) => samples.set(block, i * size));
    return samples;
  }

  function loudness(samples) {
    let sum = 0;
    for (const s of samples) sum += s * s;
    return Math.sqrt(sum / samples.length);
  }

  // Turns down the pauses, where only the room is heard. The room is what was heard before the voice, such as music or people further away.
  function quietPauses(samples, rate, room) {
    const size = Math.round(rate * 0.01);
    const count = Math.ceil(samples.length / size);
    const levels = Array.from({ length: count }, (_, i) => loudness(samples.subarray(i * size, (i + 1) * size)));
    const loudest = Math.max(...levels);
    const limit = Math.min(room * 1.6, loudest * 0.2);
    // The soft start and end of a word stay.
    const hold = 7;
    let gain = 1;
    for (let i = 0; i < count; i++) {
      const isVoice = levels.slice(Math.max(0, i - hold), i + hold + 1).some((level) => level > limit);
      const next = gain + ((isVoice ? 1 : 0.08) - gain) * 0.4;
      for (let j = 0; j < size && i * size + j < samples.length; j++) samples[i * size + j] *= gain + ((next - gain) * j) / size;
      gain = next;
    }
    return samples;
  }

  function pitch() {
    const saved = Number(localStorage.getItem(PITCH_KEY) ?? PITCH_RANGE.standard);
    return saved >= PITCH_RANGE.min && saved <= PITCH_RANGE.max ? saved : PITCH_RANGE.standard;
  }

  function setPitch(semitones) {
    localStorage.setItem(PITCH_KEY, semitones);
  }

  // Returns a source that says the samples in the parrot's voice, at the speed they were spoken.
  function parrotVoice(context, samples, rate) {
    const factor = 2 ** (pitch() / 12);
    const voice = stretch(samples, factor, rate);
    let peak = 0;
    for (const s of voice) peak = Math.max(peak, Math.abs(s));
    const gain = peak ? Math.min(0.9 / peak, 8) : 1;
    const edge = Math.round(rate * 0.015);
    const buffer = context.createBuffer(1, voice.length, rate);
    buffer.copyToChannel(
      voice.map((s, i) => s * gain * Math.min(1, i / edge, (voice.length - 1 - i) / edge)),
      0
    );
    return new AudioBufferSourceNode(context, { buffer, playbackRate: factor });
  }

  // Says a voice clip in the parrot's voice. Returns a function that stops it.
  function sample(url) {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const context = new AudioContext();
    const stop = () => {
      if (context.state !== 'closed') context.close();
    };
    (async () => {
      const clip = await context.decodeAudioData(await (await fetch(url)).arrayBuffer());
      if (context.state === 'closed') return;
      const source = parrotVoice(context, clip.getChannelData(0), clip.sampleRate);
      source.onended = stop;
      source.connect(context.destination);
      source.start();
    })().catch(stop);
    return stop;
  }

  // onState gets 'off', 'waiting', 'hearing', 'talking' or 'unavailable'. onLevel gets the current loudness from 0 to 1.
  function create({ onState, onLevel }) {
    let state = 'off';
    let request = 0;
    let stream = null;
    let context = null;
    let source = null;
    let meter = null;
    let phrase = null;
    let stopSample = null;
    let deafUntil = 0;
    let noise = 0.01;
    let blocks = [];
    let voiced = 0;
    let lastLoud = 0;
    let room = 0;
    let loudest = 0;

    function setState(value) {
      state = value;
      onState(value);
      if (value !== 'hearing' && value !== 'talking') onLevel(0);
    }

    function listen(deafSeconds) {
      deafUntil = context.currentTime + deafSeconds;
      blocks = [];
      voiced = 0;
      loudest = 0;
      setState('waiting');
    }

    function hear(block) {
      if ((state !== 'waiting' && state !== 'hearing') || context.currentTime < deafUntil) return;
      const seconds = block.length / context.sampleRate;
      const level = loudness(block);
      // The room's own noise level: it follows quiet moments quickly and loud ones slowly.
      noise = level < noise ? noise + (level - noise) * 0.3 : noise * 2 ** (seconds / 4);
      noise = Math.min(Math.max(noise, 0.001), 0.1);
      // Next to a voice, sound that is much softer than it counts as silence, so music or a television does not keep the parrot waiting.
      const loud = level > (voiced ? Math.max(0.008, noise * 2, loudest * 0.15) : Math.max(0.014, noise * 3.5));
      loudest = voiced || loud ? Math.max(level, loudest * 2 ** (-seconds / 2)) : 0;

      blocks.push(block);
      if (loud) {
        if (!voiced) room = blocks.length > 1 ? loudness(join(blocks.slice(0, -1))) : 0;
        voiced += seconds;
        lastLoud = blocks.length;
      }
      if (!voiced) {
        if (blocks.length * seconds > LEAD_SECONDS) blocks.shift();
        return;
      }

      const quiet = (blocks.length - lastLoud) * seconds;
      if (state === 'waiting') {
        if (voiced >= MIN_VOICE_SECONDS) {
          setState('hearing');
        } else if (quiet > LEAD_SECONDS) {
          blocks = blocks.slice(-Math.floor(LEAD_SECONDS / seconds));
          voiced = 0;
          return;
        }
      }
      if (state !== 'hearing') return;
      onLevel(Math.min(1, level * 6));
      if (quiet >= SILENCE_SECONDS || blocks.length * seconds >= MAX_SECONDS) {
        phrase = quietPauses(join(blocks.slice(0, lastLoud + Math.ceil(TAIL_SECONDS / seconds))), context.sampleRate, room);
        talk();
      }
    }

    function hush() {
      if (!source) return;
      source.onended = null;
      source.stop();
      source.disconnect();
      source = null;
    }

    function talk() {
      hush();
      source = parrotVoice(context, phrase, context.sampleRate);
      source.connect(meter);
      source.onended = () => {
        source = null;
        listen(DEAF_AFTER_PLAYBACK + (context.outputLatency || 0));
      };
      source.start();
      setState('talking');
      requestAnimationFrame(showVoice);
    }

    function showVoice() {
      if (state !== 'talking') return;
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      onLevel(Math.min(1, loudness(samples) * 4));
      requestAnimationFrame(showVoice);
    }

    async function start() {
      if (state !== 'off' && state !== 'unavailable') return;
      stopSample?.();
      const current = ++request;
      state = 'starting';
      let opened = null;
      let audio = null;
      let rnnoise = null;
      const discard = () => {
        opened?.getTracks().forEach((track) => track.stop());
        audio?.close();
      };
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
        audio = new AudioContext({ latencyHint: 'interactive' });
        // With echo cancellation, Android plays the answer at the quiet volume of a phone call. The parrot does not listen while it talks, so it is not needed.
        opened = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        });
        await audio.audioWorklet.addModule('js/parrot-worklet.js');
        // Without this file the parrot still works, only with more noise.
        rnnoise = await fetch('js/rnnoise.wasm')
          .then((response) => (response.ok ? response.arrayBuffer() : null))
          .catch(() => null);
        await audio.resume();
      } catch {
        discard();
        if (current === request) setState('unavailable');
        return;
      }
      if (current !== request) {
        discard();
        return;
      }

      stream = opened;
      context = audio;
      stream.getAudioTracks()[0].onended = stop;
      const rumble = new BiquadFilterNode(context, { type: 'highpass', frequency: 100 });
      const ear = new AudioWorkletNode(context, 'parrot-ear', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit', processorOptions: { rnnoise } });
      ear.port.onmessage = (e) => {
        if (current === request) hear(e.data);
      };
      context.createMediaStreamSource(stream).connect(rumble).connect(ear);
      meter = new AnalyserNode(context, { fftSize: 1024 });
      meter.connect(context.destination);
      noise = 0.01;
      listen(DEAF_AFTER_START);
    }

    // Turns the microphone off and forgets what was said.
    function stop() {
      request++;
      stopSample?.();
      hush();
      stream?.getTracks().forEach((track) => track.stop());
      context?.close();
      stream = null;
      context = null;
      phrase = null;
      blocks = [];
      setState('off');
    }

    // Turns the microphone on, or says the last thing again.
    function press() {
      if (state === 'off' || state === 'unavailable') start();
      else repeat();
    }

    function repeat() {
      if (phrase && (state === 'waiting' || state === 'talking')) talk();
    }

    // Lets a changed pitch be heard on the last thing that was said, or on the voice clip when nothing was said yet.
    async function tryPitch(url) {
      if (state === 'off' || state === 'unavailable') {
        stopSample?.();
        stopSample = sample(url);
        return;
      }
      if (!phrase && state === 'waiting') {
        const current = request;
        const clip = await context.decodeAudioData(await (await fetch(url)).arrayBuffer());
        if (current !== request) return;
        phrase ||= clip.getChannelData(0);
      }
      repeat();
    }

    return { start, stop, press, tryPitch };
  }

  return { supported, create, pitch, setPitch, sample, PITCH_RANGE };
})();
