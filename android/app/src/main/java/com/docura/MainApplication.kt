package com.docura

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.load
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.defaults.DefaultReactNativeHost
import com.facebook.react.soloader.OpenSourceMergedSoMapping
import com.facebook.soloader.SoLoader

class MainApplication : Application(), ReactApplication {

  override val reactNativeHost: ReactNativeHost = createHost(this)

  override val reactHost: ReactHost
    get() = getDefaultReactHost(applicationContext, reactNativeHost)

  override fun onCreate() {
    super.onCreate()
    SoLoader.init(this, OpenSourceMergedSoMapping)
    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      load()
    }
  }

  /**
   * The host is built by a function so the Application reference is a parameter. Inside an
   * anonymous object `this` and an outer `self` both resolve to something other than the
   * Application, which is what broke `PackageList` before.
   */
  private fun createHost(app: Application): ReactNativeHost =
    object : DefaultReactNativeHost(app) {
      override fun getPackages(): List<ReactPackage> =
        PackageList(app).packages.apply {
          add(com.docura.pdf.DocuraPdfPackage())
          add(com.docura.scanner.DocuraScannerPackage())
          add(com.docura.toolkit.DocuraToolkitPackage())
          add(com.docura.office.DocuraOfficePackage())
        }

      override fun getJSMainModuleName(): String = "index"

      override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG

      override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
      override val isHermesEnabled: Boolean = BuildConfig.IS_HERMES_ENABLED
    }
}
