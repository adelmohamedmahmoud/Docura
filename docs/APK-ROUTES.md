# Routes to a real installable APK

The project is a **bare React Native 0.89 app with a committed `android/` directory**. It has no
`expo` package and does not use Expo modules. Its native dependencies are real and need
compiling: MMKV, op-sqlite, reanimated 4, blur, gesture-handler, screens, svg, pdf, document
picker, plus DOCURA's own Kotlin modules (PDFBox-Android, ML Kit, CameraX).

That shape decides which build services fit. A hosted service that expects an Expo-managed
project has to be adapted; one that just runs Gradle does not.

Three routes, all free at this scale. None has been tried: no account was created and nothing
was uploaded.

## Route A — GitHub Actions (recommended)

**Fits because:** the service runs `./gradlew` on the project as it is. No dependency changes, no
new SDK, no Expo layer.

- **Account:** a GitHub account. The repository can be private.
- **Cost:** free and unlimited on a public repository. On a private repository it draws from the
  plan's included compute minutes, then bills per minute. A first build takes roughly 10-20
  minutes on a 4-core runner; private-repo runners are 2 cores.
- **What must be in the repo:** `.github/workflows/android.yml` (already written, never run),
  `package-lock.json` for `npm ci`, and the four keystore secrets in repository settings:
  `DOCURA_KEYSTORE_BASE64`, `DOCURA_STORE_PASSWORD`, `DOCURA_KEY_ALIAS`, `DOCURA_KEY_PASSWORD`.
- **Exact commands:** push the repo, then either run the workflow from the Actions tab or
  `git tag v0.1.0 && git push --tags`. The APK arrives as the `docura-release-apk` artifact.
- **Output:** a real, signed, installable `app-release.apk`.
- **Risk:** the runner image must carry Android SDK 35 and NDK 27.1. If the NDK is missing, the
  job fails at `op-sqlite` and one `sdkmanager` step fixes it.

### Route A with no secrets at all

Yes: a **debug APK needs nothing but the repo and the workflow file**. Gradle signs debug
builds with a debug certificate the Android build tools generate themselves in
`$HOME/.android/debug.keystore`; no keystore, password or secret is involved (Android's own
signing documentation states this, and adds that app stores refuse debug certificates for
publishing).

One correction to the obvious plan: do **not** ship the debug APK. A debug APK carries no
JavaScript bundle; it loads the bundle from a Metro server on the developer's machine, so on a
phone by itself it stops at "Unable to load script". The workflow therefore runs
`assembleRelease` with no keystore, and `app/build.gradle` falls back to
`signingConfigs.debug` when `DOCURA_STORE_FILE` is absent. That APK bundles the JavaScript and
runs standalone.

What that APK is: a real, minified (R8), JS-bundled app that installs on a normal phone once the
phone allows "install unknown apps" for whatever app delivers the file. What it is not:
publishable to Google Play, which rejects debug certificates. Its application id is the release
id (`com.docura`), so it cannot sit side by side with a later store build; uninstall it first.

## Route B — EAS Build (Expo)

**Fits, with one caveat:** EAS documents support for projects created with `npx react-native`,
and it builds bare projects by running Gradle against the committed `android/` directory. Expo's
own adoption guide, however, lists installing the `expo` package as the prerequisite for Expo
services. Adding `expo` to a bare RN 0.89 project with reanimated 4 is a dependency change that
would have to be tested, and it is the one thing that makes this route less safe than Route A.

- **Account:** an Expo account (free plan).
- **Cost:** free plan is $0 and includes 15 Android builds per month on a low-priority queue
  (verified on Expo's pricing page, December 2026). Starter is $19/month if the queue is too slow.
- **What must be in the repo:** `eas.json` with an APK profile, and `expo` + `expo-modules-core`
  installed if EAS insists on them.
- **Exact commands:**
  ```bash
  npm install --global eas-cli
  eas login
  eas build:configure --platform android
  # eas.json: { "build": { "preview": { "android": { "buildType": "apk" } } } }
  eas build --platform android --profile preview
  ```
- **Output:** a real installable APK, download link in the build page. EAS also generates and
  stores the keystore if you do not supply one, which removes the signing step entirely.
- **Risk:** the Expo dependency change; EAS's own build image versions versus RN 0.89.

## Route C — any machine with the Android SDK

**Fits because:** it is the documented path in `docs/BUILD.md` and needs nothing but a JDK.

- **Account:** none.
- **Cost:** $0 (bandwidth and time only).
- **What is needed:** JDK 17, Android platform 35, build-tools 35.0.0, and NDK 27.1 + CMake only
  if `op-sqlite` compiles from source.
- **Exact commands:** `cd android && ./gradlew assembleRelease` with the four signing properties,
  or `assembleRelease` with no properties for an APK signed with the debug certificate (see
  above).
- **Output:** a real installable APK.

## What I would pick, and why

**Route A.** The project is bare, its `android/` directory is committed and complete, and the
workflow only needs Gradle. It adds no dependency to an app that already has to be careful with
RN 0.89 and reanimated 4, it keeps the keystore in secrets rather than on a third-party build
service, it is free without limits on a public repo, and every build is reproducible from the
tag that triggered it. Route B is the better choice only if the keystore should be handled by
someone else and a dependency change is acceptable. Route C is the fastest if any machine with
the SDK is available at all.

## What I cannot verify from here

- That the project compiles. There is no JDK compiler, no Android SDK and no Gradle on this
  machine, so every Kotlin file is unverified (see `docs/NATIVE-STATUS.md`).
- Whether `ubuntu-latest` currently carries NDK 27.1. If not, the build needs one `sdkmanager`
  step.
- Whether EAS accepts this bare project without the `expo` package in practice; the docs allow
  bare projects, but the adoption guide assumes the package is installed.
- Real queue and build times on either service.
