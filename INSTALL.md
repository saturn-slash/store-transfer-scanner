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

## B. Phone app on a free website (about 10 minutes)
The app must be on an https address. GitHub Pages is free:
1. Create a free account at github.com and a new **public** repository (for example `stock-pick`).
2. **Add file > Upload files:** upload everything inside the `phone-app` folder (index.html, sw.js, manifest.webmanifest, jsQR.js, qrcode.js, both icons). Commit.
3. **Settings > Pages > Source: Deploy from a branch > main > / (root) > Save.**
4. After a minute your app is at `https://<your-name>.github.io/stock-pick/`.

The app contains no business data, only the code to read QR codes. Batch data arrives through the admin's QR.

## C. Each Android phone (about 2 minutes)
1. Open the address above in **Chrome** while the phone has internet.
2. Chrome menu (three dots) > **Install app** (or "Add to Home screen"). Allow the camera when asked.
3. Open the app once from the home screen. From now on it opens with no signal.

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
