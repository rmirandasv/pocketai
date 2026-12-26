/**
 * Captura del microfono.
 *
 * sherpa-onnx entrega PCM float en [-1, 1] al sample rate que le pidamos,
 * ya resampleado: nosotros solo acumulamos y medimos el nivel.
 */

import {createPcmLiveStream} from 'react-native-sherpa-onnx/audio';

export const SAMPLE_RATE = 16000;

/** Tope de grabacion: despues de esto se corta solo. */
export const MAX_RECORDING_SECONDS = 30;

export interface RecorderEvents {
  /** Nivel de audio 0..1, para el medidor de la UI. */
  onLevel?: (level: number) => void;
  /** Se disparo cuando se alcanza el tope de grabacion. */
  onAutoStop?: () => void;
}

export class Recorder {
  private chunks: Float32Array[] = [];
  private sampleCount = 0;
  private stream: ReturnType<typeof createPcmLiveStream> | null = null;
  private unsubscribe: (() => void) | null = null;
  private recording = false;
  private lastLevelAt = 0;

  constructor(private readonly events: RecorderEvents = {}) {}

  get isRecording(): boolean {
    return this.recording;
  }

  get durationSeconds(): number {
    return this.sampleCount / SAMPLE_RATE;
  }

  async start(): Promise<void> {
    if (this.recording) {
      return;
    }
    this.chunks = [];
    this.sampleCount = 0;
    this.lastLevelAt = 0;

    const stream = createPcmLiveStream({
      sampleRate: SAMPLE_RATE,
      channelCount: 1,
    });
    this.stream = stream;
    this.unsubscribe = stream.onData((samples, _sampleRate) => {
      if (!this.recording || samples.length === 0) {
        return;
      }
      this.chunks.push(samples);
      this.sampleCount += samples.length;
      this.emitLevel(samples);

      if (this.sampleCount >= MAX_RECORDING_SECONDS * SAMPLE_RATE) {
        this.events.onAutoStop?.();
      }
    });

    await stream.start();
    this.recording = true;
  }

  /** Corta la grabacion y devuelve el audio capturado. */
  async stop(): Promise<Float32Array> {
    if (!this.recording) {
      return new Float32Array(0);
    }
    this.recording = false;
    this.unsubscribe?.();
    this.unsubscribe = null;
    try {
      await this.stream?.stop();
    } catch {
      // si el microfono ya no esta, el audio grabado sirve igual
    }
    this.stream = null;
    return this.concat();
  }

  /** Descarta lo grabado sin devolverlo. */
  async discard(): Promise<void> {
    this.chunks = [];
    this.sampleCount = 0;
  }

  private concat(): Float32Array {
    const out = new Float32Array(this.sampleCount);
    let offset = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  private emitLevel(samples: Float32Array): void {
    const now = Date.now();
    if (now - this.lastLevelAt < 100) {
      return;
    }
    this.lastLevelAt = now;

    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      const value = samples[i];
      sum += value * value;
    }
    const rms = Math.sqrt(sum / Math.max(1, samples.length));
    // La voz normal esta alrededor de 0.05-0.2 de RMS.
    const level = Math.max(0, Math.min(1, rms * 4));
    this.events.onLevel?.(level);
  }
}
