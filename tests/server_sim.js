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
        setValue(v) { const k = cell(r, c); if (typeof v === 'string' && v[0] === '=') { k.f = v; k.v = 'calc'; } else { k.v = v; k.f = ''; } return rg; },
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
  Utilities: { formatDate: (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') },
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

/* ---------- 8. HÀNG DỰ TRỮ ---------- */
const nhapLenBefore = nhap.cells.length;
const sheetBy = n => sheets.find(s => s.name === n);
let boot = G.khoApi_bootstrap('');
ok(JSON.stringify(boot.dutru.units) === '["BLP","LĐ 146","LĐ 955"]' && caidat.cells[0][4].v === 'ĐƠN VỊ DỰ TRỮ', 'CAI_DAT tự thêm cột E "ĐƠN VỊ DỰ TRỮ" với BLP, LĐ 146, LĐ 955');
ok(boot.dutru.nhap.length === 0 && boot.dutru.giao.length === 0 && !sheetBy('Nhập dự trữ'), 'Chưa có dữ liệu dự trữ: không tự tạo sheet khi chỉ đọc');
const tonBefore = JSON.stringify(boot.stock);
let rs = G.khoApi_saveDuTru('', { kind: 'NHAP', id: 'DN261208-090000AB12', date: '2026-12-08', unit: 'BLP', user: 'Hoàng', note: 'hàng cũ đếm',
  lines: [{ name: 'Chân giò đông lạnh', qty: '150', unit: 'kg' }, { name: 'Bê CĐ Việt', qty: '40+30,5', unit: 'kg' }] });
const sn = sheetBy('Nhập dự trữ');
ok(rs.ok && sn && sn.cells[0][0].v === 'Mã phiếu' && sn.getLastRow() === 3, 'Nhập dự trữ: tạo sheet riêng có tiêu đề, ghi 2 dòng');
ok(sn.cells[2][4].f === '=40+(305/10)' && sn.cells[2][0].v === 'DN261208-090000AB12.02', 'SL dạng phép tính ghi công thức kiểu vi_VN, mã dòng .02');
rs = G.khoApi_saveDuTru('', { kind: 'NHAP', id: 'DN261208-090000AB12', date: '2026-12-08', unit: 'BLP', user: 'Hoàng', lines: [{ name: 'Chân giò đông lạnh', qty: '150' }] });
ok(rs.dup && sn.getLastRow() === 3, 'Gửi lại cùng phiếu nhập dự trữ: không ghi trùng');
const order = { kind: 'GIAO', id: 'GD261208-100000CD34', date: '2026-12-08', unit: 'BLP', user: 'Hoàng', title: 'BLP 2/12 – Giao vùng 4',
  lines: [{ name: 'Chân giò đông lạnh', unit: 'kg', ord: 200, act: '98,2+9,1+91,5', nsx: '2026-11-29' },
          { name: 'Cá khô', unit: 'kg', ord: 20, act: '20', nsx: '' },
          { name: 'Đùi bò', unit: 'kg', ord: 215, act: '0', nsx: '' }] };
rs = G.khoApi_saveDuTru('', order);
const sg = sheetBy('Giao đơn');
ok(rs.ok && sg.getLastRow() === 4 && sg.cells[1][7].f === '=(982/10)+(91/10)+(915/10)', 'Giao đơn: ghi sheet riêng, số thực giữ công thức cộng nhiều lần cân');
ok(sg.cells[1][8].v === -1.2 && sg.cells[2][8].v === 0 && sg.cells[3][8].v === -215, 'Cột Chênh = thực − đặt (thiếu là số âm, giao 0 vẫn ghi)');
ok(Object.prototype.toString.call(sg.cells[1][9].v) === '[object Date]' &&sg.cells[2][9].v === '', 'Ngày SX ghi dạng ngày, bỏ trống nếu không chọn');
rs = G.khoApi_saveDuTru('', order);
ok(rs.dup && sg.getLastRow() === 4, 'Gửi lại cùng đơn: không ghi trùng');
order.replace = true; order.lines = order.lines.slice(0, 2);
rs = G.khoApi_saveDuTru('', order);
const gdRows = () => sg.cells.filter(r => r[0] && String(r[0].v).startsWith('GD')).length;
ok(rs.ok && gdRows() === 2, 'Sửa đơn đã lưu (replace): thay toàn bộ dòng cũ');
boot = G.khoApi_bootstrap('');
ok(boot.dutru.nhap.length === 2 && boot.dutru.nhap[1][4] === '40+30,5' && boot.dutru.nhap[0][1] === '2026-12-08', 'Đọc lại nhập dự trữ: mã, ngày, SL hiển thị');
ok(boot.dutru.giao.length === 2 && boot.dutru.giao[0][7] === '98,2+9,1+91,5' && boot.dutru.giao[0][8] === '2026-11-29' && boot.dutru.giao[0][3] === 'BLP 2/12 – Giao vùng 4', 'Đọc lại giao đơn: số thực, NSX, tên đơn');
ok(JSON.stringify(boot.stock) === tonBefore && nhap.cells.length === nhapLenBefore, 'Tồn kho chung và sheet Nhập kho KHÔNG bị ảnh hưởng');
err = ''; try { G.khoApi_saveDuTru('', { kind: 'NHAP', id: 'DN261208-090100ZZ11', date: '2026-12-08', unit: '', user: 'Hoàng', lines: [{ name: 'A', qty: '1' }] }); } catch (e) { err = e.message; }
ok(/^KHO\|.*đơn vị/.test(err), 'Thiếu đơn vị → lỗi KHO| (không gửi lại)');
err = ''; try { G.khoApi_saveDuTru('', { kind: 'GIAO', id: 'DN261208-090100ZZ11', date: '2026-12-08', unit: 'BLP', user: 'Hoàng', lines: [{ name: 'A', ord: 1, act: '1' }] }); } catch (e) { err = e.message; }
ok(/^KHO\|/.test(err), 'Mã sai loại (DN cho giao đơn) → từ chối');
rs = G.khoApi_deleteDuTru('', 'GIAO', 'GD261208-100000CD34', 'Hoàng');
ok(rs.ok && gdRows() === 0 && G.khoApi_deleteDuTru('', 'GIAO', 'GD261208-100000CD34', 'Hoàng').already, 'Xoá đơn: hết dòng; xoá lần 2 coi như xong');
ok(caidat.cells[0][5].v === 'XEM HÀNG DỰ TRỮ (tên người)' && caidat.cells[1][5].v === 'Hoàng' && JSON.stringify(boot.settings.dtUsers) === '["Hoàng"]', 'CAI_DAT tự thêm cột F: chỉ Hoàng được thấy hàng dự trữ');
err = ''; try { G.khoApi_saveDuTru('', { kind: 'NHAP', id: 'DN261208-090200ZZ22', date: '2026-12-08', unit: 'BLP', user: 'Lan', lines: [{ name: 'A', qty: '1' }] }); } catch (e) { err = e.message; }
ok(/^KHO|.*không có quyền/.test(err), 'Người không có tên ở cột F gửi lên → server từ chối');
err = ''; try { G.khoApi_deleteDuTru('', 'NHAP', 'DN261208-090000AB12', 'Lan'); } catch (e) { err = e.message; }
ok(/không có quyền/.test(err) && sheetBy('Nhập dự trữ').getLastRow() === 3, 'Người khác không xoá được phiếu dự trữ');
ok(log.cells.some(r => r[3] && r[3].v === 'GIAO ĐƠN') && log.cells.some(r => r[3] && r[3].v === 'NHẬP DỰ TRỮ'), 'LICH_SU_APP ghi thao tác dự trữ');

// ---- ĐẶT THEO CON, GIAO THEO KG (cột M) + SỬA NGÀY ĐƠN ĐÃ LƯU ----
const de = { kind: 'GIAO', id: 'GD261209-100000DE01', date: '2026-12-09', unit: 'BLP', user: 'Hoàng', title: 'ĐƠN BLP DÊ',
  lines: [{ name: 'Dê nguyên con BLP', unit: 'kg', ordUnit: 'con', ord: 1, act: '35,5', nsx: '' }, { name: 'Vịt BLP', unit: 'kg', ordUnit: '', ord: 10, act: '10', nsx: '' }] };
rs = G.khoApi_saveDuTru('', de);
const deRow = sg.cells.find(r => r[0] && String(r[0].v).startsWith('GD261209-100000DE01.01'));
ok(rs.ok && deRow[5].v === 'kg' && deRow[6].v === 1 && deRow[7].v === 35.5 && deRow[8].v === '' && deRow[12].v === 'con', 'Dê: F=kg, G=1 (đặt), H=35,5, Chênh trống, M=con');
ok(sg.cells[0][12] && sg.cells[0][12].v === 'ĐVT đặt (nếu khác ĐVT giao)', 'Sheet Giao đơn cũ: tự thêm tiêu đề cột M');
const vitRow = sg.cells.find(r => r[0] && String(r[0].v) === 'GD261209-100000DE01.02');
ok(vitRow[12].v === '' && vitRow[8].v === 0, 'Món cùng đơn vị: cột M trống, Chênh bình thường');
boot = G.khoApi_bootstrap('');
const bde = boot.dutru.giao.find(r => r[4] === 'Dê nguyên con BLP');
ok(bde && bde[5] === 'kg' && bde[11] === 'con' && bde[7] === '35,5', 'Đọc lại: ĐVT giao kg, ĐVT đặt con');
de.replace = true; de.date = '2026-12-10';
rs = G.khoApi_saveDuTru('', de);
ok(G.khoApi_bootstrap('').dutru.giao.filter(r => r[0] === 'GD261209-100000DE01').every(r => r[1] === '2026-12-10'), 'Sửa ngày đơn đã lưu (replace cùng mã) → ngày mới');

// ---- NHỚ GHÉP TÊN (GHEP_TEN) ----
ok(G.khoApi_bootstrap('').ghep.length === 0, 'Chưa có sheet GHEP_TEN → bootstrap trả ghep rỗng');
rs = G.khoApi_saveNameMap('', 'Hoàng', [{ unit: 'BLP', raw: 'Gà loại I CĐ', name: 'Gà BLP' }, { unit: 'BLP', raw: 'Vịt CĐ', name: 'Vịt BLP' }]);
ok(rs.saved === 2 && sheetBy('GHEP_TEN').getLastRow() === 3, 'Lưu 2 cách ghép → tạo sheet GHEP_TEN, 2 dòng');
rs = G.khoApi_saveNameMap('', 'Hoàng', [{ unit: 'BLP', raw: 'Gà loại I CĐ', name: 'Gà BLP' }]);
ok(rs.saved === 0 && sheetBy('GHEP_TEN').getLastRow() === 3, 'Gửi lại y hệt → không thêm dòng');
rs = G.khoApi_saveNameMap('', 'Hoàng', [{ unit: 'blp', raw: 'gà loại i cđ', name: 'Gà ta BLP' }, { unit: 'LĐ 146', raw: 'Gà loại I CĐ', name: 'Gà 146' },
  { unit: 'BLP', raw: 'Bò', name: 'Bò A' }, { unit: 'BLP', raw: 'Bò', name: 'Bò BLP' }]);
const gh = G.khoApi_bootstrap('').ghep;
ok(sheetBy('GHEP_TEN').getLastRow() === 5 && gh.some(r => r[0] === 'BLP' && r[1] === 'Gà loại I CĐ' && r[2] === 'Gà ta BLP'), 'Chọn lại (khác hoa/thường) → ghi đè cùng dòng; đơn vị khác → dòng riêng');
ok(gh.filter(r => r[1] === 'Bò').length === 1 && gh.find(r => r[1] === 'Bò')[2] === 'Bò BLP', 'Trùng trong 1 lần gửi → lấy dòng sau');
err = ''; try { G.khoApi_saveNameMap('', 'Lan', [{ unit: 'BLP', raw: 'X', name: 'Y' }]); } catch (e) { err = e.message; }
ok(/không có quyền/.test(err), 'Người không có quyền dự trữ không ghi được ghép tên');
ok(G.khoApi_saveNameMap('', 'Hoàng', [{ unit: 'BLP', raw: '', name: 'Y' }, null]).saved === 0, 'Dòng thiếu tên bị bỏ qua, không lỗi');

console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả kiểm tra server đều đạt'); process.exit(fails ? 1 : 0);
