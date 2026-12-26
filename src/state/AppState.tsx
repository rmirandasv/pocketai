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

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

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

  refresh: () => Promise<void>;
  downloadAndUse: (id: ModelId) => Promise<void>;
  selectModel: (id: ModelId) => Promise<void>;
  send: (text: string) => Promise<void>;
  stop: () => Promise<void>;
  clearChat: () => void;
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

  const engineRef = useRef<OnDeviceEngine | null>(null);
  const abortRef = useRef(false);
  // Refs para que los callbacks no dependan de valores capturados old.
  const factsRef = useRef<DeviceFacts | null>(null);
  const downloadedRef = useRef<Partial<Record<ModelId, boolean>>>({});
  const activeModelRef = useRef<OnDeviceModel | null>(null);
  const selectionRef = useRef<Selection | null>(null);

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

      try {
        const result = await current.chat(history, {
          onToken: token => {
            if (abortRef.current) {
              return;
            }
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
      }
    },
    [messages],
  );

  const stop = useCallback(async () => {
    abortRef.current = true;
    await engineRef.current?.stop();
    setStreaming(false);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    setError(null);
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
