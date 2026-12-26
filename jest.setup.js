/**
 * Los modulos nativos no existen en el entorno de test: los simulamos para
 * que la logica de la app se pueda ejercitar sin un telefono.
 */

jest.mock('react-native-safe-area-context', () => {
  const inset = {top: 0, right: 0, bottom: 0, left: 0};
  const passthrough = ({children}: {children: unknown}) => children;
  return {
    SafeAreaProvider: passthrough,
    SafeAreaView: passthrough,
    SafeAreaConsumer: ({children}: {children: (i: unknown) => unknown}) =>
      children(inset),
    useSafeAreaInsets: () => inset,
    useSafeAreaFrame: () => inset,
    initialWindowMetrics: {insets: inset, frame: {x: 0, y: 0, width: 0, height: 0}},
  };
});

jest.mock('llama.rn', () => ({
  initLlama: jest.fn(async () => ({
    contextId: 1,
    model: {desc: 'mock', is_hybrid: false, chatTemplates: {}},
    devices: ['CPU'],
    gpu: false,
    reasonNoGPU: 'mock',
    systemInfo: 'mock',
    completion: jest.fn(async () => ({content: 'respuesta mock'})),
    stopCompletion: jest.fn(async () => undefined),
    release: jest.fn(async () => undefined),
    bench: jest.fn(async () => ({speedTg: 42, nGpuLayers: 0})),
    getFormattedChat: jest.fn(async () => ({prompt: '', type: 'jinja'})),
  })),
  getBackendDevicesInfo: jest.fn(async () => [
    {backend: 'CPU', type: 'CPU', deviceName: 'mock', maxMemorySize: 0},
  ]),
  releaseAllLlama: jest.fn(async () => undefined),
  addNativeLogListener: jest.fn(() => undefined),
  toggleNativeLog: jest.fn(async () => undefined),
  setContextLimit: jest.fn(async () => undefined),
  loadLlamaModelInfo: jest.fn(async () => ({})),
}));

jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: {
      DocumentDir: '/tmp/documents',
      CacheDir: '/tmp/cache',
      DownloadDir: '/tmp/downloads',
      TemporaryDir: '/tmp',
    },
    exists: jest.fn(async () => false),
    read: jest.fn(async () => new Uint8Array([0x47, 0x47, 0x55, 0x46])),
    stat: jest.fn(async () => ({size: 0})),
    unlink: jest.fn(async () => undefined),
    mkdir: jest.fn(async () => undefined),
    readFile: jest.fn(async () => ''),
    writeFile: jest.fn(async () => 0),
    hash: jest.fn(async () => 'sha256-mock'),
    ls: jest.fn(async () => []),
  },
  config: jest.fn(() => ({
    fetch: jest.fn(async () => ({ok: true, status: 200, info: () => ({status: 200})})),
  })),
}));

jest.mock('react-native-device-info', () => ({
  getModel: jest.fn(async () => 'Pixel de prueba'),
  getDeviceType: jest.fn(async () => 'Phone'),
  getSystemName: jest.fn(async () => 'Android'),
  getSystemVersion: jest.fn(async () => '17'),
  getTotalMemory: jest.fn(async () => 8 * 1024 ** 3),
  getUsedMemory: jest.fn(async () => 2 * 1024 ** 3),
  getFreeDiskStorage: jest.fn(async () => 20 * 1024 ** 3),
  getTotalDiskCapacity: jest.fn(async () => 128 * 1024 ** 3),
}));

// --- Voz (sherpa-onnx) -------------------------------------------------

jest.mock('react-native-sherpa-onnx', () => ({
  fileModelPath: (path: string) => ({type: 'file', path}),
  autoModelPath: (path: string) => ({type: 'auto', path}),
  assetModelPath: (path: string) => ({type: 'asset', path}),
  listModelsAtPath: jest.fn(async () => []),
  resolveModelPath: jest.fn(async (config: {path: string}) => config.path),
  testSherpaInit: jest.fn(async () => 'mock'),
}));

jest.mock('react-native-sherpa-onnx/audio', () => ({
  createPcmLiveStream: jest.fn(() => ({
    start: jest.fn(async () => undefined),
    stop: jest.fn(async () => undefined),
    onData: jest.fn(() => () => undefined),
    onError: jest.fn(() => () => undefined),
  })),
}));

jest.mock('react-native-sherpa-onnx/stt', () => ({
  createSTT: jest.fn(async () => ({
    instanceId: 'mock-stt',
    transcribeFile: jest.fn(async () => ({
      text: '',
      tokens: [],
      timestamps: [],
      lang: '',
      emotion: '',
      event: '',
      durations: [],
    })),
    transcribeSamples: jest.fn(async () => ({
      text: '',
      tokens: [],
      timestamps: [],
      lang: '',
      emotion: '',
      event: '',
      durations: [],
    })),
    setConfig: jest.fn(async () => undefined),
    destroy: jest.fn(async () => undefined),
  })),
  detectSttModel: jest.fn(async () => ({success: true, detectedModels: []})),
}));

jest.mock('react-native-sherpa-onnx/tts', () => ({
  createTTS: jest.fn(async () => ({
    instanceId: 'mock-tts',
    generateSpeech: jest.fn(async () => ({samples: [], sampleRate: 22050})),
    generateSpeechWithTimestamps: jest.fn(async () => ({
      samples: [],
      sampleRate: 22050,
      subtitles: [],
    })),
    updateParams: jest.fn(async () => ({success: true, detectedModels: []})),
    getModelInfo: jest.fn(async () => ({})),
    getSampleRate: jest.fn(async () => 22050),
    getNumSpeakers: jest.fn(async () => 1),
    destroy: jest.fn(async () => undefined),
  })),
  createStreamingTTS: jest.fn(async () => ({
    instanceId: 'mock-stream-tts',
    generateSpeechStream: jest.fn(async () => ({})),
    cancelSpeechStream: jest.fn(async () => undefined),
    startPcmPlayer: jest.fn(async () => undefined),
    writePcmChunk: jest.fn(async () => undefined),
    stopPcmPlayer: jest.fn(async () => undefined),
    getModelInfo: jest.fn(async () => ({})),
    getSampleRate: jest.fn(async () => 22050),
    getNumSpeakers: jest.fn(async () => 1),
    destroy: jest.fn(async () => undefined),
  })),
  detectTtsModel: jest.fn(async () => ({success: true, detectedModels: []})),
}));

jest.mock('react-native-sherpa-onnx/extraction', () => ({
  extractArchive: jest.fn(async () => ({success: true, path: '/tmp/models/voice'})),
  getBundledArchives: jest.fn(async () => []),
  listBundledArchives: jest.fn(async () => []),
}));

// El modulo nativo de TTS no existe fuera de Android: se devuelve null para
// que la app caiga en el modo sin voz del sistema.
jest.mock('./src/native/NativeTts', () => ({__esModule: true, default: null}));
