/* Kiểm tra "Đọc đơn từ ảnh" trên ảnh thật – chạy đúng khối code trong ../index.html bằng tesseract.js (giống trên điện thoại).
 * Ảnh để trong tests/ocr_images/ (KHÔNG đưa lên repo vì là dữ liệu khách). Đạt khi tổng các món = dòng TỔNG CỘNG.
 * Chạy: cd tests && npm i && node ocr_test.js      (lần đầu cần mạng để tải bộ chữ tiếng Việt) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const Jimp = require('jimp'), { createWorker } = require('tesseract.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const pick = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('Không thấy ' + a); return html.slice(i, j); };
const code = pick('function norm(', 'function fmtNum') + pick('function numVN(', 'function parseOrderText') + pick('/* =================== ĐỌC ĐƠN TỪ ẢNH', '/** Trên điện thoại');
const ctx = { console }; vm.createContext(ctx); vm.runInContext(code, ctx);
const dir = path.join(__dirname, 'ocr_images');
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.(jpe?g|png)$/i.test(f)).sort() : [];
(async () => {
  if (!files.length) { console.log('Chưa có ảnh trong tests/ocr_images/ – bỏ qua'); return; }
  const w = await createWorker('vie', 1, { cachePath: __dirname }); let mode = '', fails = 0;
  const ocr = async (c, m) => {
    if (m !== mode) { mode = m; await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: m === 'num' ? '0123456789.,' : '' }); }
    const b = await new Jimp({ data: Buffer.from(c.data), width: c.width, height: c.height }).getBufferAsync(Jimp.MIME_PNG);
    return (await w.recognize(b)).data.text;
  };
  for (const f of files) {
    const im = await Jimp.read(path.join(dir, f)), t0 = Date.now();
    const r = await ctx.readOrderImage({ data: im.bitmap.data, width: im.bitmap.width, height: im.bitmap.height }, ocr);
    const good = r.ok && r.match;
    console.log((good ? '✔ ' : '✘ ') + f + ': ' + (r.ok ? r.rows.length + ' món, tổng ' + r.sum + ' / TỔNG CỘNG ' + r.grand + (r.title ? ' · “' + r.title + '”' : '') : 'không thấy bảng') + ' (' + (Date.now() - t0) + 'ms)');
    if (!good) { fails++; (r.rows || []).forEach(x => console.log('    ' + x.name + ' | ' + x.unit + ' | ' + x.qty + (x.bad ? '  ⚠' : ''))); }
  }
  await w.terminate();
  console.log(fails ? `\n${fails} ảnh đọc chưa khớp` : '\nTất cả ảnh đọc khớp tổng cộng'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
