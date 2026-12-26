import React, {useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {useApp} from '../state/AppState';
import {palette, radius, space} from './theme';

export function ChatScreen({onOpenModels}: {onOpenModels: () => void}) {
  const {
    messages,
    streaming,
    status,
    activeModel,
    lastSpeed,
    error,
    send,
    stop,
    clearChat,
  } = useApp();
  const [input, setInput] = useState('');

  const engineReady = status === 'ready';

  const onSend = async () => {
    const text = input.trim();
    if (!text || streaming || !engineReady) {
      return;
    }
    setInput('');
    await send(text);
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title}>Chat local</Text>
          <Text style={styles.subtitle}>
            {status === 'loading'
              ? 'Cargando modelo...'
              : status === 'ready'
              ? `${activeModel?.label ?? 'modelo'} · ${lastSpeed
                    ? `${lastSpeed.toFixed(1)} tok/s`
                    : 'listo'}`
              : 'Sin modelo cargado'}
          </Text>
        </View>
        {messages.length > 0 && (
          <Pressable onPress={clearChat} style={styles.ghostButton}>
            <Text style={styles.ghostButtonText}>Limpiar</Text>
          </Pressable>
        )}
      </View>

      {status !== 'ready' && (
        <Pressable style={styles.banner} onPress={onOpenModels}>
          <Text style={styles.bannerTitle}>
            {status === 'loading' ? 'Cargando el modelo en memoria...' : 'Necesitas un modelo'}
          </Text>
          <Text style={styles.bannerText}>
            {status === 'loading'
              ? 'El GGUF se lee del almacenamiento: la primera vez tarda unos segundos.'
              : 'Toca aqui para elegir y descargar el modelo que mejor encaja con tu equipo.'}
          </Text>
          {status === 'loading' && (
            <ActivityIndicator color={palette.accent} style={styles.spinner} />
          )}
        </Pressable>
      )}

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <FlatList
        style={styles.flex}
        data={messages}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>100% en tu dispositivo</Text>
            <Text style={styles.emptyText}>
              Nada sale del telefono. El modelo se descargo una vez y las
              respuestas se generan aqui.
            </Text>
          </View>
        }
        renderItem={({item, index}) => {
          const isUser = item.role === 'user';
          const isLast = index === messages.length - 1;
          return (
            <View
              style={[styles.bubble, isUser ? styles.user : styles.assistant]}>
              <Text style={styles.bubbleText}>{item.content}</Text>
              {isLast && streaming && <Text style={styles.cursor}>▍</Text>}
            </View>
          );
        }}
      />

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder={engineReady ? 'Escribí tu mensaje' : 'Cargá un modelo para empezar'}
          placeholderTextColor={palette.textDim}
          editable={engineReady && !streaming}
          multiline
          onSubmitEditing={onSend}
        />
        {streaming ? (
          <Pressable style={[styles.send, styles.stop]} onPress={stop}>
            <Text style={styles.sendText}>■</Text>
          </Pressable>
        ) : (
          <Pressable
            style={[styles.send, !engineReady && styles.sendDisabled]}
            onPress={onSend}
            disabled={!engineReady}>
            <Text style={styles.sendText}>↑</Text>
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.sm,
  },
  title: {color: palette.text, fontSize: 20, fontWeight: '700'},
  subtitle: {color: palette.textDim, fontSize: 13, marginTop: 2},
  ghostButton: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.border,
  },
  ghostButtonText: {color: palette.textDim, fontSize: 13},
  banner: {
    marginHorizontal: space.md,
    marginBottom: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: palette.accentDim,
    borderWidth: 1,
    borderColor: palette.accent,
  },
  bannerTitle: {color: palette.text, fontWeight: '700', fontSize: 15},
  bannerText: {color: palette.textDim, fontSize: 13, marginTop: 4, lineHeight: 18},
  spinner: {marginTop: space.sm, alignSelf: 'flex-start'},
  errorBox: {
    marginHorizontal: space.md,
    marginBottom: space.sm,
    padding: space.sm,
    borderRadius: radius.sm,
    backgroundColor: '#3A1D22',
    borderWidth: 1,
    borderColor: palette.error,
  },
  errorText: {color: '#FFB3B3', fontSize: 13},
  list: {padding: space.md, gap: space.sm},
  empty: {paddingVertical: space.xl, alignItems: 'center'},
  emptyTitle: {color: palette.text, fontSize: 17, fontWeight: '700'},
  emptyText: {
    color: palette.textDim,
    fontSize: 13,
    textAlign: 'center',
    marginTop: space.sm,
    lineHeight: 19,
    maxWidth: 300,
  },
  bubble: {
    padding: space.md,
    borderRadius: radius.lg,
    maxWidth: '88%',
  },
  user: {alignSelf: 'flex-end', backgroundColor: palette.user},
  assistant: {alignSelf: 'flex-start', backgroundColor: palette.assistant},
  bubbleText: {color: palette.text, fontSize: 15, lineHeight: 21},
  cursor: {color: palette.accent, fontSize: 15},
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    color: palette.text,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 15,
    borderWidth: 1,
    borderColor: palette.border,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {opacity: 0.35},
  stop: {backgroundColor: palette.error},
  sendText: {color: '#04121F', fontSize: 19, fontWeight: '700'},
});
