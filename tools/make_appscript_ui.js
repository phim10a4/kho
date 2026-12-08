/* Tạo apps-script/KhoAppUI.html (giao diện cũ chạy trong Apps Script) từ index.html (bản web).
 * Hai file giống hệt nhau, chỉ khác: thẻ <head>, hàm call() (fetch ↔ google.script.run), service worker.
 * Chạy sau MỖI lần sửa index.html:   node tools/make_appscript_ui.js
 */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let h = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const must = (re, what) => { if (!re.test(h)) { console.error('✘ Không tìm thấy: ' + what); process.exit(1); } };

// 1) <head>: bỏ meta/manifest/icon của bản web, thêm <base target="_top">
must(/<meta charset="utf-8">\n[\s\S]*?<link rel="apple-touch-icon" href="apple-touch-icon.png">\n/, 'khối meta đầu trang');
h = h.replace(/<meta charset="utf-8">\n[\s\S]*?<link rel="apple-touch-icon" href="apple-touch-icon.png">\n/, '<base target="_top">\n<meta charset="utf-8">\n');

// 2) bỏ API_URL
must(/\/\/ Địa chỉ Apps Script[^\n]*\nconst API_URL = [^\n]*\n/, 'API_URL');
h = h.replace(/\/\/ Địa chỉ Apps Script[^\n]*\nconst API_URL = [^\n]*\n/, '');

// 3) call(): fetch → google.script.run
const callRe = /function call\(fn, \.\.\.args\)\{\n[\s\S]*?\n\}\n/;
must(callRe, 'hàm call()');
h = h.replace(callRe, 'function call(fn, ...args){\n' +
  '  return new Promise((res, rej) => {\n' +
  '    const t = setTimeout(() => rej(new Error(\'TIMEOUT\')), UI.CALL_TIMEOUT_SEC*1000);\n' +
  '    google.script.run\n' +
  '      .withSuccessHandler(r => { clearTimeout(t); res(r); })\n' +
  '      .withFailureHandler(e => { clearTimeout(t); rej(e); })[fn](...args);\n' +
  '  });\n}\n');

// 4) bỏ service worker (cài như app) – Apps Script không dùng được
const swRe = /\n\/\* =+ CÀI NHƯ APP[\s\S]*?\n\}\n(?=\nstart\(\);)/;
must(swRe, 'khối service worker');
h = h.replace(swRe, '');

fs.writeFileSync(path.join(root, 'apps-script', 'KhoAppUI.html'), h);
console.log('✔ Đã tạo apps-script/KhoAppUI.html từ index.html');
