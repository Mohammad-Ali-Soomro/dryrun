const TARGET_RATE = 16000;
const CHUNK_SAMPLES = 512; // 32ms at 16kHz (within 20-40ms)

class Pcm16CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Int16Array(CHUNK_SAMPLES);
    this._offset = 0;
  }

  downsample(input, fromRate) {
    if (!input || input.length === 0) return new Float32Array(0);
    if (fromRate === TARGET_RATE) return input;
    const ratio = fromRate / TARGET_RATE;
    const outputLength = Math.floor(input.length / ratio);
    if (outputLength <= 0) return new Float32Array(0);
    const output = new Float32Array(outputLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outputLength) {
      const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
        accum += input[i];
        count += 1;
      }
      output[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult += 1;
      offsetBuffer = nextOffsetBuffer;
    }
    return output;
  }

  process(inputs) {
    const channel = inputs?.[0]?.[0];
    if (!channel || channel.length === 0) {
      return true;
    }

    const resampled = this.downsample(channel, sampleRate);
    for (let i = 0; i < resampled.length; i += 1) {
      const s = Math.max(-1, Math.min(1, resampled[i]));
      this._buffer[this._offset] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
      this._offset += 1;

      if (this._offset >= CHUNK_SAMPLES) {
        let sumSq = 0;
        for (let j = 0; j < CHUNK_SAMPLES; j += 1) {
          const norm = this._buffer[j] / 32768;
          sumSq += norm * norm;
        }
        const level = Math.min(1, Math.max(0, Math.sqrt(sumSq / CHUNK_SAMPLES) * 4));
        const copy = new Int16Array(this._buffer);
        this.port.postMessage({ pcm16: copy.buffer, level }, [copy.buffer]);
        this._offset = 0;
      }
    }

    return true;
  }
}

registerProcessor("pcm16-capture-processor", Pcm16CaptureProcessor);
