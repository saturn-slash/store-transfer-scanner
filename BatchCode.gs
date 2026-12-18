// ============================================================
// BATCH PICK & TRANSMIT  —  NEW FILE: BatchCode.gs
// Additive only. Uses helpers that already exist in Code.gs.
// Run setupBatchSheets() ONCE from the editor after pasting.
// ============================================================
const BATCH_SHEET = 'Batches';
const UNITS_SHEET = 'Batch Units';
const BATCH_EXPIRY_HOURS = 24;
const BATCH_COST_COL = 6;                          // aging column F = cost of ONE unit (a pair = one unit)
const BATCH_QTY_COLS = [7, 9, 11, 13, 15, 17, 19]; // aging quantity columns (G,I,K,M,O,Q,S). Furniture qty = their sum. VERIFY.
const BATCH_ACTIVE = ['Posted', 'Selected', 'In progress'];
const BATCH_HDR = ['BatchID', 'Store', 'Status', 'CreatedBy', 'CreatedAt', 'ExpiresAt', 'ReceivedAt', 'CompletedAt'];
const UNIT_HDR  = ['BatchID', 'ItemCode', 'Kind', 'Serial', 'Qty', 'UnitCost', 'Age', 'State', 'PickedQty'];
// Units.State: Reserved | Selected | Submitted | Released

function setupBatchSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const b = ss.getSheetByName(BATCH_SHEET) || ss.insertSheet(BATCH_SHEET);
  if (b.getLastRow() < 1) b.getRange(1, 1, 1, BATCH_HDR.length).setValues([BATCH_HDR]).setFontWeight('bold');
  b.getRange(2, 5, Math.max(b.getMaxRows() - 1, 1), 4).setNumberFormat('MM/dd/yyyy HH:mm:ss');
  const u = ss.getSheetByName(UNITS_SHEET) || ss.insertSheet(UNITS_SHEET);
  if (u.getLastRow() < 1) u.getRange(1, 1, 1, UNIT_HDR.length).setValues([UNIT_HDR]).setFontWeight('bold');
  u.getRange(2, 2, Math.max(u.getMaxRows() - 1, 1), 3).setNumberFormat('@');   // item code, kind, serial as text
  batchStoreSheet_();                                                           // Store Transfer: Branch -> Store + 3 new columns
  return 'Batch sheets ready.';
}

// Store Transfer sheet (EXT_SHEET): header "Branch" becomes "Store"; adds Batch ID, Qty, Submitted By in G:I
function batchStoreSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(EXT_SHEET);
  if (!sh) {
    sh = ss.insertSheet(EXT_SHEET);
    sh.getRange(1, 1, 1, 9).setValues([['Timestamp', 'Date', 'Store', 'Model / Item Code', 'Scanned SN', 'Pull-out By', 'Batch ID', 'Qty', 'Submitted By']]).setFontWeight('bold');
  } else {
    if (String(sh.getRange(1, 3).getValue()).trim().toLowerCase() === 'branch') sh.getRange(1, 3).setValue('Store');
    if (String(sh.getRange(1, 7).getValue()).trim() === '')
      sh.getRange(1, 7, 1, 3).setValues([['Batch ID', 'Qty', 'Submitted By']]).setFontWeight('bold');
  }
  return sh;
}

// ── small helpers ────────────────────────────────────────────
function batchNum_(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? 0 : n; }
function batchSheet_(name) {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) throw new Error('Run setupBatchSheets() first.');
  return s;
}
function batchRows_(name) {
  const sh = batchSheet_(name), n = sh.getLastRow();
  if (n < 2) return { sh: sh, rows: [] };
  return { sh: sh, rows: sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues().map((v, i) => ({ row: i + 2, v: v })) };
}
function batchEff_(v) {   // effective status of a Batches row (adds "Expired")
  const st = String(v[2]), exp = v[5];
  if (BATCH_ACTIVE.indexOf(st) >= 0 && exp instanceof Date && new Date() > exp) return 'Expired';
  return st;
}
function batchStr_(d) { return d instanceof Date ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'MMM dd, yyyy HH:mm') : String(d || ''); }
function batchFail_(e) { return { success: false, error: String(e && e.message || e) }; }
function batchAdmin_(sid) { return requireAdmin_(sid); }

// ── aging file reads (cost + quantity, cached by the aging file's last-modified time) ──
function batchReadTab_(sh) {
  const start = FIFO_ADDON.DATA_START_ROW;
  if (sh.getLastRow() < start) return [];
  const vals = sh.getRange(start, 1, sh.getLastRow() - start + 1, 20).getDisplayValues();
  const out = []; let cur = '';
  vals.forEach((row, i) => {
    const ex = String(row[FIFO_ADDON.ITEMCODE_COL - 1] || '').trim();
    if (ex) cur = ex;
    let sn = String(row[FIFO_ADDON.SERIAL_COL - 1] || '').trim();
    if (/^\d{1,3}(,\d{3})+$/.test(sn)) sn = sn.replace(/,/g, '');
    let qty = 0;
    BATCH_QTY_COLS.forEach(c => { const q = batchNum_(row[c - 1]); if (q > 0) qty += q; });
    if (cur) out.push({ code: cur, sn: sn, b: formBucketOf_(row), cost: batchNum_(row[BATCH_COST_COL - 1]), qty: qty, row: start + i });
  });
  return out;
}

function batchLoadItem_(code) {   // code already normalized
  let stamp = 0;
  try { stamp = DriveApp.getFileById(FIFO_ADDON.AGING_SPREADSHEET_ID).getLastUpdated().getTime(); } catch (e) { stamp = 0; }
  const cache = CacheService.getScriptCache();
  const key = 'batchraw1:' + stamp + ':' + code.slice(0, 150);
  const hit = stamp ? cache.get(key) : null;   // without the Drive permission there is no cache, only a live read
  if (hit) return JSON.parse(hit);

  const ss = fifoAddOnAgingSS_();
  let res;
  if (formIsFurniture_(ss, code)) {
    let qty = 0, cost = 0;
    FORM_FURNITURE_TABS.forEach(n => {
      const sh = ss.getSheetByName(n);
      if (!sh) return;
      batchReadTab_(sh).forEach(r => {
        if (fifoAddOnNormalize_(r.code) !== code) return;
        qty += r.qty; if (!cost && r.cost) cost = r.cost;
      });
    });
    res = { kind: 'qty', qty: qty, cost: cost };
  } else {
    const by = {};
    FORM_SERIAL_TABS.forEach((n, t) => {
      const sh = ss.getSheetByName(n);
      if (!sh) return;
      batchReadTab_(sh).forEach(r => {
        if (fifoAddOnNormalize_(r.code) !== code || !r.sn) return;
        const k = fifoAddOnSerial_(r.sn);
        if (!by[k]) by[k] = { sn: r.sn, b: r.b, cost: r.cost, t: t, row: r.row };
      });
    });
    const serials = Object.keys(by).map(k => by[k])
      .sort((a, b) => (b.b == null ? -1 : b.b) - (a.b == null ? -1 : a.b) || a.t - b.t || a.row - b.row)   // oldest first
      .map(s => ({ sn: s.sn, b: s.b, cost: s.cost }));
    res = { kind: 'serial', serials: serials };
  }
  if (stamp) { try { cache.put(key, JSON.stringify(res), 21600); } catch (e) {} }
  return res;
}

// Run this ONCE from the editor if you see "You do not have permission to call DriveApp.getFileById".
// It opens the permission prompt for Drive, which the aging file lookup needs.
function authorizeBatch() {
  const id = FIFO_ADDON.AGING_SPREADSHEET_ID;
  const name = DriveApp.getFileById(id).getName();                      // Drive permission
  const tabs = SpreadsheetApp.openById(id).getSheets().length;          // Sheets permission (the aging file)
  const code = UrlFetchApp.fetch('https://oauth2.googleapis.com/', { muteHttpExceptions: true }).getResponseCode();  // external requests (sign-in)
  Logger.log('OK: ' + name + ' | ' + tabs + ' tabs | fetch ' + code);
  return 'OK: ' + name + ' | ' + tabs + ' tabs | fetch ' + code;
}

// What active batches already hold for an item code (serials and furniture quantity)
function batchReserved_(code) {
  const want = fifoAddOnNormalize_(code), active = new Set();
  batchRows_(BATCH_SHEET).rows.forEach(r => { if (BATCH_ACTIVE.indexOf(batchEff_(r.v)) >= 0) active.add(String(r.v[0])); });
  const ser = new Set(); let qty = 0;
  batchRows_(UNITS_SHEET).rows.forEach(r => {
    const v = r.v;
    if (!active.has(String(v[0])) || fifoAddOnNormalize_(v[1]) !== want || v[7] === 'Released') return;
    if (v[2] === 'Q') qty += Number(v[4]) || 0; else ser.add(fifoAddOnSerial_(v[3]));
  });
  return { serials: ser, qty: qty };
}

// ── admin: lists + availability ──────────────────────────────
// Item codes come from column A of the aging file, tabs Appliance through Promo Items
// (the same tabs as FIFO_ADDON.DETAIL_SHEETS, starting at DATA_START_ROW). Stores come from Database column D.
function batchAgingCodes_() {
  let stamp = 0;
  try { stamp = DriveApp.getFileById(FIFO_ADDON.AGING_SPREADSHEET_ID).getLastUpdated().getTime(); } catch (e) { stamp = 0; }
  const cache = CacheService.getScriptCache(), key = 'batchcodes1:' + stamp;
  if (stamp) { const hit = cache.get(key); if (hit) return JSON.parse(hit); }

  const ss = fifoAddOnAgingSS_(), seen = new Set(), codes = [];
  FIFO_ADDON.DETAIL_SHEETS.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < FIFO_ADDON.DATA_START_ROW) return;
    sh.getRange(FIFO_ADDON.DATA_START_ROW, FIFO_ADDON.ITEMCODE_COL, sh.getLastRow() - FIFO_ADDON.DATA_START_ROW + 1, 1)
      .getDisplayValues().forEach(r => {
        const c = String(r[0]).trim(), k = fifoAddOnNormalize_(c);
        if (c && !seen.has(k)) { seen.add(k); codes.push(c); }
      });
  });
  if (stamp) { try { cache.put(key, JSON.stringify(codes), 21600); } catch (e) {} }   // too big to cache is fine
  return codes;
}

function getBatchFormLists(sid) {
  try {
    batchAdmin_(sid);
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DB_NAME), n = sh.getLastRow();
    const seenS = new Set(), stores = [];
    if (n >= 2) {
      sh.getRange(2, DB_COL.BRANCH, n - 1, 1).getDisplayValues().forEach(r => {
        const s = String(r[0]).trim();
        if (s && !seenS.has(s.toUpperCase())) { seenS.add(s.toUpperCase()); stores.push(s); }
      });
    }
    return { success: true, stores: stores, itemCodes: batchAgingCodes_() };
  } catch (e) { return batchFail_(e); }
}

function getBatchItem(sid, itemCode) {
  try {
    batchAdmin_(sid);
    const code = fifoAddOnNormalize_(itemCode);
    if (!code) return { success: false, error: 'Choose an item code.' };
    const raw = batchLoadItem_(code), res = batchReserved_(code);
    if (raw.kind === 'qty') return { success: true, kind: 'qty', available: Math.max(0, raw.qty - res.qty), unitCost: raw.cost };
    const excl = fifoAddOnReadExclusions_();
    const serials = raw.serials
      .filter(s => !splitPairAlways_(s.sn).some(h => excl.has(code + '||' + fifoAddOnSerial_(h))))
      .filter(s => !res.serials.has(fifoAddOnSerial_(s.sn)));
    return { success: true, kind: 'serial', serials: serials };
  } catch (e) { return batchFail_(e); }
}

// ── admin: create / list / detail / cancel ───────────────────
function batchNextId_() {
  let max = 0;
  batchRows_(BATCH_SHEET).rows.forEach(r => { const m = /^B-(\d+)$/.exec(String(r.v[0])); if (m) max = Math.max(max, Number(m[1])); });
  return 'B-' + String(max + 1).padStart(4, '0');
}

function createBatch(sid, p) {
  let user;
  try { user = batchAdmin_(sid); } catch (e) { return batchFail_(e); }
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    p = p || {};
    const lists = getBatchFormLists(sid);
    if (!lists.success) return lists;
    const store = lists.stores.find(s => s.toUpperCase() === String(p.store || '').trim().toUpperCase());
    if (!store) return { success: false, error: 'Choose a store from the list.' };
    if (!p.items || !p.items.length) return { success: false, error: 'Add at least one item code.' };

    const id = batchNextId_(), units = [], seen = new Set();
    for (const it of p.items) {
      const code = lists.itemCodes.find(c => fifoAddOnNormalize_(c) === fifoAddOnNormalize_(it.code));
      if (!code) return { success: false, error: 'Unknown item code: ' + it.code };
      if (seen.has(fifoAddOnNormalize_(code))) return { success: false, error: code + ' is added twice.' };
      seen.add(fifoAddOnNormalize_(code));

      const info = getBatchItem(sid, code);
      if (!info.success) return info;
      if (info.kind === 'qty') {
        const q = Math.floor(Number(it.qty));
        if (!(q >= 1) || q > info.available) return { success: false, error: code + ': quantity must be 1 to ' + info.available + '.' };
        units.push([id, code, 'Q', '', q, info.unitCost, '', 'Reserved', '']);
      } else {
        const want = new Set((it.serials || []).map(s => fifoAddOnSerial_(s)));
        const picked = info.serials.filter(s => want.has(fifoAddOnSerial_(s.sn)));   // keeps oldest-first order
        if (!picked.length) return { success: false, error: code + ': tick at least one serial.' };
        if (picked.length !== want.size) return { success: false, error: code + ': some serials are no longer available. Reload and try again.' };
        picked.forEach(s => units.push([id, code, 'S', s.sn, 1, s.cost, s.b == null ? '-' : String(s.b), 'Reserved', '']));
      }
    }

    const now = new Date(), exp = new Date(now.getTime() + BATCH_EXPIRY_HOURS * 3600 * 1000);
    const b = batchSheet_(BATCH_SHEET), u = batchSheet_(UNITS_SHEET);
    b.appendRow([id, store, 'Posted', user.email, now, exp, '', '']);
    const start = u.getLastRow() + 1;
    u.getRange(start, 2, units.length, 3).setNumberFormat('@');
    u.getRange(start, 1, units.length, UNIT_HDR.length).setValues(units);
    SpreadsheetApp.flush();
    return { success: true, id: id, payload: batchPayload_(id) };
  } catch (e) { return batchFail_(e); }
  finally { lock.releaseLock(); }
}

// Compact data placed in the QR (NO costs): {v,b,s,x,i:[[code,'S',[serials],ages] | [code,'Q',qty]]}
function batchPayload_(id) {
  const b = batchRows_(BATCH_SHEET).rows.find(r => String(r.v[0]) === id);
  if (!b) throw new Error('Batch not found.');
  const order = [], map = {};
  batchRows_(UNITS_SHEET).rows.forEach(r => {
    const v = r.v;
    if (String(v[0]) !== id) return;
    const code = String(v[1]);
    if (!map[code]) { map[code] = v[2] === 'Q' ? [code, 'Q', 0] : [code, 'S', [], '']; order.push(code); }
    if (v[2] === 'Q') map[code][2] = Number(v[4]);
    else { map[code][2].push(String(v[3])); map[code][3] += String(v[6]); }
  });
  const exp = b.v[5];
  const created = b.v[4];
  return { v: 1, b: id, s: String(b.v[1]), c: created instanceof Date ? Math.floor(created.getTime() / 1000) : 0, x: exp instanceof Date ? Math.floor(exp.getTime() / 1000) : 0, i: order.map(c => map[c]) };
}

function getBatches(sid) {
  try {
    batchAdmin_(sid);
    const units = batchRows_(UNITS_SHEET).rows, tot = {};
    units.forEach(r => {
      const v = r.v, id = String(v[0]);
      tot[id] = tot[id] || { models: new Set(), units: 0, cost: 0 };
      tot[id].models.add(String(v[1]));
      tot[id].units += Number(v[4]) || 0;
      tot[id].cost += (Number(v[4]) || 0) * (Number(v[5]) || 0);
    });
    const list = batchRows_(BATCH_SHEET).rows.map(r => {
      const id = String(r.v[0]), t = tot[id] || { models: new Set(), units: 0, cost: 0 };
      return { id: id, store: String(r.v[1]), status: batchEff_(r.v), by: String(r.v[3]), at: batchStr_(r.v[4]),
               expires: batchStr_(r.v[5]), models: t.models.size, units: t.units, cost: t.cost };
    }).reverse();
    return { success: true, batches: list };
  } catch (e) { return batchFail_(e); }
}

function getBatchDetail(sid, id) {
  try {
    batchAdmin_(sid);
    const b = batchRows_(BATCH_SHEET).rows.find(r => String(r.v[0]) === id);
    if (!b) return { success: false, error: 'Batch not found.' };
    const units = batchRows_(UNITS_SHEET).rows.filter(r => String(r.v[0]) === id).map(r => ({
      code: String(r.v[1]), kind: String(r.v[2]), sn: String(r.v[3]), qty: Number(r.v[4]) || 0,
      cost: Number(r.v[5]) || 0, age: String(r.v[6]), state: String(r.v[7]), picked: r.v[8] === '' ? null : Number(r.v[8]) }));
    return { success: true, id: id, store: String(b.v[1]), status: batchEff_(b.v), units: units, payload: batchPayload_(id) };
  } catch (e) { return batchFail_(e); }
}

function cancelBatch(sid, id) {
  try { batchAdmin_(sid); } catch (e) { return batchFail_(e); }
  const lock = LockService.getDocumentLock();
  lock.waitLock(15000);
  try {
    const b = batchRows_(BATCH_SHEET).rows.find(r => String(r.v[0]) === id);
    if (!b) return { success: false, error: 'Batch not found.' };
    if (BATCH_ACTIVE.indexOf(String(b.v[2])) < 0) return { success: false, error: 'Only an active batch can be cancelled.' };
    batchRelease_(id, false);
    b.v[2] = 'Cancelled';
    batchSheet_(BATCH_SHEET).getRange(b.row, 3).setValue('Cancelled');
    SpreadsheetApp.flush();
    return { success: true };
  } catch (e) { return batchFail_(e); }
  finally { lock.releaseLock(); }
}

// Releases every unit of a batch that was not submitted
function batchRelease_(id) {
  const u = batchRows_(UNITS_SHEET);
  u.rows.forEach(r => {
    if (String(r.v[0]) === id && r.v[7] !== 'Submitted' && r.v[7] !== 'Released') u.sh.getRange(r.row, 8).setValue('Released');
  });
}

// ── kiosk: receive the phone's selection ─────────────────────
// sel = { b: batchId, p: { itemCode: [indices into the batch's serial list for that item] | quantity } }
function receiveSelection(sid, sel) {
  let user;
  try { user = requireSession_(sid); } catch (e) { return { success: false, authError: true, error: e.message }; }
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    const id = String(sel && sel.b || '');
    const b = batchRows_(BATCH_SHEET).rows.find(r => String(r.v[0]) === id);
    if (!b) return { success: false, error: 'Batch ' + id + ' was not found.' };
    const st = batchEff_(b.v);
    if (BATCH_ACTIVE.indexOf(st) < 0) return { success: false, error: 'Batch ' + id + ' is ' + st.toLowerCase() + '.' };

    const u = batchRows_(UNITS_SHEET), mine = u.rows.filter(r => String(r.v[0]) === id);
    const byCode = {}, order = [];
    mine.forEach(r => { const c = String(r.v[1]); if (!byCode[c]) { byCode[c] = []; order.push(c); } byCode[c].push(r); });

    const items = [], writes = [];
    for (const code of order) {
      const rows = byCode[code];
      if (rows.every(r => r.v[7] === 'Submitted')) continue;                 // already done earlier
      if (rows.some(r => r.v[7] === 'Submitted')) continue;
      const pick = sel.p ? sel.p[code] : null;
      if (rows[0].v[2] === 'Q') {
        const q = Math.floor(Number(pick)), max = Number(rows[0].v[4]);
        if (!(q >= 1 && q <= max)) return { success: false, error: code + ': quantity is not valid.' };
        writes.push([rows[0].row, 'Selected', q]);
        items.push({ code: code, kind: 'qty', qty: q, serials: [] });
      } else {
        const idx = Array.isArray(pick) ? pick.map(Number) : [];
        if (!idx.length || idx.some(i => !(i >= 0 && i < rows.length))) return { success: false, error: code + ': selection is not valid.' };
        const chosen = new Set(idx), sn = [];
        rows.forEach((r, i) => { writes.push([r.row, chosen.has(i) ? 'Selected' : 'Reserved', '']); if (chosen.has(i)) sn.push(String(r.v[3])); });
        items.push({ code: code, kind: 'serial', qty: sn.length, serials: sn });
      }
    }
    if (!items.length) return { success: false, error: 'Nothing left to transfer in batch ' + id + '.' };

    writes.forEach(w => { u.sh.getRange(w[0], 8).setValue(w[1]); u.sh.getRange(w[0], 9).setValue(w[2]); });
    batchSheet_(BATCH_SHEET).getRange(b.row, 3).setValue(items.length < order.length ? 'In progress' : 'Selected');
    batchSheet_(BATCH_SHEET).getRange(b.row, 7).setValue(new Date());
    SpreadsheetApp.flush();
    return { success: true, batchId: id, store: String(b.v[1]), items: items, receivedBy: user.email };
  } catch (e) { return batchFail_(e); }
  finally { lock.releaseLock(); }
}

// ── kiosk: submit ONE item code of the batch ─────────────────
// d = { batchId, code, scanned:[...], qty, pulloutBy, date }
function submitBatchItem(sid, d) {
  let user;
  try { user = requireSession_(sid); } catch (e) { return { success: false, authError: true, error: e.message }; }
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    d = d || {};
    const id = String(d.batchId || ''), code = String(d.code || '');
    const pull = String(d.pulloutBy || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!pull) return { success: false, error: 'Enter the pull-out / delivered by name.' };

    const b = batchRows_(BATCH_SHEET).rows.find(r => String(r.v[0]) === id);
    if (!b) return { success: false, error: 'Batch not found.' };
    const st = batchEff_(b.v);
    if (BATCH_ACTIVE.indexOf(st) < 0) return { success: false, error: 'Batch ' + id + ' is ' + st.toLowerCase() + '.' };

    const u = batchRows_(UNITS_SHEET);
    const rows = u.rows.filter(r => String(r.v[0]) === id && String(r.v[1]) === code);
    if (!rows.length) return { success: false, error: 'Item code is not in this batch.' };
    if (rows.some(r => r.v[7] === 'Submitted')) return { success: false, error: code + ' was already submitted.' };

    let snText = '', qty = 0;
    if (rows[0].v[2] === 'Q') {
      const want = Number(rows[0].v[8]);
      qty = Math.floor(Number(d.qty));
      if (qty !== want) return { success: false, error: code + ': quantity must be ' + want + '.' };
    } else {
      const picks = rows.filter(r => r.v[7] === 'Selected');
      const scanned = (d.scanned || []).map(s => String(s).trim()).filter(Boolean);
      if (!picks.length) return { success: false, error: 'Nothing selected for ' + code + '.' };
      const halves = [];
      picks.forEach(r => splitPairAlways_(String(r.v[3])).forEach(h => halves.push(h)));
      for (const h of halves) {
        if (!scanned.some(s => fifoAddOnScanContains_(h, s))) return { success: false, error: 'Not scanned yet: ' + h };
      }
      for (const s of scanned) {
        if (!halves.some(h => fifoAddOnScanContains_(h, s))) return { success: false, error: s + ' is not one of the selected units.' };
      }
      snText = scanned.join('\n'); qty = picks.length;
    }

    const sh = batchStoreSheet_();
    const tz = Session.getScriptTimeZone();
    const ts = Utilities.formatDate(new Date(), tz, 'MM/dd/yyyy HH:mm:ss');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) ? d.date : Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    sh.getRange(sh.getLastRow() + 1, 5).setNumberFormat('@');
    sh.appendRow([ts, date, String(b.v[1]), code, snText, pull, id, qty, user.email]);
    SpreadsheetApp.flush();
    const r = sh.getLastRow();
    forceTextValue(sh.getRange(r, 5), snText);

    rows.forEach(x => { if (x.v[7] === 'Selected') u.sh.getRange(x.row, 8).setValue('Submitted'); });
    SpreadsheetApp.flush();

    const left = batchRows_(UNITS_SHEET).rows.filter(x => String(x.v[0]) === id && String(x.v[2]) !== '' &&
      x.v[7] !== 'Submitted' && x.v[7] !== 'Released' && x.v[7] !== 'Reserved');
    const codesLeft = new Set(left.map(x => String(x.v[1])));
    const complete = codesLeft.size === 0;
    if (complete) {
      batchRelease_(id);
      batchSheet_(BATCH_SHEET).getRange(b.row, 3, 1, 1).setValue('Complete');
      batchSheet_(BATCH_SHEET).getRange(b.row, 8).setValue(new Date());
    } else {
      batchSheet_(BATCH_SHEET).getRange(b.row, 3).setValue('In progress');
    }
    SpreadsheetApp.flush();
    return { success: true, complete: complete, remaining: codesLeft.size };
  } catch (e) { return batchFail_(e); }
  finally { lock.releaseLock(); }
}
