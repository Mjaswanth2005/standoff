export interface ActiveRecorder {
  stop: () => Promise<Blob>;
  getLevel: () => number;
  getSpectrum?: (bars?: number) => number[];
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const targetRate = 16000;
  const ratio = sampleRate / targetRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const resampled = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = Math.min(samples.length - 1, Math.floor(i * ratio));
    resampled[i] = samples[idx];
  }

  const buffer = new ArrayBuffer(44 + resampled.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + resampled.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, resampled.length * 2, true);

  let offset = 44;
  for (let i = 0; i < resampled.length; i++) {
    const s = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export async function startWavRecorder(): Promise<ActiveRecorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  const processor = ctx.createScriptProcessor(4096, 1, 1);

  const chunks: Float32Array[] = [];
  let level = 0;
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  const liveFreq = new Uint8Array(analyser.frequencyBinCount);

  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(input));
    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    for (let i = 0; i < freqData.length; i++) sum += freqData[i];
    level = Math.min(1, sum / (freqData.length * 90));
  };

  source.connect(analyser);
  analyser.connect(processor);
  processor.connect(ctx.destination);

  return {
    getLevel: () => {
      analyser.getByteFrequencyData(liveFreq);
      let sum = 0;
      for (let i = 0; i < liveFreq.length; i++) sum += liveFreq[i];
      return Math.min(1, Math.max(level, sum / (liveFreq.length * 80)));
    },
    getSpectrum: (bars = 24) => {
      analyser.getByteFrequencyData(liveFreq);
      const binSpan = Math.max(1, Math.floor((liveFreq.length * 0.65) / bars));
      const out: number[] = [];
      for (let b = 0; b < bars; b++) {
        let total = 0;
        const start = b * binSpan;
        for (let j = 0; j < binSpan; j++) {
          total += liveFreq[start + j] || 0;
        }
        out.push(Math.min(1, total / (binSpan * 150)));
      }
      return out;
    },
    stop: async () => {
      processor.disconnect();
      analyser.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const sampleRate = ctx.sampleRate;
      await ctx.close();

      const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(totalLength);
      let pos = 0;
      for (const chunk of chunks) {
        merged.set(chunk, pos);
        pos += chunk.length;
      }
      return encodeWav(merged, sampleRate);
    },
  };
}
