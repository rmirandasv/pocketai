/**
 * Regresion: los pesos de sherpa-onnx no se llaman "model.onnx".
 *
 * Los releases de k2-fsa/sherpa-onnx usan otros nombres:
 * - whisper: base-encoder.onnx / base-decoder.onnx + base-tokens.txt
 * - vits (piper): es_MX-ald-medium.onnx + tokens.txt
 *
 * Un chequeo que exija "model*.onnx" deja el modelo marcado como nunca
 * descargado, aunque el archivo este en el disco y la extraccion haya
 * funcionado. Estos tests usan los nombres reales de los tarballs.
 */

import ReactNativeBlobUtil from 'react-native-blob-util';

import {
  isVoiceModelReady,
  resolveVoiceModelDir,
} from '../src/voice/downloader';

const ls = ReactNativeBlobUtil.fs.ls as unknown as jest.Mock;

const file = (filename: string) => ({filename, type: 'file'});
const dir = (filename: string) => ({filename, type: 'directory'});

beforeEach(() => {
  ls.mockReset();
});

test('reconoce los pesos de whisper (encoder + decoder + tokens)', async () => {
  ls.mockImplementation(async (path: string) => {
    if (path.endsWith('/whisper-base')) {
      return [dir('sherpa-onnx-whisper-base')];
    }
    if (path.endsWith('/sherpa-onnx-whisper-base')) {
      return [
        file('base-decoder.onnx'),
        file('base-decoder.int8.onnx'),
        file('base-encoder.onnx'),
        file('base-encoder.int8.onnx'),
        file('base-tokens.txt'),
        dir('test_wavs'),
      ];
    }
    return [];
  });

  await expect(isVoiceModelReady('whisper-base')).resolves.toBe(true);
  await expect(resolveVoiceModelDir('whisper-base')).resolves.toContain(
    'sherpa-onnx-whisper-base',
  );
});

test('reconoce los pesos de piper (vits)', async () => {
  ls.mockImplementation(async (path: string) => {
    if (path.endsWith('/piper-es-mx')) {
      return [
        file('es_MX-ald-medium.onnx'),
        file('es_MX-ald-medium.onnx.json'),
        file('tokens.txt'),
        dir('espeak-ng-data'),
      ];
    }
    return [];
  });

  await expect(isVoiceModelReady('piper-es-mx')).resolves.toBe(true);
});

test('una carpeta con .onnx pero sin tokens no cuenta como modelo', async () => {
  ls.mockImplementation(async (path: string) => {
    if (path.endsWith('/whisper-tiny')) {
      return [file('base-encoder.onnx')];
    }
    return [];
  });

  await expect(isVoiceModelReady('whisper-tiny')).resolves.toBe(false);
});

test('una carpeta de wavs sueltos no cuenta como modelo', async () => {
  ls.mockImplementation(async (path: string) => {
    if (path.endsWith('/whisper-tiny')) {
      return [dir('test_wavs')];
    }
    if (path.endsWith('/test_wavs')) {
      return [file('0.wav'), file('trans.txt')];
    }
    return [];
  });

  await expect(isVoiceModelReady('whisper-tiny')).resolves.toBe(false);
});
