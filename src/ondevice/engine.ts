import {
  CompletionParams,
  getBackendDevicesInfo,
  initLlama,
  LlamaContext,
  TokenData,
} from 'llama.rn';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LoadOptions {
  modelPath: string;
  /** Ventana de contexto. */
  contextLength?: number;
  /** Capas en GPU. En Android el default de llama.rn deja que el runtime elija. */
  gpuLayers?: number;
  /** Equipos modestos: reduce memoria a costa de prefill mas lento. */
  lowMemory?: boolean;
  /** Modelos hibridos (Qwen 3.5): limita la cache de estado entre turnos. */
  hybrid?: boolean;
}

export interface ChatOptions {
  /** Se llama por token a medida que se generan. */
  onToken?: (token: string) => void;
  /** Si se pasa, el modelo queda limitado a este schema JSON. */
  jsonSchema?: object;
  maxTokens?: number;
  temperature?: number;
  /** Desactiva el modo "thinking" (Qwen 3). */
  enableThinking?: boolean;
  stop?: string[];
}

/** Tokens de cierre de turno de las familias Qwen y Llama. */
const DEFAULT_STOP_WORDS = [
  '</s>',
  '<|end|>',
  '<|eot_id|>',
  '<|im_end|>',
  '<|end_of_text|>',
  '<|EOT|>',
];

export interface ChatResult {
  text: string;
  tokens: number;
  seconds: number;
  tokensPerSecond: number;
}

export class EngineError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'EngineError';
  }
}

export interface DeviceBackend {
  backend: string;
  type: string;
  deviceName: string;
  maxMemorySize: number;
}

/**
 * Wrapper fino sobre llama.rn.
 *
 * Toda la logica de inferencia vive aqui; la UI solo consume este API.
 */
export class OnDeviceEngine {
  private constructor(
    private readonly ctx: LlamaContext,
    readonly modelPath: string,
  ) {}

  static async load(options: LoadOptions): Promise<OnDeviceEngine> {
    const {
      modelPath,
      contextLength = 4096,
      gpuLayers = 99,
      lowMemory = false,
      hybrid = false,
    } = options;

    try {
      const ctx = await initLlama({
        model: modelPath,
        n_ctx: contextLength,
        n_batch: lowMemory ? 256 : 512,
        n_ubatch: lowMemory ? 128 : 256,
        n_gpu_layers: gpuLayers,
        // En equipos con poca RAM conviene no reservar los buffers extra de
        // reempaquetado: baja el pico de memoria y solo afecta al prefill.
        no_extra_bufts: lowMemory,
        // En modelos hibridos el estado recurrente entre turnos es el que
        // engorda la RAM; 64 MiB es suficiente para un chat corto.
        state_cache_budget_mb: hybrid ? 64 : 160,
        cache_type_k: 'q8_0',
        cache_type_v: 'q8_0',
      });
      return new OnDeviceEngine(ctx, modelPath);
    } catch (e) {
      throw new EngineError(`No se pudo cargar el modelo: ${String(e)}`, e);
    }
  }

  /** True si el modelo es de arquitectura hibrida (Qwen 3.5). */
  get isHybrid(): boolean {
    return Boolean(this.ctx.model?.is_hybrid);
  }

  get modelDescription(): string {
    return this.ctx.model?.desc ?? '';
  }

  get devices(): string[] {
    return this.ctx.devices ?? [];
  }

  get gpuEnabled(): boolean {
    return Boolean(this.ctx.gpu);
  }

  /** Motivo por el que no se esta usando GPU, si aplica. */
  get reasonNoGPU(): string {
    return this.ctx.reasonNoGPU ?? '';
  }

  async chat(
    messages: ChatMessage[],
    options: ChatOptions = {},
  ): Promise<ChatResult> {
    const {
      onToken,
      jsonSchema,
      maxTokens = 1024,
      temperature = 0.7,
      enableThinking = false,
      stop,
    } = options;

    let tokens = 0;
    let text = '';
    const startedAt = Date.now();

    const params: CompletionParams = {
      messages,
      n_predict: maxTokens,
      temperature,
      enable_thinking: enableThinking,
      jinja: true,
      // Red de seguridad: si el template del modelo no cierra el turno,
      // estos tokens cortan la generacion.
      stop: stop?.length ? stop : DEFAULT_STOP_WORDS,
    };

    if (jsonSchema) {
      // Decodificacion constrained: el modelo queda limitado al schema, asi
      // que el JSON sale valido siempre. Es la diferencia entre 98-100% de
      // salida valida y 76-91% cuando el schema solo va en el prompt.
      params.response_format = {
        type: 'json_schema',
        json_schema: {schema: jsonSchema, strict: true},
      };
    }

    try {
      const result = await this.ctx.completion(
        params,
        (data: TokenData) => {
          tokens += 1;
          if (data.token) {
            text += data.token;
            onToken?.(data.token);
          }
        },
      );

      const seconds = (Date.now() - startedAt) / 1000;
      const finalText = text || (result?.content ?? '');

      return {
        text: finalText,
        tokens,
        seconds,
        tokensPerSecond: seconds > 0 ? tokens / seconds : 0,
      };
    } catch (e) {
      throw new EngineError(`La generacion fallo: ${String(e)}`, e);
    }
  }

  async stop(): Promise<void> {
    try {
      await this.ctx.stopCompletion();
    } catch {
      // si ya termino, da igual
    }
  }

  /**
   * Benchmark sintetico del motor (no del modelo): mide tokens/s de generacion.
   * Devuelve null si el runtime no soporta bench.
   */
  async benchmark(): Promise<{tokensPerSecond: number; gpuLayers: number} | null> {
    try {
      const result = await this.ctx.bench(0, 64, 0, 1);
      if (!result || !result.speedTg) {
        return null;
      }
      return {tokensPerSecond: result.speedTg, gpuLayers: result.nGpuLayers};
    } catch {
      return null;
    }
  }

  async release(): Promise<void> {
    try {
      await this.ctx.release();
    } catch {
      // best effort
    }
  }
}

/** Dispositivos de accelerate disponibles (Metal en iOS, OpenCL/HTP en Android). */
export async function listBackends(): Promise<DeviceBackend[]> {
  try {
    const info = await getBackendDevicesInfo();
    return (info ?? []) as DeviceBackend[];
  } catch {
    return [];
  }
}
