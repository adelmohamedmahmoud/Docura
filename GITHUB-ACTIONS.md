# DOCURA: build an installable APK on GitHub Actions

This bundle is the whole project as it sits on disk, ready to push to a GitHub repository so a
GitHub-hosted runner builds the APK. Nothing here has been uploaded anywhere, and the workflow
has never been executed, so treat the first run as a test of the workflow itself.

## Which APK to build first

Build `assembleRelease` with **no secrets**. `android/app/build.gradle` signs the release variant
with the debug certificate when no keystore is supplied, and a release APK carries the JavaScript
bundle inside it. That APK installs on a Samsung phone and runs on its own.

`assembleDebug` is the wrong first choice for a phone: a debug APK expects a Metro server on a
development machine and shows "Unable to load script" when it runs alone. Use it only when you
want to attach a debugger.

A release build signed with the debug certificate is installable but not publishable. A Play
upload needs a real keystore, which is the secrets section below.

## Steps, in order

1. Create an empty repository on GitHub (private is fine). Do not add a README, a .gitignore or a
   licence: this bundle already has them.
2. On a machine with this bundle unzipped:

       cd docura
       git init
       git add .
       git commit -m "DOCURA 0.1.0"
       git branch -M main
       git remote add origin git@github.com:<account>/<repo>.git
       git push -u origin main

3. In the repository, open the **Actions** tab, choose **Android APK** in the left list, press
   **Run workflow**, keep `assembleRelease`, and start it.
4. Wait for the run. A first build takes roughly 15 to 25 minutes: Gradle downloads itself, then
   the Android Gradle plugin downloads the NDK on first use. Later runs are a few minutes because
   of the Gradle cache step.
5. When the run finishes green, open it and download the **docura-apk** artifact from the
   *Artifacts* section. Unzip it: it contains `docura-0.1.0.apk`.
6. Install it on the phone either by copying the APK to the phone and opening it (allow "install
   unknown apps" for the file manager when asked), or with a USB cable:

       adb install -r docura-0.1.0.apk

The workflow also writes the APK size and how it was signed into the run's summary page.

## What the runner is told, and why

| Setting | Value | Where it comes from |
| --- | --- | --- |
| Runner | `ubuntu-latest` | GitHub-hosted, 4 vCPU / 16 GB, enough for this build |
| JDK | Temurin 17 | `compileOptions` and `kotlinOptions` in `android/app/build.gradle` are 17 |
| Node | 22 LTS | `package.json` requires `>= 20`; React Native 0.89 needs 20 or newer |
| Android SDK | `platforms;android-35`, `build-tools;35.0.0` | `android/build.gradle` ext block |
| Gradle | 8.14, via `android/gradlew` | `android/gradle/wrapper/gradle-wrapper.properties` |
| Module and task | `:app`, `assembleRelease` | `android/settings.gradle` |
| minSdk / target | 24 / 35 | `android/build.gradle` ext block |

The job runs `npx tsc --noEmit` and `npm test` before Gradle, so a type error or a failing test
stops the run in seconds instead of twenty minutes into the build.

## Secrets, only if you want a publishable APK

All four or none. With none, the build still succeeds and produces the debug-certificate APK.

- `DOCURA_KEYSTORE_BASE64`: the keystore, base64 encoded:
  `base64 -w0 docura-release.keystore`
- `DOCURA_STORE_PASSWORD`
- `DOCURA_KEY_ALIAS`
- `DOCURA_KEY_PASSWORD`

To create the keystore once, on any machine with a JDK:

    keytool -genkeypair -v -keystore docura-release.keystore -alias docura \
      -keyalg RSA -keysize 2048 -validity 10000

Add the four values under **Settings → Secrets and variables → Actions → New repository secret**.
Keep the keystore file itself somewhere safe and out of the repository: losing it means you cannot
update an app already published with it.

## What is not verified

The workflow has never run. It is written against the project's real paths, module name, build
variant, SDK levels and Node requirement, and every one of those was read from the files in this
bundle rather than assumed. What only a first run can prove: that the SDK package install step
finds those exact package names, that the Gradle cache key matches, and that the build produces
`android/app/build/outputs/apk/release/app-release.apk`.

The native Kotlin module in `android/app/src/main/java/com/docura/toolkit/` is part of this build.
It has never been compiled, so the first Gradle run is also the first time it is compiled. If it
fails, the failure will be in that directory, and `docs/NATIVE-STATUS.md` lists what is in there.

## What is in this bundle

Everything except `node_modules/`, `preview-dist/`, `shots/` and Android build outputs.
`package-lock.json` is included, so `npm ci` resolves exactly the versions this project used.
