import DeviceInfo from 'react-native-device-info';

import {DeviceProfile} from './tier';

export interface DeviceFacts {
  model: string;
  deviceType: string;
  systemName: string;
  systemVersion: string;
  totalRamBytes: number;
  usedRamBytes: number;
  freeRamBytes: number;
  freeStorageBytes: number;
  totalStorageBytes: number;
}

/**
 * Lee las capacidades reales del equipo. Todo falla de forma elegante: si el
 * sistema no expone un dato, devolvemos 0 y el resto del flujo continua.
 */
export async function probeDevice(): Promise<DeviceFacts> {
  const [
    model,
    deviceType,
    systemName,
    systemVersion,
    totalRam,
    usedRam,
    freeStorage,
    totalStorage,
  ] = await Promise.all([
    DeviceInfo.getModel(),
    DeviceInfo.getDeviceType(),
    DeviceInfo.getSystemName(),
    DeviceInfo.getSystemVersion(),
    safeNumber(() => DeviceInfo.getTotalMemory()),
    safeNumber(() => DeviceInfo.getUsedMemory()),
    safeNumber(() => DeviceInfo.getFreeDiskStorage()),
    safeNumber(() => DeviceInfo.getTotalDiskCapacity()),
  ]);

  return {
    model: model ?? 'desconocido',
    deviceType: deviceType ?? 'desconocido',
    systemName: systemName ?? '',
    systemVersion: systemVersion ?? '',
    totalRamBytes: totalRam,
    usedRamBytes: usedRam,
    freeRamBytes: Math.max(0, totalRam - usedRam),
    freeStorageBytes: freeStorage,
    totalStorageBytes: totalStorage,
  };
}

/** Convierte los hechos del dispositivo en el perfil que usa la seleccion. */
export function toProfile(facts: DeviceFacts): DeviceProfile {
  return {
    totalRamBytes: facts.totalRamBytes,
    freeStorageBytes: facts.freeStorageBytes,
    usedRamBytes: facts.usedRamBytes,
  };
}

async function safeNumber(fn: () => Promise<number>): Promise<number> {
  try {
    const value = await fn();
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}
