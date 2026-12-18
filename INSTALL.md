# Stock Transfer: batch pick and transmit — install guide

You will do three things: (A) update your Google script, (B) put the phone app on a free website, (C) install the phone app on each Android phone.

## A. Google script (about 15 minutes)
1. Open your Google Sheet > **Extensions > Apps Script**.
2. **Add the backend:** click **+** next to Files > **Script**, name it `BatchCode`, and paste all of `BatchCode.gs`.
3. **Add the admin page:** click **+** > **HTML**, name it exactly `Batch`, and paste all of `Batch.html`.
4. **Router edits:** open `Code.gs` and make the 3 small edits in `RouterPatch.txt`.
5. **Kiosk form:** open `TransferLogView.html` and make the 3 pastes in `KioskPatch.txt`.
6. Select the function `setupBatchSheets` in the editor, press **Run**, and approve the permissions. It creates the **Batches** and **Batch Units** sheets, renames the Store Transfer header "Branch" to "Store", and adds **Batch ID, Qty, Submitted By** in columns G to I.
7. **Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy.** The web app address stays the same.
8. Open `<your web app address>?page=batch`, sign in with an admin account, and check the **Batches** page loads.

## B. Phone app on your existing GitHub Pages website (about 10 minutes)
Your existing repository is `saturn-slash/store-transfer-scanner`. Keep that repository and its URL unchanged.

1. Download the complete repository ZIP before making changes, so you have a backup.
2. Replace the repository-root phone app files with the updated files: `index.html`, `manifest.webmanifest`, `sw.js`, `jsQR.js`, `qrcode.js`, `icon-192.png`, and `icon-512.png`.
3. Keep `transfer-log-scanner.html`, `scanner.html`, `scanner.js`, `BatchCode.gs`, and `Batch.html` in the repository. Do not delete the separate computer-side scanner page.
4. Commit the changes to the `main` branch and wait for GitHub Pages to publish.
5. Your existing URL remains `https://saturn-slash.github.io/store-transfer-scanner/`.

The root `index.html` is the phone Stock Pick app. The old green-and-white interface scans the admin batch QR; the separate `transfer-log-scanner.html` page is for the computer webcam that receives the phone's selection QR.

## C. Each Android phone (about 2 minutes)
1. Open `https://saturn-slash.github.io/store-transfer-scanner/` in **Chrome** while the phone has internet.
2. Chrome menu (three dots) > **Install app** (or "Add to Home screen"). Allow the camera when asked.
3. Open the app once from the home screen while online so the offline files are cached. From then on it can open with no signal. The manifest requests full-screen display; Android may still show system navigation or status UI depending on the device.

## How it is used
1. **Admin:** `?page=batch` > New batch > pick the store, add item codes, tick serials (or enter a furniture quantity) > **Post batch**. The QR code(s) appear.
2. **Phone (no internet needed):** open the app > **Scan batch QR** (scan every part, if there are several) > tick the serials > **Show QR for the form**.
3. **Form computer:** kiosk page > orange **Stock Transfer** button > **Receive from phone** > hold the phone's QR to the webcam.
4. The form loads the first item code, with the store locked. Scan each unit, type the pull-out name, and **Submit**. It moves to the next item code until the batch is done.
Manual encoding still works as before on the **Manual encoding** tab.

## Please check these (I could not test them from here)
- **Furniture quantity:** the code adds up aging columns G, I, K, M, O, Q, S as the quantity on hand. If your furniture rows keep the quantity elsewhere, change `BATCH_QTY_COLS` at the top of `BatchCode.gs`.
- **Cost:** read from aging column F (cost of one unit; a pair counts once). Change `BATCH_COST_COL` if needed. Check one batch's total against your report.
- **Webcam inside Google's page:** Google can block the webcam inside web apps. If the form says the camera is not available, use **Use a photo instead** (take a picture of the phone screen), or open the kiosk page in its own tab.
- **Expiry:** batches expire after 24 hours (`BATCH_EXPIRY_HOURS`).
- **Submitted serials:** they stay unavailable until the batch completes; after that they come back into the list until your aging report no longer includes them.

## Test checklist
- Post a batch with 2 item codes (one furniture, one with a paired serial). Check no costs appear in the phone app.
- Scan the batch QR with the phone in airplane mode. Pick serials. Show the QR to the form.
- Scan a wrong unit and the same unit twice. Both should be refused.
- Close the form halfway, show the phone QR again, and check it resumes at the next item code.
- Cancel a batch and check its serials return to the New batch list.
- Open the Store Transfer sheet and check the rows (Store, item code, serials, pull-out, batch ID, qty, email).
