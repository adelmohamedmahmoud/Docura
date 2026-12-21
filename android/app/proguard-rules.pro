# React Native
-keep,allowobfuscation @interface com.facebook.proguard.annotations.DoNotStrip
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.docura.** { *; }

# DOCURA native bridges referenced by name from JS (services/nativeBridge.ts)
-keep class com.docura.pdf.** { *; }
-keep class com.docura.toolkit.** { *; }
-keep class com.docura.scanner.** { *; }
-keep class com.docura.office.** { *; }

-dontwarn okhttp3.**
-dontwarn okio.**
