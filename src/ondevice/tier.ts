import {DEFAULT_PREFERENCE, MODELS, ModelId, OnDeviceModel} from './catalog';

const GB = 1024 * 1024 * 1024;

export interface DeviceProfile {
  /** RAM total del equipo, en bytes. */
  totalRamBytes: number;
  /** Espacio libre en el almacenamiento de la app, en bytes. */
  freeStorageBytes: number;
  /** RAM que el sistema ya tiene ocupada, en bytes. 0 si no se pudo leer. */
  usedRamBytes?: number;
}

export interface Selection {
  model: OnDeviceModel;
  /** Por que se eligio este modelo. */
  reason: string;
  /** Modelos que se descartaron y por que. */
  rejected: Array<{id: ModelId; reason: string}>;
}

/**
 * Margen de RAM sobre los pesos: cubre el runtime, el KV cache y el resto de
 * la app. Sin esto Android mata el proceso por OOM a mitad de la respuesta.
 */
export const RAM_HEADROOM = 1.8;

/**
 * Espacio extra sobre el peso del modelo: deja aire para el cache de
 * inferencia y para que la descarga no deje el disco al limite.
 */
export const STORAGE_HEADROOM = 1.2;

/**
 * RAM realmente disponible para la app: la total menos la que ya usa el
 * sistema y el resto de las apps. Si no se pudo leer el uso, asumimos que
 * esta todo disponible (iOS suele reportar 0).
 */
export function availableRam(profile: DeviceProfile): number {
  const used = profile.usedRamBytes ?? 0;
  if (used <= 0) {
    return profile.totalRamBytes;
  }
  return Math.max(0, profile.totalRamBytes - used);
}

export function pickModel(profile: DeviceProfile): Selection {
  const rejected: Array<{id: ModelId; reason: string}> = [];
  const ram = availableRam(profile);

  for (const id of DEFAULT_PREFERENCE) {
    const model = MODELS[id];
    const ramNeeded = model.approxBytes * RAM_HEADROOM;
    const storageNeeded = model.approxBytes * STORAGE_HEADROOM;

    if (ram > 0 && ram < ramNeeded) {
      rejected.push({
        id,
        reason: `necesita ~${(ramNeeded / GB).toFixed(1)} GB de RAM y hay ~${(
          ram / GB
        ).toFixed(1)} GB libres`,
      });
      continue;
    }

    if (profile.freeStorageBytes > 0 && profile.freeStorageBytes < storageNeeded) {
      rejected.push({
        id,
        reason: `necesita ~${(storageNeeded / GB).toFixed(1)} GB de disco y hay ~${(
          profile.freeStorageBytes / GB
        ).toFixed(1)} GB`,
      });
      continue;
    }

    const reason =
      profile.totalRamBytes >= model.recommendedTotalRamBytes
        ? `el equipo tiene ${(profile.totalRamBytes / GB).toFixed(0)} GB de RAM, por encima de los ${(
            model.recommendedTotalRamBytes / GB
          ).toFixed(0)} GB recomendados`
        : `el equipo tiene ${(profile.totalRamBytes / GB).toFixed(0)} GB de RAM y ~${(
            ram / GB
          ).toFixed(1)} GB libres: es el mejor encaje disponible`;

    return {model, reason, rejected};
  }

  // Ningun modelo de la preferencia calza: devolvemos el mas pequeno y
  // dejamos constancia de por que, para que la UI lo explique.
  const smallest = MODELS['qwen3-0.6b'];
  return {
    model: smallest,
    reason:
      'el equipo no cumple los requisitos de ningun modelo recomendado; se usa el mas pequeno',
    rejected,
  };
}

/**
 * Siguiente modelo a probar cuando el actual falla al cargar.
 * Devuelve null cuando se agotaron los respaldos.
 */
export function nextFallback(
  current: ModelId,
  chain: ModelId[] = DEFAULT_PREFERENCE,
): ModelId | null {
  const idx = chain.indexOf(current);
  if (idx === -1) {
    return chain[0] ?? null;
  }
  return chain[idx + 1] ?? null;
}
