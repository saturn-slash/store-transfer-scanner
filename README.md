# Stock Pick Offline — Android PWA

This is an installable Android Progressive Web App (PWA). It reads the administrator's **data QR codes** and stores the signed batch on the phone. It does not call Google Apps Script or require internet while staff select items and generate the return QR codes.

## Host it once over HTTPS

The PWA needs an HTTPS origin so Android Chrome can install it, grant camera access, and run its service worker. GitHub Pages is a simple free host:

1. Create a GitHub repository, for example `stock-pick-offline`.
2. Upload **the contents of this folder** to the repository's root. Keep `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.webmanifest`, and the icon files together.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
5. Wait for GitHub Pages to publish the site. Its URL will look like `https://YOUR-ACCOUNT.github.io/stock-pick-offline/`.

## Install on Android

1. Connect the phone to the internet once.
2. Open the GitHub Pages URL in **Chrome for Android**.
3. Wait until the app finishes loading. The footer should show **Offline app and QR tools cached**.
4. Tap Chrome's ⋮ menu and choose **Install app** (or **Add to Home screen**, depending on Chrome version).
5. Open **Stock Pick** from the home screen while still online once, then close it.
6. Turn on Airplane mode and reopen the installed app. Confirm that it opens, can scan a test QR, can display generated QR codes, and retains a saved test batch.
7. Grant camera permission when prompted. The camera is used only to read the admin's QR codes.

The phone's normal camera app is not used to interpret the data QR. Staff must open the installed Stock Pick app and scan inside it.

## Computer webcam scanner

The `scanner.html` page is a separate top-level HTTPS page for the computer webcam. Apps Script HTML Service blocks camera access inside its sandboxed iframe, so the Transfer Log opens this page in a separate popup/tab. The scanner collects the phone selection QR parts and returns the decoded data to the opener with `postMessage`; the Transfer Log validates the message origin and then asks Apps Script to verify the signed batch.

After publishing this folder, copy the full `scanner.html` URL into the `OFFLINE_SCANNER_URL` constant near the top of the Transfer Log `Index.html`. Allow popups for the Apps Script web-app page.

## Offline workflow

1. Admin posts a batch from the online Apps Script admin page.
2. Admin screen displays one or more QR codes containing the actual item codes and serial numbers. Scan every part with Stock Pick.
3. Staff select serials or furniture quantities offline.
4. Stock Pick displays the selection as one or more QR codes. Tap **Next code** after the Transfer Log computer has read each code.
5. The computer webcam reads all parts and sends the combined selection to Apps Script for signature and membership verification.

## Notes

- The batch QR payloads are dynamically split by encoded size. The number of serials per QR depends on serial length and item-code length; it is not a fixed serial count.
- Batch data is stored locally in the browser's local storage. Do not clear Chrome site data before completing the batch.
- The PWA does not transmit selections over Wi-Fi or mobile data. The QR displayed on the phone is the return channel.
- The computer and admin still need internet access to use Apps Script and save to Google Sheets.
- Keep this PWA on an HTTPS host. Do not open `index.html` as a local file; service workers and camera access require HTTPS (or localhost for development).
