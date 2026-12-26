/**
 * Catalogo de modelos de voz (STT y TTS) que corren en el dispositivo.
 *
 * Los pesos no viajan en la app: se descargan on-demand con el mismo
 * mecanismo reanudable que usa el catalogo LLM y se descomprimen con el
 * extractor de sherpa-onnx.
 */

export type VoiceModelKind = 'stt' | 'tts';

export type VoiceModelId =
  | 'whisper-tiny'
  | 'whisper-base'
  | 'piper-es-mx'
  | 'piper-es-es';

export interface VoiceModel {
  id: VoiceModelId;
  kind: VoiceModelKind;
  /** Nombre corto para la UI. */
  label: string;
  /** Que hace y cuando conviene. */
  description: string;
  /** Tamano del archivo comprimido que se descarga. */
  approxBytes: number;
  /** RAM total que necesita el equipo para que corra con margen. */
  minTotalRamBytes: number;
  /** RAM tipica donde este modelo es la eleccion por defecto. */
  recommendedTotalRamBytes: number;
  /** Nombre del archivo comprimido. */
  archiveFileName: string;
  /** URL directa al archivo comprimido. */
  downloadUrl: string;
  /** Tipo de modelo que espera sherpa-onnx. */
  sherpaModelType: 'whisper' | 'vits';
  /** Idioma principal del modelo. */
  language: string;
  /** Licencia de los pesos. */
  license: string;
  notes?: string;
}

const GB = 1024 * 1024 * 1024;

const SHERPA = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';

export const VOICE_MODELS: Record<VoiceModelId, VoiceModel> = {
  'whisper-tiny': {
    id: 'whisper-tiny',
    kind: 'stt',
    label: 'Whisper tiny (STT)',
    description:
      'Transcripcion multilingue, el mas liviano. Para equipos de 4 a 6 GB de RAM.',
    approxBytes: 116204861,
    minTotalRamBytes: 3 * GB,
    recommendedTotalRamBytes: 4 * GB,
    archiveFileName: 'sherpa-onnx-whisper-tiny.tar.bz2',
    downloadUrl: `${SHERPA}/asr-models/sherpa-onnx-whisper-tiny.tar.bz2`,
    sherpaModelType: 'whisper',
    language: 'es',
    license: 'MIT (whisper.cpp / sherpa-onnx)',
    notes:
      'Entende español, ingles y 90 idiomas mas. Es el mas rapido: conviene para equipos modestos.',
  },
  'whisper-base': {
    id: 'whisper-base',
    kind: 'stt',
    label: 'Whisper base (STT)',
    description:
      'Transcripcion multilingue con mas precision. Recomendado desde 6 GB de RAM.',
    approxBytes: 207557382,
    minTotalRamBytes: 5 * GB,
    recommendedTotalRamBytes: 6 * GB,
    archiveFileName: 'sherpa-onnx-whisper-base.tar.bz2',
    downloadUrl: `${SHERPA}/asr-models/sherpa-onnx-whisper-base.tar.bz2`,
    sherpaModelType: 'whisper',
    language: 'es',
    license: 'MIT (whisper.cpp / sherpa-onnx)',
    notes:
      'Casi el doble de lento que tiny, pero en español se equivoca bastante menos.',
  },
  'piper-es-mx': {
    id: 'piper-es-mx',
    kind: 'tts',
    label: 'Piper es_MX (voz)',
    description:
      'Voz deSynthesis en español de Mexico. Suena igual en cualquier telefono.',
    approxBytes: 67196497,
    minTotalRamBytes: 2 * GB,
    recommendedTotalRamBytes: 4 * GB,
    archiveFileName: 'vits-piper-es_MX-ald-medium.tar.bz2',
    downloadUrl: `${SHERPA}/tts-models/vits-piper-es_MX-ald-medium.tar.bz2`,
    sherpaModelType: 'vits',
    language: 'es-MX',
    license: 'MIT (Piper, voz de ald)',
    notes:
      'La voz del sistema no siempre esta disponible offline; esta se descarga una vez y siempre esta lista.',
  },
  'piper-es-es': {
    id: 'piper-es-es',
    kind: 'tts',
    label: 'Piper es_ES (voz)',
    description:
      'Voz deSynthesis en español de Espana. Suena igual en cualquier telefono.',
    approxBytes: 67184952,
    minTotalRamBytes: 2 * GB,
    recommendedTotalRamBytes: 4 * GB,
    archiveFileName: 'vits-piper-es_ES-davefx-medium.tar.bz2',
    downloadUrl: `${SHERPA}/tts-models/vits-piper-es_ES-davefx-medium.tar.bz2`,
    sherpaModelType: 'vits',
    language: 'es-ES',
    license: 'MIT (Piper, voz de davefx)',
  },
};

/** Orden de preferencia al elegir por defecto segun la RAM del equipo. */
export const STT_PREFERENCE: VoiceModelId[] = ['whisper-base', 'whisper-tiny'];

export const TTS_PREFERENCE: VoiceModelId[] = ['piper-es-mx', 'piper-es-es'];

export function voiceModelById(id: VoiceModelId): VoiceModel {
  return VOICE_MODELS[id];
}

export function voiceModelsByKind(kind: VoiceModelKind): VoiceModel[] {
  return (Object.keys(VOICE_MODELS) as VoiceModelId[])
    .map(id => VOICE_MODELS[id])
    .filter(model => model.kind === kind);
}
