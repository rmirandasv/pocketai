/**
 * Que modelo de voz le corresponde a este equipo.
 *
 * Los archivos de sherpa vienen comprimidos: el modelo descomprimido pesa
 * bastante mas que el archivo que se descarga, asi que la RAM que se pide
 * se calcula sobre el peso descomprimido.
 */

import {
  availableRam,
  DeviceProfile,
  RAM_HEADROOM,
  STORAGE_HEADROOM,
} from '../ondevice/tier';

import {
  STT_PREFERENCE,
  TTS_PREFERENCE,
  VoiceModel,
  VoiceModelId,
  voiceModelById,
} from './catalog';

const GB = 1024 * 1024 * 1024;

/** Cuanto pesa el modelo descomprimido respecto del archivo comprimido. */
export const VOICE_UNPACK_FACTOR = 3;

export interface VoiceSelection {
  model: VoiceModel;
  reason: string;
  rejected: Array<{id: VoiceModelId; reason: string}>;
}

export function pickVoiceModel(
  profile: DeviceProfile,
  kind: 'stt' | 'tts',
): VoiceSelection {
  const rejected: Array<{id: VoiceModelId; reason: string}> = [];
  const ram = availableRam(profile);
  const chain = kind === 'stt' ? STT_PREFERENCE : TTS_PREFERENCE;

  for (const id of chain) {
    const model = voiceModelById(id);
    const ramNeeded = model.approxBytes * VOICE_UNPACK_FACTOR * RAM_HEADROOM;
    const storageNeeded = model.approxBytes * STORAGE_HEADROOM;

    // El modelo declara la RAM total minima: si el equipo no la tiene de
    // origen, da igual que en este momento haya memoria libre.
    if (
      profile.totalRamBytes > 0 &&
      profile.totalRamBytes < model.minTotalRamBytes
    ) {
      rejected.push({
        id,
        reason: `necesita un equipo de ${(model.minTotalRamBytes / GB).toFixed(0)} GB de RAM y este tiene ${(profile.totalRamBytes / GB).toFixed(0)} GB`,
      });
      continue;
    }

    if (ram > 0 && ram < ramNeeded) {
      rejected.push({
        id,
        reason: `necesita ~${(ramNeeded / GB).toFixed(1)} GB de RAM y hay ~${(ram / GB).toFixed(1)} GB libres`,
      });
      continue;
    }

    if (profile.freeStorageBytes > 0 && profile.freeStorageBytes < storageNeeded) {
      rejected.push({
        id,
        reason: `necesita ~${(storageNeeded / GB).toFixed(1)} GB de disco y hay ~${(profile.freeStorageBytes / GB).toFixed(1)} GB`,
      });
      continue;
    }

    const reason =
      profile.totalRamBytes >= model.recommendedTotalRamBytes
        ? `el equipo tiene ${(profile.totalRamBytes / GB).toFixed(0)} GB de RAM, por encima de los ${(model.recommendedTotalRamBytes / GB).toFixed(0)} GB recomendados`
        : `el equipo tiene ${(profile.totalRamBytes / GB).toFixed(0)} GB de RAM: es el mejor encaje disponible`;

    return {model, reason, rejected};
  }

  const smallest = voiceModelById(chain[chain.length - 1]);
  return {
    model: smallest,
    reason:
      'el equipo no cumple los requisitos de ningun modelo de voz; se usa el mas pequeno',
    rejected,
  };
}
