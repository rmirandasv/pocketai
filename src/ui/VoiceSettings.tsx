import React from 'react';
import {Pressable, StyleSheet, Switch, Text, View} from 'react-native';

import {useApp} from '../state/AppState';
import {palette, radius, space} from './theme';

/**
 * Ajustes de voz: si el asistente responde en voz y con que motor.
 *
 * La voz del sistema es la que no pesa nada, pero solo sirve si el
 * telefono tiene una voz que funcione sin conexion: por eso el panel
 * avisa cuando no hay ninguna disponible.
 */
export function VoiceSettings() {
  const {
    voiceEnabled,
    setVoiceEnabled,
    ttsEngine,
    setTtsEngine,
    systemVoices,
    ttsModelId,
    sttModelId,
  } = useApp();

  const offlineSpanish = systemVoices.filter(
    voice => !voice.requiresNetwork && voice.locale.toLowerCase().startsWith('es'),
  );

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.title}>El asistente responde en voz</Text>
          <Text style={styles.text}>
            Las respuestas se leen en voz alta. Los datos siguen sin salir del
            telefono.
          </Text>
        </View>
        <Switch
          value={voiceEnabled}
          onValueChange={value => setVoiceEnabled(value)}
          trackColor={{false: palette.border, true: palette.accentDim}}
          thumbColor={voiceEnabled ? palette.accent : palette.textDim}
        />
      </View>

      <Text style={styles.sectionTitle}>Motor de voz</Text>

      <EngineOption
        label="Voz del telefono"
        detail={
          offlineSpanish.length > 0
            ? `${offlineSpanish.length} voz local en espanol disponible`
            : 'sin voz local en espanol: usaria Piper'
        }
        selected={ttsEngine === 'system'}
        onPress={() => setTtsEngine('system')}
      />
      <EngineOption
        label="Voz Piper (descargada)"
        detail={
          ttsModelId
            ? 'la voz que elegiste, siempre disponible'
            : 'descargala desde Modelos'
        }
        selected={ttsEngine === 'piper'}
        onPress={() => setTtsEngine('piper')}
      />

      {voiceEnabled && ttsEngine === 'system' && offlineSpanish.length === 0 && (
        <Text style={styles.warn}>
          Este telefono no tiene una voz de espanol que funcione sin conexion.
          Para hablar en la calle, elegi la voz Piper.
        </Text>
      )}

      {voiceEnabled && (
        <Text style={styles.foot}>
          {sttModelId
            ? 'Transcripcion lista. Habla y te respondo.'
            : 'Falta el modelo de transcripcion: descargalo desde Modelos.'}
        </Text>
      )}
    </View>
  );
}

function EngineOption({
  label,
  detail,
  selected,
  onPress,
}: {
  label: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.option, selected && styles.optionSelected]}
      onPress={onPress}>
      <View style={[styles.dot, selected && styles.dotSelected]} />
      <View style={styles.flex}>
        <Text style={styles.optionLabel}>{label}</Text>
        <Text style={styles.optionDetail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: space.md,
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: space.md},
  flex: {flex: 1},
  title: {color: palette.text, fontSize: 15, fontWeight: '700'},
  text: {color: palette.textDim, fontSize: 13, marginTop: 4, lineHeight: 19},
  sectionTitle: {
    color: palette.textDim,
    fontSize: 11,
    textTransform: 'uppercase',
    marginTop: space.md,
    marginBottom: space.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: space.sm,
  },
  optionSelected: {borderColor: palette.accent, backgroundColor: palette.accentDim},
  optionLabel: {color: palette.text, fontSize: 14, fontWeight: '600'},
  optionDetail: {color: palette.textDim, fontSize: 12, marginTop: 2},
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.border,
  },
  dotSelected: {backgroundColor: palette.accent},
  warn: {color: palette.warn, fontSize: 12, marginTop: space.sm, lineHeight: 17},
  foot: {color: palette.textDim, fontSize: 12, marginTop: space.sm, lineHeight: 17},
});
