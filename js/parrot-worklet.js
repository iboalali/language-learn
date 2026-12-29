// Removes the noise from the microphone's sound and hands it to js/parrot.js in blocks.
const FRAME = 480;
const BLOCK = 2 * FRAME;

// RNNoise, a small neural network that tells voices from noise. It knows sound at 48 kHz, and 44.1 kHz is close enough.
function createDenoiser(bytes) {
  if (!bytes || sampleRate < 44000 || sampleRate > 48000) return null;
  let rnnoise = null;
  const env = {
    emscripten_memcpy_big: (to, from, size) => {
      new Uint8Array(rnnoise.memory.buffer).copyWithin(to, from, from + size);
    },
    emscripten_resize_heap: () => 0,
    __assert_fail: () => {
      throw new Error('RNNoise failed');
    },
  };
  rnnoise = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env }).exports;
  rnnoise.__wasm_call_ctors();
  rnnoise.emscripten_stack_init();
  const state = rnnoise.rnnoise_create(0);
  const address = rnnoise.malloc(FRAME * 4);
  const samples = new Float32Array(rnnoise.memory.buffer, address, FRAME);
  // RNNoise expects the range of 16-bit samples.
  return (frame) => {
    for (let i = 0; i < FRAME; i++) samples[i] = frame[i] * 32768;
    rnnoise.rnnoise_process_frame(state, address, address);
    for (let i = 0; i < FRAME; i++) frame[i] = samples[i] / 32768;
  };
}

registerProcessor(
  'parrot-ear',
  class extends AudioWorkletProcessor {
    block = new Float32Array(BLOCK);
    filled = 0;

    constructor({ processorOptions }) {
      super();
      try {
        this.denoise = createDenoiser(processorOptions.rnnoise);
      } catch {
        this.denoise = null;
      }
    }

    process([[channel]]) {
      if (!channel) return true;
      for (const sample of channel) {
        this.block[this.filled++] = sample;
        if (this.filled % FRAME === 0) this.denoise?.(this.block.subarray(this.filled - FRAME, this.filled));
        if (this.filled === BLOCK) {
          this.port.postMessage(this.block);
          this.filled = 0;
        }
      }
      return true;
    }
  }
);
