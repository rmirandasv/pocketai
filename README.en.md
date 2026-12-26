<div align="center">

# POCKET AI

**Your AI lives on your phone: not a single word of the conversation ever leaves the device.**

[Español](README.md) · [**English**](README.en.md)

[![MIT License](https://img.shields.io/github/license/rmirandasv/pocketai)](LICENSE)
[![Build APK](https://github.com/rmirandasv/pocketai/actions/workflows/android-apk.yml/badge.svg)](https://github.com/rmirandasv/pocketai/actions/workflows/android-apk.yml)
![React Native](https://img.shields.io/badge/React%20Native-0.89.1-61dafb)
![Android](https://img.shields.io/badge/Android-24%2B-3DDC84)
![iOS](https://img.shields.io/badge/iOS-15%2B-000000)
![License](https://img.shields.io/badge/license-MIT-blue)

</div>

<div align="center">
  <img src="docs/screenshots/chat-response.jpg" width="235" alt="Local chat with a model answer">
  <img src="docs/screenshots/models-catalog.jpg" width="235" alt="Model catalog with the device profile">
  <img src="docs/screenshots/voice-settings.jpg" width="235" alt="Voice panel with the speech engine">
</div>

A bare React Native app (New Architecture) running a **Qwen LLM entirely on
device**. No server, no API keys, no network: the model is downloaded once and
the answers are generated on the phone.

- Inference engine: **llama.rn** (a llama.cpp binding) over **GGUF**
- Models: the **Qwen** family (Qwen 3.5 multimodal + Qwen 3 text)
- **Adaptive selection by RAM**: the app picks the model that fits on its own
- **Resumable downloads** with visible progress
- JSON output with **constrained decoding** (a limited schema, not just a
  prompt) and tool-calling support
- **Local voice**: it listens (Whisper) and answers (Piper or the phone's own
  voice), without sending anything off the device

## The promises

| Promise | What it means |
|---|---|
| **On device** | the model runs on the phone; not a single word of the conversation leaves the device |
| **No subscription** | pay once, use forever |
| **No account** | no login, no email, no sign-up |
| **No telemetry** | nothing is sent: no metrics, no crash reports, no traces |
| **Open source** | MIT licensed: you can read it, audit it, build it and change it |

The name is two words, and each one is a concrete promise: **Pocket** (in your
pocket, depending on nobody) and **AI** (real AI, not a chatbot that forwards
your questions to a server).

The repository, the npm package, the Xcode project, the Android namespace and
the iOS bundle are all called **Pocket AI** (`com.rmirandasv.pocketai` on
Android and iOS). The inference engine is llama.cpp, so the name does not tie
the app to one model family: the underlying GGUF can be swapped without
touching the brand.

## Screenshots

**Everything on device.** Before the first message, the app makes it clear
where the answers come from.

![Empty state of the local chat](docs/screenshots/chat-empty-state.jpg)

**Local chat.** Token-by-token streaming, with the real speed in tok/s.

![Local chat with a model answer](docs/screenshots/chat-response.jpg)

**Model catalog.** The app profiles the device and recommends the model that
best fits the available RAM.

![Model catalog with the device profile](docs/screenshots/models-catalog.jpg)

**Voice.** Pick the speech engine (the phone's own or Piper) and the
transcription model, all on device.

![Voice panel with the speech engine](docs/screenshots/voice-settings.jpg)

**Downloading the voice weights.** Voice models are downloaded on demand with
the same resumable mechanism as the LLM ones.

![Downloading the voice models](docs/screenshots/voice-models.jpg)

## How it works

1. **Profile**: total RAM, used RAM and free disk are read.
2. **Selection**: the most capable model that fits in the *available* RAM
   (total minus what the system is already using) is chosen, with a 1.8x
   margin for runtime and KV cache.
3. **Download**: the GGUF is fetched on demand into the app's Documents
   directory. If the download is interrupted, it resumes where it stopped.
4. **Load**: `initLlama` with a bounded context, KV cache in q8_0 and memory
   parameters tuned to the device (and to whether the model is hybrid).
5. **Chat**: token-by-token streaming, with the measured speed in tok/s.

### Models in the catalog

| Model | Params | Quant | Download | Context | Modalities | Min RAM |
|---|---|---|---|---|---|---|
| Qwen 3.5 2B | 2B | UD-Q4_K_XL | 3.1 GB | 256K | text + image | 8 GB |
| Qwen 3.5 0.8B | 0.8B | UD-Q4_K_XL | 1.3 GB | 256K | text + image | 4 GB |
| Qwen 3 1.7B | 1.7B | Q8_0 | 1.8 GB | 32K | text | 6 GB |
| Qwen 3 0.6B | 0.6B | Q8_0 | 0.6 GB | 32K | text | 4 GB |
| Qwen 3 4B | 4B | Q8_0 | 4.4 GB | 32K | text | 8 GB |

## Voice

Voice is just another channel, not a separate system: what the microphone
picks up enters the LLM **as text**, through the very same path as the typed
chat.

| Piece | Engine | Download | Note |
|---|---|---|---|
| Listening | Whisper tiny (sherpa-onnx) | 111 MB | the lightest: for 4 to 6 GB of RAM |
| Listening | Whisper base (sherpa-onnx) | 198 MB | more accurate: from 6 GB of RAM |
| Speaking | the phone's own voice | 0 MB | only if it works offline |
| Speaking | Piper es_MX / es_ES | 64 MB | downloaded once, sounds the same on any phone |

- **Push-to-talk**: hold the microphone button to talk; a single tap keeps
  recording until the next tap.
- **No voice activity detection**: sherpa-onnx ships no VAD, so the cut is
  manual (or automatic at 30 seconds).
- **Truly zero cloud**: the phone's own voice is only used if it has a Spanish
  voice that works offline (`requiresNetwork = false`). If there is none, the
  app says so and offers Piper.
- Voice weights are downloaded on demand with the same resumable mechanism as
  the LLM ones, and are picked automatically based on the device's RAM.

All of this is managed under **Models -> Voice**; the microphone button lives
in the chat.

## Layout

```
src/
  ondevice/
    catalog.ts     Qwen GGUF model catalog (URLs, weights, context)
    tier.ts        adaptive selection by RAM (pure logic, unit tested)
    device.ts      device profiling (RAM, disk, system)
    downloader.ts  resumable download with progress and hash
    engine.ts      llama.rn wrapper: streaming, constrained JSON, bench
    store.ts       preferences persistence
  voice/
    catalog.ts     voice models: Whisper (listening) and Piper (speaking)
    tier.ts        voice model choice based on the device's RAM
    recorder.ts    microphone capture (PCM 16 kHz)
    stt.ts         local transcription with sherpa-onnx
    tts.ts         speech output: the phone's voice or Piper
    voiceController.ts  state machine for the voice conversation
  native/NativeTts.ts  spec of the native system TTS module
  state/AppState.tsx  global state (active model, engine, chat, voice)
  ui/               ChatScreen, ModelScreen, DeviceScreen, VoicePanel
docs/
  ANDROID_BUILD.md   Android build steps
  BUILD_APK.md       how to install the APK on your phone
  screenshots/       app screenshots
```

## Run it

```bash
git clone git@github.com:rmirandasv/pocketai.git
cd pocketai

# --legacy-peer-deps: sherpa-onnx declares a peer (the background
# downloader) that the app does not use and that must not be autolinked
npm install --legacy-peer-deps
npx react-native run-android     # requires Android SDK + NDK + CMake
```

See `docs/ANDROID_BUILD.md` for the exact build steps and `docs/BUILD_APK.md`
to install the APK on a phone.

## Verify

```bash
npm test                # 35 tests (selection, voice and state)
npm run typecheck       # tsc --noEmit
npm run lint            # eslint .
```

The git hooks install themselves with `npm install` (husky). In a fresh clone
you have to run `npm install` for them to be active.

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org)
and are validated by `commitlint` in the `commit-msg` hook. The format is
**a single line of at most 100 characters**: no body and no footer.

```
feat(voice): add automatic voice activity detection
fix(android): fix the TextToSpeech APIs
chore: update dependencies
```

Allowed types: `feat`, `fix`, `chore`, `ci`, `docs`, `refactor`, `test`,
`perf`, `build`, `style` and `revert`. The scope is optional and lowercase.

The other hooks:

| Hook | What it runs |
|---|---|
| `pre-commit` | `npm run lint` |
| `commit-msg` | `commitlint` on the message |
| `pre-push` | `npm run lint && npm run typecheck && npm test` |

## Status

Verified on this machine: clean typecheck, 35/35 tests green, lint with no
errors or warnings, and the Metro bundle for Android compiles (2.5 MB). The
GitHub Actions workflow builds the release APK on every push to `main`.

**Not verified**: running it on a real phone (this machine has no Android
SDK, NDK or device). The codegen for the native TTS module and the first APK
build are on whoever has the SDK installed.

## What is still missing for production

- Downloads that keep running if Android kills the app (today they resume when
  you reopen it, but they do not continue on their own).
- Vision: the `mmproj` file and `initMultimodal` are still needed to pass
  images.
- Voice: a voice activity detector (VAD) so the button is not required, plus
  background listening.
- Signing, versioning and release flavors.

## License

**MIT**. See [LICENSE](LICENSE).

Pocket AI is free software: you may use, copy, modify and publish it, including
in commercial work, as long as you keep the copyright notice.

## Credits

- **llama.cpp** / [llama.rn](https://github.com/mybigday/llama.rn): the on
  device inference engine.
- **sherpa-onnx**: Whisper (transcription) and Piper (speech synthesis).
- **Qwen** (Alibaba Cloud): the GGUF model family that runs the app.

The original project lives at [tarkontech/pocketzero](https://github.com/tarkontech/pocketzero),
which is where the codebase comes from.