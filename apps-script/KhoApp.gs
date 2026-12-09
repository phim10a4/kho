/******************************************************************
 * KHO APP – Web app nhập / xuất / xem tồn kho cho Phúc Xuân Foods
 * Ghi trực tiếp vào sheet "Nhập kho" và "Xuất kho" của file này.
 * Danh mục hàng lấy từ sheet "Tồn Kho" (cột B:E).
 * Danh sách người dùng / kho / lý do xuất / PIN: sheet "CAI_DAT".
 * Mọi thao tác tạo / sửa / xoá được ghi vào sheet "LICH_SU_APP".
 *
 * Chống ghi trùng: mã phiếu do điện thoại tạo sẵn. Nếu mạng chập chờn
 * và điện thoại gửi lại cùng một phiếu, server nhận ra và bỏ qua.
 ******************************************************************/

// ======================= CONFIG =======================
const KHO_CONFIG = {
  APP_TITLE: 'KHO PHÚC XUÂN',
  SHEET_ITEMS: 'Tồn Kho',        // danh mục hàng
  ITEMS_FIRST_ROW: 4,            // dòng đầu tiên có hàng
  ITEMS_COL_NAME: 2,             // B: Tên hàng
  ITEMS_COL_UNIT: 3,             // C: ĐVT
  ITEMS_COL_GROUP: 4,            // D: Phân loại
  ITEMS_COL_CODE: 5,             // E: Mã hàng
  ITEMS_LAST_STATIC_COL: 15,     // F–O: số liệu tĩnh do script cũ ghi – món mới để trống, script tự điền
  NEW_ITEM_CODE: 'DV000008',     // mã mặc định cho món thêm từ app (không hiện trên app)
  NEW_ITEM_MAX_LEN: 120,         // tên hàng tối đa 120 ký tự

  SHEET_CHUYEN: 'Chuyển Kho',    // chỉ đọc để tính tồn
  SHEET_SETTINGS: 'CAI_DAT',
  SHEET_LOG: 'LICH_SU_APP',

  DATA_FIRST_ROW: 4,             // dòng dữ liệu đầu tiên của Nhập kho / Xuất kho
  // Cột trong Nhập kho / Xuất kho (1 = A). B, D, F là ARRAYFORMULA – KHÔNG ghi vào.
  COL: { ID: 1, DATE: 3, NAME: 5, QTY: 7, NOTE: 8, USER: 9, KHO: 10 },

  TYPES: {
    NHAP: { sheet: 'Nhập kho', prefix: 'PN', label: 'NHẬP' },
    XUAT: { sheet: 'Xuất kho', prefix: 'PX', label: 'XUẤT' }
  },

  DEFAULT_KHOS: ['KHO KHÔ', 'KHO ĐÔNG', 'KHO 19', 'KHO 10', 'KHO 12'],
  DEFAULT_USERS: ['Hoàng'],
  DEFAULT_REASONS: ['Giao khách', 'Sơ chế', 'Hàng hư / huỷ'],

  // ---- HÀNG DỰ TRỮ (BLP, Lữ đoàn…): tách hẳn, KHÔNG cộng vào tồn kho chung ----
  DT_SHEET_NHAP: 'Nhập dự trữ',  // A mã phiếu, B ngày, C đơn vị, D tên hàng, E SL, F ĐVT, G ghi chú, H người
  DT_SHEET_GIAO: 'Giao đơn',     // A mã đơn, B ngày giao, C đơn vị, D tên đơn, E tên hàng, F ĐVT (giao), G SL đặt, H SL thực, I chênh, J NSX, K người, L ghi chú,
                                 // M ĐVT đặt – chỉ ghi khi khác F (vd đặt 1 con dê, giao 35 kg → F kg, G 1, H 35, I trống, M con)
  DT_DEFAULT_UNITS: ['BLP', 'LĐ 146', 'LĐ 955'],   // danh sách đơn vị (sửa ở CAI_DAT cột E)
  DT_DEFAULT_VIEWERS: ['Hoàng'],                    // ai được thấy / dùng hàng dự trữ (sửa ở CAI_DAT cột F)
  SHEET_GHEP: 'GHEP_TEN',        // app NHỚ ghép tên trên đơn → tên có sẵn: A đơn vị, B tên trên đơn, C tên ghép, D người, E cập nhật
  GHEP_MAX: 200,                 // tối đa số dòng ghép gửi lên 1 lần

  RECENT_LIMIT: 80,              // số phiếu gần đây trả về
  CACHE_SETTINGS_SEC: 120,       // cài đặt (CAI_DAT) được nhớ tạm 2 phút
  CACHE_ITEMS_SEC: 600,          // danh mục hàng được nhớ tạm 10 phút
  TZ: 'Asia/Ho_Chi_Minh'
};
// Mã phiếu tạo từ app: PN261126-094924A7K2 (loại + yyMMdd-HHmmss + 2..4 ký tự ngẫu nhiên)
const KHO_KEY_RE = /^P[NX]\d{6}-\d{6}[0-9A-Z]{2,4}$/;
// Mã dự trữ: DN… (nhập dự trữ), GD… (giao đơn)
const KHO_DT_KEY_RE = /^(DN|GD)\d{6}-\d{6}[0-9A-Z]{2,4}$/;
// ======================================================


/* ---------------- Web app entry ---------------- */
function doGet(e) {
  return HtmlService.createTemplateFromFile('KhoAppUI')
    .evaluate()
    .setTitle(KHO_CONFIG.APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


/* ---------------- API cho trang GitHub Pages (fetch POST, dữ liệu JSON) ---------------- */
const KHO_API = {
  khoApi_getSettings: khoApi_getSettings, khoApi_bootstrap: khoApi_bootstrap,
  khoApi_savePhieu: khoApi_savePhieu, khoApi_deletePhieu: khoApi_deletePhieu, khoApi_itemHistory: khoApi_itemHistory,
  khoApi_saveDuTru: khoApi_saveDuTru, khoApi_deleteDuTru: khoApi_deleteDuTru,
  khoApi_saveNameMap: khoApi_saveNameMap
};
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fn = KHO_API[req.fn];
    if (!fn) kho_fail_('Không có chức năng ' + req.fn);
    out = { ok: true, data: fn.apply(null, req.args || []) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- API gọi từ giao diện ---------------- */
// Lỗi "thật" (dữ liệu sai) có tiền tố KHO| để điện thoại biết KHÔNG cần gửi lại.
function kho_fail_(msg) { throw new Error('KHO|' + msg); }

/** Cài đặt (giữ cho tương thích). */
function khoApi_getSettings() {
  const s = kho_readSettings_();
  return { users: s.users, khos: s.khos, reasons: s.reasons, needPin: !!s.pin, title: KHO_CONFIG.APP_TITLE };
}

/** Toàn bộ dữ liệu cho app: cài đặt, danh mục, tồn, phiếu gần đây. */
function khoApi_bootstrap(pin) {
  const s = kho_readSettings_();
  const settings = { users: s.users, reasons: s.reasons, needPin: !!s.pin, title: KHO_CONFIG.APP_TITLE, dtUsers: s.dtUsers || [] };
  if (s.pin && String(pin || '') !== s.pin) return { pinRequired: true, settings: settings };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const items = kho_readItems_(ss);
  const nhap = kho_readTx_(ss, 'NHAP');
  const xuat = kho_readTx_(ss, 'XUAT');
  return {
    settings: settings,
    items: items.map(i => [i.name, i.unit, i.group]),
    stock: kho_computeStock_(ss, nhap, xuat),
    recent: kho_recentGroups_(nhap, xuat),
    khos: kho_mergeKhos_(s.khos, nhap, xuat),
    dutru: kho_dtRead_(ss, s.dtUnits),
    ghep: kho_ghepRead_(ss),
    serverTime: Utilities.formatDate(new Date(), KHO_CONFIG.TZ, 'yyyy-MM-dd HH:mm')
  };
}

/**
 * Lưu phiếu (tạo mới hoặc sửa). Gọi lại nhiều lần vẫn an toàn.
 * payload = { type:'NHAP'|'XUAT',
 *             id:    mã phiếu mới (do điện thoại tạo) – khi TẠO MỚI,
 *             key:   mã phiếu cũ – khi SỬA,
 *             newKey: mã mới cho phiếu cũ không có mã app (CU|...) – khi SỬA,
 *             date:'yyyy-MM-dd', kho, note, user, lines:[{name, qty}],
 *             newItems: [{name, unit, group}] – món mới (CHỈ phiếu NHẬP), thêm vào sheet Tồn Kho trước khi ghi }
 */
function khoApi_savePhieu(pin, payload) {
  kho_checkPin_(pin);
  const t = KHO_CONFIG.TYPES[payload.type];
  if (!t) kho_fail_('Loại phiếu không hợp lệ');
  if (!payload.user) kho_fail_('Chưa chọn người nhập');
  if (!payload.kho) kho_fail_('Chưa chọn kho');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.date || '')) kho_fail_('Ngày không hợp lệ');

  // Món mới chỉ được thêm từ phiếu NHẬP. Đã có (kể cả khác hoa/thường) thì dùng tên có sẵn.
  if (payload.type === 'NHAP' && Array.isArray(payload.newItems) && payload.newItems.length) {
    const rename = kho_addNewItems_(payload.newItems, payload.user);
    (payload.lines || []).forEach(ln => {
      const n = kho_cleanName_(ln.name);
      if (rename[n]) ln.name = rename[n];
    });
  }

  const itemNames = new Set(kho_cachedItems_().map(i => i.name));
  const lines = [];
  const errors = [];
  (payload.lines || []).forEach((ln, idx) => {
    const name = String(ln.name || '').trim();
    const qtyRaw = String(ln.qty == null ? '' : ln.qty).trim();
    if (!name && !qtyRaw) return;
    if (!name) { errors.push('Dòng ' + (idx + 1) + ': chưa có tên hàng'); return; }
    if (!itemNames.has(name)) { errors.push('Dòng ' + (idx + 1) + ': "' + name + '" không có trong danh mục'); return; }
    const q = kho_parseQty_(qtyRaw);
    if (q === null || q.value <= 0) { errors.push('Dòng ' + (idx + 1) + ': số lượng không hợp lệ'); return; }
    lines.push({ name: name, qty: q });
  });
  if (errors.length) kho_fail_(errors.join('\n'));
  if (!lines.length) kho_fail_('Phiếu chưa có món nào');

  const p = payload.date.split('-').map(Number);
  const dateObj = new Date(p[0], p[1] - 1, p[2]);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = ss.getSheetByName(t.sheet);
    kho_fixOpenRanges_(sh);
    let oldSnapshot = null;
    let phieuId;

    if (payload.key) {                                   // ----- SỬA
      phieuId = KHO_KEY_RE.test(payload.key) ? payload.key
              : (KHO_KEY_RE.test(payload.newKey || '') ? payload.newKey : kho_newPhieuId_(t.prefix));
      const found = kho_findRowsByKey_(sh, payload.key);
      if (!found.rows.length) {
        // đã sửa rồi (lần gửi trước thành công nhưng điện thoại không nhận được phản hồi)
        if (phieuId !== payload.key && kho_findRowsByKey_(sh, phieuId).rows.length) return { ok: true, key: phieuId, dup: true };
        kho_fail_('Không tìm thấy phiếu cũ (có thể đã bị người khác xoá).');
      }
      oldSnapshot = found.snapshot;
      kho_deleteRows_(sh, found.rows);
    } else {                                             // ----- TẠO MỚI
      phieuId = KHO_KEY_RE.test(payload.id || '') ? payload.id : kho_newPhieuId_(t.prefix);
      if (kho_findRowsByKey_(sh, phieuId).rows.length) return { ok: true, key: phieuId, dup: true }; // gửi trùng
    }

    kho_appendLines_(sh, phieuId, dateObj, payload, lines);
    SpreadsheetApp.flush();

    kho_log_(payload.key ? 'SỬA' : 'TẠO', t.label, phieuId, payload.user, {
      ngay: payload.date, kho: payload.kho, ghichu: payload.note || '',
      mon: lines.map(l => l.name + ': ' + l.qty.text),
      truoc: oldSnapshot
    });
    return { ok: true, key: phieuId, count: lines.length };
  } finally {
    lock.releaseLock();
  }
}

/** Xoá phiếu. Không tìm thấy = đã xoá rồi → coi như thành công. */
function khoApi_deletePhieu(pin, type, key, user) {
  kho_checkPin_(pin);
  const t = KHO_CONFIG.TYPES[type];
  if (!t) kho_fail_('Loại phiếu không hợp lệ');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = ss.getSheetByName(t.sheet);
    const found = kho_findRowsByKey_(sh, key);
    if (!found.rows.length) return { ok: true, already: true };
    kho_fixOpenRanges_(sh);
    kho_deleteRows_(sh, found.rows);
    SpreadsheetApp.flush();
    kho_log_('XOÁ', t.label, key, user || '', { truoc: found.snapshot });
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/** Lịch sử nhập/xuất của 1 mặt hàng (mới nhất trước). */
function khoApi_itemHistory(pin, name) {
  kho_checkPin_(pin);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const out = [];
  ['NHAP', 'XUAT'].forEach(type => {
    kho_readTx_(ss, type).forEach(r => {
      if (r.name === name) out.push({ type: type, date: r.dateStr, kho: r.kho, qty: r.qty, user: r.user, note: r.note, ts: r.ts });
    });
  });
  out.sort((a, b) => b.ts - a.ts);
  return out.slice(0, 40);
}


/* ================= HÀNG DỰ TRỮ (BLP, Lữ đoàn…) =================
 * Tách hẳn khỏi kho chung: ghi vào sheet riêng "Nhập dự trữ" và "Giao đơn".
 * Tồn dự trữ do điện thoại tự tính (cộng nhập, trừ số THỰC giao, không bao giờ âm).
 */
const KHO_DT_HEAD = {
  NHAP: ['Mã phiếu', 'Ngày', 'Đơn vị', 'Tên hàng', 'Số lượng', 'ĐVT', 'Ghi chú', 'Người ghi'],
  GIAO: ['Mã đơn', 'Ngày giao', 'Đơn vị', 'Tên đơn', 'Tên hàng', 'ĐVT', 'SL đặt', 'SL thực', 'Chênh (thực − đặt)', 'Ngày SX', 'Người cân', 'Ghi chú', 'ĐVT đặt (nếu khác ĐVT giao)']
};

function kho_dtSheet_(ss, kind, create) {
  const name = kind === 'NHAP' ? KHO_CONFIG.DT_SHEET_NHAP : KHO_CONFIG.DT_SHEET_GIAO;
  let sh = ss.getSheetByName(name);
  if (!sh && create) {
    sh = ss.insertSheet(name);
    const head = KHO_DT_HEAD[kind];
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#6a3fb5').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function kho_dtDateStr_(d) {
  if (d instanceof Date) return Utilities.formatDate(d, KHO_CONFIG.TZ, 'yyyy-MM-dd');
  return String(d || '').trim();
}

/** Đọc 2 sheet dự trữ, trả về dạng gọn cho điện thoại. */
function kho_dtRead_(ss, units) {
  const out = { units: (units && units.length) ? units : KHO_CONFIG.DT_DEFAULT_UNITS.slice(), nhap: [], giao: [] };
  const read = (kind, width, qtyCol) => {
    const sh = kho_dtSheet_(ss, kind, false);
    if (!sh || sh.getLastRow() < 2) return [];
    const n = sh.getLastRow() - 1;
    const vals = sh.getRange(2, 1, n, width).getValues();
    const forms = sh.getRange(2, qtyCol, n, 1).getFormulas();
    return vals.map((r, i) => ({ r: r, f: forms[i][0] })).filter(x => String(x.r[0] || '').trim());
  };
  const keyOf = id => String(id).replace(/\.\d+$/, '');
  // [mã, ngày, đơn vị, tên, SL, ĐVT, ghi chú, người]
  read('NHAP', 8, 5).forEach(x => {
    const r = x.r;
    if (!String(r[3]).trim() || r[4] === '') return;
    out.nhap.push([keyOf(r[0]), kho_dtDateStr_(r[1]), String(r[2]).trim(), String(r[3]).trim(),
      kho_qtyText_(x.f, r[4]), String(r[5] || ''), String(r[6] || ''), String(r[7] || '')]);
  });
  // [mã, ngày giao, đơn vị, tên đơn, tên hàng, ĐVT giao, SL đặt, SL thực, NSX, người, ghi chú, ĐVT đặt (nếu khác)]
  read('GIAO', 13, 8).forEach(x => {
    const r = x.r;
    if (!String(r[4]).trim()) return;
    out.giao.push([keyOf(r[0]), kho_dtDateStr_(r[1]), String(r[2]).trim(), String(r[3] || ''), String(r[4]).trim(),
      String(r[5] || ''), String(r[6]).replace('.', ','), r[7] === '' ? '' : kho_qtyText_(x.f, r[7]),
      kho_dtDateStr_(r[9]), String(r[10] || ''), String(r[11] || ''), kho_cleanName_(r[12])]);
  });
  return out;
}

/** Chỉ người có tên ở CAI_DAT cột F mới được ghi / xoá hàng dự trữ. */
function kho_dtCheckUser_(user) {
  const list = kho_readSettings_().dtUsers || [];
  if (list.indexOf(String(user || '').trim()) < 0) kho_fail_('"' + (user || '?') + '" không có quyền dùng hàng dự trữ (CAI_DAT cột F)');
}

/** Tìm các dòng của 1 mã phiếu / mã đơn ở cột A. */
function kho_dtFindRows_(sh, key) {
  const rows = [];
  if (!sh || sh.getLastRow() < 2) return rows;
  sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach((r, i) => {
    if (String(r[0]).replace(/\.\d+$/, '') === key) rows.push(i + 2);
  });
  return rows;
}

function kho_dtDate_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
  const p = s.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

/**
 * Lưu phiếu nhập dự trữ / đơn đã cân. Gọi lại nhiều lần vẫn an toàn.
 * payload = { kind:'NHAP'|'GIAO', id:'DN…'|'GD…', replace:true (= sửa đơn đã lưu), date, unit (đơn vị), user, note,
 *   NHAP: lines:[{name, qty, unit}]
 *   GIAO: title, lines:[{name, unit, ord, act, nsx}] – ord: số đặt, act: số thực (biểu thức, 0 = không giao), nsx: yyyy-MM-dd hoặc '' }
 */
function khoApi_saveDuTru(pin, p) {
  kho_checkPin_(pin);
  const kind = p && p.kind;
  if (kind !== 'NHAP' && kind !== 'GIAO') kho_fail_('Loại phiếu dự trữ không hợp lệ');
  if (!KHO_DT_KEY_RE.test(p.id || '') || p.id.slice(0, 2) !== (kind === 'NHAP' ? 'DN' : 'GD')) kho_fail_('Mã phiếu không hợp lệ');
  if (!p.user) kho_fail_('Chưa chọn người nhập');
  kho_dtCheckUser_(p.user);
  const unit = kho_cleanName_(p.unit);
  if (!unit) kho_fail_('Chưa chọn đơn vị');
  const dateObj = kho_dtDate_(p.date);
  if (!dateObj) kho_fail_('Ngày không hợp lệ');

  const rows = [], errors = [];
  (p.lines || []).forEach((ln, i) => {
    const name = kho_cleanName_(ln.name);
    if (!name) { errors.push('Dòng ' + (i + 1) + ': chưa có tên hàng'); return; }
    if (name.length > KHO_CONFIG.NEW_ITEM_MAX_LEN) { errors.push('Dòng ' + (i + 1) + ': tên quá dài'); return; }
    const dvt = kho_cleanName_(ln.unit);
    if (kind === 'NHAP') {
      const q = kho_parseQty_(ln.qty);
      if (q === null || q.value <= 0) { errors.push('Dòng ' + (i + 1) + ': số lượng không hợp lệ'); return; }
      rows.push({ name: name, dvt: dvt, q: q });
    } else {
      const ord = Number(String(ln.ord).replace(',', '.'));
      if (!(ord >= 0)) { errors.push('Dòng ' + (i + 1) + ': số đặt không hợp lệ'); return; }
      const actRaw = String(ln.act == null ? '' : ln.act).trim();
      const q = actRaw === '' ? null : kho_parseQty_(actRaw);
      if (actRaw !== '' && (q === null || q.value < 0)) { errors.push('Dòng ' + (i + 1) + ': số thực không hợp lệ'); return; }
      const nsx = ln.nsx ? kho_dtDate_(ln.nsx) : '';
      if (nsx === null) { errors.push('Dòng ' + (i + 1) + ': ngày sản xuất không hợp lệ'); return; }
      const ou = kho_cleanName_(ln.ordUnit);
      rows.push({ name: name, dvt: dvt, ord: ord, q: q, nsx: nsx, ou: ou && ou !== dvt ? ou : '' });
    }
  });
  if (errors.length) kho_fail_(errors.join('\n'));
  if (!rows.length) kho_fail_('Chưa có món nào');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = kho_dtSheet_(ss, kind, true);
    const old = kho_dtFindRows_(sh, p.id);
    if (old.length && !p.replace) return { ok: true, key: p.id, dup: true };   // gửi trùng
    if (old.length) kho_deleteRows_(sh, old);
    const start = Math.max(sh.getLastRow(), 1) + 1;
    const note = String(p.note || '');
    const data = rows.map((r, i) => {
      const id = p.id + '.' + String(i + 1).padStart(2, '0');
      if (kind === 'NHAP') return [id, dateObj, unit, r.name, r.q.formula || r.q.value, r.dvt, note, p.user];
      const act = r.q ? (r.q.formula || r.q.value) : '';
      const diff = r.q && !r.ou ? Math.round((r.q.value - r.ord) * 1000) / 1000 : '';
      return [id, dateObj, unit, String(p.title || ''), r.name, r.dvt, r.ord, act, diff, r.nsx, p.user, note, r.ou];
    });
    if (start + data.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), start + data.length - sh.getMaxRows() + 20);
    sh.getRange(start, 1, data.length, data[0].length).setValues(data);
    sh.getRange(start, 2, data.length, 1).setNumberFormat('dd/MM/yyyy');
    if (kind === 'GIAO') sh.getRange(start, 10, data.length, 1).setNumberFormat('dd/MM/yyyy');
    if (kind === 'GIAO' && !String(sh.getRange(1, 13).getValue() || '').trim())   // sheet tạo trước v20: thêm tiêu đề cột M
      sh.getRange(1, 13).setValue(KHO_DT_HEAD.GIAO[12]).setFontWeight('bold').setBackground('#6a3fb5').setFontColor('#ffffff');
    SpreadsheetApp.flush();
    kho_log_(old.length ? 'SỬA' : 'TẠO', kind === 'NHAP' ? 'NHẬP DỰ TRỮ' : 'GIAO ĐƠN', p.id, p.user, {
      text: 'Ngày ' + p.date + ' | ' + unit + (p.title ? ' | ' + p.title : '') + (note ? ' | ' + note : ''),
      mon: rows.map(r => r.name + ': ' + (kind === 'NHAP' ? r.q.text : 'đặt ' + r.ord + ' / thực ' + (r.q ? r.q.text : '?')))
    });
    return { ok: true, key: p.id, count: rows.length };
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- NHỚ GHÉP TÊN (sheet GHEP_TEN) ----------------
 * Tạo đơn: tên trên đơn của đơn vị (vd "Gà loại I CĐ" của BLP) → tên có sẵn ("Gà BLP").
 * Sửa / xoá thẳng trong sheet được: xoá dòng = app quên cách ghép đó (sau lần tải lại). */
function kho_ghepSheet_(ss, create) {
  let sh = ss.getSheetByName(KHO_CONFIG.SHEET_GHEP);
  if (!sh && create) {
    sh = ss.insertSheet(KHO_CONFIG.SHEET_GHEP);
    const head = ['Đơn vị', 'Tên trên đơn', 'Tên ghép (tên có sẵn)', 'Người chọn', 'Cập nhật'];
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#6a3fb5').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}
/** [[đơn vị, tên trên đơn, tên ghép]] */
function kho_ghepRead_(ss) {
  const sh = kho_ghepSheet_(ss, false);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues()
    .map(r => [kho_cleanName_(r[0]), kho_cleanName_(r[1]), kho_cleanName_(r[2])])
    .filter(r => r[1] && r[2]);
}
/** Ghi các cách ghép tên. list = [{unit, raw, name}]. Trùng (đơn vị + tên trên đơn) thì ghi đè. Gửi lại nhiều lần vẫn an toàn. */
function khoApi_saveNameMap(pin, user, list) {
  kho_checkPin_(pin);
  if (!user) kho_fail_('Chưa chọn người');
  kho_dtCheckUser_(user);
  if (!Array.isArray(list)) kho_fail_('Dữ liệu ghép tên không hợp lệ');
  if (list.length > KHO_CONFIG.GHEP_MAX) kho_fail_('Quá nhiều dòng ghép tên một lần');
  const rows = [];
  list.forEach(e => {
    const unit = kho_cleanName_(e && e.unit), raw = kho_cleanName_(e && e.raw), name = kho_cleanName_(e && e.name);
    if (!raw || !name) return;
    if (raw.length > KHO_CONFIG.NEW_ITEM_MAX_LEN || name.length > KHO_CONFIG.NEW_ITEM_MAX_LEN || unit.length > 60) return;
    rows.push([unit, raw, name]);
  });
  if (!rows.length) return { ok: true, saved: 0 };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = kho_ghepSheet_(ss, true);
    const n = Math.max(sh.getLastRow() - 1, 0);
    const old = n ? sh.getRange(2, 1, n, 3).getValues() : [];
    const at = {};
    old.forEach((r, i) => { at[kho_nameKey_(r[0]) + '|' + kho_nameKey_(r[1])] = i + 2; });
    const now = new Date(), add = [];
    let saved = 0;
    const uniq = {};   // cùng 1 lần gửi có 2 dòng trùng → lấy dòng sau
    rows.forEach(r => { uniq[kho_nameKey_(r[0]) + '|' + kho_nameKey_(r[1])] = r; });
    Object.keys(uniq).forEach(k => {
      const r = uniq[k], row = at[k];
      if (row) {
        if (kho_cleanName_(old[row - 2][2]) === r[2]) return;
        sh.getRange(row, 3, 1, 3).setValues([[r[2], String(user), now]]); saved++;
      } else { add.push([r[0], r[1], r[2], String(user), now]); saved++; }
    });
    if (add.length) {
      const start = Math.max(sh.getLastRow(), 1) + 1;
      if (start + add.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), start + add.length - sh.getMaxRows() + 20);
      sh.getRange(start, 1, add.length, 5).setValues(add);
      sh.getRange(start, 5, add.length, 1).setNumberFormat('dd/MM/yyyy HH:mm');
    }
    SpreadsheetApp.flush();
    return { ok: true, saved: saved };
  } finally {
    lock.releaseLock();
  }
}

/** Xoá phiếu nhập dự trữ / đơn đã cân. Không thấy = đã xoá rồi. */
function khoApi_deleteDuTru(pin, kind, key, user) {
  kho_checkPin_(pin);
  if (kind !== 'NHAP' && kind !== 'GIAO') kho_fail_('Loại phiếu dự trữ không hợp lệ');
  kho_dtCheckUser_(user);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = kho_dtSheet_(ss, kind, false);
    const rows = kho_dtFindRows_(sh, key);
    if (!rows.length) return { ok: true, already: true };
    kho_deleteRows_(sh, rows);
    SpreadsheetApp.flush();
    kho_log_('XOÁ', kind === 'NHAP' ? 'NHẬP DỰ TRỮ' : 'GIAO ĐƠN', key, user || '', { text: rows.length + ' dòng' });
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}


/* ---------------- Đọc dữ liệu ---------------- */

function kho_cachedItems_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('kho_items_v1');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const items = kho_readItems_(SpreadsheetApp.getActiveSpreadsheet());
  try { cache.put('kho_items_v1', JSON.stringify(items), KHO_CONFIG.CACHE_ITEMS_SEC); } catch (e) {}
  return items;
}

function kho_readItems_(ss) {
  const C = KHO_CONFIG;
  const sh = ss.getSheetByName(C.SHEET_ITEMS);
  const last = sh.getLastRow();
  if (last < C.ITEMS_FIRST_ROW) return [];
  const vals = sh.getRange(C.ITEMS_FIRST_ROW, C.ITEMS_COL_NAME, last - C.ITEMS_FIRST_ROW + 1,
    C.ITEMS_COL_CODE - C.ITEMS_COL_NAME + 1).getValues();
  const seen = new Set();
  const out = [];
  vals.forEach(r => {
    const name = String(r[0] || '').trim();
    if (!name || seen.has(name)) return;
    seen.add(name);
    out.push({
      name: name,
      unit: String(r[C.ITEMS_COL_UNIT - C.ITEMS_COL_NAME] || ''),
      group: String(r[C.ITEMS_COL_GROUP - C.ITEMS_COL_NAME] || '')
    });
  });
  try { CacheService.getScriptCache().put('kho_items_v1', JSON.stringify(out), KHO_CONFIG.CACHE_ITEMS_SEC); } catch (e) {}
  return out;
}

/** Đọc giao dịch có số lượng của Nhập kho / Xuất kho. */
function kho_readTx_(ss, type) {
  const C = KHO_CONFIG;
  const sh = ss.getSheetByName(C.TYPES[type].sheet);
  const last = kho_lastDataRow_(sh);
  if (last < C.DATA_FIRST_ROW) return [];
  const n = last - C.DATA_FIRST_ROW + 1;
  const vals = sh.getRange(C.DATA_FIRST_ROW, 1, n, C.COL.KHO).getValues();
  const forms = sh.getRange(C.DATA_FIRST_ROW, C.COL.QTY, n, 1).getFormulas();
  const out = [];
  vals.forEach((r, i) => {
    const name = String(r[C.COL.NAME - 1] || '').trim();
    const qty = Number(r[C.COL.QTY - 1]);
    if (!name || r[C.COL.QTY - 1] === '' || isNaN(qty)) return;
    const d = r[C.COL.DATE - 1];
    const dateOk = d instanceof Date;
    const dateStr = dateOk ? Utilities.formatDate(d, C.TZ, 'yyyy-MM-dd') : '';
    const id = String(r[C.COL.ID - 1] || '');
    const kho = String(r[C.COL.KHO - 1] || '').trim();
    out.push({
      row: C.DATA_FIRST_ROW + i,
      id: id,
      key: kho_rowKey_(id, dateStr, kho),
      date: d, dateStr: dateStr, ts: dateOk ? d.getTime() : 0,
      name: name, qty: qty,
      qtyText: kho_qtyText_(forms[i][0], r[C.COL.QTY - 1]),
      note: String(r[C.COL.NOTE - 1] || ''),
      user: String(r[C.COL.USER - 1] || ''),
      kho: kho
    });
  });
  return out;
}

/** Tồn hiện tại theo tên hàng & kho: { tên: { kho: số } } */
function kho_computeStock_(ss, nhap, xuat) {
  const stock = {};
  const add = (name, kho, q) => {
    if (!name) return;
    kho = kho || '(Chưa rõ kho)';
    stock[name] = stock[name] || {};
    stock[name][kho] = (stock[name][kho] || 0) + q;
  };
  nhap.forEach(r => add(r.name, r.kho, r.qty));
  xuat.forEach(r => add(r.name, r.kho, -r.qty));

  // Chuyển kho: E tên, G SL, H từ kho, I đến kho
  const sh = ss.getSheetByName(KHO_CONFIG.SHEET_CHUYEN);
  if (sh && sh.getLastRow() >= 4) {
    sh.getRange(4, 1, sh.getLastRow() - 3, 9).getValues().forEach(r => {
      const name = String(r[4] || '').trim();
      const q = Number(r[6]);
      if (!name || r[6] === '' || isNaN(q)) return;
      add(name, String(r[7] || '').trim(), -q);
      add(name, String(r[8] || '').trim(), q);
    });
  }
  Object.keys(stock).forEach(n => {
    Object.keys(stock[n]).forEach(k => {
      const v = Math.round(stock[n][k] * 1000) / 1000;
      if (v === 0) delete stock[n][k]; else stock[n][k] = v;
    });
    if (!Object.keys(stock[n]).length) delete stock[n];
  });
  return stock;
}

/** Gom dòng thành phiếu, trả về phiếu gần đây nhất. */
function kho_recentGroups_(nhap, xuat) {
  const groups = {};
  const push = (type, r) => {
    const gk = type + '|' + r.key;
    let g = groups[gk];
    if (!g) {
      g = groups[gk] = { type: type, key: r.key, date: r.dateStr, kho: r.kho, user: r.user,
        note: r.note, lines: [], maxRow: 0, ts: r.ts, isApp: KHO_KEY_RE.test(r.key) };
    }
    g.lines.push([r.name, r.qtyText]);
    g.maxRow = Math.max(g.maxRow, r.row);
  };
  nhap.forEach(r => push('NHAP', r));
  xuat.forEach(r => push('XUAT', r));
  const list = Object.keys(groups).map(k => groups[k]);
  list.forEach(g => { g.sort = g.isApp ? kho_idTime_(g.key) : g.ts; });
  list.sort((a, b) => (b.sort - a.sort) || (b.maxRow - a.maxRow));
  return list.slice(0, KHO_CONFIG.RECENT_LIMIT).map(g => ({
    type: g.type, key: g.key, date: g.date, kho: g.kho, user: g.user, note: g.note, lines: g.lines, isApp: g.isApp
  }));
}

function kho_mergeKhos_(khos, nhap, xuat) {
  const set = khos.slice();
  nhap.concat(xuat).forEach(r => { if (r.kho && set.indexOf(r.kho) < 0) set.push(r.kho); });
  return set;
}


/* ---------------- Thêm món mới vào danh mục (sheet Tồn Kho) ---------------- */

function kho_cleanName_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function kho_nameKey_(s) { return kho_cleanName_(s).toLowerCase(); }

/**
 * Thêm các món chưa có vào cuối nhóm hàng tương ứng (cột D) của sheet Tồn Kho:
 * B tên, C ĐVT, D nhóm, E mã mặc định. Nhóm không tìm thấy → thêm vào cuối danh mục.
 * Gọi lại nhiều lần vẫn an toàn: món đã có thì bỏ qua.
 * Trả về { 'tên gửi lên': 'tên thật trong danh mục' }.
 */
function kho_addNewItems_(newItems, user) {
  const C = KHO_CONFIG;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  const rename = {};
  try {
    const sh = ss.getSheetByName(C.SHEET_ITEMS);
    const first = C.ITEMS_FIRST_ROW;
    const readRows = () => {
      const last = sh.getLastRow();
      return last < first ? [] : sh.getRange(first, C.ITEMS_COL_NAME, last - first + 1, 3).getValues();
    };
    let rows = readRows();                       // [tên, ĐVT, nhóm] theo thứ tự dòng
    let added = 0;
    newItems.forEach(ni => {
      const name = kho_cleanName_(ni && ni.name);
      const unit = kho_cleanName_(ni && ni.unit);
      const group = kho_cleanName_(ni && ni.group);
      if (!name) kho_fail_('Món mới chưa có tên');
      if (name.length > C.NEW_ITEM_MAX_LEN) kho_fail_('Tên món mới quá dài: "' + name.slice(0, 40) + '…"');
      if (!unit) kho_fail_('Món mới "' + name + '" chưa có đơn vị tính');
      const key = kho_nameKey_(name);
      const same = rows.find(r => kho_nameKey_(r[0]) === key);
      if (same) { rename[name] = kho_cleanName_(same[0]); return; }   // đã có rồi (gửi lại / người khác vừa thêm)

      // Vị trí: ngay sau dòng cuối cùng của nhóm; không có nhóm → sau dòng cuối có tên hàng
      const gKey = group.toLowerCase();
      let after = -1, lastName = -1;
      rows.forEach((r, i) => {
        if (String(r[0]).trim()) lastName = i;
        if (gKey && kho_cleanName_(r[2]).toLowerCase() === gKey) after = i;
      });
      if (after < 0) after = lastName;
      const newRow = first + after + 1;           // số dòng trên sheet của món mới
      if (after >= 0 && newRow <= sh.getLastRow()) sh.insertRowAfter(newRow - 1);
      else if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows() + 20);
      sh.getRange(newRow, C.ITEMS_COL_NAME, 1, 4).setValues([[name, unit, group, C.NEW_ITEM_CODE]]);
      // Cột ngoài B–O có công thức từng dòng (vd. cột A số thứ tự) → chép công thức của dòng trên
      if (newRow - 1 >= first) {
        const width = sh.getLastColumn();
        const above = sh.getRange(newRow - 1, 1, 1, width).getFormulasR1C1()[0];
        above.forEach((f, c) => {
          const col = c + 1;
          if (f && (col < C.ITEMS_COL_NAME || col > C.ITEMS_LAST_STATIC_COL)) sh.getRange(newRow, col).setFormulaR1C1(f);
        });
      }
      rows.splice(after + 1, 0, [name, unit, group]);
      rename[name] = name;
      added++;
      kho_log_('THÊM HÀNG', 'DANH MỤC', name, user || '', { text: 'ĐVT: ' + unit + ' | Nhóm: ' + (group || '(không có)') + ' | Dòng ' + newRow + ' sheet ' + C.SHEET_ITEMS });
    });
    if (added) {
      SpreadsheetApp.flush();
      CacheService.getScriptCache().remove('kho_items_v1');
      kho_readItems_(ss);                         // đọc lại + nhớ tạm danh mục mới
    }
    return rename;
  } finally {
    lock.releaseLock();
  }
}


/* ---------------- Ghi / xoá ---------------- */

function kho_appendLines_(sh, phieuId, dateObj, payload, lines) {
  const C = KHO_CONFIG.COL;
  const start = kho_lastDataRow_(sh) + 1;
  const n = lines.length;
  const need = start + n - 1;
  if (need > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows() + 50);

  const ids = [], dates = [], names = [], rest = [];
  lines.forEach((l, i) => {
    ids.push([phieuId + '.' + String(i + 1).padStart(2, '0')]);
    dates.push([dateObj]);
    names.push([l.name]);
    // G: SL (công thức nếu có phép tính), H: ghi chú, I: người, J: kho
    rest.push([l.qty.formula || l.qty.value, payload.note || '', payload.user, payload.kho]);
  });
  // Ghi từng cột riêng để không đè lên cột ARRAYFORMULA (B, D, F)
  sh.getRange(start, C.ID, n, 1).setValues(ids);
  sh.getRange(start, C.DATE, n, 1).setValues(dates).setNumberFormat('dd/MM/yyyy');
  sh.getRange(start, C.NAME, n, 1).setValues(names);
  sh.getRange(start, C.QTY, n, 4).setValues(rest);
}

function kho_findRowsByKey_(sh, key) {
  const C = KHO_CONFIG;
  const last = kho_lastDataRow_(sh);
  const rows = [];
  const snapshot = [];
  if (last < C.DATA_FIRST_ROW) return { rows: rows, snapshot: snapshot };
  const n = last - C.DATA_FIRST_ROW + 1;
  const vals = sh.getRange(C.DATA_FIRST_ROW, 1, n, C.COL.KHO).getValues();
  const forms = sh.getRange(C.DATA_FIRST_ROW, C.COL.QTY, n, 1).getFormulas();
  vals.forEach((r, i) => {
    const name = String(r[C.COL.NAME - 1] || '').trim();
    if (!name || r[C.COL.QTY - 1] === '') return;
    const d = r[C.COL.DATE - 1];
    const dateStr = d instanceof Date ? Utilities.formatDate(d, C.TZ, 'yyyy-MM-dd') : '';
    const k = kho_rowKey_(String(r[C.COL.ID - 1] || ''), dateStr, String(r[C.COL.KHO - 1] || '').trim());
    if (k === key) {
      rows.push(C.DATA_FIRST_ROW + i);
      snapshot.push(name + ': ' + kho_qtyText_(forms[i][0], r[C.COL.QTY - 1]));
    }
  });
  return { rows: rows, snapshot: snapshot };
}

/** Xoá các dòng (gom các đoạn liên tiếp, xoá từ dưới lên). */
function kho_deleteRows_(sh, rows) {
  rows = rows.slice().sort((a, b) => b - a);
  let i = 0;
  while (i < rows.length) {
    let end = rows[i], start = rows[i];
    while (i + 1 < rows.length && rows[i + 1] === start - 1) { i++; start = rows[i]; }
    sh.deleteRows(start, end - start + 1);
    i++;
  }
}

/** Dòng cuối cùng có dữ liệu thật (dựa trên cột Tên hàng / ID / Ngày). */
function kho_lastDataRow_(sh) {
  const C = KHO_CONFIG;
  const max = sh.getLastRow();
  if (max < C.DATA_FIRST_ROW) return C.DATA_FIRST_ROW - 1;
  const vals = sh.getRange(C.DATA_FIRST_ROW, 1, max - C.DATA_FIRST_ROW + 1, C.COL.NAME).getValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    const r = vals[i];
    if (String(r[C.COL.NAME - 1]).trim() !== '') return C.DATA_FIRST_ROW + i;   // chỉ dựa vào cột Tên hàng (cột ID có sẵn nhiều mã trống)
  }
  return C.DATA_FIRST_ROW - 1;
}

/**
 * Các ARRAYFORMULA ở dòng 3 (Mã lô, Mã hàng, ĐVT) từng giới hạn tới dòng 1995 / 4042.
 * Đổi sang dải mở (D4:D) để app ghi thêm bao nhiêu dòng cũng có Mã hàng / ĐVT.
 */
function kho_fixOpenRanges_(sh) {
  [2, 4, 6].forEach(col => {
    const cell = sh.getRange(3, col);
    const f = cell.getFormula();
    if (!f) return;
    const nf = f.replace(/(\$?[A-Z]{1,2}\$?4:\$?[A-Z]{1,2})\$?\d+/g, '$1');
    if (nf !== f) cell.setFormula(nf);
  });
}


/* ---------------- Tiện ích ---------------- */

/**
 * Biểu thức số lượng kiểu máy tính: "12", "8,2", "20,5+3", "12×3−1,5", "50÷2", "100−5%"
 * % theo kiểu máy tính điện thoại: a+b% = a + a×b/100 ; a×b% = a×b/100 ; b% = b/100
 * Trả về số (làm tròn 3 chữ số thập phân) hoặc null nếu sai.
 */
function kho_evalExpr_(raw) {
  const s = String(raw == null ? '' : raw).replace(/\s+/g, '').replace(/^=/, '')
    .replace(/[*xX]/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  if (!s) return null;
  const toks = [];
  const re = /(\d+(?:[.,]\d+)?)|([+−×÷])|(%)/y;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < s.length) {
    const at = re.lastIndex;
    m = re.exec(s);
    if (!m || m.index !== at) return null;
    toks.push(m[1] ? { n: Number(m[1].replace(',', '.')) } : { o: m[2] || m[3] });
  }
  let i = 0;
  const factor = () => {
    const t = toks[i];
    if (!t || t.n === undefined) throw 0;
    i++;
    if (toks[i] && toks[i].o === '%') { i++; return { v: t.n / 100, pct: true }; }
    return { v: t.n, pct: false };
  };
  const term = () => {
    const f = factor(); let v = f.v, pct = f.pct;
    while (toks[i] && (toks[i].o === '×' || toks[i].o === '÷')) {
      const op = toks[i++].o, g = factor();
      if (op === '÷' && g.v === 0) throw 0;
      v = op === '×' ? v * g.v : v / g.v; pct = false;
    }
    return { v: v, pct: pct };
  };
  try {
    let acc = term().v;
    while (toks[i] && (toks[i].o === '+' || toks[i].o === '−')) {
      const op = toks[i++].o, t = term();
      const add = t.pct ? acc * t.v : t.v;
      acc = op === '+' ? acc + add : acc - add;
    }
    if (i !== toks.length || !isFinite(acc)) return null;
    return Math.round(acc * 1000) / 1000;
  } catch (e) { return null; }
}

/** → {value, text (dạng hiển thị: 20,5+3), formula (để ghi vào sheet, hoặc null)} */
function kho_parseQty_(raw) {
  const value = kho_evalExpr_(raw);
  if (value === null) return null;
  const text = String(raw).replace(/\s+/g, '').replace(/^=/, '').replace(/\./g, ',')
    .replace(/[*xX]/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  let formula = null;
  // Có phép tính và không có % → ghi công thức để còn xem lại cách tính.
  // Số thập phân viết dạng (205/10) để không phụ thuộc dấu thập phân của file (vi_VN dùng dấu phẩy).
  if (/[+−×÷]/.test(text) && text.indexOf('%') < 0) {
    formula = '=' + text.replace(/(\d+),(\d+)/g, (m, a, b) => '(' + (a + b).replace(/^0+(?=\d)/, '') + '/' + Math.pow(10, b.length) + ')')
      .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  }
  return { value: value, text: text, formula: formula };
}

/** Đọc lại số lượng từ sheet để hiển thị: "=(205/10)*3-1" → "20,5×3−1"; công thức lạ → giá trị */
function kho_qtyText_(formula, value) {
  const plain = String(value).replace('.', ',');
  if (!formula) return plain;
  let f = String(formula).replace(/^=/, '').replace(/\s+/g, '');
  f = f.replace(/\((\d+)\/(10+)\)/g, (m, a, b) => {
    const k = b.length - 1, d = a.padStart(k + 1, '0');
    return d.slice(0, -k) + ',' + d.slice(-k);
  });
  if (/^[\d,+\-*\/]+$/.test(f)) return f.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  return plain;
}

function kho_newPhieuId_(prefix) {
  let r = '';
  for (let i = 0; i < 4; i++) r += '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'.charAt(Math.floor(Math.random() * 36));
  return prefix + Utilities.formatDate(new Date(), KHO_CONFIG.TZ, 'yyMMdd-HHmmss') + r;
}

function kho_rowKey_(id, dateStr, kho) {
  const m = String(id).match(/^(P[NX]\d{6}-\d{6}[0-9A-Z]{2,4})\.\d+$/);
  if (m) return m[1];
  return 'CU|' + dateStr + '|' + kho; // dòng cũ (trước khi có app): gom theo ngày + kho
}

function kho_idTime_(key) {
  const m = key.match(/^P[NX](\d{2})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
  if (!m) return 0;
  return new Date(2000 + +m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}

function kho_checkPin_(pin) {
  const s = kho_readSettings_();
  if (s.pin && String(pin || '') !== s.pin) kho_fail_('SAI_PIN');
}

/** Đọc (và tạo nếu chưa có) sheet CAI_DAT. Nhớ tạm vài phút cho nhanh. */
function kho_readSettings_() {
  const C = KHO_CONFIG;
  const cache = CacheService.getScriptCache();
  const hit = cache.get('kho_settings_v3');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(C.SHEET_SETTINGS);
  if (!sh) {
    sh = ss.insertSheet(C.SHEET_SETTINGS);
    const header = [['NGƯỜI DÙNG', 'KHO', 'LÝ DO XUẤT (gợi ý)', 'MÃ PIN (để trống = không cần)']];
    sh.getRange(1, 1, 1, 4).setValues(header).setFontWeight('bold').setBackground('#38761d').setFontColor('#ffffff');
    const rows = Math.max(C.DEFAULT_USERS.length, C.DEFAULT_KHOS.length, C.DEFAULT_REASONS.length);
    const data = [];
    for (let i = 0; i < rows; i++) {
      data.push([C.DEFAULT_USERS[i] || '', C.DEFAULT_KHOS[i] || '', C.DEFAULT_REASONS[i] || '', '']);
    }
    sh.getRange(2, 1, rows, 4).setValues(data);
    sh.getRange('D2').setNumberFormat('@');
    sh.setColumnWidths(1, 4, 220);
    sh.setFrozenRows(1);
  }
  // Cột E: đơn vị đặt hàng dự trữ – chưa có thì tạo sẵn
  if (!String(sh.getRange(1, 5).getValue() || '').trim()) {
    sh.getRange(1, 5).setValue('ĐƠN VỊ DỰ TRỮ').setFontWeight('bold').setBackground('#6a3fb5').setFontColor('#ffffff');
    sh.getRange(2, 5, C.DT_DEFAULT_UNITS.length, 1).setValues(C.DT_DEFAULT_UNITS.map(u => [u]));
  }
  // Cột F: ai được thấy / dùng hàng dự trữ – chưa có thì tạo sẵn
  if (!String(sh.getRange(1, 6).getValue() || '').trim()) {
    sh.getRange(1, 6).setValue('XEM HÀNG DỰ TRỮ (tên người)').setFontWeight('bold').setBackground('#6a3fb5').setFontColor('#ffffff');
    sh.getRange(2, 6, C.DT_DEFAULT_VIEWERS.length, 1).setValues(C.DT_DEFAULT_VIEWERS.map(u => [u]));
  }
  const last = Math.max(sh.getLastRow(), 2);
  const v = sh.getRange(2, 1, last - 1, 6).getDisplayValues();
  const col = i => v.map(r => String(r[i]).trim()).filter(x => x);
  const s = { users: col(0), khos: col(1), reasons: col(2), pin: String(v[0][3] || '').trim(), dtUnits: col(4), dtUsers: col(5) };
  try { cache.put('kho_settings_v3', JSON.stringify(s), C.CACHE_SETTINGS_SEC); } catch (e) {}
  return s;
}

/** Chạy tay hàm này nếu vừa sửa CAI_DAT / danh mục và muốn app thấy ngay. */
function khoXoaBoNhoTam() {
  CacheService.getScriptCache().removeAll(['kho_settings_v3', 'kho_items_v1']);
}

function kho_log_(action, typeLabel, key, user, detail) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(KHO_CONFIG.SHEET_LOG);
  if (!sh) {
    sh = ss.insertSheet(KHO_CONFIG.SHEET_LOG);
    sh.getRange(1, 1, 1, 6).setValues([['Thời điểm', 'Người', 'Thao tác', 'Loại', 'Mã phiếu', 'Chi tiết']])
      .setFontWeight('bold').setBackground('#38761d').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setColumnWidth(6, 600);
  }
  const lines = [];
  if (detail.text) lines.push(detail.text);
  if (detail.ngay) lines.push('Ngày ' + detail.ngay + ' | ' + detail.kho + (detail.ghichu ? ' | ' + detail.ghichu : ''));
  if (detail.mon) lines.push('Sau: ' + detail.mon.join('; '));
  if (detail.truoc) lines.push('Trước: ' + detail.truoc.join('; '));
  sh.appendRow([new Date(), user, action, typeLabel, key, lines.join('\n')]);
}
