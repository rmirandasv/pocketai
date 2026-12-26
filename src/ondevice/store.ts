import ReactNativeBlobUtil from 'react-native-blob-util';

import {ModelId} from './catalog';

export interface AppSettings {
  /** Modelo que el usuario fijo a mano (si lo hay). */
  pinnedModelId?: ModelId;
  /** Modelo que eligio la seleccion automatica. */
  autoModelId?: ModelId;
  /** Ultima velocidad medida en este equipo, para comparar. */
  lastTokensPerSecond?: number;
}

const SETTINGS_PATH = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/settings.json`;

export async function readSettings(): Promise<AppSettings> {
  try {
    if (!(await ReactNativeBlobUtil.fs.exists(SETTINGS_PATH))) {
      return {};
    }
    const raw = await ReactNativeBlobUtil.fs.readFile(SETTINGS_PATH, 'utf8');
    return JSON.parse(raw) as AppSettings;
  } catch {
    return {};
  }
}

export async function writeSettings(settings: AppSettings): Promise<void> {
  try {
    await ReactNativeBlobUtil.fs.writeFile(
      SETTINGS_PATH,
      JSON.stringify(settings, null, 2),
      'utf8',
    );
  } catch {
    // la app sigue funcionando sin persistencia
  }
}
