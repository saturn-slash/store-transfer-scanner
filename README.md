# Stock Pick — Android offline PWA

This repository hosts the phone-side Stock Pick app at the repository's existing GitHub Pages URL. The app uses the green-and-white Stock Pick interface, scans the administrator's batch QR parts, saves batches on the phone, and displays selection QR parts for the Transfer Log computer.

## GitHub Pages

Keep the repository name and its Pages URL unchanged. In **Settings → Pages**, use **Deploy from a branch**, branch `main`, folder `/ (root)`. The phone app is the root `index.html`; its local QR libraries, icons, manifest, and service worker must remain beside it.

## Install on Android

1. Open the GitHub Pages URL in Chrome for Android while online.
2. Allow the page to finish loading and grant camera permission when prompted.
3. Use Chrome's ⋮ menu and choose **Install app** or **Add to Home screen**.
4. Launch Stock Pick from the home screen. The manifest requests full-screen display; Android may still show system navigation/status UI depending on device settings.
5. Open it online once before using it offline so the service worker can cache the app and QR libraries.

## Offline workflow

1. Admin posts a batch in the Apps Script admin page. The batch QR may contain multiple parts.
2. On the phone, open Stock Pick and choose **Scan batch QR**. Scan all displayed parts; the camera is the phone app's batch reader, not the computer's Transfer Log camera.
3. The batch is saved locally. The saved batch card and pick screen show its creation date/time when the QR includes it.
4. Select the serials or furniture quantities, then choose **Show QR for the form**. Keep the phone QR visible until the computer receives it.
5. On the computer, use the separate Transfer Log camera scanner launched from the Transfer Log form. It reads the phone's selection QR and sends it to the open form.

## Important separate scanner pages

- `transfer-log-scanner.html` is the separate computer webcam page used by the Transfer Log flow. Keep it in the repository.
- `scanner.html` and `scanner.js` are retained as separate scanner assets for compatibility. They are not the phone's batch scanning interface.
- `BatchCode.gs` and `Batch.html` are the Apps Script batch backend/admin page; they are not part of the phone PWA runtime.

## Offline storage

Batch data is stored in the phone browser's local storage. Do not clear Chrome site data until the batch is completed. The phone does not need internet to select units or generate the return QR. Apps Script and the computer still need internet to verify and submit the transfer.
