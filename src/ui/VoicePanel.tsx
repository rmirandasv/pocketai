import React from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';

import {formatBytes} from '../ondevice';
import {useApp} from '../state/AppState';
import {VoiceModelId, VOICE_MODELS, voiceModelById} from '../voice';
import {palette, radius, space} from './theme';

import {VoiceSettings} from './VoiceSettings';

/**
 * Modelos de voz: los que escujan y los que hablan.
 *
 * Se descargan con el mismo mecanismo que los del chat: reanudable, con
 * progreso visible y verificados antes de usarse.
 */
export function VoicePanel() {
  const {
    voiceModelsReady,
    voiceDownload,
    downloadVoice,
    selectVoiceModel,
    sttModelId,
    ttsModelId,
    ttsEngine,
  } = useApp();

  const ids = Object.keys(VOICE_MODELS) as VoiceModelId[];

  return (
    <View>
      <Text style={styles.title}>Voz</Text>
      <Text style={styles.subtitle}>
        Para hablarle a Pocket Zero hace falta un modelo que escuche y, si
        queres que te responda con su propia voz, otro que hable.
      </Text>

      <VoiceSettings />

      {ids.map(id => {
        const model = voiceModelById(id);
        const isDownloaded = Boolean(voiceModelsReady[id]);
        const isDownloading = voiceDownload?.modelId === id;
        const inUse =
          model.kind === 'stt'
            ? sttModelId === id
            : ttsModelId === id && ttsEngine === 'piper';

        return (
          <View
            key={id}
            style={[styles.card, inUse && styles.cardActive]}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>{model.label}</Text>
              <View style={styles.tag}>
                <Text style={styles.tagText}>
                  {model.kind === 'stt' ? 'escucha' : 'habla'}
                </Text>
              </View>
              {inUse && (
                <View style={[styles.tag, styles.tagOk]}>
                  <Text style={[styles.tagText, styles.tagTextOk]}>en uso</Text>
                </View>
              )}
            </View>

            <Text style={styles.cardDescription}>{model.description}</Text>

            <View style={styles.metaRow}>
              <Text style={styles.meta}>
                {formatBytes(model.approxBytes)} · {model.language}
              </Text>
              <Text style={styles.meta}>{model.license}</Text>
            </View>

            {model.notes && <Text style={styles.notes}>{model.notes}</Text>}

            <View style={styles.actions}>
              {isDownloading ? (
                <View style={styles.progressRow}>
                  <ActivityIndicator color={palette.accent} />
                  <Text style={styles.progressText}>
                    {formatBytes(voiceDownload.receivedBytes)} de{' '}
                    {formatBytes(voiceDownload.totalBytes)}
                  </Text>
                </View>
              ) : isDownloaded ? (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => selectVoiceModel(id)}>
                  <Text style={styles.primaryButtonText}>Usar este modelo</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => downloadVoice(id)}>
                  <Text style={styles.primaryButtonText}>
                    {`Descargar (${formatBytes(model.approxBytes)})`}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {color: palette.text, fontSize: 20, fontWeight: '700', marginBottom: space.xs},
  subtitle: {
    color: palette.textDim,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: space.md,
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
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    marginTop: space.sm,
  },
  meta: {color: palette.textDim, fontSize: 11},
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
  primaryButtonText: {color: '#04121F', fontWeight: '700', fontSize: 14},
});
