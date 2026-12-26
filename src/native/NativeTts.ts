/**
 * Acceso al TTS del sistema Android.
 *
 * No hay binding de React Native que exponga si una voz necesita red, y eso
 * es justo lo que hay que comprobar: la promesa de Pocket Zero es cero nube,
 * asi que la app solo puede usar voces que funcionen sin conexion.
 *
 * Por eso el modulo devuelve el JSON de las voces con el campo
 * requiresNetwork y la app filtra antes de usarlas.
 */

import {TurboModule, TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  /** true si el sistema tiene un motor de sintesis de voz. */
  isAvailable(): Promise<boolean>;
  /** JSON con las voces instaladas: id, name, locale, requiresNetwork. */
  listVoices(): Promise<string>;
  /** Habla el texto y resuelve cuando termina. */
  speak(
    text: string,
    voiceId: string,
    rate: number,
    pitch: number,
  ): Promise<void>;
  /** Corta lo que se este hablando. */
  stop(): Promise<void>;
}

/** null cuando el modulo no esta (iOS, por ejemplo). */
function resolveModule(): Spec | null {
  try {
    return TurboModuleRegistry.get<Spec>('NativeTts') ?? null;
  } catch {
    return null;
  }
}

export default resolveModule();
