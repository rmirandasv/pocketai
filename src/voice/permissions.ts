/**
 * Permiso de microfono.
 *
 * Se pide recien cuando el usuario toca el boton de grabar, nunca al
 * arrancar: una app que pide el microfono al iniciar se ve sospechosa.
 */

import {Linking, PermissionsAndroid, Platform} from 'react-native';

export type MicPermissionState =
  | 'unknown'
  | 'granted'
  | 'denied'
  | 'blocked';

/** Cuantas veces el usuario rechazo el permiso. */
let denials = 0;

export async function checkMicPermission(): Promise<MicPermissionState> {
  if (Platform.OS !== 'android') {
    return 'unknown';
  }
  const granted = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  );
  if (granted) {
    return 'granted';
  }
  return denials >= 2 ? 'blocked' : 'unknown';
}

export async function requestMicPermission(): Promise<MicPermissionState> {
  if (Platform.OS !== 'android') {
    return 'unknown';
  }
  const granted = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  );
  if (granted) {
    return 'granted';
  }

  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    {
      title: 'Pocket Zero necesita el microfono',
      message:
        'Se usa solo mientras grabas. La voz se transcribe en el telefono y no se envia a ningun lado.',
      buttonPositive: 'Permitir',
      buttonNegative: 'Ahora no',
    },
  );

  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    denials = 0;
    return 'granted';
  }

  denials += 1;
  const stillGranted = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  );
  if (stillGranted) {
    denials = 0;
    return 'granted';
  }
  return denials >= 2 ? 'blocked' : 'denied';
}

/** Abre los ajustes de la app para que el usuario reabra el microfono. */
export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}
