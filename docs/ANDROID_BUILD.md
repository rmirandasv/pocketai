# Build en Android

Este proyecto es un PoC de app React Native con un LLM (Qwen) corriendo 100% en
el dispositivo, via `llama.rn` (binding de llama.cpp).

## 1. Requisitos

| Herramienta | Version | Por que |
|---|---|---|
| Node | >= 22.11 | lo pide el template de RN 0.89 |
| JDK | 17 o 21 | Gradle 8.x |
| Android SDK | compileSdk 37, targetSdk 37, minSdk 24 | lo fija `android/build.gradle` |
| NDK | 28.2.13676358 | `ndkVersion` de `android/build.gradle` |
| CMake | 3.22.1+ | lo invoca `externalNativeBuild` de llama.rn |

El NDK y CMake hacen falta aunque uses los binarios precompilados de llama.rn,
porque su `build.gradle` configura un proyecto CMake (con
`RNLLAMA_BUILD_FROM_SOURCE=false` no recompila llama.cpp, solo empaqueta los
`.so` que ya vienen en el paquete).

Instalacion en Arch:

```bash
sudo pacman -S android-sdk android-sdk-cmdline-tools android-sdk-platform-tools
# NDK y CMake los instala el SDK Manager o los paquetes de AUR:
#   android-ndk y android-cmake
sdkmanager --licenses
```

## 2. Compilar y correr

```bash
# el peer de sherpa-onnx no se instala: usar --legacy-peer-deps
npm install --legacy-peer-deps
npx react-native run-android
```

O bien, para un build release:

```bash
cd android && ./gradlew assembleRelease
```

El APK queda en `android/app/build/outputs/apk/release/`.

## 3. Que hace la app al arrancar

1. Lee RAM total, RAM en uso y disco libre (`react-native-device-info`).
2. Elige el modelo por defecto segun la RAM **disponible** (no la total):
   | RAM disponible | Modelo por defecto |
   |---|---|
   | >= 5.6 GB | Qwen 3.5 2B (3.1 GB, multimodal) |
   | >= 3.2 GB | Qwen 3 1.7B Q8_0 (1.8 GB, texto) |
   | >= 2.3 GB | Qwen 3.5 0.8B (1.3 GB, multimodal) |
   | menor | Qwen 3 0.6B Q8_0 (0.6 GB) |
3. Si el modelo elegido ya esta descargado, lo carga; si no, la pantalla de
   Modelos lo ofrece para descargar.
4. La descarga es **reanudable**: si se corta la red o cerrás la app, el
   archivo parcial queda y la siguiente descarga continua desde donde estaba.

## 4. Ajustes de rendimiento

Todo esto vive en `src/ondevice/engine.ts`:

- `n_ctx`: 4096 para Qwen 3, 8192 para Qwen 3.5 (híbridos). Bajar el contexto
  es la palanca más grande: reduce el KV cache y el pico de RAM.
- `no_extra_bufts`: se activa solo en equipos con menos de 8 GB. Libera
  memoria a costa de un prefill más lento.
- `state_cache_budget_mb`: 64 MiB para modelos híbridos (Qwen 3.5) en vez de
  los 160 por defecto. El estado recurrente entre turnos es lo que engorda la
  RAM en esos modelos.
- `cache_type_k/v: 'q8_0'`: KV cache cuantizado a 8 bits.

En Android, llama.rn usa por defecto OpenCL en GPU (requiere Adreno 700+) y
deja el NPU Hexagon como opt-in. Para probarlo:

```ts
// src/ondevice/engine.ts
devices: ['HTP0'],   // o ['HTP*'] para todas las sesiones
```

## 5. Voz: sherpa-onnx

El motor de voz (`react-native-sherpa-onnx`) trae lo nativo que hace falta:
captura de micrófono, Whisper (STT) y Piper (TTS) con reproducción PCM.

### Requisitos nativos

| Pieza | Version | Donde |
|---|---|---|
| NDK | 28.2.13676358 | el mismo que usa llama.rn |
| CMake | 3.22.1 | lo exige el `externalNativeBuild` de sherpa-onnx |
| minSdk | 24 | `android/build.gradle` |

El módulo descarga los binarios precompilados (sherpa-onnx, FFmpeg,
libarchive y onnxruntime) en el primer build, desde el repositorio Maven del
proyecto; si eso falla, cae a los releases de GitHub. No hay que compilar
sherpa-onnx a mano.

### Permisos

`android/app/src/main/AndroidManifest.xml` declara:

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-feature android:name="android.hardware.microphone" android:required="false" />
```

`RECORD_AUDIO` se pide en runtime la primera vez que se toca el micrófono. El
`uses-feature` con `required="false"` evita que la app quede fuera de la Play
Store en tablets sin micrófono.

### Proguard

El módulo publica sus reglas como `consumerProguardFiles`, así que se aplican
solas a la app: no hay que agregar nada a `android/app/proguard-rules.pro`.
Ojo: hoy `enableProguardInReleaseBuilds = false`, así que el release no se
minifica.

### Tamaño del APK

Los binarios nativos de voz vienen para las cuatro ABIs:

| Prebuilt | Peso (4 ABIs) |
|---|---|
| sherpa-onnx | 16.6 MB |
| onnxruntime | 29.3 MB |
| libarchive | 9.6 MB |
| FFmpeg | 6.9 MB |
| **total** | **62.4 MB** |

Por eso `android/app/build.gradle` genera **un APK por arquitectura** en vez
de uno universal:

| APK | Para quien |
|---|---|
| arm64-v8a | telefonos ARM de 64 bits (todo telefono moderno) |
| armeabi-v7a | telefonos ARM de 32 bits (los mas viejos) |
| x86_64 | emuladores |
| x86 | emuladores viejos |

El APK universal pasaría de 100 MB, que es el límite de la Play Store para
APK (con AAB no aplica). Las ABIs salen de `reactNativeArchitectures` en
`android/gradle.properties`, así que la CI compila solo `arm64-v8a`
(`-PreactNativeArchitectures=arm64-v8a`) para no tardar una hora, y el
build local hace las cuatro. Los pesos reales de cada APK salen del
artefacto que deja la CI.

## 6. Verificar que funciona
- `npm test` -> tests de la lógica de selección y de voz (35 tests).
- `npx tsc --noEmit` -> typecheck.
- `npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output /tmp/b.js`
  -> comprueba que todo el JS compila sin dispositivo.
- En el teléfono: pantalla **Equipo** -> "Correr benchmark" da los tok/s reales
  de tu hardware.

## 6. Lo que falta para produccion

- **Firmas y release**: falta keystore, versionado y configuracion de flavors.
- **Descargas en segundo plano**: hoy la descarga vive en el proceso de la app;
  si Android la mata, la descarga se corta (se reanuda al volver a abrir, pero
  no sigue sola). Para eso esta `background: true` de blob-util o el
  DownloadManager.
- **Medicion de bateria y termica**: para decidir cuando bajar de modelo.
- **Vision**: el catalogo ya incluye Qwen 3.5 (multimodal), pero falta el
  `mmproj` y el codigo de `initMultimodal` para pasar imagenes.
- **Voz**: falta el detector de voz (VAD) para no depender del boton del
  microfono, y la escucha en segundo plano.
