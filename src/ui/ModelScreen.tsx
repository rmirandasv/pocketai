import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  MODELS,
  ModelId,
  RAM_HEADROOM,
  STORAGE_HEADROOM,
  formatBytes,
} from '../ondevice';
import {useApp} from '../state/AppState';
import {palette, radius, space} from './theme';

import {VoicePanel} from './VoicePanel';

export function ModelScreen() {
  const {
    facts,
    selection,
    activeModel,
    status,
    download,
    downloaded,
    downloadAndUse,
    selectModel,
  } = useApp();

  const totalRam = facts?.totalRamBytes ?? 0;
  const freeStorage = facts?.freeStorageBytes ?? 0;

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}>
      <Text style={styles.title}>Modelos</Text>

      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>Tu equipo</Text>
        <Text style={styles.summaryLine}>
          {facts?.model ?? '...'} · {formatBytes(totalRam)} de RAM
        </Text>
        <Text style={styles.summaryLine}>
          {formatBytes(freeStorage)} libres en disco
        </Text>
        {selection && (
          <Text style={styles.summaryRecommend}>
            Recomendado: {selection.model.label} — {selection.reason}
          </Text>
        )}
      </View>

      {(Object.keys(MODELS) as ModelId[]).map(id => {
        const model = MODELS[id];
        const ramNeeded = model.approxBytes * RAM_HEADROOM;
        const storageNeeded = model.approxBytes * STORAGE_HEADROOM;
        const fitsRam = totalRam === 0 || totalRam >= ramNeeded;
        const fitsStorage = freeStorage === 0 || freeStorage >= storageNeeded;
        const fits = fitsRam && fitsStorage;
        const isDownloaded = Boolean(downloaded[id]);
        const isActive = activeModel?.id === id;
        const isRecommended = selection?.model.id === id;
        const isDownloading = download?.modelId === id;

        return (
          <View
            key={id}
            style={[
              styles.card,
              isActive && styles.cardActive,
              isRecommended && styles.cardRecommended,
            ]}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>{model.label}</Text>
              {isRecommended && (
                <View style={styles.tag}>
                  <Text style={styles.tagText}>recomendado</Text>
                </View>
              )}
              {isActive && (
                <View style={[styles.tag, styles.tagOk]}>
                  <Text style={[styles.tagText, styles.tagTextOk]}>en uso</Text>
                </View>
              )}
            </View>

            <Text style={styles.cardDescription}>{model.description}</Text>

            <View style={styles.metaGrid}>
              <Meta label="params" value={model.params} />
              <Meta label="cuant" value={model.quant} />
              <Meta label="descarga" value={formatBytes(model.approxBytes)} />
              <Meta
                label="contexto"
                value={`${Math.round(model.contextLength / 1024)}K`}
              />
              <Meta
                label="entrada"
                value={model.modalities.join(' + ')}
              />
              <Meta label="RAM" value={formatBytes(ramNeeded)} />
            </View>

            {!fits && (
              <Text style={styles.warnText}>
                No entra en este equipo:{' '}
                {!fitsRam
                  ? `hacen falta ~${formatBytes(ramNeeded)} de RAM`
                  : `hacen falta ~${formatBytes(storageNeeded)} libres`}
                .
              </Text>
            )}

            {model.notes && <Text style={styles.notes}>{model.notes}</Text>}

            <View style={styles.actions}>
              {isDownloading ? (
                <View style={styles.progressRow}>
                  <ActivityIndicator color={palette.accent} />
                  <Text style={styles.progressText}>
                    {formatBytes(download.receivedBytes)} de{' '}
                    {formatBytes(download.totalBytes)}
                  </Text>
                </View>
              ) : isDownloaded ? (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => selectModel(id)}
                  disabled={status === 'loading'}>
                  <Text style={styles.primaryButtonText}>
                    {isActive ? 'Recargar' : 'Usar este modelo'}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  style={[styles.primaryButton, !fits && styles.buttonMuted]}
                  onPress={() => downloadAndUse(id)}>
                  <Text style={styles.primaryButtonText}>
                    Descargar ({formatBytes(model.approxBytes)})
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}

      <VoicePanel />

      <Text style={styles.footer}>
        Los pesos se guardan en el almacenamiento de la app. La descarga se
        puede reanudar si se corta la conexion.
      </Text>
    </ScrollView>
  );
}

function Meta({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  content: {padding: space.md, paddingBottom: space.xl},
  title: {color: palette.text, fontSize: 20, fontWeight: '700', marginBottom: space.md},
  summary: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: space.md,
  },
  summaryTitle: {color: palette.text, fontWeight: '700', fontSize: 15},
  summaryLine: {color: palette.textDim, fontSize: 13, marginTop: 4},
  summaryRecommend: {
    color: palette.accent,
    fontSize: 13,
    marginTop: space.sm,
    lineHeight: 18,
  },
  card: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: space.md,
  },
  cardActive: {borderColor: palette.ok},
  cardRecommended: {borderColor: palette.accent},
  cardHead: {flexDirection: 'row', alignItems: 'center', gap: space.sm},
  cardTitle: {color: palette.text, fontSize: 16, fontWeight: '700'},
  tag: {
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: palette.accentDim,
  },
  tagOk: {backgroundColor: '#123528'},
  tagText: {color: palette.accent, fontSize: 11},
  tagTextOk: {color: palette.ok},
  cardDescription: {
    color: palette.textDim,
    fontSize: 13,
    lineHeight: 19,
    marginTop: space.xs,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: space.md,
    gap: space.md,
  },
  meta: {minWidth: 84},
  metaLabel: {color: palette.textDim, fontSize: 11, textTransform: 'uppercase'},
  metaValue: {color: palette.text, fontSize: 13, fontWeight: '600', marginTop: 2},
  warnText: {color: palette.warn, fontSize: 12, marginTop: space.sm, lineHeight: 17},
  notes: {color: palette.textDim, fontSize: 11, marginTop: space.sm, fontStyle: 'italic'},
  actions: {marginTop: space.md},
  progressRow: {flexDirection: 'row', alignItems: 'center', gap: space.sm},
  progressText: {color: palette.textDim, fontSize: 13},
  primaryButton: {
    backgroundColor: palette.accent,
    borderRadius: radius.sm,
    paddingVertical: space.sm,
    alignItems: 'center',
  },
  buttonMuted: {opacity: 0.5},
  primaryButtonText: {color: '#04121F', fontWeight: '700', fontSize: 14},
  footer: {
    color: palette.textDim,
    fontSize: 12,
    lineHeight: 17,
    marginTop: space.sm,
  },
});
