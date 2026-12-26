# Cómo probar la app en tu Android

Resumen corto: **no necesitás el emulador y no necesitás compilar localmente**.
El APK se compila en GitHub Actions y lo instalás en el teléfono a mano.

## Opción A — GitHub Actions (recomendada para esta máquina)

Tu equipo tiene 8 GB de RAM; el build de un APK de React Native con New
Architecture pide bastante memoria (Gradle + Kotlin + CMake en paralelo). En los
runners de GitHub hay 16 GB, así que la build va sobrada y a vos no te cuesta
recursos.

1. Subí el repo a GitHub y corré el workflow `.github/workflows/android-apk.yml`
   (o desde la pestaña Actions: "Build Android APK" -> "Run workflow").
2. Cuando termine, bajá el artefacto `ondevice-qwen-apk` (un `.apk`).
3. Pasalo al teléfono y abrilo: Android te va a pedir permitir "instalar apps
   de orígenes desconocidos" para el explorador de archivos. Activá ese permiso
   solo para esa app.

El APK va firmado con el keystore de debug (así viene el template de RN), así
que instala sin más. Es un build `release`: trae el bundle JS adentro, no
necesita Metro ni el computador conectado.

### Lo que pasa la primera vez en el teléfono

La app arranca, perfila el equipo y elige el modelo Qwen según la RAM
disponible. Todavía no hay pesos descargados, así que tocá **Modelos** ->
"Descargar". Son entre 0.6 GB y 3.1 GB según el modelo; hacelo con Wi-Fi.

Después: **Chat** y escribí. La respuesta se genera entera en el teléfono.

## Opción B — Compilar local (si preferís no subir el código)

Hace falta (no hay nada de esto instalado en la maquina):

- Android SDK con `platforms;android-37`, `build-tools;37.0.0`
- NDK `28.2.13676358`
- CMake `3.22.1`
- JDK 17 o 21

En Arch se puede con los paquetes de AUR `android-sdk`, `android-ndk` y
`android-cmake`, o bajando el command line tools de Google. Después:

```bash
echo "sdk.dir=/ruta/al/Android/Sdk" > android/local.properties
npm install
cd android && ./gradlew assembleRelease
```

El APK sale en `android/app/build/outputs/apk/release/`.

Con 8 GB de RAM la build se puede hacer, pero:
- cerrá el navegador y los IDE antes de compilar;
- el default de `android/gradle.properties` ya está en `-Xmx2048m`; si
 qwerty, subilo a `-Xmx3072m` solo si tenés RAM libre;
- la primera build tarda 15-25 minutos (codegen de New Architecture + C++).

Para instalar en el teléfono por USB: activá "Opciones de desarrollador" ->
"Depuración USB" y usá `adb install android/app/build/outputs/apk/release/*.apk`.
Ojo: `adb` viene con el SDK, no con el NDK.

## Opción C — El emulador (no recomendado acá)

`/dev/kvm` existe en la maquina, asi que el emulador andaria, pero con 8 GB
de RAM y ~3.9 GB libres te vas a pelear con la VM: el AVD se queda sin memoria
y el host se pone lento. El telefono de verdad es mas rapido (no emula la CPU) y
es lo que querés probar igual.

Si igual lo probas: creá un AVD con API 37 y perfil de 2 GB de RAM, sin
Play Store, y solo para pruebas de UI.

## Que falta para produccion

- El APK de release va firmado con el keystore de debug: para publicar en
  Play hace falta un keystore propio (y `signingConfigs.release` en
  `android/app/build.gradle`).
- `android/app/build.gradle` tiene el `enableProguardInReleaseBuilds = false`.
- Falta versionado (`versionCode`/`versionName`).
