# Module 2 — Permissions

## Implementation target

The current main branch is a Firebase-backed web app packaged for Android with Capacitor. This module uses browser permission APIs in the web client and Capacitor Camera / Push Notifications plugins in the Android wrapper. There is no checked-in Flutter project or iOS target in this repository; iOS Info.plist configuration is not applicable to this current build.

## Permission flow

- Camera: requested only after the user selects Allow in the rationale dialog. In a browser it requests a temporary camera stream and immediately stops all tracks. Future video-call or take-photo actions should call requestPermission('camera') at point of use.
- Microphone: same rationale flow; browser stream is stopped immediately. Future voice/video call or voice-note actions should call requestPermission('microphone') immediately before capture.
- Notifications: onboarding completion shows the rationale once per browser installation. If granted, the existing push setup is started. Android uses the Capacitor Push Notifications plugin when available.

## Settings

Profile → Settings & Permissions displays the current permission state for camera, microphone, and notifications. Each action explains why access is needed before requesting it. A denied permission offers a route/instructions to device or browser settings. Other app functions remain available when access is declined.

## Android build configuration

The GitHub Actions Android workflow installs Capacitor Camera and Push Notifications plugins, explicitly imports them in `native-permissions-entry.js`, bundles them as `www/native-permissions.js`, and adds `android.permission.CAMERA`, `android.permission.RECORD_AUDIO`, and `android.permission.POST_NOTIFICATIONS`. The app loads this bridge only in the native wrapper. Runtime prompts remain just-in-time; manifest declarations alone do not grant access.

## Tests

Run from the repository root:

node --input-type=module --check < permissions.js
node --test tests/permissions.test.mjs tests/onboarding-validation.test.mjs

GitHub Actions runs these checks on relevant changes. These tests verify source structure and validation behavior; they do not replace physical Android permission testing.

## Manual Android test checklist

1. Install a fresh debug APK on an Android 13+ device.
2. Complete onboarding and confirm the notification rationale appears once.
3. Choose Not now and confirm chats remain usable.
4. Open Profile → Settings & Permissions and verify all three status rows render.
5. Tap Allow for camera and microphone and confirm Android permission prompts appear only after the rationale.
6. Deny a permission and verify the app remains usable and settings guidance is shown.
7. Grant notifications and verify the push registration flow can proceed.

## Known limitations

- Android runtime behavior still requires a successful APK build and physical-device verification.
- Camera and microphone are permission checks only; camera capture, voice notes, and WebRTC calling are later modules.
- iOS is not built by the current repository workflow, so NSCameraUsageDescription and NSMicrophoneUsageDescription have not been added to an iOS target.
- Web browser support depends on HTTPS and browser permission support.

## Verification status (20 December 2026)

- Onboarding and permission CI workflow passed: 15 tests passed, 0 failed.
- Android workflow successfully installed Capacitor plugins, generated the native Android project, and bundled both native bridges. It then stopped at the strict Firebase configuration check because `GOOGLE_SERVICES_JSON_BASE64` contains a different Firebase project than the expected `kakarot-chat` project. APK generation and physical Android permission-prompt testing remain pending until the correct `google-services.json` is supplied.
