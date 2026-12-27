// Hands the microphone's sound to js/parrot.js in blocks.
const BLOCK = 1024;

registerProcessor(
  'parrot-ear',
  class extends AudioWorkletProcessor {
    block = new Float32Array(BLOCK);
    filled = 0;

    process([[channel]]) {
      if (!channel) return true;
      this.block.set(channel, this.filled);
      this.filled += channel.length;
      if (this.filled === BLOCK) {
        this.port.postMessage(this.block);
        this.filled = 0;
      }
      return true;
    }
  }
);
