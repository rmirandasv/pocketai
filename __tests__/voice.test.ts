import {createPcmLiveStream} from 'react-native-sherpa-onnx/audio';

import {
  MAX_RECORDING_SECONDS,
  SAMPLE_RATE,
  VOICE_MODELS,
  VoiceModelId,
  pickSpanishOfflineVoice,
  pickVoiceModel,
  splitSentences,
  takeReadySentences,
  VoiceController,
  VoiceOutput,
  VoiceStt,
} from '../src/voice';

describe('catalogo de voz', () => {
  it('tiene modelos de STT y de TTS con datos completos', () => {
    const ids = Object.keys(VOICE_MODELS) as VoiceModelId[];
    expect(ids.length).toBeGreaterThan(0);

    for (const id of ids) {
      const model = VOICE_MODELS[id];
      expect(model.downloadUrl).toMatch(/^https:\/\//);
      expect(model.approxBytes).toBeGreaterThan(0);
      expect(model.minTotalRamBytes).toBeGreaterThan(0);
      expect(model.license.length).toBeGreaterThan(0);
      expect(['stt', 'tts']).toContain(model.kind);
    }
  });

  it('elige el modelo de STT segun la RAM del equipo', () => {
    const profile = {
      totalRamBytes: 12 * 1024 ** 3,
      freeStorageBytes: 20 * 1024 ** 3,
      usedRamBytes: 2 * 1024 ** 3,
    };
    const grande = pickVoiceModel(profile, 'stt');
    expect(grande.model.id).toBe('whisper-base');

    const chico = pickVoiceModel(
      {...profile, totalRamBytes: 4 * 1024 ** 3, usedRamBytes: 0},
      'stt',
    );
    expect(chico.model.id).toBe('whisper-tiny');
  });
});

describe('troceado de frases', () => {
  it('parte por punto, interrogacion y exclamacion', () => {
    expect(splitSentences('Hola. Como estas? Todo bien!')).toEqual([
      'Hola.',
      'Como estas?',
      'Todo bien!',
    ]);
  });

  it('no parte en los decimales', () => {
    expect(splitSentences('Son 3.5 grados.')).toEqual(['Son 3.5 grados.']);
  });

  it('no parte en las abreviaturas', () => {
    const partes = splitSentences('Sr. Perez llega. A las 8.');
    expect(partes[0]).toBe('Sr. Perez llega.');
    expect(partes[1]).toBe('A las 8.');
  });

  it('parte las frases demasiado largas por palabras', () => {
    const larga = 'palabra '.repeat(60);
    const partes = splitSentences(larga, 40);
    expect(partes.length).toBeGreaterThan(1);
    partes.forEach(parte => expect(parte.length).toBeLessThanOrEqual(45));
  });

  it('devuelve vacio si no hay texto', () => {
    expect(splitSentences('')).toEqual([]);
    expect(splitSentences('   ')).toEqual([]);
  });

  it('separa lo que ya esta listo de lo que sigue llegando', () => {
    const {ready, rest} = takeReadySentences('Hola. Como estas? Todavia no');
    expect(ready).toEqual(['Hola.', 'Como estas?']);
    expect(rest).toBe('Todavia no');
  });

  it('el resto se le pega al token que sigue', () => {
    const primera = takeReadySentences('Hola. Comme');
    expect(primera.ready).toEqual(['Hola.']);
    const segunda = takeReadySentences(primera.rest + ' esto?');
    expect(segunda.ready).toEqual(['Comme esto?']);
  });
});

describe('voces del sistema', () => {
  it('elige la voz local en espanol de Mexico si esta', () => {
    const voice = pickSpanishOfflineVoice([
      {id: 'a', name: 'a', locale: 'es-ES', quality: 1, latency: 1, requiresNetwork: false},
      {id: 'b', name: 'b', locale: 'es-MX', quality: 1, latency: 1, requiresNetwork: false},
    ]);
    expect(voice?.id).toBe('b');
  });

  it('descarta las voces que necesitan conexion', () => {
    const voice = pickSpanishOfflineVoice([
      {id: 'net', name: 'net', locale: 'es-MX', quality: 1, latency: 1, requiresNetwork: true},
    ]);
    expect(voice).toBeNull();
  });

  it('no hay voz si el sistema no tiene ninguna en espanol', () => {
    const voice = pickSpanishOfflineVoice([
      {id: 'en', name: 'en', locale: 'en-US', quality: 1, latency: 1, requiresNetwork: false},
    ]);
    expect(voice).toBeNull();
  });
});

describe('orquestador de voz', () => {
  const hacerStt = (texto: string) =>
    ({
      transcribe: jest.fn(async () => texto),
      release: jest.fn(async () => undefined),
    }) as unknown as VoiceStt;

  const hacerSalida = () => {
    const speak = jest.fn(async () => undefined);
    const output = {
      id: 'test',
      label: 'test',
      speak,
      stop: jest.fn(async () => undefined),
      release: jest.fn(async () => undefined),
    } as unknown as VoiceOutput;
    return {output, speak};
  };

  let feed: ((samples: Float32Array, rate: number) => void) | null = null;

  beforeEach(() => {
    feed = null;
    jest.mocked(createPcmLiveStream).mockImplementation(() => ({
      start: jest.fn(async () => undefined),
      stop: jest.fn(async () => undefined),
      onData: (callback: (samples: Float32Array, rate: number) => void) => {
        feed = callback;
        return () => {
          feed = null;
        };
      },
      onError: () => () => undefined,
    }));
  });

  it('graba, transcribe y manda el texto al LLM', async () => {
    const sendText = jest.fn(async () => undefined);
    const estados: string[] = [];

    const controller = new VoiceController({
      loadStt: async () => hacerStt('poneme una alarma a las 7'),
      loadOutput: async () => hacerSalida().output,
      sendText,
      onStatus: status => estados.push(status),
    });

    await controller.startRecording();
    expect(controller.isBusy).toBe(true);

    feed?.(new Float32Array([0.1, 0.2, 0.3]), SAMPLE_RATE);
    await controller.stopRecording();

    expect(sendText).toHaveBeenCalledWith('poneme una alarma a las 7');
    expect(estados).toContain('recording');
    expect(estados).toContain('transcribing');

    await controller.dispose();
  });

  it('no manda nada al LLM si no se escucho nada', async () => {
    const sendText = jest.fn(async () => undefined);
    const errores: (string | null)[] = [];

    const controller = new VoiceController({
      loadStt: async () => hacerStt('   '),
      loadOutput: async () => hacerSalida().output,
      sendText,
      onError: error => errores.push(error),
    });

    await controller.startRecording();
    feed?.(new Float32Array([0.1]), SAMPLE_RATE);
    await controller.stopRecording();

    expect(sendText).not.toHaveBeenCalled();
    expect(errores.some(e => e !== null)).toBe(true);

    await controller.dispose();
  });

  it('habla la respuesta por frases y respeta el cancelamiento', async () => {
    const {output, speak} = hacerSalida();
    const controller = new VoiceController({
      loadStt: async () => hacerStt('hola'),
      loadOutput: async () => output,
      sendText: async () => undefined,
    });

    controller.beginAssistant();
    controller.pushToken('Hola. ');
    controller.pushToken('Como estas?');
    await controller.finishAssistant();

    expect(speak).toHaveBeenCalledWith('Hola.');
    expect(speak).toHaveBeenCalledWith('Como estas?');

    await controller.dispose();
  });

  it('corta la cola de frases cuando se cancela la voz', async () => {
    const {output, speak} = hacerSalida();
    const controller = new VoiceController({
      loadStt: async () => hacerStt('hola'),
      loadOutput: async () => output,
      sendText: async () => undefined,
    });

    controller.beginAssistant();
    controller.pushToken('Hola.');
    await controller.stop();
    await controller.finishAssistant();

    expect(speak).not.toHaveBeenCalled();

    await controller.dispose();
  });

  it('graba como maximo 30 segundos', () => {
    expect(MAX_RECORDING_SECONDS).toBe(30);
  });
});
