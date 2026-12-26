import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ChatMessage,
  DeviceFacts,
  EngineError,
  ModelId,
  OnDeviceEngine,
  OnDeviceModel,
  Selection,
  downloadModel,
  DownloadProgress,
  isModelDownloaded,
  modelById,
  modelFilePath,
  MODELS,
  nextFallback,
  pickModel,
  probeDevice,
  readSettings,
  toProfile,
  writeSettings,
} from '../ondevice';

import {
  MicPermissionState,
  PiperOutput,
  SystemTtsOutput,
  SystemVoice,
  VoiceController,
  VoiceDownloadProgress,
  VoiceModelId,
  VoiceStatus,
  VoiceStt,
  VOICE_MODELS,
  checkMicPermission,
  downloadVoiceModel,
  isVoiceModelReady,
  openAppSettings,
  pickVoiceModel,
  requestMicPermission,
  listSystemVoices,
  resolveVoiceModelDir,
  voiceModelById,
} from '../voice';

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

export type TtsEngine = 'system' | 'piper';

interface AppContextValue {
  facts: DeviceFacts | null;
  selection: Selection | null;
  activeModel: OnDeviceModel | null;
  engine: OnDeviceEngine | null;
  status: EngineStatus;
  error: string | null;
  download: DownloadProgress | null;
  downloaded: Partial<Record<ModelId, boolean>>;
  messages: ChatMessage[];
  streaming: boolean;
  lastSpeed: number | null;

  // Voz
  voiceStatus: VoiceStatus;
  voiceLevel: number;
  voiceError: string | null;
  voiceEnabled: boolean;
  micPermission: MicPermissionState;
  sttModelId: VoiceModelId | null;
  ttsModelId: VoiceModelId | null;
  ttsEngine: TtsEngine;
  voiceModelsReady: Partial<Record<VoiceModelId, boolean>>;
  voiceDownload: VoiceDownloadProgress | null;
  systemVoices: SystemVoice[];

  refresh: () => Promise<void>;
  downloadAndUse: (id: ModelId) => Promise<void>;
  selectModel: (id: ModelId) => Promise<void>;
  send: (text: string) => Promise<void>;
  stop: () => Promise<void>;
  clearChat: () => void;

  startVoiceRecording: () => Promise<void>;
  stopVoiceRecording: () => Promise<void>;
  stopVoice: () => Promise<void>;
  downloadVoice: (id: VoiceModelId) => Promise<void>;
  selectVoiceModel: (id: VoiceModelId) => Promise<void>;
  setTtsEngine: (engine: TtsEngine) => Promise<void>;
  setVoiceEnabled: (enabled: boolean) => Promise<void>;
  openMicSettings: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp debe usarse dentro de AppProvider');
  }
  return ctx;
}

const SYSTEM_PROMPT =
  'Eres un asistente que corre completamente en el dispositivo del usuario. ' +
  'Responde en el idioma del usuario, de forma directa y breve.';

const ALL_MODEL_IDS = Object.keys(MODELS) as ModelId[];

const ALL_VOICE_MODEL_IDS = Object.keys(VOICE_MODELS) as VoiceModelId[];

export function AppProvider({children}: {children: React.ReactNode}) {
  const [facts, setFacts] = useState<DeviceFacts | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [activeModel, setActiveModel] = useState<OnDeviceModel | null>(null);
  const [engine, setEngine] = useState<OnDeviceEngine | null>(null);
  const [status, setStatus] = useState<EngineStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<DownloadProgress | null>(null);
  const [downloaded, setDownloaded] = useState<Partial<Record<ModelId, boolean>>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [lastSpeed, setLastSpeed] = useState<number | null>(null);

  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle');
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabledState] = useState(false);
  const [micPermission, setMicPermission] = useState<MicPermissionState>('unknown');
  const [sttModelId, setSttModelId] = useState<VoiceModelId | null>(null);
  const [ttsModelId, setTtsModelId] = useState<VoiceModelId | null>(null);
  const [ttsEngine, setTtsEngineState] = useState<TtsEngine>('system');
  const [voiceModelsReady, setVoiceModelsReady] = useState<
    Partial<Record<VoiceModelId, boolean>>
  >({});
  const [voiceDownload, setVoiceDownload] = useState<VoiceDownloadProgress | null>(
    null,
  );
  const [systemVoices, setSystemVoices] = useState<SystemVoice[]>([]);

  const engineRef = useRef<OnDeviceEngine | null>(null);
  const abortRef = useRef(false);
  const factsRef = useRef<DeviceFacts | null>(null);
  const downloadedRef = useRef<Partial<Record<ModelId, boolean>>>({});
  const activeModelRef = useRef<OnDeviceModel | null>(null);
  const selectionRef = useRef<Selection | null>(null);
  const voiceRef = useRef<VoiceController | null>(null);
  const sendRef = useRef<(text: string) => Promise<void>>(async () => undefined);
  const sttModelIdRef = useRef<VoiceModelId | null>(null);
  const ttsModelIdRef = useRef<VoiceModelId | null>(null);
  const ttsEngineRef = useRef<TtsEngine>('system');
  const voiceEnabledRef = useRef(false);

  const loadEngine = useCallback(async (id: ModelId) => {
    setStatus('loading');
    setError(null);

    const attempt = async (candidate: ModelId): Promise<OnDeviceEngine> => {
      const loaded = await OnDeviceEngine.load({
        modelPath: modelFilePath(candidate),
        contextLength: contextFor(candidate),
        lowMemory: (factsRef.current?.totalRamBytes ?? 0) < 8 * 1024 * 1024 * 1024,
        hybrid: candidate.startsWith('qwen3.5'),
      });
      activeModelRef.current = modelById(candidate);
      setActiveModel(modelById(candidate));
      return loaded;
    };

    try {
      const loaded = await attempt(id);
      engineRef.current = loaded;
      setEngine(loaded);
      setStatus('ready');
      return true;
    } catch (e) {
      // Si el modelo no carga (por ejemplo, arquitectura hibrida no soportada
      // por el llama.cpp empaquetado) probamos con el siguiente de la cadena.
      let candidate = nextFallback(id);
      while (candidate) {
        if (downloadedRef.current[candidate]) {
          try {
            const loaded = await attempt(candidate);
            engineRef.current = loaded;
            setEngine(loaded);
            setStatus('ready');
            setError(
              `${modelById(id).label} no cargo en este equipo; se uso ${modelById(
                candidate,
              ).label} en su lugar.`,
            );
            return true;
          } catch {
            // seguimos con el siguiente
          }
        }
        candidate = nextFallback(candidate);
      }

      setStatus('error');
      setError(
        e instanceof EngineError
          ? e.message
          : `No se pudo cargar el modelo: ${String(e)}`,
      );
      return false;
    }
  }, []);

  const refresh = useCallback(async () => {
    const deviceFacts = await probeDevice();
    factsRef.current = deviceFacts;
    setFacts(deviceFacts);

    const settings = await readSettings();
    const computed = pickModel(toProfile(deviceFacts));
    selectionRef.current = computed;
    setSelection(computed);

    const next: Partial<Record<ModelId, boolean>> = {};
    for (const id of ALL_MODEL_IDS) {
      next[id] = await isModelDownloaded(id);
    }
    downloadedRef.current = next;
    setDownloaded(next);

    // Voz: que modelos hay listos y cual usar por defecto.
    const voiceReady: Partial<Record<VoiceModelId, boolean>> = {};
    for (const id of ALL_VOICE_MODEL_IDS) {
      voiceReady[id] = await isVoiceModelReady(id);
    }
    setVoiceModelsReady(voiceReady);

    const profile = toProfile(deviceFacts);
    const sttChoice = pickVoiceModel(profile, 'stt');
    const ttsChoice = pickVoiceModel(profile, 'tts');

    const stt = settings.sttModelId ?? sttChoice.model.id;
    const tts = settings.ttsModelId ?? ttsChoice.model.id;
    sttModelIdRef.current = stt;
    ttsModelIdRef.current = tts;
    setSttModelId(stt);
    setTtsModelId(tts);

    const engineChoice = settings.ttsEngine ?? 'system';
    ttsEngineRef.current = engineChoice;
    setTtsEngineState(engineChoice);

    const enabled = settings.voiceEnabled ?? false;
    voiceEnabledRef.current = enabled;
    setVoiceEnabledState(enabled);

    setMicPermission(await checkMicPermission());

    const preferred: ModelId | undefined =
      settings.pinnedModelId ?? computed.model.id;

    if (next[preferred]) {
      await loadEngine(preferred);
    } else {
      setStatus('idle');
      activeModelRef.current = null;
      setActiveModel(null);
    }
  }, [loadEngine]);
  const selectModel = useCallback(
    async (id: ModelId) => {
      await loadEngine(id);
      await writeSettings({
        pinnedModelId: id,
        autoModelId: selectionRef.current?.model.id,
      });
    },
    [loadEngine],
  );

  const downloadAndUse = useCallback(
    async (id: ModelId) => {
      const model = modelById(id);
      setDownload({
        modelId: id,
        receivedBytes: 0,
        totalBytes: model.approxBytes,
      });
      setError(null);
      try {
        await downloadModel(model, progress => setDownload(progress));
        const next = {...downloadedRef.current, [id]: true};
        downloadedRef.current = next;
        setDownloaded(next);
        setDownload(null);
        await selectModel(id);
      } catch (e) {
        setDownload(null);
        setError(String(e));
      }
    },
    [selectModel],
  );

  const send = useCallback(
    async (text: string) => {
      const current = engineRef.current;
      if (!current || !text.trim()) {
        return;
      }

      const history: ChatMessage[] = [
        {role: 'system', content: SYSTEM_PROMPT},
        ...messages,
        {role: 'user', content: text},
      ];

      setMessages(prev => [
        ...prev,
        {role: 'user', content: text},
        {role: 'assistant', content: ''},
      ]);
      setStreaming(true);
      abortRef.current = false;

      const assistantIndex = messages.length + 1;

      // La voz escucha la misma respuesta que el chat de texto.
      voiceRef.current?.beginAssistant();

      try {
        const result = await current.chat(history, {
          onToken: token => {
            if (abortRef.current) {
              return;
            }
            voiceRef.current?.pushToken(token);
            setMessages(prev => {
              const copy = [...prev];
              const target = copy[assistantIndex];
              if (!target) {
                return prev;
              }
              copy[assistantIndex] = {...target, content: target.content + token};
              return copy;
            });
          },
        });

        if (!abortRef.current) {
          setLastSpeed(result.tokensPerSecond);
          await writeSettings({
            pinnedModelId: activeModelRef.current?.id,
            autoModelId: selectionRef.current?.model.id,
            lastTokensPerSecond: result.tokensPerSecond,
          });
        }
      } catch (e) {
        setError(String(e));
      } finally {
        setStreaming(false);
        const controller = voiceRef.current;
        if (controller) {
          controller.finishAssistant().catch(() => undefined);
        }
      }
    },
    [messages],
  );

  sendRef.current = send;

  const stop = useCallback(async () => {
    abortRef.current = true;
    await engineRef.current?.stop();
    setStreaming(false);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    setError(null);
  }, []);

  // --- Voz -------------------------------------------------------------

  const startVoiceRecording = useCallback(async () => {
    const controller = voiceRef.current;
    if (!controller || voiceStatus !== 'idle') {
      return;
    }

    try {
      const permission = await requestMicPermission();
      setMicPermission(permission);
      if (permission !== 'granted') {
        setVoiceError(
          permission === 'blocked'
            ? 'El microfono esta bloqueado. Activalo en Ajustes del telefono.'
            : 'Pocket Zero necesita el microfono para escucharte.',
        );
        return;
      }

      setVoiceError(null);
      if (!voiceEnabledRef.current) {
        voiceEnabledRef.current = true;
        setVoiceEnabledState(true);
        await writeSettings({voiceEnabled: true});
      }
      await controller.startRecording();
    } catch (e) {
      setVoiceError(`No se pudo empezar a grabar: ${String(e)}`);
    }
  }, [voiceStatus]);

  const stopVoiceRecording = useCallback(async () => {
    await voiceRef.current?.stopRecording();
  }, []);

  const stopVoice = useCallback(async () => {
    abortRef.current = true;
    try {
      await engineRef.current?.stop();
      await voiceRef.current?.stop();
    } catch (e) {
      setVoiceError(`No se pudo detener la voz: ${String(e)}`);
    }
    setStreaming(false);
  }, []);

  const downloadVoice = useCallback(async (id: VoiceModelId) => {
    const model = voiceModelById(id);
    setVoiceDownload({
      modelId: id,
      receivedBytes: 0,
      totalBytes: model.approxBytes,
    });
    setVoiceError(null);
    try {
      await downloadVoiceModel(model, progress => setVoiceDownload(progress));
      setVoiceModelsReady(prev => ({...prev, [id]: true}));
      setVoiceDownload(null);
    } catch (e) {
      setVoiceDownload(null);
      setVoiceError(String(e));
    }
  }, []);

  const selectVoiceModel = useCallback(async (id: VoiceModelId) => {
    const model = voiceModelById(id);
    try {
      if (model.kind === 'stt') {
        sttModelIdRef.current = id;
        setSttModelId(id);
        await writeSettings({sttModelId: id});
      } else {
        ttsModelIdRef.current = id;
        setTtsModelId(id);
        await writeSettings({ttsModelId: id});
      }
    } catch (e) {
      setVoiceError(`No se pudo guardar la eleccion de voz: ${String(e)}`);
      return;
    }
    await voiceRef.current?.invalidate();
  }, []);

  const setTtsEngine = useCallback(async (next: TtsEngine) => {
    try {
      ttsEngineRef.current = next;
      setTtsEngineState(next);
      await writeSettings({ttsEngine: next});
    } catch (e) {
      setVoiceError(`No se pudo guardar el motor de voz: ${String(e)}`);
    }
    await voiceRef.current?.invalidate();
    setSystemVoices(await listSystemVoices());
  }, []);

  const setVoiceEnabled = useCallback(async (enabled: boolean) => {
    voiceEnabledRef.current = enabled;
    setVoiceEnabledState(enabled);
    try {
      await writeSettings({voiceEnabled: enabled});
    } catch (e) {
      setVoiceError(`No se pudo guardar el ajuste de voz: ${String(e)}`);
    }
    if (!enabled) {
      await voiceRef.current?.stop();
    }
  }, []);

  const openMicSettings = useCallback(async () => {
    try {
      await openAppSettings();
    } catch (e) {
      setVoiceError(`No se pudieron abrir los ajustes: ${String(e)}`);
    }
  }, []);

  // El orquestador de voz vive una vez y es el dueno de la maquina de
  // estados: nadie mas captura audio ni habla.
  useEffect(() => {
    const controller = new VoiceController({
      loadStt: async () => {
        const id = sttModelIdRef.current;
        if (!id) {
          return null;
        }
        const dir = await resolveVoiceModelDir(id);
        if (!dir) {
          return null;
        }
        return VoiceStt.load(voiceModelById(id), dir);
      },
      loadOutput: async () => {
        if (!voiceEnabledRef.current) {
          return null;
        }
        if (ttsEngineRef.current === 'piper') {
          const id = ttsModelIdRef.current;
          if (id) {
            const dir = await resolveVoiceModelDir(id);
            if (dir) {
              try {
                return await PiperOutput.create(voiceModelById(id), dir);
              } catch {
                // si Piper no carga, se usa la voz del sistema
              }
            }
          }
        }
        return SystemTtsOutput.create();
      },
      sendText: async (text: string) => {
        await sendRef.current(text);
      },
      onStatus: setVoiceStatus,
      onLevel: setVoiceLevel,
      onError: setVoiceError,
    });
    voiceRef.current = controller;

    return () => {
      controller.dispose().catch(() => undefined);
      voiceRef.current = null;
    };
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const value = useMemo<AppContextValue>(
    () => ({
      facts,
      selection,
      activeModel,
      engine,
      status,
      error,
      download,
      downloaded,
      messages,
      streaming,
      lastSpeed,
      refresh,
      downloadAndUse,
      selectModel,
      send,
      stop,
      clearChat,
      voiceStatus,
      voiceLevel,
      voiceError,
      voiceEnabled,
      micPermission,
      sttModelId,
      ttsModelId,
      ttsEngine,
      voiceModelsReady,
      voiceDownload,
      systemVoices,
      startVoiceRecording,
      stopVoiceRecording,
      stopVoice,
      downloadVoice,
      selectVoiceModel,
      setTtsEngine,
      setVoiceEnabled,
      openMicSettings,
    }),
    [
      facts,
      selection,
      activeModel,
      engine,
      status,
      error,
      download,
      downloaded,
      messages,
      streaming,
      lastSpeed,
      refresh,
      downloadAndUse,
      selectModel,
      send,
      stop,
      clearChat,
      voiceStatus,
      voiceLevel,
      voiceError,
      voiceEnabled,
      micPermission,
      sttModelId,
      ttsModelId,
      ttsEngine,
      voiceModelsReady,
      voiceDownload,
      systemVoices,
      startVoiceRecording,
      stopVoiceRecording,
      stopVoice,
      downloadVoice,
      selectVoiceModel,
      setTtsEngine,
      setVoiceEnabled,
      openMicSettings,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/**
 * La ventana de contexto se limita segun la RAM: en un equipo de 6 GB
 * reservar 128K de contexto seria pedir RAM que no existe.
 */
function contextFor(id: ModelId): number {
  if (id.startsWith('qwen3.5')) {
    return 8192;
  }
  return 4096;
}
