# POCKET AI

> Tu IA vive en el telefono: ni una palabra de la conversacion sale del
> dispositivo.

App React Native (bare, New Architecture) con un LLM **Qwen corriendo 100% en
el dispositivo**. Sin servidor, sin API keys, sin red: el modelo se descarga
una vez y las respuestas se generan en el telefono.

- Motor de inferencia: **llama.rn** (binding de llama.cpp) sobre **GGUF**
- Modelos: familia **Qwen** (Qwen 3.5 multimodal + Qwen 3 texto)
- Seleccion **adaptativa por RAM**: la app elige sola el modelo que entra
- Descargas **reanudables** con progreso visible
- Salida JSON con **decodificacion constrained** (schema limitado, no solo
  prompt) y soporte de tool calling
- Voz **local**: te escucha (Whisper) y te responde (Piper o la voz del
  telefono), sin sacar nada del dispositivo

## Nombre

**POCKET AI**: la IA, completa, en tu bolsillo.

El nombre dice justo lo que hace: una IA que cabe en el telefono y se usa sin
internet. La app entera -el repositorio, el paquete de npm, el proyecto de
Xcode, el namespace de Android y el bundle de iOS- se llama **Pocket AI**
(`com.rmirandasv.pocketai` en Android e iOS). El motor de inferencia es
llama.cpp, asi que el nombre no ata la app a una familia de modelos: se puede
cambiar el GGUF subyacente sin tocar la marca.

Y estas son las promesas que el proyecto se toma en serio:

| Promesa | Que significa |
|---|---|
| **En el dispositivo** | el modelo corre en el telefono; ninguna palabra de la conversacion sale del dispositivo |
| **Sin suscripcion** | se paga una vez y se usa para siempre |
| **Sin cuenta** | ni login, ni email, ni registro |
| **Sin telemetria** | no se manda nada: ni metricas, ni crash reports, ni trazas |
| **Codigo abierto** | licencia MIT: se puede leer, auditar, compilar y modificar |

## Estructura

```
src/
  ondevice/
    catalog.ts     catalogo de modelos Qwen GGUF (URLs, pesos, contexto)
    tier.ts        seleccion adaptativa por RAM (logica pura, testeada)
    device.ts      perfilado del equipo (RAM, disco, sistema)
    downloader.ts  descarga reanudable con progreso y hash
    engine.ts      wrapper de llama.rn: streaming, JSON constreñido, bench
    store.ts       persistencia de preferencias
  voice/
    catalog.ts     modelos de voz: Whisper (escucha) y Piper (habla)
    tier.ts        eleccion de modelo de voz segun la RAM del equipo
    recorder.ts    captura de microfono (PCM 16 kHz)
    stt.ts         transcripcion local con sherpa-onnx
    tts.ts         salida de voz: del telefono o Piper
    voiceController.ts  maquina de estados de la conversacion por voz
  native/NativeTts.ts  spec del modulo nativo de TTS del sistema
  state/AppState.tsx  estado global (modelo activo, engine, chat, voz)
  ui/               ChatScreen, ModelScreen, DeviceScreen, VoicePanel
docs/ANDROID_BUILD.md  pasos de build en Android
```

## Como funciona

1. **Perfil**: se leen RAM total, RAM en uso y disco libre.
2. **Seleccion**: se elige el modelo mas capaz que entre en la RAM
   *disponible* (total menos lo que ya usa el sistema), con margen de 1.8x
   para runtime y KV cache.
3. **Descarga**: el GGUF se baja on-demand al directorio de Documentos de la
   app. Si se interrumpe, la descarga continua donde quedo.
4. **Carga**: `initLlama` con contexto acotado, KV cache en q8_0 y parametros
   de memoria ajustados segun el equipo (y segun si el modelo es hibrido).
5. **Chat**: streaming token a token, con la velocidad medida en tok/s.

### Modelos del catalogo

| Modelo | Params | Cuant | Descarga | Contexto | Modalidades |
|---|---|---|---|---|---|
| Qwen 3.5 2B | 2B | UD-Q4_K_XL | 3.1 GB | 256K | texto + imagen |
| Qwen 3.5 0.8B | 0.8B | UD-Q4_K_XL | 1.3 GB | 256K | texto + imagen |
| Qwen 3 1.7B | 1.7B | Q8_0 | 1.8 GB | 32K | texto |
| Qwen 3 0.6B | 0.6B | Q8_0 | 0.6 GB | 32K | texto |
| Qwen 3 4B | 4B | Q8_0 | 4.4 GB | 32K | texto |

## Voz

La voz es un canal mas, no otro sistema: lo que dice el microfono entra al
LLM **como texto**, por el mismo camino que el chat escrito.

| Pieza | Motor | Descarga | Nota |
|---|---|---|---|
| Escuchar | Whisper tiny (sherpa-onnx) | 111 MB | el mas liviano: de 4 a 6 GB de RAM |
| Escuchar | Whisper base (sherpa-onnx) | 198 MB | mas preciso: desde 6 GB de RAM |
| Hablar | voz del telefono | 0 MB | solo si funciona sin conexion |
| Hablar | Piper es_MX / es_ES | 64 MB | se descarga una vez y suena igual en cualquier telefono |

- **Push-to-talk**: se mantiene apretado el boton del microfono para hablar;
  con un toque queda grabando hasta el siguiente toque.
- **Sin detector de voz**: sherpa-onnx no trae VAD, asi que el corte es manual
  (o automatico a los 30 segundos).
- **Cero nube de verdad**: la voz del telefono solo se usa si tiene una voz en
  espanol que funcione sin conexion (`requiresNetwork = false`). Si no hay
  ninguna, la app lo avisa y ofrece Piper.
- Los pesos de voz se descargan on-demand con el mismo mecanismo reanudable que
  los del LLM, y se eligen solos segun la RAM del equipo.

Todo esto se gestiona desde **Modelos -> Voz**; el boton de microfono esta en
el chat.

## Correr

```bash
git clone git@github.com:rmirandasv/pocketai.git
cd pocketai

# --legacy-peer-deps: sherpa-onnx declara un peer (el descargador en
# segundo plano) que la app no usa y que no debe autolinkearse
npm install --legacy-peer-deps
npx react-native run-android     # requiere Android SDK + NDK + CMake
```

Ver `docs/ANDROID_BUILD.md` para los pasos exactos de build.

## Verificar

```bash
npm test                # 35 tests (seleccion, voz y estado)
npm run typecheck       # tsc --noEmit
npm run lint            # eslint .
```

Los hooks de git seinstallan solos con `npm install` (husky). En un clon
nuevo hay que correr `npm install` para que queden activos.

## Commits

Los mensajes siguen [Conventional Commits](https://www.conventionalcommits.org)
y los valida `commitlint` en el hook `commit-msg`. El formato es **una sola
linea de 100 caracteres como maximo**: sin cuerpo y sin footer.

```
feat(voice): agregar deteccion de voz automatico
fix(android): corregir APIs de TextToSpeech
chore: actualizar dependencias
```

Tipos admitidos: `feat`, `fix`, `chore`, `ci`, `docs`, `refactor`,
`test`, `perf`, `build`, `style` y `revert`. El scope es opcional y va
en minusculas.

Los otros hooks:

| Hook | Que corre |
|---|---|
| `pre-commit` | `npm run lint` |
| `commit-msg` | `commitlint` sobre el mensaje |
| `pre-push` | `npm run lint && npm run typecheck && npm test` |

## Estado

Verificado en esta maquina: typecheck limpio, 35/35 tests en verde, lint sin
errores ni avisos, y el bundle de Metro para Android compila (2.5 MB).

**No verificado**: la ejecucion en un telefono real (esta maquina no tiene
Android SDK, NDK ni dispositivo). El codegen del modulo nativo de TTS y el
primer build del APK quedan del lado de quien tenga el SDK instalado.

## Que falta para produccion

- Descargas que sigan vivas si Android mata la app (hoy se reanudan al volver
  a abrir, pero no continuan solas).
- Vision: falta el `mmproj` y `initMultimodal` para pasar imagenes.
- Voz: falta el detector de voz (VAD) para no depender del boton, y la
  escucha en segundo plano.
- Firma, versionado y configuracion de flavors para release.

## Licencia

**MIT**. Ver [LICENSE](LICENSE).

Pocket AI es software libre: se puede usar, copiar, modificar y publicar,
incluido en trabajos comerciales, manteniendo la aviso de copyright.

## Creditos

- **llama.cpp** / [llama.rn](https://github.com/mybigday/llama.rn): motor de
  inferencia en el dispositivo.
- **sherpa-onnx**: Whisper (transcripcion) y Piper (sintesis de voz).
- **Qwen** (Alibaba Cloud): familia de modelos GGUF que corre la app.

El proyecto original vive en [tarkontech/pocketzero](https://github.com/tarkontech/pocketzero),
de donde viene la base del codigo.
