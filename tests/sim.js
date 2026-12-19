/* Giả lập app web (../index.html) trong jsdom với máy chủ giả – không cần mạng.
 * Kiểm tra: tạo phiếu, bàn phím máy tính, mất mạng → hàng chờ, có mạng lại → gửi, chống ghi trùng.
 * Chạy: cd tests && npm i && node sim.js */
const { JSDOM } = require('jsdom');
const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let NET = true; const SHEET = []; let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '✔ ' : '✘ ') + msg); if (!cond) fails++; };

const fixture = { settings:{users:['Hoàng','Lan'],reasons:['Giao khách'],needPin:false,title:'KHO PHÚC XUÂN',dtUsers:['Hoàng']},
  items:[['Cá thu','kg','CÁ'],['Chả lụa','kg','CHẾ BIẾN SẴN'],['Xúc xích gà','kg','CHẾ BIẾN SẴN']],
  stock:{'Chả lụa':{'KHO ĐÔNG':38}}, recent:[], khos:['KHO KHÔ','KHO ĐÔNG','KHO 19'] };
const server = {
  khoApi_bootstrap(){ return JSON.parse(JSON.stringify(fixture)); },
  khoApi_savePhieu(pin, p){ const k = p.key || p.id; if (!p.key && SHEET.some(r => r.key === k)) return {ok:true, dup:true};
    if (p.type === 'NHAP') (p.newItems || []).forEach(n => { if (!fixture.items.some(i => i[0] === n.name)) fixture.items.push([n.name, n.unit, n.group]); });
    const bad = p.lines.filter(l => !fixture.items.some(i => i[0] === l.name));
    if (bad.length) throw new Error('KHO|"' + bad[0].name + '" không có trong danh mục');
    p.lines.forEach(l => SHEET.push({key:k, name:l.name, qty:l.qty, type:p.type})); return {ok:true}; },
  khoApi_deletePhieu(){ return {ok:true}; }, khoApi_itemHistory(){ return []; },
  // hàng dự trữ – mô phỏng giống server thật (sheet "Nhập dự trữ" / "Giao đơn")
  khoApi_saveDuTru(pin, p){ const D = fixture.dutru, arr = p.kind==='NHAP' ? D.nhap : D.giao;
    if (!p.unit) throw new Error('KHO|Chưa chọn đơn vị');
    if (arr.some(r => r[0]===p.id)){ if (!p.replace) return {ok:true, dup:true}; for (let i=arr.length-1;i>=0;i--) if (arr[i][0]===p.id) arr.splice(i,1); }
    p.lines.forEach(l => arr.push(p.kind==='NHAP' ? [p.id,p.date,p.unit,l.name,String(l.qty).replace('.',','),l.unit||'',p.note||'',p.user]
      : [p.id,p.date,p.unit,p.title||'',l.name,l.unit||'',String(l.ord).replace('.',','),l.act,l.nsx||'',p.user,p.note||'']));
    DT_CALLS.push(p); return {ok:true}; },
  khoApi_deleteDuTru(pin, kind, key){ const arr = kind==='NHAP' ? fixture.dutru.nhap : fixture.dutru.giao;
    for (let i=arr.length-1;i>=0;i--) if (arr[i][0]===key) arr.splice(i,1); return {ok:true}; }
};
const DT_CALLS = [];
fixture.dutru = {units:['BLP','LĐ 146','LĐ 955'], nhap:[], giao:[]};
function fakeFetch(url, opt){
  if (!NET) return Promise.reject(new TypeError('Failed to fetch'));
  const req = JSON.parse(opt.body);
  return new Promise(res => setTimeout(() => {
    let body; try { body = {ok:true, data: server[req.fn](...req.args)}; } catch(e){ body = {ok:false, error:String(e.message)}; }
    res({ ok:true, status:200, json: async () => body });
  }, 5));
}
(async () => {
  const dom = new JSDOM(html, { runScripts:'dangerously', url:'https://phim10a4.github.io/kho/', beforeParse(w){
    w.fetch = fakeFetch; w.localStorage.setItem('khoapp_user','Hoàng'); w.scrollTo = ()=>{}; w.HTMLElement.prototype.scrollIntoView = ()=>{}; } });
  const w = dom.window, d = w.document; await sleep(100);
  ok(d.getElementById('main').textContent.includes('Nhập kho'), 'Trang chủ hiển thị');
  ok(w.parseQty('12×3−1,5') === 34.5 && w.parseQty('100−5%') === 95 && isNaN(w.parseQty('1÷0')), 'Biểu thức số lượng');
  w.openForm('XUAT'); const sel = d.getElementById('fKho'); sel.value = 'KHO ĐÔNG'; sel.dispatchEvent(new w.Event('change'));
  w.openPicker(); const s = d.getElementById('pkSearch'); s.value = 'cha lua'; s.dispatchEvent(new w.Event('input'));
  d.querySelector('#pkList [data-p]').click(); ['1','2',',','5','+','3','='].forEach(k => w.kpKey(k));
  ok(JSON.stringify(w.eval('S').form.lines) === '[{"name":"Chả lụa","qty":"12,5+3"}]', 'Bàn phím + chọn hàng');
  w.closePicker();
  // Cài đặt rung: mặc định Vừa (30), chọn Mạnh → lưu trên máy, bấm phím rung đúng mức
  { const vib = []; w.navigator.vibrate = ms => { vib.push(ms); return true; };
    w.showDeviceSettings(); const on0 = d.querySelector('#vibChips .chip.on');
    d.querySelector('#vibChips [data-ms="50"]').click(); d.getElementById('setOk').click();
    w.openKeypad('Chả lụa', '', () => {}); d.querySelector('#kpWrap [data-k="7"]').click(); w.closeKeypad();
    ok(on0 && on0.dataset.ms === '30' && w.localStorage.getItem('khoapp_kp_vib') === '50' && vib.join(',') === '50,50',
      'Cài đặt rung: mặc định Vừa, chọn Mạnh → rung thử + lưu, bấm phím rung đúng mức'); }
  // Sửa giữa phép tính: đặt con trỏ, chèn số, xoá, đổi dấu
  { let got = null; w.openKeypad('Chả lụa', '', v => got = v);
    ['1','2','+','5'].forEach(k => w.kpKey(k));
    w.eval('KP.pos = 2'); w.kpKey('3');
    const a1 = w.eval('KP.expr');
    w.kpKey('⌫'); w.kpKey('×'); const a2 = w.eval('KP.expr');
    w.eval('KP.pos = 0'); w.kpKey('→'); w.kpKey('→'); w.kpKey(','); w.kpKey('5'); const a3 = w.eval('KP.expr');
    const caret = d.getElementById('kpCur'), prev = caret && caret.previousElementSibling;
    w.kpKey('=');
    ok(a1 === '123+5' && a2 === '12×5' && a3 === '12,5×5' && got === '12,5×5' && prev && prev.textContent === '5',
      'Sửa giữa phép tính: chèn 3 → 123+5, xoá + đổi dấu → 12×5, thêm ,5 → 12,5×5 (con trỏ đúng chỗ)'); }
  NET = false; w.savePhieu(); await sleep(5); d.getElementById('cYes').click(); await sleep(50);
  ok(JSON.parse(w.localStorage.getItem('khoapp_outbox')).length === 1 && SHEET.length === 0, 'Mất mạng: phiếu nằm trong hàng chờ');
  ok(w.stockOf('Chả lụa','KHO ĐÔNG') === 22.5, 'Tồn trên máy đã trừ ngay (38 − 15,5)');
  const bs0 = server.khoApi_bootstrap; server.khoApi_bootstrap = () => { throw new Error('TIMEOUT'); };   // tải lại ngay sau khi gửi bị lỗi mạng
  NET = true; w.dispatchEvent(new w.Event('online')); await sleep(150);
  ok(SHEET.length === 1 && JSON.parse(w.localStorage.getItem('khoapp_outbox')).length === 0, 'Có mạng lại: đã gửi lên');
  ok(w.stockOf('Chả lụa','KHO ĐÔNG') === 22.5 && w.eval('S').data.recent.some(g => g.type==='XUAT' && !g.pending) && JSON.parse(w.localStorage.getItem('khoapp_cache')).data.recent.length >= 1,
    'Gửi xong mà tải lại bị lỗi mạng: phiếu vẫn còn trong danh sách, tồn vẫn 22,5 (không nhảy về 38), bản lưu sẵn đã có phiếu');
  server.khoApi_bootstrap = bs0;
  const id = SHEET[0].key; server.khoApi_savePhieu('', {id, lines:[{name:'Chả lụa', qty:'12,5+3'}]});
  ok(SHEET.length === 1, 'Gửi trùng không ghi thêm');

  // ---------- THÊM MÓN MỚI ----------
  const S = () => w.eval('S');
  const search = q => { const s = d.getElementById('pkSearch'); s.value = q; s.dispatchEvent(new w.Event('input')); };
  // Phiếu XUẤT: tìm không thấy → không cho thêm, có nút chuyển sang phiếu nhập
  w.openForm('XUAT'); let k2 = d.getElementById('fKho'); k2.value = 'KHO 19'; k2.dispatchEvent(new w.Event('change'));
  w.openPicker(); search('nam dui ga');
  ok(!d.getElementById('pkAddNew') && !!d.getElementById('pkGoNhap'), 'Phiếu xuất: không có nút thêm món, có nút “Làm phiếu nhập”');
  d.getElementById('pkGoNhap').click();
  ok(S().form.type === 'NHAP' && !d.getElementById('picker'), 'Bấm “Làm phiếu nhập” chuyển sang phiếu nhập');
  // Phiếu NHẬP: thêm món mới
  k2 = d.getElementById('fKho'); k2.value = 'KHO 19'; k2.dispatchEvent(new w.Event('change'));
  w.openPicker(); search('nam dui ga');
  ok(!!d.getElementById('pkAddNew'), 'Phiếu nhập: tìm không thấy → có nút THÊM MÓN MỚI');
  search('xuc xich'); ok(!!d.getElementById('pkAddNew') && d.querySelectorAll('#pkList [data-p]').length === 1, 'Có kết quả vẫn có nút thêm món (tên chưa trùng hẳn)');
  search('xúc xích gà'); ok(!d.getElementById('pkAddNew'), 'Gõ đúng tên đã có → không hiện nút thêm');
  // gần trùng: gợi ý món có sẵn
  search('cha lu'); d.getElementById('pkAddNew').click();
  ok(d.getElementById('niName').value === 'Cha lu' && /Chả lụa/.test(d.getElementById('niWarn').textContent), 'Gõ gần giống → hỏi “Có phải món này không?”');
  ok(d.getElementById('niGroup').value === 'CHẾ BIẾN SẴN', 'Tự đoán nhóm theo món gần giống');
  d.getElementById('niNo').click();
  // thiếu thông tin → báo lỗi
  search('nấm đùi gà'); d.getElementById('pkAddNew').click();
  d.getElementById('niOk').click();
  ok(/đơn vị/.test(d.getElementById('niErr').textContent), 'Chưa chọn đơn vị → báo lỗi, chưa thêm');
  d.querySelector('[data-u="kg"]').click(); d.getElementById('niOk').click();
  ok(/nhóm/.test(d.getElementById('niErr').textContent), 'Chưa chọn nhóm → báo lỗi');
  const g = d.getElementById('niGroup'); g.value = 'CÁ'; g.dispatchEvent(new w.Event('change'));
  d.getElementById('niOk').click();
  ['5','='].forEach(k => w.kpKey(k));
  const ln = S().form.lines[0];
  ok(ln && ln.name === 'Nấm đùi gà' && ln.qty === '5' && ln.nu && ln.nu.unit === 'kg' && ln.nu.group === 'CÁ', 'Món mới vào phiếu (tên viết hoa chữ đầu, đơn vị, nhóm)');
  ok(JSON.parse(w.localStorage.getItem('khoapp_draft_NHAP')).lines[0].nu.group === 'CÁ', 'Nháp phiếu giữ thông tin món mới');
  w.closePicker();
  ok(/MỚI/.test(d.getElementById('items').textContent) && /Món mới · CÁ/.test(d.getElementById('items').textContent), 'Trong phiếu có nhãn MỚI + nhóm');
  // tạo lại cùng tên (khác hoa thường) → dùng món đã có, không thêm trùng
  w.openPicker(); search('NẤM ĐÙI GÀ ');
  ok(!d.getElementById('pkAddNew') && /MỚI/.test(d.getElementById('pkList').textContent), 'Món mới tìm thấy ngay trong máy, không cho tạo trùng');
  w.closePicker();
  // lưu khi mất mạng → hàng chờ mang theo món mới
  NET = false; w.savePhieu(); await sleep(5); d.getElementById('cYes').click(); await sleep(50);
  const ob = JSON.parse(w.localStorage.getItem('khoapp_outbox'));
  ok(ob.length === 1 && JSON.stringify(ob[0].payload.newItems) === '[{"name":"Nấm đùi gà","unit":"kg","group":"CÁ"}]', 'Mất mạng: phiếu + món mới nằm trong hàng chờ');
  // mở phiếu XUẤT ngay (vẫn mất mạng): món mới đã nhập 5 kg → tìm được để xuất
  w.openForm('XUAT'); k2 = d.getElementById('fKho'); k2.value = 'KHO 19'; k2.dispatchEvent(new w.Event('change'));
  w.openPicker(); search('nam dui');
  ok(d.querySelectorAll('#pkList [data-p]').length === 1 && /tồn 5/.test(d.getElementById('pkList').textContent), 'Phiếu xuất thấy món mới đang chờ gửi (tồn 5)');
  d.querySelector('#pkList [data-p]').click(); ['2','='].forEach(k => w.kpKey(k)); w.closePicker();
  ok(!S().form.lines[0].nu, 'Dòng xuất không mang thông tin tạo món');
  w.savePhieu(); await sleep(5); d.getElementById('cYes').click(); await sleep(50);
  const ob2 = JSON.parse(w.localStorage.getItem('khoapp_outbox'));
  ok(ob2.length === 2 && !ob2[1].payload.newItems, 'Phiếu xuất không gửi kèm món mới');
  // có mạng lại: gửi đúng thứ tự (nhập tạo món trước, rồi xuất)
  const before = SHEET.length;
  NET = true; w.dispatchEvent(new w.Event('online')); await sleep(250);
  ok(JSON.parse(w.localStorage.getItem('khoapp_outbox')).length === 0 && SHEET.length === before + 2, 'Có mạng: gửi cả 2 phiếu thành công');
  ok(fixture.items.filter(i => i[0] === 'Nấm đùi gà').length === 1, 'Server có đúng 1 món mới trong danh mục');
  await w.refreshBase(); await sleep(20);
  ok(!w.eval('isNewItem')('Nấm đùi gà') && !!w.eval('ITEM_BY_NAME')['Nấm đùi gà'], 'Tải lại từ server: món nằm trong danh mục, hết nhãn MỚI');

  // ---------- HÀNG DỰ TRỮ ----------
  const yes = async () => { await sleep(5); d.getElementById('cYes').click(); await sleep(60); };
  const dtStock = (u, n) => w.eval('dtStockOf')(u, n);
  const dtOld = (u, n) => ((w.eval('DT_STOCK')[u]||{})[n]||{}).old || 0;
  w.showHome();
  ok(d.querySelectorAll('.dtile').length === 4 && /Xuất dự trữ/.test(d.getElementById('main').textContent) && /Giao đơn/.test(d.getElementById('main').textContent), 'Trang chủ có 4 ô tím: Nhập dự trữ, Xuất dự trữ, Giao đơn, Tồn dự trữ');
  const tonChungTruoc = w.stockOf('Chả lụa', 'KHO ĐÔNG'), sheetTruoc = SHEET.length;
  // Nhập dự trữ: món trong danh mục + tên mới
  w.openForm('DTN');
  ok(d.body.classList.contains('is-dt') && [...d.querySelectorAll('#fKho option')].map(o => o.value).join('|') === '|BLP|LĐ 146|LĐ 955', 'Nhập dự trữ: màu tím, chọn Đơn vị thay cho Kho');
  k2 = d.getElementById('fKho'); k2.value = 'BLP'; k2.dispatchEvent(new w.Event('change'));
  w.openPicker(); search('cha lua'); d.querySelector('#pkList [data-p]').click(); ['1','5','0','='].forEach(k => w.kpKey(k));
  search('chan gio dong lanh'); ok(!!d.getElementById('pkAddNew'), 'Tên chưa có → có nút thêm tên mới');
  d.getElementById('pkAddNew').click();
  ok(!d.getElementById('niGroup'), 'Thêm tên dự trữ: chỉ hỏi đơn vị tính, không hỏi nhóm (không đụng danh mục Tồn Kho)');
  d.getElementById('niName').value = 'Chân giò đông lạnh'; d.querySelector('[data-u="kg"]').click(); d.getElementById('niOk').click();
  ['1','0','0','='].forEach(k => w.kpKey(k)); w.closePicker();
  ok(S().form.lines.length === 2 && S().form.lines[1].u === 'kg', 'Phiếu nhập dự trữ có 2 món (tên mới giữ đơn vị)');
  w.savePhieu(); await yes(); await sleep(150);
  ok(DT_CALLS.length === 1 && DT_CALLS[0].kind === 'NHAP' && /^DN\d{6}-\d{6}[0-9A-Z]{4}$/.test(DT_CALLS[0].id) && DT_CALLS[0].lines[1].unit === 'kg', 'Lưu → gửi khoApi_saveDuTru (mã DN…, kèm ĐVT)');
  ok(SHEET.length === sheetTruoc && w.stockOf('Chả lụa', 'KHO ĐÔNG') === tonChungTruoc, 'KHÔNG ghi vào Nhập kho chung, tồn kho chung không đổi');
  ok(dtStock('BLP','Chả lụa') === 150 && dtStock('BLP','Chân giò đông lạnh') === 100 && dtStock('LĐ 146','Chả lụa') === 0, 'Tồn dự trữ BLP: Chả lụa 150, Chân giò 100 (đơn vị khác = 0)');

  // Đọc bảng đơn dán từ Excel
  const TSV = 'ĐƠN BLP 8/12 - GIAO CAM RANH\n' +
    'STT\tTÊN HÀNG\tĐVT\t09C3\t09C4\tTỔNG\n' +
    '1\tChả lụa\tkg\t125\t125\t250\n' +
    '2\tChân giò đông lạnh\tkg\t100\t100\t200\n' +
    '3\tGà loại I CĐ\tkg\t600\t537\t1.137\n' +
    '4\tCá khô\tkg\t\t20\t20\n' +
    '\tTỔNG CỘNG\t\t\t\t1.607\n';
  const po = w.parseOrderText(TSV);
  ok(po.title === 'ĐƠN BLP 8/12 - GIAO CAM RANH' && JSON.stringify(po.lines.map(l => [l.raw, l.qty])) === '[["Chả lụa",250],["Chân giò đông lạnh",200],["Gà loại I CĐ",1137],["Cá khô",20]]',
    'Dán bảng Excel: lấy tên + cột TỔNG (1.137 = 1137), bỏ cột tên tàu và dòng TỔNG CỘNG');
  const pt = w.parseOrderText('Gà loại I CĐ 20\nChả cá: 86,6 kg\n2. Dê nguyên con 3 con');
  ok(JSON.stringify(pt.lines.map(l => [l.raw, l.qty, l.unit])) === '[["Gà loại I CĐ",20,""],["Chả cá",86.6,"kg"],["Dê nguyên con",3,"con"]]', 'Gõ tay mỗi dòng “tên + số (+ đơn vị)” cũng đọc được');

  // Tạo đơn
  w.showOrders(); w.openNewOrder();
  const ta = d.getElementById('noText'); ta.value = TSV; ta.dispatchEvent(new w.Event('input'));
  ok(d.getElementById('noTitle').value === 'ĐƠN BLP 8/12 - GIAO CAM RANH' && d.querySelector('#noUnit .chip.on').dataset.u === 'BLP', 'Tự điền tên đơn + tự chọn đơn vị BLP theo tiêu đề');
  ok(d.querySelectorAll('#noPrev .pv').length === 4 && [...d.querySelectorAll('#noPrev .pv')].filter(x => x.querySelector('.tag-new')).map(x => x.querySelector('.n').firstChild.textContent.trim()).join('|') === 'Gà loại I CĐ|Cá khô', 'Xem trước 4 món; chỉ tên chưa từng có (Gà, Cá khô) mới bị đánh dấu MỚI');
  d.getElementById('saveBtn').click(); await sleep(20);
  const ord = JSON.parse(w.localStorage.getItem('khoapp_orders'))[0];
  ok(S().screen === 'weigh' && ord && ord.lines.length === 4 && ord.lines[2].ord === 1137 && /^GD/.test(ord.id), 'Tạo đơn → vào màn cân, đơn lưu trên máy');
  // Cân
  d.querySelector('[data-du="0"]').click();
  d.querySelector('[data-w="1"]').click();
  ok(/Dự trữ BLP còn 100/.test(d.getElementById('kpWrap').textContent) && !!d.getElementById('kpDu'), 'Bàn phím cân: hiện số đặt, dự trữ còn, nút ĐỦ');
  ['9','8',',','2','+','9',',','1','+','9','1',',','5'].forEach(k => w.kpKey(k));
  ok(d.getElementById('kpDiff').textContent === 'thiếu 1,2 kg', 'Gõ 98,2+9,1+91,5 → báo “thiếu 1,2 kg”');
  // Ngày SX: bấm ô ngày → gõ bằng bàn phím số (ngày hôm qua dạng ddmm)
  const yd = w.todayStr(-1);
  d.getElementById('kpNsxF').click();
  ok(/Gõ ngày SX/.test(d.getElementById('kpTot').textContent) && !d.body.textContent.includes('Hôm qua'), 'Bấm ô NGÀY SX → bàn phím chuyển sang gõ ngày (không còn nút Hôm nay/Hôm qua)');
  (yd.slice(8)+yd.slice(5,7)).split('').forEach(k => w.kpKey(k));
  ok(d.getElementById('kpTot').textContent.includes(w.fmtDate(yd)), 'Gõ ddmm → hiện ngày đầy đủ '+w.fmtDate(yd));
  d.getElementById('kpOk').click();
  let o2 = JSON.parse(w.localStorage.getItem('khoapp_orders'))[0];
  ok(o2.lines[0].act === '250' && o2.lines[1].act === '98,2+9,1+91,5' && o2.lines[1].nsx === w.todayStr(-1), 'Lưu số thực + ngày SX gõ tay (LƯU chốt luôn ngày); nút ĐỦ điền đúng số đặt');
  // Đặt lại về "chưa cân": mở món đã cân, AC, LƯU
  d.querySelector('[data-w="0"]').click(); w.kpKey('AC');
  ok(/Để trống \+ LƯU = chưa cân/.test(d.getElementById('kpTot').textContent), 'Bàn phím cân trống: gợi ý “Để trống + LƯU = chưa cân”');
  d.getElementById('kpOk').click();
  o2 = JSON.parse(w.localStorage.getItem('khoapp_orders'))[0];
  ok(o2.lines[0].act === '' && !d.getElementById('kpWrap').innerHTML && !!d.querySelector('[data-du="0"]'), 'Để trống + LƯU → món trở về chưa cân (hiện lại nút ĐỦ)');
  d.querySelector('[data-du="0"]').click();
  // ngày SX đã dùng trong đơn hiện thành nút nhanh; chọn lịch 📅 có sẵn
  d.querySelector('[data-w="2"]').click();
  ok(!!d.querySelector('[data-nsx="'+yd+'"]') && !!d.getElementById('kpNsxIn'), 'Món khác: có nút ngày SX đã dùng ('+w.dd(yd)+') + nút lịch 📅');
  d.getElementById('kpNsxF').click(); ['3','2','1','3'].forEach(k => w.kpKey(k)); w.kpKey('=');
  ok(/chưa đúng/.test(d.getElementById('kpMsg').textContent) || /chưa đúng/.test(d.getElementById('kpTot').textContent), 'Gõ ngày sai (32/13) → báo ngày chưa đúng, không lưu');
  w.kpKey('AC'); w.kpKey('=');
  d.getElementById('kpDu').click();
  ok(/1 thiếu/.test(d.querySelector('.wsum').textContent.replace(/\s+/g,' ')) || d.querySelectorAll('.wl.lack').length === 1, 'Màu/đếm: 1 món thiếu');
  // Xong đơn: còn 1 món chưa cân → coi như không giao
  NET = false;
  w.finishOrder(); await yes(); await yes();
  const obx = JSON.parse(w.localStorage.getItem('khoapp_outbox'));
  ok(obx.length === 1 && obx[0].op === 'dtsave' && obx[0].payload.kind === 'GIAO' && obx[0].payload.lines[3].act === '0', 'Mất mạng: đơn nằm trong hàng chờ; món chưa cân ghi 0 (không giao)');
  ok(S().screen === 'result' && JSON.parse(w.localStorage.getItem('khoapp_orders')).length === 0, 'Xong đơn → màn kết quả, xoá khỏi danh sách đang cân');
  const msg = d.getElementById('resMsg').textContent;
  ok(d.getElementById('saveBtn').textContent.includes('GỬI ẢNH') && d.getElementById('cancelBtn').textContent.includes('Lưu ảnh') && !!d.getElementById('resCopy'), 'Màn kết quả: nút Lưu ảnh, Gửi ảnh Zalo, vẫn có tin nhắn chữ + Chép chữ');
  { const Y = new Date().getFullYear(), pn = w.parseNsx, t = w.todayStr(0);
    ok(pn('0101') === Y+'-01-01' && pn('1,1') === Y+'-01-01' && pn('01012025') === '2025-01-01' && pn('1,1,25') === '2025-01-01' && pn('3213') === null && pn('') === ''
      && pn(t.slice(8)+t.slice(5,7)) === t && pn('3112') === (t.slice(5)==='12-31' ? t : (Y-1)+'-12-31'), 'Đọc ngày gõ tay: 0101, 1,1, 01012025, sai → báo; ngày “sau hôm nay” hiểu là năm trước'); }
  ok(/Chân giò đông lạnh: 198,8 kg \(98,2\+9,1\+91,5\) \(thiếu 1,2\) · NSX /.test(msg) && /Cá khô: KHÔNG GIAO/.test(msg) && /Chả lụa: 250 kg ✓/.test(msg), 'Tin nhắn kế toán: số thực, phép cộng, thiếu bao nhiêu, NSX');
  ok(dtStock('BLP','Chả lụa') === 0 && dtOld('BLP','Chả lụa') === 100 && Math.abs(dtStock('BLP','Chân giò đông lạnh')) < 1e-9 && Math.abs(dtOld('BLP','Chân giò đông lạnh') - 98.8) < 1e-9,
    'Trừ dự trữ theo số thực, KHÔNG ÂM: Chả lụa 150−250 → 0 (lấy 100 từ hàng cũ chưa đếm)');
  // chặn tải lại để mô phỏng lúc vừa gửi xong mà dữ liệu từ server chưa về
  const rb = server.khoApi_bootstrap; let slow = true; server.khoApi_bootstrap = function(){ if (slow) throw new Error('TIMEOUT'); return rb(); };
  NET = true; w.dispatchEvent(new w.Event('online')); await sleep(250);
  ok(S().screen === 'result' && /đã lưu sheet/.test(d.getElementById('resStat').textContent), 'Gửi xong khi đang xem kết quả: VẪN ở màn kết quả, chuyển “✓ đã lưu sheet” (không tự nhảy về Giao đơn)');
  slow = false; server.khoApi_bootstrap = rb;
  ok(fixture.dutru.giao.length === 4 && JSON.parse(w.localStorage.getItem('khoapp_outbox')).length === 0, 'Có mạng: đơn đã ghi lên sheet Giao đơn');
  await w.refreshBase(); await sleep(20);
  ok(dtStock('BLP','Chả lụa') === 0 && dtOld('BLP','Chả lụa') === 100, 'Tải lại từ server: tồn dự trữ vẫn đúng');
  w.showDtStock();
  ok(!/Chả lụa/.test(d.getElementById('dslist').textContent) && /Còn tồn/.test(d.getElementById('dsf').textContent), 'Tồn dự trữ mặc định "Còn tồn": ẩn món đã về 0');
  d.querySelector('#dsf [data-f="0"]').click();
  ok(/Chả lụa/.test(d.getElementById('dslist').textContent) && /hàng cũ chưa đếm: 100/.test(d.getElementById('dslist').textContent), 'Màn Tồn dự trữ hiện “đã lấy từ hàng cũ chưa đếm”');
  // Sửa đơn đã lưu, rồi xoá đơn → dự trữ cộng trả lại
  w.showOrderResult(ord.id); d.getElementById('resEdit').click();
  o2 = JSON.parse(w.localStorage.getItem('khoapp_orders'))[0];
  ok(o2.edit && o2.id === ord.id && S().screen === 'weigh', 'Sửa đơn đã lưu: mở lại màn cân với số cũ');
  d.querySelector('[data-w="0"]').click(); w.kpKey('AC'); ['1','5','0'].forEach(k => w.kpKey(k)); d.getElementById('kpOk').click();
  w.finishOrder(); await yes(); await sleep(250);
  ok(DT_CALLS[DT_CALLS.length-1].replace === true && fixture.dutru.giao.length === 4 && dtStock('BLP','Chả lụa') === 0 && dtOld('BLP','Chả lụa') === 0, 'Lưu lại đơn đã sửa: thay dòng cũ (không nhân đôi), giao 150 → dự trữ 0, không lấy hàng cũ');
  w.showOrderResult(ord.id); d.getElementById('resDel').click(); await yes(); await sleep(200);
  ok(fixture.dutru.giao.length === 0 && dtStock('BLP','Chả lụa') === 150, 'Xoá đơn: sheet hết dòng, dự trữ cộng trả lại 150');
  // ---------- ĐỌC ĐƠN TỪ ẢNH (giả lập kết quả đọc; đọc ảnh thật kiểm ở ocr_test.js) ----------
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  w.ocrFromFile = async () => ({ok:true, title:'ĐƠN BLP 8/12 - GIAO CAM RANH', grand:206, sum:156, match:false,
    rows:[{name:'Cha lụa', unit:'kg', qty:20, bad:false}, {name:'Chân giò đông lạnh', unit:'kg', qty:136, bad:true}]});
  w.showOrders(); w.openNewOrder();
  ok(!!d.getElementById('noPhoto') && d.getElementById('noFile').accept === 'image/*', 'Tạo đơn: có nút “ĐỌC ĐƠN TỪ ẢNH” (chụp hoặc chọn ảnh)');
  await w.readOrderPhoto(new w.Blob(['x'])); await sleep(20);
  ok(d.getElementById('noTitle').value === 'ĐƠN BLP 8/12 - GIAO CAM RANH' && d.querySelector('#noUnit .chip.on') && d.querySelector('#noUnit .chip.on').dataset.u === 'BLP', 'Đọc ảnh: tự điền tên đơn + đơn vị BLP');
  ok(/Chả lụa/.test(d.getElementById('noPrev').textContent) && !/Cha lụa/.test(d.getElementById('noPrev').textContent), 'Tên đọc sai dấu (Cha lụa) tự khớp tên có sẵn (Chả lụa)');
  ok(!!d.querySelector('#noOcr .ocrwarn') && /156/.test(d.getElementById('noOcr').textContent) && /206/.test(d.getElementById('noOcr').textContent), 'Tổng không khớp TỔNG CỘNG → cảnh báo cam');
  const badRow = [...d.querySelectorAll('#noPrev .pv')].find(x => /Chân giò/.test(x.textContent));
  ok(badRow && badRow.classList.contains('bad') && /XEM LẠI SỐ/.test(badRow.textContent), 'Dòng nghi đọc sai có dấu “⚠ XEM LẠI SỐ”');
  badRow.click(); d.getElementById('fxQ').value = '186'; d.getElementById('fxQok').click(); await sleep(10);
  ok(!!d.querySelector('#noOcr .ocrok') && /206/.test(d.getElementById('noOcr').textContent) && !d.querySelector('#noPrev .pv.bad'), 'Bấm dòng → sửa số 186 → hết cảnh báo, báo khớp tổng cộng');
  d.getElementById('saveBtn').click(); await sleep(20);
  const ocrOrd = JSON.parse(w.localStorage.getItem('khoapp_orders'))[0];
  ok(S().screen === 'weigh' && ocrOrd.lines.length === 2 && ocrOrd.lines.find(l => l.name === 'Chân giò đông lạnh').ord === 186, 'Tạo đơn từ ảnh: dùng số đã sửa (186)');
  w.setOrders([]);
  w.ocrFromFile = async () => ({ok:false});
  w.openNewOrder(); await w.readOrderPhoto(new w.Blob(['x'])); await sleep(10);
  ok(/Chưa đọc được ảnh này/.test(d.body.textContent), 'Ảnh không có bảng → báo rõ, gợi ý dán từ Excel'); w.closeModal();
  w.ocrFromFile = async () => { throw new Error('Không tải được bộ đọc chữ (cần mạng)'); };
  await w.readOrderPhoto(new w.Blob(['x'])); await sleep(10);
  ok(/cần mạng/.test(d.body.textContent), 'Mất mạng lần đầu → báo cần mạng'); w.closeModal(); w.showHome();

  // ---------- XUẤT DỰ TRỮ (lấy lẻ, không tạo đơn) ----------
  const giaoTruoc = fixture.dutru.giao.length, sheetTruoc2 = SHEET.length, tonChung2 = w.stockOf('Chả lụa', 'KHO ĐÔNG');
  w.showHome(); [...d.querySelectorAll('.dtile')].find(b => /Xuất dự trữ/.test(b.textContent)).click();
  ok(S().screen === 'DTX' && d.getElementById('title').textContent === 'Xuất dự trữ' && d.body.classList.contains('is-dt'), 'Bấm ô Xuất dự trữ → mở màn phiếu xuất dự trữ (tím)');
  k2 = d.getElementById('fKho'); k2.value = 'BLP'; k2.dispatchEvent(new w.Event('change'));
  w.openPicker(); search('banh mi khong co');
  ok(!d.getElementById('pkAddNew') && !!d.getElementById('pkGoDtn'), 'Tìm không thấy: KHÔNG cho thêm tên mới, có nút “Nhập dự trữ”');
  search('cha lua'); ok(/tồn 150/.test(d.querySelector('#pkList [data-p]').textContent), 'Danh sách chọn hàng hiện dự trữ còn (Chả lụa tồn 150)');
  d.querySelector('#pkList [data-p]').click();
  ok(/Dự trữ BLP: 150/.test(d.getElementById('kpWrap').textContent), 'Bàn phím hiện “Dự trữ BLP: 150”');
  ['2','0','='].forEach(k => w.kpKey(k));
  search('chan gio dong lanh'); d.querySelector('#pkList [data-p]').click(); ['1','2','0','='].forEach(k => w.kpKey(k)); w.closePicker();
  ok(/vượt 20, tính là hàng cũ chưa đếm/.test(d.getElementById('items').textContent), 'Xuất quá dự trữ (120 > 100): cảnh báo, vẫn cho lưu');
  d.getElementById('fNote').value = 'Bếp lấy dùng'; d.getElementById('fNote').dispatchEvent(new w.Event('input'));
  w.savePhieu(); await yes(); await sleep(150);
  const xc = DT_CALLS[DT_CALLS.length-1];
  ok(xc.kind === 'GIAO' && xc.title === 'XUẤT LẺ' && /^GD/.test(xc.id) && xc.note === 'Bếp lấy dùng' && xc.lines[0].ord === 20 && xc.lines[0].act === '20' && xc.lines[1].ord === 120,
    'Lưu → sheet Giao đơn, tên đơn “XUẤT LẺ”, đặt = thực, kèm lý do');
  ok(fixture.dutru.giao.length === giaoTruoc + 2 && SHEET.length === sheetTruoc2 && w.stockOf('Chả lụa', 'KHO ĐÔNG') === tonChung2, 'KHÔNG đụng Xuất kho chung, tồn kho chung không đổi');
  ok(dtStock('BLP','Chả lụa') === 130 && dtStock('BLP','Chân giò đông lạnh') === 0 && dtOld('BLP','Chân giò đông lạnh') === 20, 'Trừ dự trữ: Chả lụa 150→130; Chân giò 100→0, 20 tính hàng cũ chưa đếm (không âm)');
  ok(S().screen === 'DTX' && S().form.lines.length === 0 && S().form.kho === 'BLP', 'Lưu xong: mở phiếu xuất mới, giữ đơn vị BLP');
  w.showOrders(); ok(!/XUẤT LẺ/.test(d.getElementById('main').textContent), 'Phiếu xuất lẻ KHÔNG lẫn vào danh sách Giao đơn');
  w.showDtStock(); d.querySelector('#dslist .stock-item[data-n="Chả lụa"]').click();
  ok(/Xuất dự trữ · Bếp lấy dùng/.test(d.querySelector('.modal, #modalWrap, body').textContent), 'Lịch sử món ghi “Xuất dự trữ · lý do”'); w.closeModal();
  w.showDtNhapList();
  const xcard = [...d.querySelectorAll('.ph[data-i]')].find(c => /XUẤT DT/.test(c.textContent));
  ok(!!xcard && [...d.querySelectorAll('.ph[data-i]')].some(c => /NHẬP DT/.test(c.textContent)), 'Phiếu dự trữ đã ghi: có cả phiếu NHẬP DT và XUẤT DT');
  xcard.click(); d.getElementById('nDel').click(); await yes(); await sleep(200);
  ok(fixture.dutru.giao.length === giaoTruoc && dtStock('BLP','Chả lụa') === 150 && dtStock('BLP','Chân giò đông lạnh') === 100, 'Xoá phiếu xuất dự trữ: sheet sạch, dự trữ trả lại 150 / 100');
  // Người không có tên ở CAI_DAT cột F: không thấy hàng dự trữ
  w.eval('S').user = 'Lan'; w.showHome();
  ok(d.querySelectorAll('.dtile').length === 0 && !/HÀNG DỰ TRỮ/.test(d.getElementById('main').textContent) && d.querySelectorAll('.tile').length === 4, 'Người khác (Lan): trang chủ KHÔNG có khu hàng dự trữ, 4 ô cũ vẫn đủ');
  w.openForm('DTN'); w.openForm('DTX'); w.showOrders(); w.showDtStock();
  ok(S().screen === 'home', 'Lan cũng không mở được màn dự trữ bằng cách khác');
  w.eval('S').user = 'Hoàng'; w.showHome();
  ok(d.querySelectorAll('.dtile').length === 4, 'Đổi lại Hoàng: thấy lại 4 ô tím');
  ok(/cài đặt/.test(d.getElementById('main').textContent), 'Trang chủ có link ⚙️ cài đặt (chỉnh rung)');
  console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả kiểm tra đều đạt'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
