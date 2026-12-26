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
