import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {DeviceBackend, formatBytes, listBackends} from '../ondevice';
import {useApp} from '../state/AppState';
import {palette, radius, space} from './theme';

export function DeviceScreen() {
  const {facts, engine, status, lastSpeed, refresh} = useApp();
  const [backends, setBackends] = useState<DeviceBackend[]>([]);
  const [bench, setBench] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    listBackends()
      .then(setBackends)
      .catch(() => undefined);
  }, []);

  const runBench = async () => {
    if (!engine) {
      return;
    }
    setRunning(true);
    const result = await engine.benchmark();
    setBench(result?.tokensPerSecond ?? null);
    setRunning(false);
  };

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}>
      <Text style={styles.title}>Dispositivo</Text>

      <View style={styles.card}>
        <Row label="Modelo" value={facts?.model ?? '...'} />
        <Row label="Sistema" value={`${facts?.systemName ?? ''} ${facts?.systemVersion ?? ''}`} />
        <Row label="Tipo" value={facts?.deviceType || '...'} />
        <Row label="RAM total" value={formatBytes(facts?.totalRamBytes ?? 0)} />
        <Row label="RAM en uso" value={formatBytes(facts?.usedRamBytes ?? 0)} />
        <Row label="RAM libre" value={formatBytes(facts?.freeRamBytes ?? 0)} />
        <Row
          label="Disco libre"
          value={formatBytes(facts?.freeStorageBytes ?? 0)}
        />
      </View>

      <Text style={styles.sectionTitle}>Aceleradores</Text>
      <View style={styles.card}>
        {backends.length === 0 ? (
          <Text style={styles.dim}>No reportados por el runtime.</Text>
        ) : (
          backends.map((b, index) => (
            <Row
              key={`${b.backend}-${b.deviceName}-${index}`}
              label={`${b.type} · ${b.backend}`}
              value={b.deviceName || 'sin nombre'}
            />
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>Rendimiento</Text>
      <View style={styles.card}>
        <Row
          label="Estado del motor"
          value={
            status === 'ready'
              ? 'listo'
              : status === 'loading'
              ? 'cargando'
              : status === 'error'
              ? 'error'
              : 'sin modelo'
          }
        />
        <Row
          label="Velocidad medida"
          value={lastSpeed ? `${lastSpeed.toFixed(1)} tok/s` : 'todavia no'}
        />
        {bench !== null && (
          <Row label="Benchmark del motor" value={`${bench.toFixed(1)} tok/s`} />
        )}

        <Pressable
          style={[styles.button, !engine && styles.buttonMuted]}
          onPress={runBench}
          disabled={!engine || running}>
          {running ? (
            <ActivityIndicator color={palette.accent} />
          ) : (
            <Text style={styles.buttonText}>Correr benchmark</Text>
          )}
        </Pressable>
      </View>

      <Pressable style={styles.refresh} onPress={refresh}>
        <Text style={styles.refreshText}>Releer capacidades</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  content: {padding: space.md, paddingBottom: space.xl},
  title: {color: palette.text, fontSize: 20, fontWeight: '700', marginBottom: space.md},
  sectionTitle: {
    color: palette.textDim,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: space.sm,
    marginBottom: space.sm,
  },
  card: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: space.md,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  rowLabel: {color: palette.textDim, fontSize: 13},
  rowValue: {color: palette.text, fontSize: 13, fontWeight: '600', maxWidth: '55%'},
  dim: {color: palette.textDim, fontSize: 13},
  button: {
    marginTop: space.md,
    backgroundColor: palette.accentDim,
    borderRadius: radius.sm,
    paddingVertical: space.sm,
    alignItems: 'center',
  },
  buttonMuted: {opacity: 0.5},
  buttonText: {color: palette.accent, fontWeight: '700', fontSize: 14},
  refresh: {alignSelf: 'center', padding: space.sm},
  refreshText: {color: palette.textDim, fontSize: 13, textDecorationLine: 'underline'},
});
