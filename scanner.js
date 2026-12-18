'use strict';

let scanner = null;
let sent = false;
let lastPayload = null;

const $ = id => document.getElementById(id);

function status(message) {
  const el = $('desktopStatus');
  if (el) el.textContent = message;
}

async function stop() {
  if (!scanner) return;
  try { await scanner.stop(); } catch (e) {}
  try { await scanner.clear(); } catch (e) {}
  scanner = null;
}

function isValidSelection(p) {
  if (!p || typeof p !== 'object' || !p.b || !p.p || typeof p.p !== 'object' || Array.isArray(p.p)) return false;
  const entries = Object.entries(p.p);
  if (!entries.length) return false;
  return entries.every(([code, value]) => {
    if (!String(code).trim()) return false;
    if (Array.isArray(value)) return value.length > 0 && value.every(n => Number.isInteger(Number(n)) && Number(n) >= 0);
    return Number.isInteger(Number(value)) && Number(value) >= 1;
  });
}

function onQr(raw) {
  if (sent) return;

  let payload;
  try { payload = JSON.parse(raw); }
  catch (e) {
    status('QR read, but it is not valid selection JSON.');
    return;
  }

  // Current phone app emits the exact receiveSelection schema: { b: batchId, p: { itemCode: [serial indexes] | quantity } }.
  if (!isValidSelection(payload)) {
    status('QR detected, but its selection data is invalid or belongs to a different QR workflow.');
    return;
  }

  if (!window.opener || window.opener.closed) {
    status('No Transfer Log window is connected. Close this page and reopen the scanner using Receive from phone.');
    $('fallback')?.classList.remove('hidden');
    return;
  }

  lastPayload = payload;
  sent = true;
  status('Selection QR received. Sending batch ' + payload.b + ' to Transfer Log…');

  try {
    // Keep the payload unchanged. Transfer Log must pass this object to receiveSelection(sid, payload).
    window.opener.postMessage({ type: 'OFFLINE_BATCH_SELECTION', payload: payload }, '*');
    status('Selection sent from scanner. Check the Transfer Log tab for its confirmation or error.');
    const restart = $('restartBtn');
    if (restart) restart.textContent = 'Scan another selection';
    navigator.vibrate?.(60);
  } catch (e) {
    sent = false;
    status('Could not send selection: ' + (e.message || e));
  }
}

async function start() {
  await stop();
  sent = false;
  lastPayload = null;
  if (!window.Html5Qrcode) {
    status('QR scanner library did not load. Reload this page while online.');
    return;
  }
  try {
    scanner = new Html5Qrcode('desktopReader');
    const cameras = await Html5Qrcode.getCameras();
    if (!cameras.length) throw new Error('No webcam was found.');
    const camera = cameras.find(c => /webcam|camera|integrated/i.test(c.label)) || cameras[0];
    await scanner.start(camera.id, { fps: 12, qrbox: { width: 250, height: 250 } }, onQr, () => {});
    status('Webcam ready. Scan the selection QR displayed on the phone.');
  } catch (e) {
    scanner = null;
    status('Could not start webcam: ' + (e.message || e) + '. Check camera permission and close other apps using the camera.');
  }
}

$('restartBtn')?.addEventListener('click', async () => {
  await stop();
  sent = false;
  lastPayload = null;
  $('fallback')?.classList.add('hidden');
  if ($('restartBtn')) $('restartBtn').textContent = 'Restart camera';
  start();
});

$('closeBtn')?.addEventListener('click', async () => {
  await stop();
  if (window.opener) window.close();
  else status('Camera stopped. You can close this tab.');
});

start();
