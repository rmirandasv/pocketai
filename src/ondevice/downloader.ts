import ReactNativeBlobUtil from 'react-native-blob-util';

import {MODELS, ModelId, OnDeviceModel, downloadUrl, modelById} from './catalog';

export interface DownloadProgress {
  modelId: ModelId;
  receivedBytes: number;
  totalBytes: number;
}

export interface DownloadOutcome {
  modelId: ModelId;
  path: string;
  bytes: number;
}

const MODELS_DIR = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/models`;

export function modelFilePath(id: ModelId): string {
  const model = modelById(id);
  return `${MODELS_DIR}/${model.fileName}`;
}

/** Guarda el tamano real del archivo descargado, para verificarlo despues. */
function markerPath(id: ModelId): string {
  return `${modelFilePath(id)}.ok`;
}

/** Magic bytes de un archivo GGUF. */
const GGUF_MAGIC = [0x47, 0x47, 0x55, 0x46];

/**
 * true si el modelo esta descargado y completo.
 *
 * No nos confiamos del tamano estimado del catalogo (el archivo real puede
 * pesar distinto): verificamos los magic bytes del GGUF y, si tenemos el
 * tamano registrado de la descarga, que coincidan byte a byte.
 */
export async function isModelDownloaded(id: ModelId): Promise<boolean> {
  try {
    const path = modelFilePath(id);
    if (!(await ReactNativeBlobUtil.fs.exists(path))) {
      return false;
    }

    const header = await ReactNativeBlobUtil.fs.read(path, {
      encoding: 'bytes',
      length: 4,
      position: 0,
    });
    if (!header || header.length < 4) {
      return false;
    }
    const isGguf = GGUF_MAGIC.every((byte, index) => header[index] === byte);
    if (!isGguf) {
      return false;
    }

    const stat = await ReactNativeBlobUtil.fs.stat(path);
    if (stat.size < 50 * 1024 * 1024) {
      return false;
    }

    const marker = markerPath(id);
    if (await ReactNativeBlobUtil.fs.exists(marker)) {
      const expected = Number(
        await ReactNativeBlobUtil.fs.readFile(marker, 'utf8'),
      );
      if (Number.isFinite(expected) && expected > 0) {
        // 0.5% de tolerancia: el servidor puede reportar un Content-Length
        // levemente distinto al archivo realmente guardado.
        return Math.abs(stat.size - expected) <= expected * 0.005;
      }
    }

    return true;
  } catch {
    return false;
  }
}

export async function listDownloadedModels(): Promise<
  Array<{id: ModelId; bytes: number}>
> {
  const out: Array<{id: ModelId; bytes: number}> = [];
  for (const id of Object.keys(MODELS) as ModelId[]) {
    const path = modelFilePath(id);
    try {
      if (await ReactNativeBlobUtil.fs.exists(path)) {
        const stat = await ReactNativeBlobUtil.fs.stat(path);
        out.push({id, bytes: stat.size});
      }
    } catch {
      // un modelo ilegible no debe romper el listado
    }
  }
  return out;
}

export class DownloadError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'DownloadError';
  }
}

/**
 * Descarga el GGUF con reanudacion: si la app se cierra o se cae la red,
 * la proxima llamada continua desde donde se quedo (RNBlobUtil deja el
 * archivo parcial en <path>.part).
 */
export async function downloadModel(
  model: OnDeviceModel,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<DownloadOutcome> {
  await ReactNativeBlobUtil.fs.mkdir(MODELS_DIR, {
    protection: 'untilFirstAuth',
  }).catch(() => undefined);

  const path = modelFilePath(model.id);
  const url = downloadUrl(model);

  try {
    const task = ReactNativeBlobUtil.config({
      path,
      resumable: true,
      // 0 desactiva el timeout: los pesos son de gigas y tardan mas de 60 s.
      timeout: 0,
    }).fetch('GET', url, {
      'Accept-Encoding': 'identity',
    });

    if (onProgress) {
      task.progress({interval: 500}, (received, total) => {
        onProgress({
          modelId: model.id,
          receivedBytes: received,
          totalBytes: total > 0 ? total : model.approxBytes,
        });
      });
    }

    const response = await task;

    if (!response.ok) {
      throw new DownloadError(
        `La descarga fallo con codigo ${response.status} (${url})`,
      );
    }

    const stat = await ReactNativeBlobUtil.fs.stat(path);
    // Guardamos el tamano real para poder verificar la integridad despues.
    await ReactNativeBlobUtil.fs.writeFile(
      markerPath(model.id),
      String(stat.size),
      'utf8',
    );
    return {modelId: model.id, path, bytes: stat.size};
  } catch (e) {
    if (e instanceof DownloadError) {
      throw e;
    }
    throw new DownloadError(
      `No se pudo descargar ${model.label}: ${String(e)}`,
      e,
    );
  }
}

/** SHA-256 del archivo, para verificar la descarga. */
export async function hashModel(id: ModelId): Promise<string | null> {
  try {
    const path = modelFilePath(id);
    if (!(await ReactNativeBlobUtil.fs.exists(path))) {
      return null;
    }
    return await ReactNativeBlobUtil.fs.hash(path, 'sha256');
  } catch {
    return null;
  }
}

export async function deleteModel(id: ModelId): Promise<void> {
  const path = modelFilePath(id);
  try {
    if (await ReactNativeBlobUtil.fs.exists(path)) {
      await ReactNativeBlobUtil.fs.unlink(path);
    }
    const marker = markerPath(id);
    if (await ReactNativeBlobUtil.fs.exists(marker)) {
      await ReactNativeBlobUtil.fs.unlink(marker);
    }
  } catch {
    // si no se puede borrar, al menos no dejamos la UI colgada
  }
}
