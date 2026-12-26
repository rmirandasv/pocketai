/**
 * Catalogo de modelos Qwen para inferencia on-device via llama.cpp (GGUF).
 *
 * Los pesos NO viajan en la app: se descargan on-demand al primer uso y se
 * guardan en el directorio de Documentos de la app.
 *
 * Tamano en disco aproximado (pesos unicamente; el runtime y el KV cache van
 * aparte). El tamano real se lee del Content-Length en el momento de descargar.
 */

export type Modality = 'text' | 'image' | 'audio';

export type ModelId =
  | 'qwen3.5-0.8b'
  | 'qwen3.5-2b'
  | 'qwen3-0.6b'
  | 'qwen3-1.7b'
  | 'qwen3-4b';

export interface OnDeviceModel {
  id: ModelId;
  /** Nombre corto para UI. */
  label: string;
  /** Descripcion en lenguaje llano de para que sirve. */
  description: string;
  family: 'Qwen 3.5' | 'Qwen 3';
  params: string;
  quant: string;
  /** Peso aproximado del archivo GGUF, en bytes. */
  approxBytes: number;
  /** RAM total que necesita el equipo para que corra con margen. */
  minTotalRamBytes: number;
  /** RAM tipica donde este modelo es la eleccion por defecto. */
  recommendedTotalRamBytes: number;
  /** Contexto soportado por el modelo. */
  contextLength: number;
  modalities: Modality[];
  /** Nombre del archivo GGUF en el repo de Hugging Face. */
  fileName: string;
  /** Repo de Hugging Face. */
  repo: string;
  /** Notas operativas para el equipo que integra esto. */
  notes?: string;
}

const GB = 1024 * 1024 * 1024;

export const MODELS: Record<ModelId, OnDeviceModel> = {
  'qwen3.5-0.8b': {
    id: 'qwen3.5-0.8b',
    label: 'Qwen 3.5 0.8B',
    description:
      'El mas liviano. Multimodal: entiende texto e imagenes. Pensado para equipos de 6 GB de RAM.',
    family: 'Qwen 3.5',
    params: '0.8B',
    quant: 'UD-Q4_K_XL',
    approxBytes: Math.round(1.3 * GB),
    minTotalRamBytes: 4 * GB,
    recommendedTotalRamBytes: 6 * GB,
    contextLength: 262144,
    modalities: ['text', 'image'],
    fileName: 'Qwen3.5-0.8B-UD-Q4_K_XL.gguf',
    repo: 'unsloth/Qwen3.5-0.8B-GGUF',
    notes:
      'Qwen 3.5 usa arquitectura hibrida (gated-deltanet). Si llama.cpp no la reconoce, el motor cae automaticamente a Qwen 3.',
  },
  'qwen3.5-2b': {
    id: 'qwen3.5-2b',
    label: 'Qwen 3.5 2B',
    description:
      'El mas capaz del catalogo: multimodal con 256K de contexto, razonamiento y llamadas a herramientas.',
    family: 'Qwen 3.5',
    params: '2B',
    quant: 'UD-Q4_K_XL',
    approxBytes: Math.round(3.1 * GB),
    minTotalRamBytes: 8 * GB,
    recommendedTotalRamBytes: 12 * GB,
    contextLength: 262144,
    modalities: ['text', 'image'],
    fileName: 'Qwen3.5-2B-UD-Q4_K_XL.gguf',
    repo: 'unsloth/Qwen3.5-2B-GGUF',
    notes:
      'Requiere un equipo de 12 GB o mas. Misma advertencia de arquitectura que el 0.8B.',
  },
  'qwen3-0.6b': {
    id: 'qwen3-0.6b',
    label: 'Qwen 3 0.6B',
    description:
      'Plan B universal: el GGUF mas compatible de todos, texto puro, pensado para equipos de 4-6 GB.',
    family: 'Qwen 3',
    params: '0.6B',
    quant: 'Q8_0',
    approxBytes: Math.round(0.6 * GB),
    minTotalRamBytes: 3 * GB,
    recommendedTotalRamBytes: 5 * GB,
    contextLength: 32768,
    modalities: ['text'],
    fileName: 'Qwen3-0.6B-Q8_0.gguf',
    repo: 'Qwen/Qwen3-0.6B-GGUF',
    notes: 'Arquitectura estable: funciona en cualquier build de llama.cpp.',
  },
  'qwen3-1.7b': {
    id: 'qwen3-1.7b',
    label: 'Qwen 3 1.7B',
    description:
      'El equilibrio: razona, usa herramientas, 32K de contexto. El caballo de batalla en equipos de 8 GB.',
    family: 'Qwen 3',
    params: '1.7B',
    quant: 'Q8_0',
    approxBytes: Math.round(1.8 * GB),
    minTotalRamBytes: 6 * GB,
    recommendedTotalRamBytes: 8 * GB,
    contextLength: 32768,
    modalities: ['text'],
    fileName: 'Qwen3-1.7B-Q8_0.gguf',
    repo: 'Qwen/Qwen3-1.7B-GGUF',
    notes: 'Tool calling con soporte de templates Jinja en llama.rn.',
  },
  'qwen3-4b': {
    id: 'qwen3-4b',
    label: 'Qwen 3 4B',
    description:
      'Para equipos de 16 GB o mas. El limite superior de lo que un movil puede con Qwen 3.',
    family: 'Qwen 3',
    params: '4B',
    quant: 'Q8_0',
    approxBytes: Math.round(4.4 * GB),
    minTotalRamBytes: 10 * GB,
    recommendedTotalRamBytes: 16 * GB,
    contextLength: 32768,
    modalities: ['text'],
    fileName: 'Qwen3-4B-Q8_0.gguf',
    repo: 'Qwen/Qwen3-4B-GGUF',
  },
};

/** Orden de preferencia al elegir por defecto segun la RAM del equipo. */
export const DEFAULT_PREFERENCE: ModelId[] = [
  'qwen3.5-2b',
  'qwen3-1.7b',
  'qwen3.5-0.8b',
  'qwen3-0.6b',
];

/**
 * Cadena de respaldo si el modelo elegido no carga en este llama.cpp.
 * Va de mayor a menor capacidad, que es el orden en que conviene degradar.
 */
export const FALLBACK_CHAIN: ModelId[] = [
  'qwen3.5-2b',
  'qwen3-1.7b',
  'qwen3.5-0.8b',
  'qwen3-0.6b',
];

export function downloadUrl(model: OnDeviceModel): string {
  return `https://huggingface.co/${model.repo}/resolve/main/${model.fileName}`;
}

export function modelById(id: ModelId): OnDeviceModel {
  return MODELS[id];
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
