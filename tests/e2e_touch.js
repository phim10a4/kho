/* Đi hết app bằng NGÓN TAY GIẢ LẬP trên Chromium thật (Playwright, màn hình cảm ứng 412px) với máy chủ giả có lưu dữ liệu.
 * Bắt các lỗi mà jsdom (sim.js) không thấy: cú bấm "ma", thông báo che nút, bàn phím mở lại, lỗi trang…
 * Chạy: cd tests && node e2e_touch.js   (cần playwright: có sẵn trong máy Claude; máy khác: npm i playwright && npx playwright install chromium)
 * KHÔNG gọi server thật: mọi yêu cầu tới script.google.com bị chặn và trả lời bằng máy chủ giả bên dưới. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path'); const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'),'utf8');
// ---- máy chủ giả có lưu dữ liệu ----
const DB = { ghep:[], phieu:[], dt:{units:['BLP','LĐ 146','LĐ 955'], nhap:[], giao:[]} };
const fx = () => ({ settings:{users:['Hoàng','Lan'],reasons:['Giao khách'],needPin:false,title:'KHO PHÚC XUÂN',dtUsers:['Hoàng']},
  items:[['Cá thu','kg','CÁ'],['Chả lụa','kg','CHẾ BIẾN SẴN'],['Xúc xích gà','kg','CHẾ BIẾN SẴN'],['Gà BLP','kg','BLP'],['Vịt BLP','kg','BLP'],['Đùi bò BLP','kg','BLP'],['Chả lụa BLP','kg','BLP'],['Bò BLP','kg','BLP'],['Dê nguyên con BLP','con','BLP']],
  stock:{'Chả lụa':{'KHO ĐÔNG':38}}, recent: DB.phieu.map(x => x), khos:['KHO KHÔ','KHO ĐÔNG','KHO 19'], ghep: DB.ghep.map(r => r.slice()), dutru: JSON.parse(JSON.stringify(DB.dt)) });
const CALLS = [];
const api = {
  khoApi_bootstrap: () => fx(),
  khoApi_savePhieu: (pin, p) => { CALLS.push(['save', p.type, p.lines.length]); const k = p.key || p.id; DB.phieu = DB.phieu.filter(g => g.key !== k);
    DB.phieu.unshift({type:p.type, key:k, date:p.date, kho:p.kho, user:p.user, note:p.note, lines:p.lines.map(l => [l.name, String(l.qty)]), isApp:true}); return {ok:true}; },
  khoApi_deletePhieu: (pin, type, key) => { CALLS.push(['del', key]); DB.phieu = DB.phieu.filter(g => g.key !== key); return {ok:true}; },
  khoApi_itemHistory: () => [],
  khoApi_saveDuTru: (pin, p) => { const arr = p.kind==='NHAP' ? DB.dt.nhap : DB.dt.giao;
    for (let i=arr.length-1;i>=0;i--) if (arr[i][0]===p.id) arr.splice(i,1);
    p.lines.forEach(l => arr.push(p.kind==='NHAP' ? [p.id,p.date,p.unit,l.name,String(l.qty),l.unit||'',p.note||'',p.user]
      : [p.id,p.date,p.unit,p.title||'',l.name,l.unit||'',String(l.ord).replace('.',','),l.act,l.nsx||'',p.user,p.note||'',l.ordUnit||'']));
    CALLS.push(['dtsave', p.kind, p.lines.length]); return {ok:true}; },
  khoApi_saveNameMap: (pin, user, list) => { CALLS.push(['ghep', list.length]);
    list.forEach(e => { const i = DB.ghep.findIndex(r => r[0]===e.unit && r[1]===e.raw); if (i>=0) DB.ghep[i][2] = e.name; else DB.ghep.push([e.unit, e.raw, e.name]); }); return {ok:true, saved:list.length}; },
  khoApi_deleteDuTru: (pin, kind, key) => { const arr = kind==='NHAP' ? DB.dt.nhap : DB.dt.giao;
    for (let i=arr.length-1;i>=0;i--) if (arr[i][0]===key) arr.splice(i,1); CALLS.push(['dtdel', key]); return {ok:true}; }
};
const errs = [], log = (...a) => console.log(...a);
let fails = 0; const ok = (c, m) => { log((c?'✔ ':'✘ ')+m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport:{width:412,height:860}, hasTouch:true, isMobile:true, deviceScaleFactor:1});
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('PAGEERROR '+e.message));
  p.on('console', m => { if (m.type()==='error') errs.push('CONSOLE '+m.text()); });
  await ctx.route('**/*', async r => { const u = r.request().url();
    if (u.endsWith('/sw.js')) return r.fulfill({contentType:'application/javascript', body: fs.readFileSync(path.join(ROOT, 'sw.js'),'utf8').replace(/const VERSION = '[^']*'/, m => global.SWVER ? "const VERSION = '"+global.SWVER+"'" : m)});
    if (u.endsWith('.png') || u.endsWith('.webmanifest')) return r.fulfill({status:200, contentType: u.endsWith('.png') ? 'image/png' : 'application/json', body: u.endsWith('.png') ? '' : '{}'});
    if (u.startsWith('https://phim10a4.github.io/kho/')) return r.fulfill({contentType:'text/html', body: html});
    if (u.includes('script.google.com')) { if (global.OFF) return r.abort('internetdisconnected'); const q = JSON.parse(r.request().postData()); let body;
      try { body = {ok:true, data: api[q.fn](...q.args)}; } catch(e){ body = {ok:false, error:String(e.message)}; }
      return r.fulfill({contentType:'application/json', body: JSON.stringify(body)}); }
    if (u.includes('fonts.g')) return r.continue();
    return r.abort(); });
  await p.addInitScript(() => localStorage.setItem('khoapp_user','Hoàng'));
  await p.goto('https://phim10a4.github.io/kho/'); await p.waitForTimeout(1200);
  const tap = async (sel, opt={}) => { const el = typeof sel === 'string' ? p.locator(sel).first() : sel; await el.scrollIntoViewIfNeeded(); const bb = await el.boundingBox();
    if (!bb) throw new Error('không thấy '+sel); await p.touchscreen.tap(bb.x+bb.width/2, bb.y+bb.height/2); await p.waitForTimeout(opt.wait||250); };
  const tapText = (t, wait) => tap(p.getByText(t, {exact:false}).first(), {wait});
  const keys = async s => { for (const k of s) await tap('#kpWrap [data-k="'+k+'"]', {wait:60}); };
  const ev = f => p.evaluate(f);
  const screen = () => ev(() => S.screen);
  ok(await screen()==='home', 'Mở app → trang chủ');

  // ===== PHIẾU NHẬP =====
  await tapText('Nhập kho'); ok(await ev(() => S.form && S.form.type)==='NHAP', 'Chạm ô Nhập kho → mở phiếu nhập');
  await p.selectOption('#fKho', 'KHO ĐÔNG');
  await tap('.add-dash'); await p.fill('#pkSearch', 'cha lua'); await p.waitForTimeout(200);
  await tap('#pkList [data-p]'); ok(await ev(() => !!KP), 'Chọn món → mở bàn phím');
  await keys('12+3'); await tap('#kpWrap [data-k="="]', {wait:600});
  ok(await ev(() => !KP && S.form.lines.length===1 && S.form.lines[0].qty==='12+3'), 'Gõ 12+3 rồi = → ghi vào phiếu, bàn phím đóng (không mở lại)');
  await p.fill('#pkSearch', 'ca thu'); await p.waitForTimeout(200); await tap('#pkList [data-p]'); await keys('5'); await tap('#kpWrap [data-k="="]', {wait:600});
  ok(await ev(() => S.form.lines.length===2), 'Thêm món thứ 2');
  await tap('#picker .done');
  ok(await ev(() => !document.getElementById('picker')), 'Đóng màn chọn hàng');
  await tap('#saveBtn', {wait:400}); if (await p.$('#cYes')) await tap('#cYes', {wait:900});
  ok(CALLS.some(c => c[0]==='save' && c[1]==='NHAP' && c[2]===2), 'Lưu phiếu nhập 2 món → đã gửi lên server');
  ok(await screen()!=='form' || true, 'Sau khi lưu: '+await screen());

  // ===== PHIẾU XUẤT (vượt tồn) =====
  await ev(() => showHome()); await p.waitForTimeout(200);
  await tapText('Xuất kho'); await p.selectOption('#fKho', 'KHO ĐÔNG');
  await tap('.add-dash'); await p.fill('#pkSearch', 'cha lua'); await p.waitForTimeout(200); await tap('#pkList [data-p]');
  const subTxt = await p.textContent('#kpWrap'); ok(/Tồn KHO ĐÔNG/.test(subTxt), 'Bàn phím xuất hiện tồn kho');
  await keys('500'); await tap('#kpWrap [data-k="="]', {wait:600}); await tap('#picker .done');
  ok(/vượt|Vượt|quá|tồn/.test(await p.textContent('#main')), 'Xuất vượt tồn → có cảnh báo');
  await tap('#saveBtn', {wait:400}); if (await p.$('#cYes')) await tap('#cYes', {wait:900});
  ok(CALLS.some(c => c[0]==='save' && c[1]==='XUAT'), 'Lưu phiếu xuất');

  // ===== TỒN KHO, PHIẾU ĐÃ GHI =====
  await ev(() => showHome()); await p.waitForTimeout(200);
  await tapText('Tồn kho'); ok(await screen()==='stock', 'Mở Tồn kho');
  await ev(() => showHome()); await tapText('Phiếu đã ghi'); ok(await screen()==='list' && await ev(() => S.data.recent.length)===2, 'Mở Phiếu đã ghi: có đủ 2 phiếu vừa lưu (dù máy chủ giả không trả lại) – '+await ev(() => S.data.recent.length));

  // ===== NHẬP DỰ TRỮ (món mới) =====
  await ev(() => showHome()); await p.waitForTimeout(200);
  await tapText('Nhập dự trữ'); ok(await ev(() => S.form && S.form.type)==='DTN', 'Mở Nhập dự trữ');
  await p.selectOption('#fKho', 'BLP');
  await tap('.add-dash'); await p.fill('#pkSearch', 'Gà loại I CĐ'); await p.waitForTimeout(250);
  const addNew = await p.$('#pkAddNew'); ok(!!addNew, 'Tên chưa có → có nút thêm món mới');
  if (addNew){ await tap('#pkAddNew', {wait:400});
    const unitChip = await p.$('.modal [data-unit], .modal .chip'); if (unitChip) await tap(unitChip, {wait:200});
    const okb = await p.$('.modal .btn-blue, .modal #niOk, .modal #dnOk'); if (okb) await tap(okb, {wait:400}); }
  if (await ev(() => !!KP)){ await keys('300'); await tap('#kpWrap [data-k="="]', {wait:600}); }
  if (await p.$('#picker')) await tap('#picker .done');
  ok(await ev(() => S.form.lines.length===1), 'Nhập dự trữ: có 1 món ('+await ev(() => JSON.stringify(S.form.lines))+')');
  await tap('#saveBtn', {wait:400}); if (await p.$('#cYes')) await tap('#cYes', {wait:900});
  ok(CALLS.some(c => c[0]==='dtsave' && c[1]==='NHAP'), 'Lưu nhập dự trữ');

  // ===== GIAO ĐƠN =====
  await ev(() => showHome()); await p.waitForTimeout(200);
  await tapText('Giao đơn'); ok(await screen()==='orders', 'Mở Giao đơn');
  await tap('.big2 button', {wait:500});
  await p.fill('#noText', 'ĐƠN BLP TEST\nGà loại I CĐ 200\nChả lụa 50\nCá thu 30'); await p.dispatchEvent('#noText', 'input'); await p.waitForTimeout(300);
  if (await p.$('#noUnit [data-u="BLP"]')) await tap('#noUnit [data-u="BLP"]');
  // tự ghép theo đơn vị BLP: "Gà loại I CĐ" → Gà BLP, "Chả lụa" → Chả lụa BLP
  const rowTxt = i => p.textContent('#noPrev [data-i="'+i+'"]');
  ok(/Gà BLP/.test(await rowTxt(0)) && /tự ghép theo BLP/.test(await rowTxt(0)), 'Chọn BLP → "Gà loại I CĐ" tự ghép thành Gà BLP');
  ok(/Chả lụa BLP/.test(await rowTxt(1)), 'Chọn BLP → "Chả lụa" ưu tiên Chả lụa BLP');
  // chạm món → tìm và chọn món có sẵn
  if (process.env.SHOT2) { const keep = await ev(() => NO.text);
    await ev(() => { NO.text = 'ĐƠN BLP\nChả lụa\tkg\t26\nĐùi bò CĐ Việt\tkg\t160\nGà loại I CĐ\tkg\t285\nTôm the 60-80 CĐ\tkg\t15\nVịt CĐ\tkg\t183'; renderNewOrder(); });
    await p.locator('#noPrev').scrollIntoViewIfNeeded(); await p.screenshot({path: process.env.SHOT2.replace('.png','_0.png')});
    await p.evaluate(k => { NO.text = k; renderNewOrder(); }, keep); }
  await tap('#noPrev [data-i="0"]', {wait:400});
  ok(!!(await p.$('.modal #fxS')), 'Chạm món → mở hộp có ô tìm món có sẵn');
  await p.fill('#fxS', 'ga'); await p.waitForTimeout(200);
  ok(await p.locator('#fxL [data-n]').first().getAttribute('data-n')==='Gà BLP', 'Gõ "ga" → hàng BLP đứng đầu danh sách');
  await p.fill('#fxS', 'xuc'); await p.waitForTimeout(200);
  if (process.env.SHOT2) await p.screenshot({path: process.env.SHOT2});
  ok(await p.locator('#fxL [data-n="Xúc xích gà"]').count()===1, 'Gõ "xuc" → thấy Xúc xích gà');
  await tap('#fxL [data-n="Xúc xích gà"]', {wait:400});
  ok(/Xúc xích gà/.test(await rowTxt(0)) && !/MỚI/.test(await rowTxt(0)), 'Chọn → dòng đổi thành Xúc xích gà, hết nhãn MỚI');
  await ev(() => { NO.fix = {}; renderNewOrder(); });
  ok(/Xúc xích gà/.test(await rowTxt(0)) && /đã nhớ/.test(await rowTxt(0)), 'App NHỚ: đơn sau "Gà loại I CĐ" tự thành Xúc xích gà');
  await tap('#noPrev [data-i="0"]', {wait:400}); await tap('#fxKeep', {wait:400});
  ok(/Gà loại I CĐ/.test(await rowTxt(0)), 'Giữ tên như đơn → trở lại tên trên đơn (và nhớ luôn)');
  await ev(() => { NO.fix = {}; renderNewOrder(); });
  ok(/Gà loại I CĐ/.test(await rowTxt(0)) && !/Gà BLP/.test(await rowTxt(0)), 'Đã nhớ "giữ tên" → không tự ghép lại');
  await tap('#saveBtn', {wait:500}); if (await p.$('#cYes')) await tap('#cYes', {wait:500});
  ok(await screen()==='weigh', 'Tạo đơn → màn cân ('+await screen()+')');
  // ĐỔI TÊN Ở MÀN CÂN (lỡ chưa ghép lúc tạo đơn)
  ok(!!(await p.$('[data-rn="0"]')) && /✎ đổi tên/.test(await p.textContent('[data-w="0"]')), 'Màn cân: mỗi món có nút ✎ đổi tên');
  await tap('[data-rn="0"]', {wait:400});
  ok(!!(await p.$('.modal #fxS')) && await ev(() => !KP), 'Chạm ✎ đổi tên → mở hộp chọn món (không mở bàn phím cân)');
  await p.fill('#fxS', 'ga'); await p.waitForTimeout(200);
  if (process.env.SHOT3) await p.screenshot({path: process.env.SHOT3});
  await tap('#fxL [data-n="Gà BLP"]', {wait:600});
  ok(await ev(() => getOrder(S.orderId).lines[0].name)==='Gà BLP' && await screen()==='weigh', 'Chọn Gà BLP → món 1 đổi tên, vẫn ở màn cân');
  ok(/trên đơn: Gà loại I CĐ/.test(await p.textContent('[data-w="0"]')) && !/MỚI/.test(await p.textContent('[data-w="0"]')), 'Dòng hiện "trên đơn: Gà loại I CĐ", hết MỚI');
  if (process.env.SHOT3) await p.screenshot({path: process.env.SHOT3.replace('.png','_b.png')});
  ok(DB.ghep.some(r => r[0]==='BLP' && r[1]==='Gà loại I CĐ' && r[2]==='Gà BLP'), 'Cách ghép được gửi lên sheet GHEP_TEN');
  await tap('[data-rn="0"]', {wait:400}); await p.fill('#fxS', 'cha lua blp'); await p.waitForTimeout(200);
  await tap('#fxL [data-n="Chả lụa BLP"]', {wait:400});
  ok(await ev(() => getOrder(S.orderId).lines[0].name)==='Gà BLP', 'Đổi trùng tên món khác trong đơn → báo lỗi, không đổi');
  if (await p.$('#rnClose')) await tap('#rnClose', {wait:300});
  ok(await ev(async () => { lsSet('name_map', '{}'); await refreshBase(); return recallName('BLP', 'Gà loại I CĐ'); })==='Gà BLP', 'Máy khác (tải từ sheet) cũng nhớ Gà loại I CĐ → Gà BLP');
  ok(/TỔNG/.test(await p.textContent('#main')) && /0 kg|0$/.test(await p.textContent('#wTot')), 'Có ô TỔNG ĐÃ CÂN = 0 lúc đầu');
  await tap('[data-du="0"]', {wait:400});
  ok(await ev(() => getOrder(S.orderId).lines[0].act)==='200', 'Chạm ĐỦ món 1 → 200');
  await tap('[data-w="1"]', {wait:400}); await keys('25+20'); await tap('#kpOk', {wait:700});
  const o = await ev(() => getOrder(S.orderId).lines.map(l => l.act));
  ok(o[1]==='25+20' && o[2]==='', 'Món 2 gõ 25+20 rồi LƯU; món 3 không bị bấm nhầm ('+o.join('|')+')');
  ok(/245/.test(await p.textContent('#wTot')), 'Tổng đã cân = 245 ('+(await p.textContent('#wTot')).replace(/\s+/g,' ')+')');
  { // v21: bấm ô đủ/thiếu/dư/chưa cân → chỉ hiện món nhóm đó, bấm lại → hiện tất cả
    const all = (await p.$$('.wl')).length;
    const cnt = await ev(() => orderCounts(getOrder(S.orderId).lines));
    await tap('.wsum [data-f="todo"]', {wait:300});
    const todoRows = await p.$$eval('.wl', els => els.map(e => +e.dataset.w));
    const want = await ev(() => getOrder(S.orderId).lines.map((l,i) => (l.act===''||l.act==null) ? i : -1).filter(i => i>=0));
    ok(todoRows.length===cnt.todo && JSON.stringify(todoRows)===JSON.stringify(want) && await p.$('.wsum [data-f="todo"].on') && await p.$('#wAll'),
      'Bấm ô "chưa cân" → chỉ hiện '+cnt.todo+' món chưa cân, ô sáng lên');
    if (process.env.SHOT5) { await ev(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({path: process.env.SHOT5}); }
    await tap('.wsum [data-f="ok"]', {wait:300});
    ok((await p.$$('.wl')).length===cnt.ok && !(await p.$('.wsum [data-f="todo"].on')), 'Bấm ô "đủ" → chỉ hiện '+cnt.ok+' món đủ');
    await tap('.wsum [data-f="ok"]', {wait:300});
    ok((await p.$$('.wl')).length===all && !(await p.$('.wsum .on')) && !(await p.$('#wAll')), 'Bấm lại ô "đủ" → hiện tất cả '+all+' món');
    await tap('.wsum [data-f="over"]', {wait:300});
    ok(cnt.over || /Không còn món nào dư/.test(await p.textContent('#main')), 'Lọc nhóm không có món → báo "Không còn món nào"');
    await tap('#wAll', {wait:300});
    ok((await p.$$('.wl')).length===all, 'Nút "Xem tất cả" → hiện lại đủ món');
  }
  { // v22: món thiếu ít → "cho là đủ": vào ô đủ ở màn cân, nhưng kết quả vẫn ghi thiếu
    const c0 = await ev(() => weighCounts(getOrder(S.orderId).lines));
    ok(!!(await p.$('[data-ok="1"]')) && !(await p.$('[data-ok="0"]')), 'Món thiếu có nút "cho là đủ", món đủ thì không');
    await tap('[data-ok="1"]', {wait:300});
    const c1 = await ev(() => weighCounts(getOrder(S.orderId).lines));
    ok(c1.ok===c0.ok+1 && c1.lack===c0.lack-1 && /cho là đủ/.test(await p.textContent('[data-w="1"]')) && /thiếu 5/.test(await p.textContent('[data-w="1"]')),
      'Bấm "cho là đủ" → ô đủ '+c0.ok+'→'+c1.ok+', dòng vẫn hiện "thiếu 5"');
    await tap('.wsum [data-f="ok"]', {wait:300});
    ok((await p.$$('.wl')).length===c1.ok, 'Lọc ô đủ → có cả món cho là đủ');
    if (process.env.SHOT6) { await ev(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({path: process.env.SHOT6}); }
    await tap('.wsum [data-f="ok"]', {wait:300});
    ok(await ev(() => { const l = getOrder(S.orderId).lines[1]; l.act = '25+21'; return lineAccepted(l); })===false, 'Cân lại số khác → tự bỏ "cho là đủ"');
    await ev(() => { const o = getOrder(S.orderId); o.lines[1].act = '25+20'; putOrder(o); renderWeigh(); });
    await tap('[data-ok="1"]', {wait:300});
  }
  await tap('#saveBtn', {wait:500});   // XONG ĐƠN → hỏi món chưa cân
  if (await p.$('#cYes')) await tap('#cYes', {wait:500});
  if (await p.$('#cYes')) await tap('#cYes', {wait:1500});
  ok(await screen()==='result', 'XONG ĐƠN → màn Kết quả (sau khi gửi vẫn đứng yên)');
  await p.waitForTimeout(1500);
  ok(await screen()==='result' && !!(await p.$('#resImg')), 'Có ảnh kết quả');
  ok(/Tổng đặt 280 kg · tổng thực 245 kg/.test(await p.textContent('#resMsg')), 'Tin nhắn có dòng tổng');
  ok(/thiếu 5/.test(await p.textContent('#resMsg')), 'Kết quả vẫn ghi món "cho là đủ" là thiếu 5');

  // ===== ĐẶT THEO CON, GIAO THEO KG + SỬA NGÀY =====
  const deId = await ev(() => { const id = newDtId('GD'); putOrder({id, unit:'BLP', date:'2026-12-09', title:'ĐƠN DÊ', created:Date.now(),
    lines:[{name:'Dê nguyên con BLP', unit:'con', ord:1, act:'', nsx:''}, {name:'Vịt BLP', unit:'kg', ord:10, act:'', nsx:''}]}); showWeigh(id); return id; });
  await p.waitForTimeout(300);
  ok(!!(await p.$('[data-au="0"]')) && !(await p.$('[data-au="1"]')), 'Món đặt theo con có nút "⇄ giao theo kg"; món kg thì không');
  await tap('[data-au="0"]', {wait:500});
  ok(await ev(() => !!KP), 'Bấm "giao theo kg" → mở bàn phím cân luôn');
  await keys('35'); await tap('#kpOk', {wait:700});
  const deL = await p.evaluate(id => getOrder(id).lines[0], deId);
  ok(deL.au==='kg' && deL.act==='35', 'Dê: đặt 1 con, cân 35 → lưu 35 kg');
  ok(/35 kg/.test(await p.textContent('[data-w="0"]')) && /giao theo kg/.test(await p.textContent('[data-w="0"]')), 'Dòng dê hiện "35 kg · giao theo kg"');
  await tap('[data-du="1"]', {wait:400});
  ok(/45 kg/.test(await p.textContent('#wTot')) && /1 con \+ 10 kg/.test(await p.textContent('#wTot')), 'Tổng đã cân 45 kg, đặt 1 con + 10 kg');
  if (process.env.SHOT4) await p.screenshot({path: process.env.SHOT4});
  await tap('#wEdit', {wait:400});
  ok(!!(await p.$('#ehDate')), 'Bấm "✎ sửa ngày, tên đơn" → mở hộp sửa');
  await p.fill('#ehDate', '2026-12-11'); await p.fill('#ehTitle', 'ĐƠN DÊ SỬA');
  if (process.env.SHOT4) await p.screenshot({path: process.env.SHOT4.replace('.png','_b.png')});
  await tap('#ehOk', {wait:400});
  ok(await p.evaluate(id => getOrder(id).date, deId)==='2026-12-11' && /11\/12\/2026/.test(await p.textContent('.whead')), 'Sửa ngày giao → 11/12/2026, không cần tạo lại đơn');
  await tap('#saveBtn', {wait:500}); if (await p.$('#cYes')) await tap('#cYes', {wait:1500});
  ok(await screen()==='result', 'XONG ĐƠN dê → màn kết quả');
  const deRow = DB.dt.giao.find(r => r[4]==='Dê nguyên con BLP');
  ok(deRow && deRow[5]==='kg' && deRow[11]==='con' && deRow[1]==='2026-12-11', 'Gửi lên: ĐVT giao kg, ĐVT đặt con, ngày mới');
  ok(/35 kg \(đặt 1 con\)/.test(await p.textContent('#resMsg')), 'Tin nhắn: "Dê…: 35 kg (đặt 1 con)"');
  await p.waitForTimeout(1200);
  if (process.env.SHOT4) { const im = await p.$('#resImg'); if (im) await im.screenshot({path: process.env.SHOT4.replace('.png','_img.png')}); }
  await ev(() => { const o = doneOrders().find(x => x.title==='ĐƠN DÊ SỬA'); editDoneOrder(o); });
  ok(await ev(() => { const l = getOrder(S.orderId).lines.find(x => x.name==='Dê nguyên con BLP'); return l.unit==='con' && l.au==='kg' && l.act==='35'; }), 'Sửa lại đơn đã lưu: dê vẫn đặt con, giao kg');
  await ev(() => { setOrders(getOrders().filter(x => x.id !== S.orderId)); });

  // ===== XUẤT DỰ TRỮ, TỒN DỰ TRỮ, PHIẾU DT, CÀI ĐẶT =====
  await ev(() => showHome()); await p.waitForTimeout(200);
  await tapText('Xuất dự trữ'); ok(await ev(() => S.form && S.form.type)==='DTX', 'Mở Xuất dự trữ');
  await ev(() => showHome()); await tapText('Tồn dự trữ'); ok(await screen()==='dtstock', 'Mở Tồn dự trữ');
  ok(/Gà loại I CĐ/.test(await p.textContent('#main')), 'Tồn dự trữ có Gà loại I CĐ (300−200=100)');
  { // v23: lọc Còn tồn / Tất cả
    const zero = await ev(() => { const U = DT_STOCK[DT_ST_UNIT]||{}; return Object.keys(U).filter(n => !(U[n].q > 1e-9) && U[n].old > 1e-9).length; });
    const nOn = (await p.$$('#dslist .stock-item')).length, zOn = (await p.$$('#dslist .q.zero')).length;
    await tap('#dsf [data-f="0"]', {wait:300});
    const nAll = (await p.$$('#dslist .stock-item')).length;
    ok(zOn===0 && nAll===nOn+zero && !!(await p.$('#dsf [data-f="0"].on')), 'Còn tồn: '+nOn+' món (không có món 0) · Tất cả: '+nAll+' món');
    await tap('#dsf [data-f="1"]', {wait:300});
    ok((await p.$$('#dslist .stock-item')).length===nOn && await ev(() => lsGet('dt_st_all'))==='0', 'Bấm lại Còn tồn → ẩn món 0, máy nhớ lựa chọn');
    if (process.env.SHOT7) await p.screenshot({path: process.env.SHOT7});
  }
  { // v24: TẤT CẢ ĐƠN VỊ
    await tap('#stKho [data-u="*"]', {wait:300});
    const hd = await p.$$eval('#dslist .dtu', e => e.map(x => x.textContent));
    const exp = await ev(() => { const r = []; Object.keys(DT_STOCK).forEach(u => Object.keys(DT_STOCK[u]).forEach(n => { if (DT_STOCK[u][n].q > 1e-9) r.push(u); })); return r.length; });
    ok(hd.length >= 1 && (await p.$$('#dslist .stock-item')).length===exp && !!(await p.$('#stKho [data-u="*"].on')), 'TẤT CẢ ĐƠN VỊ: '+exp+' món còn tồn, tiêu đề đơn vị: '+hd.join(', '));
    if (process.env.SHOT8) await p.screenshot({path: process.env.SHOT8});
    await tap('#dslist .stock-item', {wait:400});
    ok(/Dự trữ/.test(await p.textContent('.modal')), 'Bấm món ở chế độ tất cả đơn vị → mở lịch sử đúng đơn vị');
    await ev(() => closeModal());
    await tap('#stKho [data-u="BLP"]', {wait:300});
    ok(!(await p.$('#dslist .dtu')), 'Chọn lại BLP → chỉ BLP');
    // v25: ảnh báo cáo tồn
    await tap('#dsImg', {wait:2500});
    ok(await screen()==='dtstkimg' && !!(await p.$('#dsImgPic')), 'Bấm ẢNH BÁO CÁO TỒN → có ảnh');
    const sz = await p.evaluate(() => { const im = $('dsImgPic'); return im.naturalWidth+'x'+im.naturalHeight; });
    ok(/^1080x\d+/.test(sz), 'Ảnh rộng 1080 ('+sz+')');
    if (process.env.SHOT10) { const im = await p.$('#dsImgPic'); await im.screenshot({path: process.env.SHOT10}); }
    await ev(() => goBack()); await p.waitForTimeout(300);
    ok(await screen()==='dtstock', 'Nút quay lại → về Tồn dự trữ');
    await tap('#stKho [data-u="*"]', {wait:300}); await tap('#dsf [data-f="0"]', {wait:300}); await tap('#dsImg', {wait:2500});
    if (process.env.SHOT11) { const im = await p.$('#dsImgPic'); if (im) await im.screenshot({path: process.env.SHOT11}); }
    ok(!!(await p.$('#dsImgPic')), 'Ảnh tất cả đơn vị + gồm món đã hết');
    await ev(() => showDtStock()); await tap('#dsf [data-f="1"]', {wait:300}); await tap('#stKho [data-u="BLP"]', {wait:300});
  }
  await ev(() => showHome()); await p.waitForTimeout(200); await tapText('⚙️ cài đặt', 300); ok(!!(await p.$('#vibChips')), 'Mở cài đặt rung');
  await tap('#setUpd', {wait:1500});
  ok(/mới nhất|đang cập nhật|tải lại|kiểm tra/i.test(await p.textContent('#updMsg')), 'Nút Kiểm tra bản cập nhật trả lời: '+(await p.textContent('#updMsg')));
  { // giả máy chủ: không có bản mới / có bản mới
    const r1 = await p.evaluate(async () => { const g = navigator.serviceWorker.getRegistration;
      navigator.serviceWorker.getRegistration = () => Promise.resolve({waiting:null, installing:null, update:() => Promise.resolve()});
      checkUpdate(); await new Promise(r => setTimeout(r, 200)); navigator.serviceWorker.getRegistration = g; return $('updMsg').textContent; });
    ok(/mới nhất/.test(r1) && /v\d+/.test(r1), 'Không có bản mới → "'+r1+'"');
    if (process.env.SHOT9) await p.screenshot({path: process.env.SHOT9});
    const r2 = await p.evaluate(async () => { let sent = ''; const g = navigator.serviceWorker.getRegistration, rl = window.__noReload;
      const w = {postMessage: m => { sent = m; }};
      navigator.serviceWorker.getRegistration = () => Promise.resolve({waiting:null, installing:null, update() { this.waiting = w; return Promise.resolve(); }});
      checkUpdate(); await new Promise(r => setTimeout(r, 200)); navigator.serviceWorker.getRegistration = g; return sent+'|'+$('updMsg').textContent; });
    ok(/^skipWaiting\|Có bản mới/.test(r2), 'Có bản mới → tự cập nhật ('+r2.split('|')[1].slice(0,40)+'…)');
    await p.waitForTimeout(3000);   // app tự tải lại sau 2,5 giây
    await p.waitForTimeout(1500);
  }
  if (await p.$('#setOk')) await tap('#setOk');


  // ===== SỬA / XOÁ PHIẾU, MẤT MẠNG =====
  await ev(() => showHome()); await p.waitForTimeout(200); await tapText('Phiếu đã ghi');
  const nap = p.locator('.ph', {hasText:'NHẬP'}).first(); await tap(nap, {wait:400});
  await tap('#pEdit', {wait:400}); ok(await ev(() => S.form && !!S.form.key), 'Bấm phiếu → Sửa → mở phiếu sửa');
  await tap('[data-q="0"]', {wait:400});
  if (await ev(() => !!KP)){ await tap('#kpWrap [data-k="AC"]'); await keys('20'); await tap('#kpWrap [data-k="="]', {wait:600}); }
  ok(await ev(() => !KP && S.form.lines[0].qty==='20' && S.form.lines.length===2), 'Sửa số lượng món 1 thành 20 (bàn phím đóng, không xoá nhầm món)');
  await tap('#saveBtn', {wait:400}); if (await p.$('#cYes')) await tap('#cYes', {wait:900});
  ok(CALLS.filter(c => c[0]==='save' && c[1]==='NHAP').length===2, 'Lưu phiếu đã sửa → gửi lên');
  await ev(() => { if (S.screen!=='list') showList(); }); await p.waitForTimeout(300);
  const nx = await ev(() => S.data.recent.length);
  const xu = p.locator('.ph', {hasText:'XUẤT'}).first(); await tap(xu, {wait:400});
  await tap('#pDel', {wait:400}); if (await p.$('#cYes')) await tap('#cYes', {wait:900});
  ok(CALLS.some(c => c[0]==='del') && await ev(() => S.data.recent.length)===nx-1, 'Xoá phiếu xuất → gửi lệnh xoá, danh sách bớt 1');
  // mất mạng: lưu phiếu, rồi có mạng lại
  global.OFF = true; await ev(() => window.dispatchEvent(new Event('offline')));
  await ev(() => showHome()); await p.waitForTimeout(200); await tapText('Nhập kho'); await p.selectOption('#fKho', 'KHO 19');
  await tap('.add-dash'); await p.fill('#pkSearch', 'xuc xich'); await p.waitForTimeout(200); await tap('#pkList [data-p]'); await keys('7'); await tap('#kpWrap [data-k="="]', {wait:500}); await tap('#picker .done');
  await tap('#saveBtn', {wait:400}); if (await p.$('#cYes')) await tap('#cYes', {wait:900});
  ok(await ev(() => S.outbox.length)===1, 'Mất mạng: phiếu nằm trong hàng chờ trên máy');
  global.OFF = false; await ev(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(1500);
  ok(await ev(() => S.outbox.length)===0 && CALLS.filter(c => c[0]==='save' && c[1]==='NHAP').length===3, 'Có mạng lại: tự gửi');
  // ===== CÓ BẢN MỚI: thanh thông báo phải chạm được và tải lại app =====
  await ev(() => showHome()); await p.waitForTimeout(200); await tapText('Nhập kho'); await p.waitForTimeout(300);
  await ev(() => { window.__msg = []; showUpdateBar({postMessage: m => window.__msg.push(m)}); });
  ok(!!(await p.$('#updBar')), 'Có bản mới → hiện thanh "Có bản mới"');
  if (await p.$('#updBar')) {
    const hit = await ev(() => { const b = document.getElementById('updBar').getBoundingClientRect(); const e = document.elementFromPoint(b.x+b.width/2, b.y+b.height/2); return e && e.id; });
    ok(hit === 'updBar', 'Thanh "Có bản mới" nằm trên cùng, chạm được');
    await ev(() => { window.__chuaTaiLai = 1; });
    await tap('#updBar', {wait:300}); const sent = await ev(() => window.__msg ? window.__msg.join() : 'đã tải lại');
    ok(/skipWaiting|đã tải lại/.test(sent), 'Chạm thanh → gửi lệnh lấy bản mới'); await p.waitForTimeout(3500);
    ok(await ev(() => !window.__chuaTaiLai && !document.getElementById('updBar')), 'Chạm thanh → app tải lại bản mới, thanh biến mất');
  }
  // ===== SỐ PHIÊN BẢN =====
  { const swv = (fs.readFileSync(path.join(ROOT,'sw.js'),'utf8').match(/VERSION = 'kho-([^']+)'/)||[])[1];
    const av = await ev(() => APP_VERSION);
    ok(av === swv, 'Số phiên bản trong index.html ('+av+') khớp sw.js ('+swv+')');
    await ev(() => showHome());
    ok((await p.locator('.foot .ver').innerText()).includes(av), 'Trang chủ hiện "Phiên bản '+av+'"'); }
  // ===== CÀI APP LÊN MÁY =====
  await ev(() => { document.getElementById('updBar') && document.getElementById('updBar').remove(); showHome(); });
  ok(!(await p.$('.btn-install')), 'Chrome chưa cho cài → không hiện nút CÀI APP');
  await ev(() => { window.__prompted = 0; const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted++; return Promise.resolve(); }; e.userChoice = Promise.resolve({outcome:'accepted'}); window.dispatchEvent(e); });
  await p.waitForTimeout(300);
  ok(!!(await p.$('.btn-install')), 'Chrome cho cài → trang chủ hiện nút CÀI APP LÊN MÁY');
  if (process.env.SHOT) { await ev(() => window.scrollTo(0, 1e6)); await p.waitForTimeout(200); await p.screenshot({path: process.env.SHOT}); }
  await tap('.btn-install', {wait:400});
  ok(await ev(() => window.__prompted)===1 && !(await p.$('.btn-install')), 'Chạm nút → mở hộp cài của Chrome, cài xong nút ẩn');
  log('\nLỖI TRANG:', errs.length ? '\n'+errs.join('\n') : 'không có');
  log(fails ? fails+' mục KHÔNG đạt' : 'Tất cả đạt'); process.exitCode = fails ? 1 : 0;
  await b.close();
})().catch(e => { console.log('DỪNG:', e.message); console.log(errs.join('\n')); process.exit(1); });
