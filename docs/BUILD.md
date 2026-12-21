# Building the Android APK

## What this build machine had

Measured on the machine the app was developed on, not assumed:

| Requirement | Needed | Found |
| --- | --- | --- |
| JDK | 17 (React Native 0.89 + AGP 8.x) | JRE 11 only — **no `javac`** |
| Android SDK | platform 35, build-tools 35.0.0 | not installed, `ANDROID_HOME` unset |
| Gradle | 8.14 (wrapper) | not installed |
| NDK / CMake | 27.x (new architecture + op-sqlite) | not installed |
| CPU / RAM | 4+ cores, 8 GB+ recommended | 1 vCPU, 1.9 GB |
| Disk | ~10 GB for SDK + Gradle caches | 497 GB available |

**Conclusion: an installable APK cannot be produced on this machine.** There is no Java
compiler, no Android SDK and no Gradle, and the 1.9 GB of RAM is below what a React Native
release build needs for its Gradle daemon plus dexing. No APK was produced and no APK link
is claimed anywhere in this project.

The complete Gradle project is committed, so the build is a matter of tooling, not of code.

## Reproducible build (on a machine with the SDK)

1. Install JDK 17 and the Android command-line tools.

```bash
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH
sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
```

2. Install JavaScript dependencies. The Gradle wrapper (`gradlew`, `gradlew.bat`, the wrapper
   JAR and its properties) is committed, so no wrapper generation step is needed:

```bash
npm install
```

3. Build a debug APK — debug-signed, installs on any phone with "install unknown apps"
   allowed:

```bash
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

4. Build a release APK. A release key belongs to the owner of the app, so it is
   deliberately not in this repository. Create it once and keep it out of the repo:

```bash
keytool -genkeypair -v -keystore ~/keys/docura-release.keystore -alias docura \
  -keyalg RSA -keysize 2048 -validity 10000
```

   Signing is driven entirely by Gradle properties, so nothing has to be edited in the
   project. Put them in `~/.gradle/gradle.properties` (never in the repo) or pass them on the
   command line:

```properties
DOCURA_STORE_FILE=/home/you/keys/docura-release.keystore
DOCURA_STORE_PASSWORD=…
DOCURA_KEY_ALIAS=docura
DOCURA_KEY_PASSWORD=…
```

```bash
cd android && ./gradlew assembleRelease
# signed: android/app/build/outputs/apk/release/app-release.apk
```

   Without those four properties the same command still runs and produces an **unsigned**
   APK, which will not install. That is intentional: a missing key fails loudly at install
   time instead of silently shipping a debug-signed build.

5. Build an Android App Bundle for Play:

```bash
cd android && ./gradlew bundleRelease
# android/app/build/outputs/bundle/release/app-release.aab
```

6. Install:

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

## State of the Android project, checked file by file

| Piece | State |
| --- | --- |
| Gradle wrapper | `gradlew`, `gradlew.bat`, `gradle/wrapper/gradle-wrapper.jar` (Gradle 8.14) and `.properties` present |
| Project files | `settings.gradle`, root `build.gradle` (AGP + Kotlin + React Native plugin), `gradle.properties`, `app/build.gradle`, `proguard-rules.pro` present |
| JS entry | `index.js`, `app.json`, `babel.config.js`, `metro.config.js`, `react-native.config.js`, `tsconfig.json` present |
| Manifest | `VIEW` (pdf/octet-stream), `SEND`, `SEND_MULTIPLE` filters; camera permission; a `FileProvider` limited to the cache directory so a flattened copy can be shared |
| Native modules | `DocuraPdf`, `DocuraToolkit`, `DocuraScanner` registered in `MainApplication` |
| Dependencies | PDFBox-Android, ML Kit document scanner, Latin + Arabic text recognition, CameraX |
| Signing | driven by `DOCURA_STORE_FILE` / `_PASSWORD` / `DOCURA_KEY_ALIAS` / `DOCURA_KEY_PASSWORD`; no key in the repo; unsigned release still builds rather than failing |
| ProGuard | keeps `com.docura.**` so the module names survive minification |

What is still needed from a machine with the SDK: JDK 17, Android platform 35, build-tools
35.0.0, and (only if `op-sqlite` compiles from source) NDK 27.1 and CMake. Then
`./gradlew assembleDebug` or `assembleRelease` is the whole instruction.

What cannot be done on this machine: install that toolchain, run Gradle, produce or sign an
APK, or verify any of the Kotlin above.

## Notes and gotchas

- `newArchEnabled=true` in `android/gradle.properties`; React Native 0.89 requires the new
  architecture, and `react-native-reanimated` 4 only supports it.
- `reactNativeArchitectures=arm64-v8a,armeabi-v7a` keeps the APK small. Add `x86_64` if you
  need an emulator build.
- Fonts are bundled from `assets/fonts` through `react-native.config.js`; run
  `npx react-native-asset` once after `npm install` if your RN version does not link them
  automatically at build time.
- If the build fails on `op-sqlite`, it needs the NDK and CMake from step 1; nothing else in
  the dependency set requires native compilation beyond autolinking.
- `minifyEnabled true` is on for release with the rules in `app/proguard-rules.pro`; the
  first release build should be smoke-tested on a real device.
