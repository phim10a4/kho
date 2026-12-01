/* Giả lập app web (../index.html) trong jsdom với máy chủ giả – không cần mạng.
 * Kiểm tra: tạo phiếu, bàn phím máy tính, mất mạng → hàng chờ, có mạng lại → gửi, chống ghi trùng.
 * Chạy: cd tests && npm i && node sim.js */
const { JSDOM } = require('jsdom');
const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let NET = true; const SHEET = []; let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '✔ ' : '✘ ') + msg); if (!cond) fails++; };

const fixture = { settings:{users:['Hoàng'],reasons:['Giao khách'],needPin:false,title:'KHO PHÚC XUÂN'},
  items:[['Cá thu','kg','CÁ'],['Chả lụa','kg','CHẾ BIẾN SẴN'],['Xúc xích gà','kg','CHẾ BIẾN SẴN']],
  stock:{'Chả lụa':{'KHO ĐÔNG':38}}, recent:[], khos:['KHO KHÔ','KHO ĐÔNG','KHO 19'] };
const server = {
  khoApi_bootstrap(){ return JSON.parse(JSON.stringify(fixture)); },
  khoApi_savePhieu(pin, p){ const k = p.key || p.id; if (!p.key && SHEET.some(r => r.key === k)) return {ok:true, dup:true};
    if (p.type === 'NHAP') (p.newItems || []).forEach(n => { if (!fixture.items.some(i => i[0] === n.name)) fixture.items.push([n.name, n.unit, n.group]); });
    const bad = p.lines.filter(l => !fixture.items.some(i => i[0] === l.name));
    if (bad.length) throw new Error('KHO|"' + bad[0].name + '" không có trong danh mục');
    p.lines.forEach(l => SHEET.push({key:k, name:l.name, qty:l.qty, type:p.type})); return {ok:true}; },
  khoApi_deletePhieu(){ return {ok:true}; }, khoApi_itemHistory(){ return []; }
};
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
  NET = false; w.savePhieu(); await sleep(5); d.getElementById('cYes').click(); await sleep(50);
  ok(JSON.parse(w.localStorage.getItem('khoapp_outbox')).length === 1 && SHEET.length === 0, 'Mất mạng: phiếu nằm trong hàng chờ');
  ok(w.stockOf('Chả lụa','KHO ĐÔNG') === 22.5, 'Tồn trên máy đã trừ ngay (38 − 15,5)');
  NET = true; w.dispatchEvent(new w.Event('online')); await sleep(150);
  ok(SHEET.length === 1 && JSON.parse(w.localStorage.getItem('khoapp_outbox')).length === 0, 'Có mạng lại: đã gửi lên');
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
  console.log(fails ? `\n${fails} kiểm tra lỗi` : '\nTất cả kiểm tra đều đạt'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
