/**
 * Descarga y descompresion de los modelos de voz.
 *
 * Mismo criterio que el catalogo LLM: el peso se baja una vez, la descarga
 * se puede reanudar y el tamano real se guarda para verificar despues.
 * Los archivos de sherpa vienen comprimidos (tar.bz2), asi que despues de
 * descargarlos hay que extraerlos.
 */

import ReactNativeBlobUtil from 'react-native-blob-util';
import type {ReactNativeBlobUtilStat} from 'react-native-blob-util';
import {extractArchive} from 'react-native-sherpa-onnx/extraction';

import {VOICE_MODELS, VoiceModel, VoiceModelId} from './catalog';

const MODELS_DIR = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/models`;
const VOICE_DIR = `${MODELS_DIR}/voice`;

export interface VoiceDownloadProgress {
  modelId: VoiceModelId;
  receivedBytes: number;
  totalBytes: number;
}

export interface VoiceDownloadOutcome {
  modelId: VoiceModelId;
  /** Carpeta con el modelo ya extraido y listo para sherpa. */
  modelDir: string;
  bytes: number;
}

export class VoiceDownloadError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'VoiceDownloadError';
  }
}

export function voiceArchivePath(id: VoiceModelId): string {
  return `${MODELS_DIR}/${VOICE_MODELS[id].archiveFileName}`;
}

/** Carpeta donde se extrae el modelo de voz. */
function voiceTargetDir(id: VoiceModelId): string {
  return `${VOICE_DIR}/${id}`;
}

function markerPath(id: VoiceModelId): string {
  return `${voiceArchivePath(id)}.ok`;
}

/**
 * Busca la carpeta que contiene el modelo dentro de lo extraido.
 * Los archivos de sherpa pueden venir con un nivel extra de carpetas.
 */
export async function resolveVoiceModelDir(
  id: VoiceModelId,
): Promise<string | null> {
  return findModelDir(voiceTargetDir(id));
}

async function findModelDir(root: string): Promise<string | null> {
  // El archivo puede quedar suelto en la carpeta de destino o dentro de
  // una subcarpeta que trae el propio archivo .tar.bz2.
  if (await containsModelFile(root)) {
    return root;
  }

  let entries: ReactNativeBlobUtilStat[] = [];
  try {
    entries = await ReactNativeBlobUtil.fs.ls(root, {stats: true});
  } catch {
    return null;
  }

  for (const entry of entries) {
    if (entry.type !== 'directory') {
      continue;
    }
    const candidate = `${root}/${entry.filename}`;
    if (await containsModelFile(candidate)) {
      return candidate;
    }
    const nested = await findModelDir(candidate);
    if (nested) {
      return nested;
    }
  }
  return null;
}

/**
 * true si la carpeta ya tiene los pesos del modelo.
 *
 * El nombre del .onnx cambia por familia, asi que no se puede pedir uno fijo:
 * - whisper: base-encoder.onnx / base-decoder.onnx + base-tokens.txt
 * - vits (piper): es_MX-ald-medium.onnx + tokens.txt
 *
 * Se busca cualquier .onnx y su archivo de tokens, que es lo que sherpa-onnx
 * necesita para cargar el modelo.
 */
async function containsModelFile(dir: string): Promise<boolean> {
  try {
    const entries = await ReactNativeBlobUtil.fs.ls(dir, {stats: true});
    const files = entries
      .filter(entry => entry.type !== 'directory')
      .map(entry => String(entry.filename ?? '').toLowerCase());
    const hasModel = files.some(name => name.endsWith('.onnx'));
    const hasTokens = files.some(name => name.includes('tokens'));
    return hasModel && hasTokens;
  } catch {
    return false;
  }
}

/** true si el modelo esta descargado, extraido y se puede usar. */
export async function isVoiceModelReady(id: VoiceModelId): Promise<boolean> {
  try {
    const dir = await resolveVoiceModelDir(id);
    return dir !== null;
  } catch {
    return false;
  }
}

export async function downloadVoiceModel(
  model: VoiceModel,
  onProgress?: (progress: VoiceDownloadProgress) => void,
): Promise<VoiceDownloadOutcome> {
  await ReactNativeBlobUtil.fs.mkdir(MODELS_DIR, {
    protection: 'untilFirstAuth',
  }).catch(() => undefined);
  await ReactNativeBlobUtil.fs.mkdir(VOICE_DIR, {
    protection: 'untilFirstAuth',
  }).catch(() => undefined);

  const archive = voiceArchivePath(model.id);

  try {
    const task = ReactNativeBlobUtil.config({
      path: archive,
      resumable: true,
      timeout: 0,
    }).fetch('GET', model.downloadUrl, {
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
      throw new VoiceDownloadError(
        `La descarga fallo con codigo ${response.status} (${model.downloadUrl})`,
      );
    }

    const stat = await ReactNativeBlobUtil.fs.stat(archive);
    await ReactNativeBlobUtil.fs.writeFile(
      markerPath(model.id),
      String(stat.size),
      'utf8',
    );

    const target = voiceTargetDir(model.id);
    await ReactNativeBlobUtil.fs.mkdir(target, {
      protection: 'untilFirstAuth',
    }).catch(() => undefined);

    const extraction = await extractArchive(
      {
        modelId: model.id,
        archivePath: archive,
        format: 'tar.bz2',
        fileSize: stat.size,
      },
      target,
      {force: true},
    );

    if (!extraction.success) {
      // El motor corta la extraccion si se interrumpe. El archivo sigue
      // en disco, asi que se puede reintentar sin volver a bajarlo.
      throw new VoiceDownloadError(
        `La extraccion de ${model.label} se pauso: se puede reintentar sin volver a descargar el archivo`,
      );
    }

    const modelDir = await resolveVoiceModelDir(model.id);
    if (!modelDir) {
      throw new VoiceDownloadError(
        `El archivo de ${model.label} se descargo pero no se encontro el modelo dentro`,
      );
    }

    return {modelId: model.id, modelDir, bytes: stat.size};
  } catch (e) {
    if (e instanceof VoiceDownloadError) {
      throw e;
    }
    throw new VoiceDownloadError(
      `No se pudo descargar ${model.label}: ${String(e)}`,
      e,
    );
  }
}

export async function deleteVoiceModel(id: VoiceModelId): Promise<void> {
  try {
    const archive = voiceArchivePath(id);
    if (await ReactNativeBlobUtil.fs.exists(archive)) {
      await ReactNativeBlobUtil.fs.unlink(archive);
    }
    const marker = markerPath(id);
    if (await ReactNativeBlobUtil.fs.exists(marker)) {
      await ReactNativeBlobUtil.fs.unlink(marker);
    }
    const target = voiceTargetDir(id);
    if (await ReactNativeBlobUtil.fs.exists(target)) {
      await ReactNativeBlobUtil.fs.unlink(target);
    }
  } catch {
    // si no se puede borrar, al menos no dejamos la UI colgada
  }
}
