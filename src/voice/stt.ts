/**
 * Transcripcion en el dispositivo (STT) con sherpa-onnx.
 *
 * El audio entra como PCM float de 16 kHz, el mismo que captura el
 * Recorder. El SDK pide number[], asi que hay una conversion en el limite.
 */

import {fileModelPath} from 'react-native-sherpa-onnx';
import {createSTT} from 'react-native-sherpa-onnx/stt';
import type {SttEngine as SherpaSttEngine} from 'react-native-sherpa-onnx/stt';

import {VoiceModel} from './catalog';
import {SAMPLE_RATE} from './recorder';

/** Una transcripcion demasiado corta no es una frase: es ruido. */
export const MIN_TRANSCRIPT_LENGTH = 2;

export class VoiceStt {
  private constructor(private readonly engine: SherpaSttEngine) {}

  static async load(model: VoiceModel, modelDir: string): Promise<VoiceStt> {
    const engine = await createSTT({
      modelPath: fileModelPath(modelDir),
      modelType: model.sherpaModelType === 'whisper' ? 'whisper' : 'auto',
      numThreads: 2,
      modelOptions:
        model.sherpaModelType === 'whisper'
          ? {whisper: {language: 'es', task: 'transcribe'}}
          : undefined,
    });
    return new VoiceStt(engine);
  }

  /** Transcribe el audio y devuelve el texto (puede venir vacio). */
  async transcribe(samples: Float32Array): Promise<string> {
    if (samples.length === 0) {
      return '';
    }
    const result = await this.engine.transcribeSamples(
      Array.from(samples),
      SAMPLE_RATE,
    );
    return (result.text ?? '').trim();
  }

  async release(): Promise<void> {
    try {
      await this.engine.destroy();
    } catch {
      // best effort
    }
  }
}
