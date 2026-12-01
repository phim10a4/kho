/* Giả lập Google Sheet để chạy thử apps-script/KhoApp.gs trên máy (không cần mạng).
 * Kiểm tra: thêm món mới vào cuối nhóm ở sheet Tồn Kho, không thêm trùng, lưu phiếu nhập kèm món mới.
 * Chạy: cd tests && node server_sim.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '✔ ' : '✘ ') + msg); if (!cond) fails++; };

/* ---------- sheet giả ---------- */
function makeSheet(name, rows) {               // rows: mảng các dòng, mỗi ô là giá trị hoặc {f:'=công thức'}
  const cells = rows.map(r => r.map(c => (c && typeof c === 'object' && !(c instanceof Date)) ? { v: '', f: c.f } : { v: c == null ? '' : c, f: '' }));
  const width = () => Math.max(1, ...cells.map(r => r.length));
  const cell = (r, c) => { while (cells.length < r) cells.push([]); const row = cells[r - 1]; while (row.length < c) row.push({ v: '', f: '' }); return row[c - 1]; };
  const sh = {
    name, cells,
    getName: () => name,
    getLastRow() { for (let i = cells.length; i >= 1; i--) if (cells[i - 1].some(c => c.v !== '' || c.f)) return i; return 0; },
    getMaxRows: () => cells.length,
    getLastColumn: () => width(),
    insertRowAfter(r) { cells.splice(r, 0, []); },
    insertRowsAfter(r, n) { for (let i = 0; i < n; i++) cells.splice(r, 0, []); },
    deleteRows(r, n) { cells.splice(r - 1, n); },
    appendRow(vals) { const r = sh.getLastRow() + 1; vals.forEach((v, i) => { cell(r, i + 1).v = v; }); },
    getRange(r, c, nr, nc) {
      if (typeof r === 'string') { const m = r.match(/^([A-Z])(\d+)$/); return sh.getRange(+m[2], m[1].charCodeAt(0) - 64); }
      nr = nr || 1; nc = nc || 1;
      const grid = fn => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(cell(r + i, c + j))));
      const rg = {
        getValues: () => grid(x => x.v), getDisplayValues: () => grid(x => String(x.v)),
        getFormulas: () => grid(x => x.f), getFormulasR1C1: () => grid(x => x.f),
        getFormula: () => cell(r, c).f, getValue: () => cell(r, c).v,
        setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { const k = cell(r + i, c + j); if (typeof x === 'string' && x[0] === '=') { k.f = x; k.v = 'calc'; } else { k.v = x; k.f = ''; } })); return rg; },
        setFormula(f) { cell(r, c).f = f; return rg; }, setFormulaR1C1(f) { cell(r, c).f = f; cell(r, c).v = 'calc'; return rg; },
        setNumberFormat: () => rg, setFontWeight: () => rg, setBackground: () => rg, setFontColor: () => rg
      };
      return rg;
    },
    setFrozenRows() {}, setColumnWidth() {}, setColumnWidths() {}
  };
  return sh;
}

/* ---------- dữ liệu mẫu ---------- */
const A = { f: '=ROW()-3' };                   // cột A: công thức số thứ tự từng dòng
const ton = makeSheet('Tồn Kho', [
  ['', 'BÁO CÁO TỒN'], [], ['STT', 'Tên hàng', 'ĐVT', 'Phân loại', 'Mã hàng', 'Tồn'],
  [A, 'Cá thu', 'kg', 'CÁ', 'CA001', 10],
  [A, 'Cá basa', 'kg', 'CÁ', 'CA002', 4],
  [A, 'Chả lụa', 'kg', 'CHẾ BIẾN SẴN', 'DV000008', 38],
  [A, 'Xúc xích gà', 'kg', 'CHẾ BIẾN SẴN', 'DV000008', 2],
  [A, 'Rau muống', 'bó', 'RAU', 'RAU01', 7]
]);
const nhap = makeSheet('Nhập kho', [[], [], ['ID', { f: '=ARRAYFORMULA(B4:B)' }, 'Ngày', { f: '=ARRAYFORMULA(D4:D)' }, 'Tên', { f: '=ARRAYFORMULA(F4:F)' }, 'SL', 'Ghi chú', 'Người', 'Kho']]);
const xuat = makeSheet('Xuất kho', [[], [], ['ID']]);
const caidat = makeSheet('CAI_DAT', [['NGƯỜI DÙNG', 'KHO', 'LÝ DO', 'PIN'], ['Hoàng', 'KHO 19', 'Giao khách', '']]);
const log = makeSheet('LICH_SU_APP', [['Thời điểm', 'Người', 'Thao tác', 'Loại', 'Mã', 'Chi tiết']]);
const sheets = [ton, nhap, xuat, caidat, log, makeSheet('Chuyển Kho', [[], [], []])];

const cacheStore = {};
const sandbox = {
  console,
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ({
      getSheetByName: n => sheets.find(s => s.name.toLowerCase() === String(n).toLowerCase()) || null,
      insertSheet: n => { const s = makeSheet(n, []); sheets.push(s); return s; }
    }),
    flush() {}
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({
    get: k => cacheStore[k] || null, put: (k, v) => { cacheStore[k] = v; },
    remove: k => { delete cacheStore[k]; }, removeAll: ks => ks.forEach(k => delete cacheStore[k]) }) },
  Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) },
  HtmlService: {}, ContentService: {}
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'KhoApp.gs'), 'utf8'), sandbox);
const G = sandbox;
const names = () => ton.cells.slice(3).map(r => (r[1] || {}).v).filter(Boolean);
const rowOf = n => ton.cells.findIndex(r => r[1] && r[1].v === n) + 1;

/* ---------- 1. thêm vào cuối nhóm ---------- */
let m = G.kho_addNewItems_([{ name: 'Cá ngừ', unit: 'kg', group: 'CÁ' }], 'Hoàng');
ok(JSON.stringify(names()) === JSON.stringify(['Cá thu', 'Cá basa', 'Cá ngừ', 'Chả lụa', 'Xúc xích gà', 'Rau muống']), 'Món mới nằm ở cuối nhóm CÁ (chèn dòng, các dòng dưới dời xuống)');
const r = ton.cells[rowOf('Cá ngừ') - 1];
ok(r[2].v === 'kg' && r[3].v === 'CÁ' && r[4].v === 'DV000008', 'Ghi đủ ĐVT, nhóm, mã DV000008');
ok(r[0].f === '=ROW()-3', 'Cột A (công thức từng dòng) được chép từ dòng trên');
ok(!r[5] || r[5].v === '', 'Cột số liệu tĩnh (F–O) để trống cho script cũ tự điền');
ok(ton.cells[rowOf('Chả lụa') - 1][5].v === 38, 'Số liệu của các món bên dưới vẫn đi cùng dòng của nó');
ok(m['Cá ngừ'] === 'Cá ngừ', 'Trả về tên món');

/* ---------- 2. không thêm trùng ---------- */
const before = names().length;
m = G.kho_addNewItems_([{ name: '  cá   NGỪ ', unit: 'kg', group: 'CÁ' }], 'Hoàng');
ok(names().length === before && m['cá NGỪ'] === 'Cá ngừ', 'Gửi lại / khác hoa thường → không thêm, dùng tên có sẵn');

/* ---------- 3. nhóm ở cuối sheet + nhóm chưa có ---------- */
G.kho_addNewItems_([{ name: 'Rau cải', unit: 'bó', group: 'RAU' }, { name: 'Muối hột', unit: 'gói', group: 'GIA VỊ' }], 'Hoàng');
ok(JSON.stringify(names().slice(-3)) === JSON.stringify(['Rau muống', 'Rau cải', 'Muối hột']), 'Nhóm ở cuối sheet: ghi ngay dòng kế; nhóm chưa có: thêm cuối danh mục');
ok(ton.cells[rowOf('Muối hột') - 1][0].f === '=ROW()-3', 'Dòng thêm ở cuối cũng có công thức cột A');

/* ---------- 4. thiếu thông tin → lỗi dữ liệu (không gửi lại) ---------- */
let err = ''; try { G.kho_addNewItems_([{ name: 'Tiêu', unit: '', group: 'GIA VỊ' }], 'Hoàng'); } catch (e) { err = e.message; }
ok(/^KHO\|.*đơn vị/.test(err), 'Thiếu đơn vị → lỗi KHO| (máy không gửi lại)');

/* ---------- 5. nhật ký ---------- */
const logs = log.cells.slice(1).filter(r => r[2] && r[2].v === 'THÊM HÀNG');
ok(logs.length === 3 && /ĐVT: kg \| Nhóm: CÁ/.test(logs[0][5].v), 'LICH_SU_APP ghi 3 lần THÊM HÀNG (không ghi lần trùng)');

/* ---------- 6. lưu phiếu NHẬP kèm món mới (đi trọn đường) ---------- */
G.khoXoaBoNhoTam(); G.kho_cachedItems_();      // danh mục đang nhớ tạm (giống thực tế)
const res = G.khoApi_savePhieu('', { type: 'NHAP', id: 'PN261201-101500AB12', date: '2026-12-01', kho: 'KHO 19', note: 'TEST', user: 'Hoàng',
  lines: [{ name: 'Nấm đùi gà', qty: '5' }, { name: 'Chả lụa', qty: '2+1,5' }],
  newItems: [{ name: 'Nấm đùi gà', unit: 'kg', group: 'RAU' }] });
const nh = nhap.cells.slice(3).filter(r => r[4] && r[4].v);
ok(res.ok && res.count === 2 && nh.length === 2 && nh[0][4].v === 'Nấm đùi gà', 'Lưu phiếu nhập: món mới được tạo rồi ghi vào Nhập kho');
ok(names().indexOf('Nấm đùi gà') === names().indexOf('Rau cải') + 1, 'Món mới của phiếu nằm cuối nhóm RAU');
ok(nh[1][6].f === '=2+(15/10)', 'Công thức số lượng vẫn đúng kiểu vi_VN');
const again = G.khoApi_savePhieu('', { type: 'NHAP', id: 'PN261201-101500AB12', date: '2026-12-01', kho: 'KHO 19', user: 'Hoàng',
  lines: [{ name: 'Nấm đùi gà', qty: '5' }], newItems: [{ name: 'Nấm đùi gà', unit: 'kg', group: 'RAU' }] });
ok(again.dup && names().filter(n => n === 'Nấm đùi gà').length === 1, 'Gửi lại cùng phiếu: không ghi trùng phiếu, không thêm trùng món');

/* ---------- 7. phiếu XUẤT không được tạo món ---------- */
err = ''; try { G.khoApi_savePhieu('', { type: 'XUAT', id: 'PX261201-101600CD34', date: '2026-12-01', kho: 'KHO 19', user: 'Hoàng',
  lines: [{ name: 'Hành tím', qty: '1' }], newItems: [{ name: 'Hành tím', unit: 'kg', group: 'RAU' }] }); } catch (e) { err = e.message; }
ok(/^KHO\|.*không có trong danh mục/.test(err) && names().indexOf('Hành tím') < 0, 'Phiếu xuất gửi kèm món mới → bị từ chối, không thêm vào danh mục');

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả kiểm tra server đều đạt'); process.exit(fails ? 1 : 0);
