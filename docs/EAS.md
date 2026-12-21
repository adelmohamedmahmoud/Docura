# Hosted build assessment (Expo EAS Build)

Assessment only. Nothing was uploaded, no account was created, no build was requested.

> This file is the detail for **Route B** in `docs/APK-ROUTES.md`, which compares it with a
> GitHub Actions build (Route A, the recommended one) and a local SDK build (Route C).

## 1. Is this project eligible as it stands?

Not yet — but close, and nothing here is a dead end.

EAS Build builds *Expo* projects, including bare React Native projects that have been set up
as a bare Expo project. This repository is a plain React Native project: there is no `expo`
dependency and `app.json` has no `expo` block. So the first step would be
`npx install-expo-modules@latest` (or adding the `expo` package plus an `expo` key in
`app.json`). That adds the Expo modules runtime to the binary; it does not require rewriting
any of the code, and the `android/` directory stays authoritative.

Native dependencies and their cloud-build status:

| Package | Native code | EAS compatibility | Config needed |
| --- | --- | --- | --- |
| `@op-engineering/op-sqlite` | C++ / JSI, CMake | Builds on EAS images (NDK + CMake preinstalled) | none; longer build |
| `react-native-reanimated` 4 | C++ worklets | Supported, requires new architecture (already on) | babel plugin already in `babel.config.js` |
| `@react-native-community/blur` | Kotlin/Java | Fine | none |
| `react-native-mmkv` | C++ (MMKV core) | Fine | none |
| `react-native-screens`, `safe-area-context` | native views | Fine | none |
| `react-native-pdf` + `react-native-blob-util` | PdfRenderer + OkHttp | Fine (PDFium optional) | `expo-build-properties` not required |
| `react-native-gesture-handler` 3 | native | Fine | `MainActivity` unchanged |
| `react-native-document-picker` | native | Fine | none |

Nothing in the set is incompatible. The heaviest is `op-sqlite`, which compiles from source.

## 2. What an APK build profile needs

An `eas.json` with a profile that asks for an APK rather than the default AAB:

```json
{
  "cli": { "appVersionSource": "local" },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "production": {
      "android": { "buildType": "app-bundle" }
    }
  }
}
```

`buildType: "apk"` is the only setting that changes the artefact. `distribution: "internal"`
makes EAS host the APK behind an install link instead of pushing to Play.

## 3. Would the APK install on a normal phone?

Yes. EAS generates a keystore for the project (or accepts one you provide) and signs the APK
with it; an internally distributed APK is signed and installable outside the Play Store, as
long as the phone allows installing from unknown sources. The keystore EAS creates must be
kept: every future update needs the same key to install over the previous version.

## 4. What would break in the cloud but works locally

- **Gradle wrapper JAR.** EAS runs `./gradlew`; this repository ships
  `gradle/wrapper/gradle-wrapper.properties` but not the wrapper JAR or `gradlew` script
  (generated locally by `gradle wrapper`). Without them the build fails immediately. Generate
  and commit them, or let EAS provision Gradle.
- **Fonts.** `react-native.config.js` points at `assets/fonts`. EAS runs the same asset
  linking, so the bundled TTFs are fine — but a `.gitignore` that excludes binaries would
  silently drop them.
- **`main` entry.** Metro and EAS expect `package.json#main`. It was missing and has been
  added as `index.js`.
- **Local-only assumptions.** There is no `local.properties` and no hard-coded SDK path, so
  nothing depends on this machine. The SQLite file, MMKV store and cache are all created at
  runtime under the app's private directory.
- **Secrets.** None. There is no backend, no API key and no network permission, so a cloud
  build has nothing to leak.

The honest summary: EAS is a viable path to an installable APK, and the work to get there is
configuration (Expo package, `eas.json`, wrapper JAR, keystore), not code changes.
