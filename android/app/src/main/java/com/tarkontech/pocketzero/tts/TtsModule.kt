package com.tarkontech.pocketzero.tts

import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import org.json.JSONArray
import org.json.JSONObject

/**
 * TTS del sistema Android.
 *
 * La app solo puede usar voces que funcionen sin conexion: por eso el
 * modulo expone `requiresNetwork` y pone `setNetworkConnectionRequired(false)`.
 * Si el fabricante no tiene una voz local, la app lo detecta y ofrece Piper.
 */
@ReactModule(name = TtsModule.NAME)
class TtsModule(reactContext: ReactApplicationContext) : NativeTtsSpec(reactContext) {

  private var engine: TextToSpeech? = null
  private var ready = false
  private val pending = mutableListOf<() -> Unit>()

  init {
    engine = TextToSpeech(reactContext.applicationContext) { status ->
      if (status == TextToSpeech.SUCCESS) {
        try {
          // API oculta: no esta en el SDK publico, se llama por reflexion.
          TextToSpeech::class.java
            .getMethod("setNetworkConnectionRequired", Boolean::class.javaPrimitiveType)
            .invoke(engine, false)
        } catch (e: Throwable) {
          // algunos motores no lo soportan: se sigue igual
        }
      }
      ready = status == TextToSpeech.SUCCESS
      val queue = pending.toList()
      pending.clear()
      queue.forEach { it() }
    }
  }

  override fun isAvailable(promise: Promise) {
    whenReady { promise.resolve(ready) }
  }

  override fun listVoices(promise: Promise) {
    whenReady {
      val array = JSONArray()
      try {
        engine?.voices?.forEach { voice -> array.put(voiceToJson(voice)) }
      } catch (e: Throwable) {
        // sin lista de voces: se devuelve vacio
      }
      promise.resolve(array.toString())
    }
  }

  override fun speak(
    text: String,
    voiceId: String,
    rate: Double,
    pitch: Double,
    promise: Promise,
  ) {
    whenReady {
      val tts = engine
      if (tts == null) {
        promise.reject("E_TTS", "No hay motor de sintesis de voz")
        return@whenReady
      }
      try {
        tts.setSpeechRate(rate.toFloat())
        tts.setPitch(pitch.toFloat())

        val voice = tts.voices?.firstOrNull { it.name == voiceId }
        if (voice != null) {
          tts.voice = voice
        }

        val utteranceId = "pz-${System.currentTimeMillis()}"
        tts.setOnUtteranceProgressListener(
          object : UtteranceProgressListener() {
            override fun onStart(id: String?) {}

            override fun onDone(id: String?) {
              promise.resolve(null)
            }

            override fun onError(id: String?) {
              promise.reject("E_TTS", "La sintesis de voz fallo")
            }
          },
        )

        val result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        if (result == TextToSpeech.ERROR) {
          promise.reject("E_TTS", "El motor de voz no pudo iniciar la sintesis")
        }
      } catch (e: Throwable) {
        promise.reject("E_TTS", e.message ?: "Error de sintesis")
      }
    }
  }

  override fun stop(promise: Promise) {
    try {
      engine?.stop()
    } catch (e: Throwable) {
      // best effort
    }
    promise.resolve(null)
  }

  private fun whenReady(action: () -> Unit) {
    if (ready) {
      action()
    } else {
      pending.add(action)
    }
  }

  private fun voiceToJson(voice: Voice): JSONObject {
    val json = JSONObject()
    json.put("id", voice.name)
    json.put("name", voice.name)
    json.put("locale", voice.locale.toString())
    json.put("quality", voice.quality)
    json.put("latency", voice.latency)
    json.put("requiresNetwork", voice.isNetworkConnectionRequired)
    return json
  }

  companion object {
    const val NAME = "NativeTts"
  }
}
