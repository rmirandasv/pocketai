/**
 * Orquestador de la conversacion por voz.
 *
 * Es el dueno de la maquina de estados: nadie mas captura audio ni habla.
 * El texto transcrito entra al LLM por el mismo camino que el chat de
 * texto (deps.sendText), asi que no hay dos flujos distintos.
 */

import {MIN_TRANSCRIPT_LENGTH, VoiceStt} from './stt';
import {Recorder} from './recorder';
import {splitSentences, takeReadySentences, VoiceOutput} from './tts';

export type VoiceStatus =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'thinking'
  | 'speaking';

export interface VoiceDeps {
  /** Carga el motor de transcripcion, o null si no hay modelo descargado. */
  loadStt: () => Promise<VoiceStt | null>;
  /** Carga el motor de salida de voz, o null si no hay ninguno disponible. */
  loadOutput: () => Promise<VoiceOutput | null>;
  /** Envia el texto al LLM (mismo camino que el chat de texto). */
  sendText: (text: string) => Promise<void>;
  onStatus?: (status: VoiceStatus) => void;
  onLevel?: (level: number) => void;
  onError?: (message: string | null) => void;
}

export class VoiceController {
  private recorder: Recorder | null = null;
  private stt: VoiceStt | null = null;
  private output: VoiceOutput | null = null;
  private buffer = '';
  private speechQueue: Promise<void> = Promise.resolve();
  private aborted = false;

  constructor(private readonly deps: VoiceDeps) {}

  get isBusy(): boolean {
    return this.status !== 'idle';
  }

  private status: VoiceStatus = 'idle';

  private setStatus(status: VoiceStatus): void {
    this.status = status;
    this.deps.onStatus?.(status);
  }

  /** Comienza a grabar. */
  async startRecording(): Promise<void> {
    if (this.status !== 'idle') {
      return;
    }
    this.aborted = false;
    this.setStatus('recording');

    const recorder = new Recorder({
      onLevel: level => this.deps.onLevel?.(level),
      onAutoStop: () => {
        this.stopRecording().catch(() => undefined);
      },
    });
    this.recorder = recorder;

    try {
      await recorder.start();
    } catch (e) {
      this.recorder = null;
      this.setStatus('idle');
      this.deps.onError?.(`No se pudo abrir el microfono: ${String(e)}`);
    }
  }

  /** Corta la grabacion, transcribe y manda el texto al LLM. */
  async stopRecording(): Promise<void> {
    const recorder = this.recorder;
    if (!recorder || this.status !== 'recording') {
      return;
    }
    this.recorder = null;
    this.setStatus('transcribing');

    let samples: Float32Array;
    try {
      samples = await recorder.stop();
    } catch (e) {
      this.setStatus('idle');
      this.deps.onError?.(`No se pudo leer el microfono: ${String(e)}`);
      return;
    }

    if (this.aborted || samples.length === 0) {
      this.setStatus('idle');
      return;
    }

    try {
      const stt = await this.ensureStt();
      if (!stt) {
        this.setStatus('idle');
        this.deps.onError?.(
          'Falta el modelo de voz: descargalo desde la pantalla de Modelos.',
        );
        return;
      }

      // El motor puede devolver espacios sueltos: se limpian antes de
      // decidir si hay algo que mandar al LLM.
      const text = (await stt.transcribe(samples)).trim();
      if (!text || text.length < MIN_TRANSCRIPT_LENGTH) {
        this.setStatus('idle');
        this.deps.onError?.('No se escucho nada. Probá de nuevo mas cerca del microfono.');
        return;
      }

      this.setStatus('thinking');
      await this.deps.sendText(text);
    } catch (e) {
      this.setStatus('idle');
      this.deps.onError?.(`No se pudo transcribir: ${String(e)}`);
      return;
    }
  }

  /** El LLM empezo a responder. */
  beginAssistant(): void {
    this.buffer = '';
    this.setStatus('thinking');
  }

  /** Llego un token de la respuesta: se acumula y se habla por frases. */
  pushToken(token: string): void {
    this.buffer += token;
    const {ready, rest} = takeReadySentences(this.buffer);
    if (ready.length === 0) {
      return;
    }
    this.buffer = rest;

    for (const sentence of ready) {
      this.enqueue(sentence);
    }
  }

  /** La respuesta termino: habla lo que quedo pendiente. */
  async finishAssistant(): Promise<void> {
    // Lo que quedo sin puntuacion se habla igual, partido en trozos
    // que no se atragantan el motor de sintesis.
    const pending = splitSentences(this.buffer);
    this.buffer = '';
    for (const sentence of pending) {
      this.enqueue(sentence);
    }
    this.setStatus('speaking');
    await this.speechQueue;
    this.setStatus('idle');
  }

  /** Corta todo: captura, sintesis y cola de frases. */
  async stop(): Promise<void> {
    this.aborted = true;
    this.buffer = '';

    const recorder = this.recorder;
    this.recorder = null;
    if (recorder) {
      await recorder.discard().catch(() => undefined);
      await recorder.stop().catch(() => undefined);
    }

    await this.output?.stop().catch(() => undefined);
    this.setStatus('idle');
  }

  /** Descarta los motores cargados para que se vuelvan a crear. */
  async invalidate(): Promise<void> {
    await this.stt?.release();
    this.stt = null;
    await this.output?.release();
    this.output = null;
  }
  async dispose(): Promise<void> {
    await this.stop();
    await this.stt?.release();
    this.stt = null;
    await this.output?.release();
    this.output = null;
  }

  private enqueue(sentence: string): void {
    const text = sentence.trim();
    if (!text) {
      return;
    }
    this.speechQueue = this.speechQueue
      .then(async () => {
        if (this.aborted) {
          return;
        }
        const output = await this.ensureOutput();
        if (!output) {
          return;
        }
        await output.speak(text);
      })
      .catch(e => {
        this.deps.onError?.(`Fallo la voz: ${String(e)}`);
      });
  }

  private async ensureStt(): Promise<VoiceStt | null> {
    if (this.stt) {
      return this.stt;
    }
    this.stt = await this.deps.loadStt();
    return this.stt;
  }

  private async ensureOutput(): Promise<VoiceOutput | null> {
    if (this.output) {
      return this.output;
    }
    this.output = await this.deps.loadOutput();
    return this.output;
  }
}
