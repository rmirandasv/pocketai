package com.tarkontech.pocketzero.tts

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class TtsPackage : TurboReactPackage() {

  override fun getModule(
    name: String,
    reactContext: ReactApplicationContext,
  ): NativeModule? =
    if (name == TtsModule.NAME) {
      TtsModule(reactContext)
    } else {
      null
    }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
    ReactModuleInfoProvider {
      mapOf(
        TtsModule.NAME to
          ReactModuleInfo(
            TtsModule.NAME,
            TtsModule.NAME,
            false,
            false,
            false,
            true,
          ),
      )
    }
}
