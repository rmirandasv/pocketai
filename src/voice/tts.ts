/**
 * Salida de voz.
 *
 * Dos motores, como se decidio:
 *
 * - la voz del sistema Android (gratis, 0 MB) pero solo si el dispositivo
 *   tiene una voz que funcione SIN red;
 * - Piper (se descarga una vez, siempre igual, sin depender del fabricante).
 */

import {fileModelPath} from 'react-native-sherpa-onnx';
import {createStreamingTTS} from 'react-native-sherpa-onnx/tts';
import type {StreamingTtsEngine} from 'react-native-sherpa-onnx/tts';

import NativeTts from '../native/NativeTts';
import type {Spec as NativeTtsSpec} from '../native/NativeTts';
import {VoiceModel} from './catalog';

export interface VoiceOutput {
  readonly id: string;
  readonly label: string;
  /** Habla el texto. Resuelve cuando termino. */
  speak(text: string): Promise<void>;
  /** Corta lo que se este hablando. */
  stop(): Promise<void>;
  /** Libera los recursos del motor. */
  release(): Promise<void>;
}

export interface SystemVoice {
  id: string;
  name: string;
  locale: string;
  quality: number;
  latency: number;
  requiresNetwork: boolean;
}

/**
 * Voz del sistema Android.
 *
 * Solo se usan voces con requiresNetwork = false: si la voz necesita
 * conexion, la promesa de cero nube se rompe sola.
 */
export class SystemTtsOutput implements VoiceOutput {
  readonly id = 'system';
  readonly label = 'Voz del sistema';

  private voiceId = '';
  private rate = 1.0;
  private pitch = 1.0;

  private constructor(private readonly spec: NativeTtsSpec) {}

  /** null cuando no hay motor de sintesis o no hay voz local en español. */
  static async create(): Promise<SystemTtsOutput | null> {
    const spec = NativeTts;
    if (!spec) {
      return null;
    }
    let available = false;
    try {
      available = await spec.isAvailable();
    } catch {
      return null;
    }
    if (!available) {
      return null;
    }

    const output = new SystemTtsOutput(spec);
    const voices = await output.listVoices();
    const voice = pickSpanishOfflineVoice(voices);
    if (!voice) {
      return null;
    }
    output.voiceId = voice.id;
    return output;
  }

  async listVoices(): Promise<SystemVoice[]> {
    try {
      const raw = await this.spec.listVoices();
      const parsed = JSON.parse(raw) as SystemVoice[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async speak(text: string): Promise<void> {
    if (!text.trim()) {
      return;
    }
    await this.spec.speak(text, this.voiceId, this.rate, this.pitch);
  }

  async stop(): Promise<void> {
    try {
      await this.spec.stop();
    } catch {
      // best effort
    }
  }

  async release(): Promise<void> {
    await this.stop();
  }
}

/** Lista todas las voces del sistema, con su flag de red. */
export async function listSystemVoices(): Promise<SystemVoice[]> {
  const spec = NativeTts;
  if (!spec) {
    return [];
  }
  try {
    const raw = await spec.listVoices();
    const parsed = JSON.parse(raw) as SystemVoice[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
/**
 * Elige la mejor voz local en español: primero Mexico, despues Espana,
 * despues cualquier otra, y siempre sin red.
 */
export function pickSpanishOfflineVoice(
  voices: SystemVoice[],
): SystemVoice | null {
  const offline = voices.filter(voice => !voice.requiresNetwork);
  const spanish = offline.filter(voice =>
    voice.locale.toLowerCase().startsWith('es'),
  );
  if (spanish.length === 0) {
    return null;
  }
  const preference = ['es-mx', 'es-es', 'es-us', 'es-419'];
  for (const locale of preference) {
    const found = spanish.find(
      voice => voice.locale.toLowerCase().replace('_', '-') === locale,
    );
    if (found) {
      return found;
    }
  }
  return spanish[0];
}

/**
 * Voz Piper: se sintetiza en el dispositivo y se reproduce con el player
 * nativo de sherpa (mismo motor, sin dependencias extra).
 */
export class PiperOutput implements VoiceOutput {
  readonly id = 'piper';
  readonly label = 'Voz Piper';

  private constructor(private readonly engine: StreamingTtsEngine) {}

  static async create(model: VoiceModel, modelDir: string): Promise<PiperOutput> {
    const engine = await createStreamingTTS({
      modelPath: fileModelPath(modelDir),
      modelType: 'vits',
      numThreads: 2,
    });
    return new PiperOutput(engine);
  }

  async speak(text: string): Promise<void> {
    if (!text.trim()) {
      return;
    }
    const sampleRate = await this.engine.getSampleRate();
    await this.engine.startPcmPlayer(sampleRate, 1);

    try {
      await new Promise<void>((resolve, reject) => {
        this.engine
          .generateSpeechStream(text, {speed: 1.0}, {
            onChunk: chunk => {
              this.engine.writePcmChunk(chunk.samples).catch(() => undefined);
            },
            onEnd: () => resolve(),
            onError: event =>
              reject(new Error(`Fallo la sintesis: ${describe(event)}`)),
          })
          .catch(reject);
      });
    } finally {
      await this.engine.stopPcmPlayer().catch(() => undefined);
    }
  }

  async stop(): Promise<void> {
    try {
      await this.engine.cancelSpeechStream();
    } catch {
      // best effort
    }
    await this.engine.stopPcmPlayer().catch(() => undefined);
  }

  async release(): Promise<void> {
    try {
      await this.engine.destroy();
    } catch {
      // best effort
    }
  }
}

function describe(event: unknown): string {
  if (event && typeof event === 'object' && 'message' in event) {
    return String((event as {message: unknown}).message);
  }
  return String(event);
}

/**
 * Parte el texto en frases hablables.
 *
 * No corta en los decimales (3.5) ni en las abreviaturas (Sr., p.ej.), y
 * si una frase se pasa de largo la parte por la ultima palabra.
 */
/**
 * Decide si el caracter en la posicion dada cierra una frase.
 *
 * Las reglas valen para el troceado final y para el troceado mientras llega
 * la respuesta: no se parte en los decimales (3.5) ni en las abreviaturas
 * (Sr., p.ej.), y un punto pegado a otra palabra tampoco corta.
 */
function isSentenceBreak(text: string, index: number, buffer: string): boolean {
  const char = text[index];
  if (char === '\n' || char === '!' || char === '?') {
    return true;
  }
  if (char !== '.') {
    return false;
  }

  const prev = text[index - 1] ?? '';
  const next = text[index + 1] ?? '';
  if (/\d/.test(prev) && /\d/.test(next)) {
    return false;
  }
  if (/(^|\s)(p\.e|j|sr|sra|dr|dra|etc|ej|fig|vol|p[aá]g)\.\s*$/i.test(buffer)) {
    return false;
  }
  if (next && !/\s/.test(next)) {
    return false;
  }
  return true;
}

/**
 * Fin de la primera frase hablable del texto, o -1 si todavia no hay.
 *
 * El indice devuelto es el primero que ya NO pertenece a la frase.
 */
function findSentenceEnd(text: string, maxLength: number): number {
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char !== '.' && char !== '!' && char !== '?' && char !== '\n') {
      continue;
    }
    if (!isSentenceBreak(text, i, text.slice(0, i + 1))) {
      continue;
    }
    if (i + 1 > maxLength) {
      return cutByWords(text, maxLength);
    }
    return i + 1;
  }

  if (text.length >= maxLength) {
    return cutByWords(text, maxLength);
  }
  return -1;
}

/** Corta por la ultima palabra completa antes del limite. */
function cutByWords(text: string, maxLength: number): number {
  const cut = text.lastIndexOf(' ', maxLength);
  return cut > 0 ? cut : maxLength;
}

/**
 * Parte el texto en frases hablables.
 *
 * No corta en los decimales (3.5) ni en las abreviaturas (Sr., p.ej.), y
 * si una frase se pasa de largo la parte por la ultima palabra.
 */
export function splitSentences(text: string, maxLength = 160): string[] {
  const out: string[] = [];
  let rest = text;

  for (let guard = 0; guard < 256; guard++) {
    const end = findSentenceEnd(rest, maxLength);
    if (end < 0) {
      break;
    }
    const sentence = rest.slice(0, end).trim();
    if (sentence) {
      out.push(sentence);
    }
    rest = rest.slice(end);
  }

  const tail = rest.trim();
  if (tail) {
    out.push(tail);
  }
  return out;
}

/**
 * Separa las frases ya terminadas del texto que todavia esta llegando.
 *
 * A diferencia de splitSentences, el resto no se tira: se devuelve tal cual
 * para que el controlador le pegue encima el token que sigue.
 */
export function takeReadySentences(
  text: string,
  maxLength = 160,
): {ready: string[]; rest: string} {
  const ready: string[] = [];
  let rest = text;

  for (let guard = 0; guard < 256; guard++) {
    const end = findSentenceEnd(rest, maxLength);
    if (end < 0) {
      break;
    }
    const sentence = rest.slice(0, end).trim();
    if (sentence) {
      ready.push(sentence);
    }
    rest = rest.slice(end);
  }

  return {ready, rest: rest.trim()};
}
