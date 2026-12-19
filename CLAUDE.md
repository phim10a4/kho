# CLAUDE.md – App KHO PHÚC XUÂN

Tài liệu bàn giao cho Claude Code. Đọc hết file này trước khi sửa bất cứ thứ gì.

## 1. Người dùng & cách làm việc
- Chủ dự án: **Hoàng** (Phúc Xuân Foods). Trả lời **bằng tiếng Việt**, ngắn gọn, thẳng vào việc.
- Hoàng làm theo kiểu "vibe coding": **không đọc code từng dòng** → luôn giải thích bằng lời thường, tự test kỹ, báo kết quả.
- Thích: **code đầy đủ** (không đưa diff), **khối CONFIG** ở đầu file để dễ chỉnh, làm việc qua GitHub để đổi máy vẫn làm tiếp được.
- Người dùng cuối: nhân viên kho, **có người lớn tuổi** → chữ to, nút to, ít bước, không bắt gõ nhiều.
- Trước khi đổi giao diện lớn: **đưa ảnh phương án cho Hoàng chọn trước** rồi mới áp dụng.

## 2. Bài toán
Trước đây nhân viên nhắn nhập/xuất kho vào nhóm Zalo "KHO PHÚC XUÂN", Hoàng phải chép tay vào Google Sheet **QUẢN LÝ KHO**.
App này cho nhân viên tự nhập phiếu **nhập / xuất** (nhiều món một lần), sửa/xoá phiếu, và **xem tồn kho** theo kho.
Kiểm kê, chuyển kho: chưa làm (ít dùng, làm sau nếu cần).

## 3. Kiến trúc
```
Điện thoại ──► https://phim10a4.github.io/kho   (GitHub Pages: index.html + sw.js + manifest + icon)
                  │  fetch POST {fn, args} (Content-Type text/plain → không preflight CORS)
                  ▼
            Apps Script web app (doPost)  ──►  Google Sheet "QUẢN LÝ KHO"
            (link cũ script.google.com/.../exec vẫn chạy giao diện HtmlService – dùng song song)
```
- **Repo GitHub:** `phim10a4/kho` (PUBLIC – bắt buộc để dùng GitHub Pages miễn phí). Pages phục vụ từ nhánh `main`, thư mục gốc.
  → Không commit dữ liệu, mật khẩu, PIN, ID Google Sheet vào repo.
- **Apps Script:** project gắn với file sheet, tên "Quản lý kho".
  - Web app deployment ID (giữ nguyên, đừng tạo deployment mới, nếu không link chết):
    `AKfycbyjAKzg8t_4_2D_jHlin4Ywbt0KBjnqOG-7WGBj6qN3HdtPbDWP2ZvjYaWKm2oB5-QuEg`
  - Chạy dưới tài khoản Hoàng, quyền truy cập "Bất kỳ ai" (không cần đăng nhập). Bảo vệ bằng **mã PIN** (sheet CAI_DAT ô D2) – server kiểm PIN ở mọi API.
- `index.html` (web) và `apps-script/KhoAppUI.html` (giao diện cũ trong Apps Script) **gần như giống nhau**; khác ở: hàm `call()` (fetch ↔ google.script.run), thẻ meta/manifest, đăng ký service worker. **Chỉ sửa `index.html`, rồi chạy `node tools/make_appscript_ui.js`** để tạo lại `KhoAppUI.html` (đã kiểm: tạo lại bản cũ giống hệt từng byte). Đừng sửa tay KhoAppUI.html.

## 4. Cấu trúc thư mục
| Đường dẫn | Vai trò |
|---|---|
| `index.html` | App chạy trên GitHub Pages (UI + logic phía máy, CONFIG `API_URL`, `UI`) |
| `sw.js` | Service worker: lưu sẵn app để mở khi mất mạng; **tăng `VERSION` mỗi lần phát hành** để máy hiện "Có bản mới" |
| `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png`, `favicon.png` | Cài như app trên màn hình chính |
| `apps-script/KhoApp.gs` | Server: `doGet` (UI cũ), `doPost` (API cho web), các `khoApi_*`, ghi/đọc sheet |
| `apps-script/KhoAppUI.html` | UI cũ chạy trong Apps Script (HtmlService) |
| `design/` | 3 phương án giao diện đã đưa Hoàng chọn (đã chọn **A – Thương hiệu xanh**), logo |
| `tests/` | Giả lập app bằng jsdom (không cần mạng) |
| `tools/make_appscript_ui.js` | Tạo `apps-script/KhoAppUI.html` từ `index.html` (không để trong `apps-script/` vì clasp sẽ đẩy file .js lên) |

Project Apps Script còn **các file cũ không thuộc app** (KetchuyenTonkho.gs, TaoIDNhapXuat.gs, CapnhatTonkho.gs, InNhanDan.gs, PrintDialog.html) – **không đưa lên repo** (chứa ID Google Drive, đã .gitignore), chỉ có trên máy qua clasp; `appsscript.json` thì có trong repo. Xem mục 8 trước khi dùng clasp.

## 5. Google Sheet "QUẢN LÝ KHO" (locale **vi_VN**)
| Sheet | App dùng thế nào |
|---|---|
| **Tồn Kho** | Danh mục hàng: B tên, C ĐVT, D phân loại, E mã; dữ liệu từ dòng 4. Cột F–O là số liệu tĩnh do script cũ `updateStaticInventoryReport` ghi theo lịch – app **không** đọc. |
| **Nhập kho / Xuất kho** | Dòng 4 trở đi. App đọc/ghi cột **A** ID, **C** ngày, **E** tên, **G** SL, **H** ghi chú (NCC / lý do), **I** người, **J** kho. **B, D, F là ARRAYFORMULA ở dòng 3 – tuyệt đối không ghi vào.** |
| **Chuyển Kho** | Chỉ đọc để tính tồn: E tên, G SL, H từ kho, I đến kho |
| **CAI_DAT** | App tạo nếu thiếu. A người dùng, B kho, C lý do xuất (gợi ý), D2 mã PIN, **E đơn vị dự trữ** (tự thêm BLP / LĐ 146 / LĐ 955 nếu E1 trống), **F người được thấy hàng dự trữ** (tự thêm "Hoàng" nếu F1 trống). Cache 2 phút (key `kho_settings_v3`). |
| **Nhập dự trữ** | App tạo khi lưu lần đầu. A mã `DN….01`, B ngày, C đơn vị, D tên hàng, E SL (công thức nếu có phép tính), F ĐVT, G ghi chú, H người. |
| **Giao đơn** | App tạo khi lưu lần đầu. A mã `GD….01`, B ngày giao, C đơn vị, D tên đơn, E tên hàng, F ĐVT, G SL đặt, H SL thực (công thức nếu cộng nhiều lần cân; 0 = không giao), I chênh (thực − đặt), J ngày SX, K người cân, L ghi chú, **M ĐVT đặt** (server v20 – chỉ ghi khi khác F: đặt 1 con dê, giao 35 kg → F kg, G 1, H 35, I trống, M con; sheet cũ tự thêm tiêu đề M). |
| **GHEP_TEN** | App tạo khi lưu lần đầu (server v19). App **nhớ ghép tên** trên đơn → tên có sẵn: A đơn vị, B tên trên đơn, C tên ghép, D người chọn, E cập nhật. Trùng (đơn vị + tên trên đơn, không phân biệt hoa/thường) thì ghi đè. Sửa/xoá tay được: xoá dòng = app quên (sau lần tải lại). |
| **LICH_SU_APP** | Nhật ký tạo/sửa/xoá (chỉ ghi thêm, không đọc lại). Xoá thoải mái. |

## 6. Quyết định & bẫy đã gặp (QUAN TRỌNG)
1. **Locale vi_VN:** công thức trong sheet dùng dấu phẩy thập phân. Ghi `=20.5+3` → `#ERROR!`. Vì vậy số thập phân trong công thức được viết dạng **`(205/10)`** (không phụ thuộc locale), ví dụ `=2+3*(16/10)`. `kho_qtyText_` đọc ngược lại để hiển thị `2+3×1,6`.
2. **Cột A (ID) có sẵn hàng nghìn mã `XK…/NK…` trống** (rác AppSheet cũ, tới ~dòng 3280 ở Xuất kho). → `kho_lastDataRow_` chỉ dựa vào **cột E (Tên hàng)**. Đừng đổi lại.
3. **Nhập kho có ~1.074 dòng rác AppSheet (dòng 4–1077)** có tên nhưng không có SL → app bỏ qua khi tính, phiếu mới nằm sau dòng 1077. Chưa dọn (chờ Hoàng đồng ý).
4. Script cũ có trigger `recordEntry`/`recordExit` (onChange) – chỉ xử lý ID bắt đầu `NK-`/`XK-`; ID app là `PN…/PX…` nên không đụng nhau.
5. ARRAYFORMULA dòng 3 từng giới hạn `D4:D1995` → `kho_fixOpenRanges_` đổi thành dải mở `D4:D`.
6. **Chống ghi trùng:** mã phiếu do **điện thoại tạo** (`PN|PX` + `yyMMdd-HHmmss` + 4 ký tự). Server: tạo mới mà mã đã có → bỏ qua; sửa phiếu cũ (`CU|ngày|kho`) dùng `newKey` để gửi lại vẫn an toàn; xoá không thấy → coi là xong.
7. **Lỗi dữ liệu** trả về có tiền tố `KHO|` → máy KHÔNG gửi lại; lỗi khác (mạng, timeout, lock) → giữ trong hàng chờ, 20 giây thử lại.
8. Dòng không có mã app (nhập tay trong sheet) được gom thành "phiếu cũ" theo **ngày + kho** (key `CU|yyyy-MM-dd|KHO`).
9. Mã **DV000008** bị dùng chung cho ~98 mặt hàng → app tính tồn theo **tên hàng**, không theo mã.
10. Dời dòng bằng `Range.copyTo` từng làm **mất công thức ô SL** → nếu phải dời dòng, ghi lại công thức bằng `setValue('=...')` và kiểm tra.
11. GitHub chặn (CSP) trang github.com fetch ra ngoài – lần đầu đã phải chuyển file qua Drive + clipboard. **Giờ dùng git/clasp, không cần mẹo đó nữa.**
12. Font **Be Vietnam Pro** từ Google Fonts; mất mạng thì dùng font máy (sw.js có cache font).
13. Màu thương hiệu: `--brand:#43933c`, `--brand-d:#2f6b33`, `--brand-l:#5dac43`, nền `#f3f7f2`. Phiếu nhập = xanh, phiếu xuất = cam. **Hàng dự trữ = tím** (`--dt:#6a3fb5`, `--dt-d:#4b2a86`).
14. **Hàng dự trữ tách hẳn kho chung** (Hoàng chốt 12/2026): không ghi Nhập kho/Xuất kho, không cộng vào Tồn kho. Tồn dự trữ do **điện thoại tự tính** (`dtCompute`): cộng nhập, trừ SL **thực** giao, theo thứ tự ngày rồi mã; **không bao giờ âm** – giao quá thì về 0, phần vượt cộng vào "đã lấy từ hàng cũ chưa đếm" (`old`). Tính **theo tên hàng + đơn vị**, tên không cần có trong danh mục Tồn Kho. Hàng sơ chế ngay hôm giao cũng coi là hàng dự trữ (không trừ kho chung). Món giao thiếu **không theo dõi nợ** (kế toán tự lên đơn bù).
16. Gửi xong thao tác dự trữ → `dtApplyToBase` ghi ngay vào `S.base.dutru` trên máy (chờ tải lại). Thiếu bước này thì đơn vừa gửi "biến mất" tạm thời và màn Kết quả từng tự nhảy về Giao đơn (sửa web v8). Màn Kết quả khi đồng bộ chỉ cập nhật dòng trạng thái (`resStat`), không vẽ lại ảnh.
17. **Phiếu kho chung cũng vậy (sửa web v13):** gửi xong → `baseApplySent` ghi phiếu vào `S.base` + bản lưu sẵn (`khoapp_cache`). Trước đó nếu lần tải lại ngay sau khi gửi bị lỗi mạng thì phiếu biến khỏi "Phiếu đã ghi" và tồn trên máy nhảy về số cũ.
18. **Thông báo nổi (toast) không được chặn chạm** (`pointer-events:none`) – từng đè lên nút TẠO ĐƠN MỚI làm bấm không ăn (sửa web v13).
19. **Thanh "🔄 Có bản mới" (`showUpdateBar`) dùng kiểu `.toast` nhưng PHẢI bật lại chạm** (`pointerEvents='auto'`). Web v13 làm nó bấm không ăn, kẹt luôn trên màn hình (sửa web v14). Bấm → gửi `skipWaiting`, dự phòng tự tải lại sau 2,5 giây. Máy đang kẹt ở v13: đóng hẳn app rồi mở lại.
15. Đơn **đang cân chỉ nằm trên điện thoại** (localStorage `khoapp_orders`, nháp tạo đơn `khoapp_order_draft`) – đổi máy giữa chừng là mất đơn đang cân. Bấm XONG ĐƠN mới gửi (`dtsave`, sửa đơn đã lưu gửi `replace:true` cùng mã).

## 7. Tính năng hiện có (bản web v3 / Apps Script – xem lịch sử deploy)
- Trang chủ: logo, người dùng, trạng thái đồng bộ, thống kê hôm nay (phiếu nhập/xuất, số mặt hàng còn tồn), 4 ô: Nhập / Xuất / Tồn kho / Phiếu đã ghi.
- Phiếu: Ngày + Kho (select) cùng hàng → danh sách món → **+ THÊM HÀNG** mở màn chọn hàng toàn trang (chỉ ô tìm kiếm, tìm không dấu) → **bàn phím kiểu máy tính** (AC % ⌫ ÷ × − + 00 , =; `%` theo kiểu máy tính điện thoại: `100−5%`=95) → ghi chú/NCC ở cuối (xuất có gợi ý lý do).
- **Bàn phím (web v9, 09/12/2026) giống máy tính điện thoại:** phím gần tròn như cũ (cao `UI.KP_KEY_H`, máy thấp tự co – `kpSize`), dấu ÷×−+=⌫ nét mảnh (`KP_ICON`), **rung khi bấm** (chỉ Android; web chỉ chỉnh được độ DÀI rung, không đọc được cài đặt rung của hệ thống). **web v10:** mỗi máy tự chọn mức ở trang chủ → "⚙️ cài đặt" (`showDeviceSettings`): Tắt / Nhẹ 15 / Vừa 30 / Mạnh 50 / Rất mạnh 80 ms (`UI.KP_VIBRATE_LEVELS`, mặc định `KP_VIBRATE_DEFAULT` 30), lưu localStorage `khoapp_kp_vib`. Ảnh: `design/CaiDatRung_v10.png`. **web v11:** phím ăn ngay khi CHẠM XUỐNG (`fastTap` – pointerdown, không chờ click), bàn phím tắt cử chỉ của trình duyệt (`touch-action`) → bấm nhanh liên tiếp không bị nuốt, ngón tay trượt vẫn ăn. Đừng đổi lại `onclick`. **web v12:** vì phím ăn lúc chạm xuống, bấm = / LƯU / ĐỦ đóng bàn phím ngay → khi nhấc tay Android sinh thêm 1 "cú bấm ma" vào thứ nằm dưới (mở lại bàn phím, hoặc tệ hơn bấm nhầm nút ĐỦ của món khác). `ghostGuard` chặn mọi click tới khi nhấc tay + 400 ms. Thử bằng Playwright `hasTouch` với đơn dài (≥12 món) để có dòng nằm dưới nút. Phép tính **1 dòng nằm ngay trên bàn phím**, trượt ngang xem lại; **bấm vào giữa phép tính để đặt con trỏ và sửa** (`KP.pos`, `kpTapExpr`; phím ←/→ trên bàn phím máy tính). Ngày SX nằm trên phép tính. Ảnh: `design/BanPhimTron_v9.png`.
- Lưu tức thì vào **hàng chờ trên máy** (localStorage `khoapp_outbox`), gửi nền; mất mạng vẫn lưu, tự gửi lại; nháp phiếu tự lưu.
- Hiện tồn theo kho ngay lúc nhập; **xuất vượt tồn chỉ cảnh báo đỏ, vẫn cho lưu** (xem việc tồn đọng).
- Phiếu đã ghi: lọc, tìm, sửa, xoá (kể cả phiếu đang chờ gửi / bị lỗi).
- **Thêm món mới (web v2, 12/2026) – CHỈ ở phiếu NHẬP:** màn chọn hàng có nút "➕ THÊM MÓN MỚI" → hộp nhập tên (tự viết hoa chữ đầu, KHÔNG tự thêm dấu), chọn ĐVT (nút), chọn nhóm (cột D), gợi ý "Có phải món này không?" (giống ≥ 50%). Món mới đi kèm phiếu trong `payload.newItems`; server (`kho_addNewItems_`) chèn dòng **sau dòng cuối của nhóm** ở Tồn Kho: B tên, C ĐVT, D nhóm, E `DV000008`; cột ngoài B–O có công thức từng dòng thì chép từ dòng trên; F–O để trống cho script cũ. Đã có (không phân biệt hoa/thường) → dùng tên có sẵn. Ghi LICH_SU_APP "THÊM HÀNG". Phiếu XUẤT tìm không thấy → báo "Chưa có trong kho" + nút "Làm phiếu nhập"; server từ chối `newItems` của phiếu xuất. Mockup: `design/ThemMonMoi_mockup.png`.
- **Kiểm tra bản cập nhật (web v24):** ⚙️ cài đặt có nút **🔄 KIỂM TRA BẢN CẬP NHẬT** (`checkUpdate`): `reg.update()` ngay → có bản mới thì tự cập nhật (skipWaiting + tải lại, đơn đang cân giữ nguyên), không có thì báo "Đang dùng bản mới nhất", mất mạng thì báo cần mạng. Ảnh `design/KiemTraCapNhat_v24.png`.
- **Cài app lên máy (web v15):** Chrome báo cho cài (`beforeinstallprompt`) → trang chủ hiện nút xanh **📲 CÀI APP LÊN MÁY** (`installBtnHtml`/`installApp`); **không gọi preventDefault** để Chrome vẫn tự mời cài. ⚙️ cài đặt có mục "Cài app lên máy" (`installInfoHtml`): đang chạy như app / nút cài / hướng dẫn khi Chrome chưa cho cài. Icon có **huy hiệu Chrome nhỏ ở góc = lối tắt**, không phải app (do mở từ Zalo, link script.google.com cũ, hoặc chọn "Tạo lối tắt") → xoá icon cũ, mở bằng Chrome, bấm nút cài. Chrome đã kiểm (DevTools `getInstallabilityErrors`): trang đủ điều kiện cài. Ảnh: `design/CaiApp_v15.png`.
- **Ý tưởng tạm hoãn – Nhập nhanh** (dán tin Zalo / nói / chụp phiếu): mockup `design/NhapNhanh_mockup.png`. Hoàng không muốn tốn phí AI → nếu làm thì bản miễn phí (tách dòng "tên + số" trên máy, OCR Google Drive cho chữ in).
- Tồn kho: theo kho, chỉ hàng còn tồn, bấm xem lịch sử món (cần mạng).
- **Hàng dự trữ (web v3–v5, 12/2026)** – khu 4 ô tím (2×2) ở trang chủ, **chỉ hiện với người có tên ở CAI_DAT cột F** (`canDt()`; người khác không thấy, không mở được; server `kho_dtCheckUser_` từ chối ghi/xoá của người khác). Tên người ở cột F phải viết **giống hệt** cột A. Mockup: `design/KhoDuTru_mockup.png`, `design/GiaoDon_mockup.png`.
  - **Nhập dự trữ:** dùng chung màn phiếu (type `DTN`), chọn **Đơn vị** thay Kho; tên chưa có → "Thêm món mới" chỉ hỏi ĐVT (không thêm vào Tồn Kho). Có thể xoá trong "Phiếu dự trữ đã ghi" (chưa có sửa).
  - **Xuất dự trữ (web v5, 08/12/2026):** lấy lẻ không cần tạo đơn/cân. Dùng chung màn phiếu (type `DTX`), chỉ chọn tên đã có (không thêm tên mới; tìm không thấy → nút Nhập dự trữ). Xuất quá dự trữ: cảnh báo đỏ, vẫn lưu (phần vượt = hàng cũ chưa đếm). Gửi `dtsave` kind GIAO, tên đơn = `DTX_TITLE` ("XUẤT LẺ"), đặt = thực, ghi chú = lý do → **server không cần đổi**. Không hiện trong danh sách Giao đơn; hiện ở "Phiếu dự trữ đã ghi" (nhãn cam XUẤT DT, xoá được). Ảnh: `design/XuatDuTru_*.png`.
  - **Giao đơn** (thay tờ đơn giấy khi đi cân): Tạo đơn → chọn đơn vị, ngày giao, tên đơn, **dán bảng Excel** (`parseOrderText`: lấy cột tên + cột TỔNG, bỏ cột tên tàu/dòng TỔNG CỘNG; số kiểu vi `1.137`=1137, `86,6`) hoặc gõ mỗi dòng "tên + số". Tự lấy tiêu đề làm tên đơn, tự đoán đơn vị. Tên chưa từng có ở dự trữ có nhãn MỚI, bấm để chọn tên có sẵn / bỏ dòng. **web v17:** hộp này (`fixOrderName`) có **ô tìm** (gõ vài chữ không dấu, tìm trong cả danh mục Tồn Kho + tên dự trữ, tối đa `UI.FIX_MAX`) và gợi ý sẵn `UI.FIX_NEAR` tên gần giống. Trước v17 chỉ có gợi ý theo độ giống chữ → tên đơn khác xa tên danh mục (vd "Gà loại I CĐ") thì không có gì để chọn. Ảnh: `design/ChonTenCoSan_v17.png`. **web v18 – ghép tên tự động:** thứ tự (1) chọn tay trong đơn này (`NO.fix`), (2) **đã nhớ** lần chọn trước – chọn tên hoặc bấm "Giữ tên như đơn" đều được nhớ **theo đơn vị**, lưu trên máy localStorage `khoapp_name_map` (key `norm(đơn vị)|norm(tên trên đơn)`). **web v19: nhớ chung mọi máy** qua sheet **GHEP_TEN**: chọn xong → `rememberName` lưu máy + hàng chờ riêng `khoapp_name_map_pend` → `syncNameMap` gọi `khoApi_saveNameMap` (KHÔNG qua outbox phiếu; lỗi/mất mạng/server cũ → giữ lại, gửi lại sau mỗi lần tải dữ liệu). Bootstrap trả `ghep` → `applyGhepFromServer` thay bộ nhớ máy (cái chưa gửi được vẫn ưu tiên); server cũ không có `ghep` → giữ bộ nhớ máy, (3) **tự ghép hàng riêng của đơn vị** (`autoUnitItem`): danh mục có món mang chữ đơn vị (vd "Vịt BLP", mã DV000008) → món nào có đủ các chữ còn lại (bỏ chữ đơn vị) nằm trong tên trên đơn thì lấy, nhiều món khớp lấy món nhiều chữ nhất, hoà thì không ghép ("Đùi bò CĐ Việt" → Đùi bò BLP, không phải Bò BLP), (4) trùng tên y hệt. Dòng ghép hiện "trên đơn: … · tự ghép theo BLP / đã nhớ". Ô tìm + gợi ý xếp hàng của đơn vị lên đầu. Đổi đơn vị → ghép lại ngay. Ảnh: `design/TuGhepTheoDonVi_v18.png`. **web v19 – đổi tên ở màn cân:** mỗi món có nút **✎ đổi tên** (`renameWeighLine`, dùng chung khối chọn tên `nameChooserHtml`/`bindNameChooser` với Tạo đơn) → chọn món có sẵn, nhớ luôn; "Về tên như đơn". Món trong đơn giữ `raw` (tên trên đơn, đơn tạo từ v19). Không cho đổi trùng tên món khác trong đơn. Ảnh: `design/DoiTenManCan_v19.png`. **web v20 – đặt theo con, giao theo kg:** món có ĐVT khác `UI.ALT_UNIT` ('kg') có nút **⇄ giao theo kg** ở màn cân → món lưu `au:'kg'`, xoá số đã cân, mở bàn phím cân luôn (không có nút ĐỦ, không so đủ/thiếu: `openKeypad` opt `weigh:true, ord:null`). `lineAU(l)`/`lineSt(l)`: có giao = "✓ giao theo kg" (tính là đủ), 0 = không giao; tổng gom theo ĐVT giao. Gửi `unit` = ĐVT giao, `ordUnit` = ĐVT đặt (server cũ bỏ qua `ordUnit` → vẫn ghi đúng kg, chỉ Chênh sai). Đọc lại: `r[11]` → `unit` = ĐVT đặt, `au` = ĐVT giao. Ảnh: `design/GiaoTheoKg_v20.png`. **web v20 – sửa ngày giao + tên đơn** ở màn cân: nút **✎ sửa ngày, tên đơn** (`editOrderHead`) cạnh dòng "BLP · giao …"; đơn đã lưu thì XONG ĐƠN ghi đè cùng mã với ngày mới (không cần bỏ đơn tạo lại). Ảnh: `design/SuaNgayDon_v20.png`. → Màn cân: ô đếm đủ/thiếu/dư/chưa cân (**web v21: bấm ô = chỉ hiện món nhóm đó**, ô sáng lên, bấm lại hoặc "Xem tất cả" = hiện hết; `S.wFilter`, `lineGroup`, đổi đơn thì bỏ lọc; ảnh `design/LocManCan_v21.png`); **web v22 – "thiếu ít, cho là đủ":** món thiếu (SL>0, không phải giao theo kg) có nút ✓ → chỉ màn cân tính vào ô đủ (`lineAccepted`, `weighCounts`; lưu `okAct` = số đã cân, cân lại số khác tự bỏ). `orderCounts`, ảnh kết quả, tin nhắn, sheet vẫn ghi **thiếu**. Không lưu lên sheet (sửa đơn đã lưu thì mất dấu). Ảnh `design/ChoLaDu_v22.png` + **ô TỔNG ĐÃ CÂN** (web v13, `orderTotals`, gom theo ĐVT; ảnh `design/TongDaCan_v13.png`; ảnh kết quả có dòng TỔNG, tin nhắn có "Tổng đặt · tổng thực"); mỗi món nút **ĐỦ ✓** hoặc bấm vào gõ số thực, màu xanh đủ / cam thiếu / xanh dương dư. **NGÀY SX (web v7, 09/12/2026):** bấm ô ngày → chính bàn phím số gõ ngày (`0812`, `8,12`, `08122026`; không ghi năm mà ra ngày sau hôm nay thì hiểu là năm trước – `parseNsx`), nút 📅 mở lịch, nút nhanh các ngày đã dùng trong đơn (`UI.NSX_RECENT`); đã bỏ Hôm nay/Hôm qua. **Để trống + LƯU = trở về “chưa cân”**, gõ 0 = không giao. → XONG ĐƠN (món chưa cân hỏi "Không giao" = 0) → lưu sheet Giao đơn, trừ dự trữ → màn Kết quả (web v7): **ảnh bảng kết quả** vẽ trên máy (`orderImage`, CONFIG `RES_IMG`) – nút **⬇ Lưu ảnh** (tải về máy) và **📤 GỬI ẢNH ZALO** (`navigator.share` kèm file; máy không hỗ trợ thì lưu ảnh), nhấn giữ ảnh cũng lưu được; bên dưới vẫn có tin nhắn chữ + Chép chữ / Gửi chữ. Ảnh: `design/AnhKetQuaCan_v7.png`, `design/CanNgaySX_v7.png`. Đơn đã lưu: sửa / xoá.
  - **Tồn dự trữ:** theo đơn vị, **web v23: nút Còn tồn (mặc định, ẩn món đã về 0) / Tất cả** (`DT_ST_ONLY`, mỗi máy nhớ ở localStorage `khoapp_dt_st_all`; ảnh `design/LocTonDuTru_v23.png`); **web v24: nút TẤT CẢ** (đầu hàng đơn vị, `DT_ST_ALL='*'`) → hiện mọi đơn vị, mỗi đơn vị một thanh tiêu đề tím, bấm món mở lịch sử đúng đơn vị (ảnh `design/TonDuTruTatCa_v24.png`); **web v25: nút 📷 ẢNH BÁO CÁO TỒN – GỬI ZALO** → màn `dtstkimg` (`showDtStockImage`, vẽ bằng `dtStockImage`, dùng `DT_ST_LIST` = đúng danh sách đang lọc): tiêu đề + giờ lập, mỗi đơn vị một thanh tím, nhóm hàng, SL, dòng TỔNG theo ĐVT; **không có** dòng "hàng cũ chưa đếm". Nút ⬇ Lưu ảnh / 📤 GỬI ẢNH ZALO như màn Kết quả cân. Ảnh mẫu `design/AnhBaoCaoTon_v25.png`, nhóm theo nhóm hàng của danh mục (không có → KHÁC), dòng nhỏ "đã lấy từ hàng cũ chưa đếm"; bấm xem lịch sử (không cần mạng).
  - Server: `khoApi_saveDuTru` / `khoApi_deleteDuTru`, `kho_dtRead_` trả `dutru` trong bootstrap. Mã `DN…`/`GD…` (regex `KHO_DT_KEY_RE`), gửi trùng bỏ qua, xoá không thấy = xong.
  - **Đọc đơn từ ảnh (web v6, 08/12/2026):** nút "📷 ĐỌC ĐƠN TỪ ẢNH" ở màn Tạo đơn. Miễn phí, chạy trên điện thoại: tesseract.js 5 (CDN jsdelivr, bộ chữ `vie` ~1,7 MB, lần đầu cần mạng), ảnh không gửi đi đâu. Cách đọc (`readOrderImage`, khối "ĐỌC ĐƠN TỪ ẢNH" trong index.html): tìm đường kẻ ô (`ocrGrid`, xoá đường kẻ) → đọc **riêng từng ô** (phóng to mịn, PSM 7; ô số chỉ cho 0-9.,) → cột tên/ĐVT/Tổng theo dòng tiêu đề (không có thì cột đầu / cột số cuối) → tiêu đề đơn = các dòng phía trên dòng "Mặt hàng". **Đối chiếu tổng các món với dòng TỔNG CỘNG**; lệch thì đọc thêm ô từng tàu để đánh dấu dòng "⚠ XEM LẠI SỐ" (bấm để sửa số – `NO.qfix`, xem ảnh so). Kết quả ghi vào ô dán dạng bảng TSV rồi dùng `parseOrderText` như dán Excel; tên sai dấu tự khớp tên có sẵn (`ocrToOrder`, norm coi Ð/ð = d). Chỉ đọc tốt ảnh chụp màn hình bảng có đường kẻ; ảnh camera nghiêng/không kẻ ô → báo "Chưa đọc được". Ảnh: `design/DocAnh_*.png`.

## 8. Quy trình phát hành
### Web (GitHub Pages)
1. Sửa `index.html` (và `sw.js` nếu cần), **tăng `VERSION` trong sw.js VÀ `APP_VERSION` ở khối CONFIG đầu index.html** (phải khớp: `kho-v16` ↔ `v16`; e2e_touch.js kiểm). Số này hiện ở cuối trang chủ ("Phiên bản v16 · app/trình duyệt") và trong ⚙️ cài đặt → hỏi nhân viên đọc số này để biết máy đã lên bản mới chưa.
2. `git add -A && git commit -m "..." && git push` → Pages tự cập nhật sau ~1 phút.
3. Mở https://phim10a4.github.io/kho kiểm tra; điện thoại sẽ hiện "🔄 Có bản mới".

### Apps Script (dùng clasp)
- Cài: `npm i -g @google/clasp` → `clasp login` (Hoàng tự đăng nhập Google).
- **LẦN ĐẦU – BẮT BUỘC `clasp pull` trước:** `clasp push` sẽ **xoá trên server mọi file không có ở máy** (các script cũ của Hoàng!). Quy trình:
  1. `cd apps-script && clasp clone <SCRIPT_ID> --rootDir .` (Script ID lấy trong Apps Script → Cài đặt dự án; **không commit `.clasp.json` lên repo public** – đã có trong .gitignore).
  2. Kiểm tra thư mục đã có đủ: KetchuyenTonkho.gs, TaoIDNhapXuat.gs, CapnhatTonkho.gs, InNhanDan.gs, PrintDialog.html, appsscript.json, KhoApp.gs, KhoAppUI.html. So `KhoApp.gs` với bản trong repo.
- **Đã làm trên máy Windows (26/11/2026):** Node v26 + clasp 3.4.1, đã login, Apps Script API đã bật. Bản trên server lúc đó trùng khớp repo.
  - clasp 3 mặc định kéo về đuôi `.js` → `apps-script/.clasp.json` đặt `scriptExtensions: [".gs", ".js"]` để giữ đuôi `.gs`. **Đừng để cùng lúc `X.gs` và `X.js`** (push sẽ báo trùng).
  - 5 file script cũ chứa ID Google Drive → nằm trong `.gitignore`, chỉ có trên máy. **Đổi máy mới:** clone repo → làm lại bước 1 vào thư mục nháp, chép 5 file cũ + `.clasp.json` (sửa `scriptExtensions` như trên) vào `apps-script/`, rồi `clasp show-file-status` phải thấy đủ 8 file mới được push.
- Phát hành: `clasp push` → `clasp deploy -i AKfycbyjAKzg8t_4_2D_jHlin4Ywbt0KBjnqOG-7WGBj6qN3HdtPbDWP2ZvjYaWKm2oB5-QuEg -d "mô tả"` (giữ nguyên deployment ID).
- Hàm tiện ích: `khoXoaBoNhoTam()` – xoá cache CAI_DAT/danh mục để app thấy thay đổi ngay.

### Test
- `cd tests && npm i && node sim.js` – giả lập app trong jsdom với server giả (mất mạng, gửi lại, bàn phím, chống trùng, thêm món mới).
- `node ocr_test.js` – chạy khối đọc ảnh trên ảnh thật trong `tests/ocr_images/` (**gitignore – dữ liệu khách, không đưa lên repo**; đổi máy thì chép ảnh vào lại). Đạt khi tổng khớp TỔNG CỘNG. 12/2026: 3/3 ảnh đạt.
- `node e2e_touch.js` – **đi hết app bằng ngón tay giả lập** trên Chromium thật (Playwright, cảm ứng): nhập/xuất/sửa/xoá phiếu, mất mạng, nhập dự trữ, giao đơn (cân, tổng, kết quả), tồn dự trữ, cài đặt. Bắt lỗi cú bấm ma / che nút mà sim.js không thấy. **Chạy trước mỗi lần phát hành thay đổi giao diện.** 19/12/2026 (web v25): 94/94 đạt (có kiểm tra thanh Có bản mới, nút Cài app, số phiên bản, tìm tên có sẵn, tự ghép theo đơn vị, nhớ tên, đổi tên ở màn cân, đồng bộ GHEP_TEN, giao theo kg, sửa ngày đơn, lọc ô ở màn cân, cho là đủ, lọc Còn tồn, tồn dự trữ tất cả đơn vị, nút kiểm tra cập nhật, ảnh báo cáo tồn).
- `node server_sim.js` – chạy thật `apps-script/KhoApp.gs` trên Google Sheet giả (chèn món vào cuối nhóm, không trùng, lưu phiếu kèm món mới, nhập dự trữ / giao đơn).
- 09/12/2026: sim.js 92 kiểm tra, server_sim.js 48 kiểm tra (có GHEP_TEN, cột M ĐVT đặt, sửa ngày đơn) – tất cả đạt.
- Xem giao diện không cần mạng: chép `index.html` ra thư mục nháp, chèn script giả `fetch` (trả dữ liệu mẫu) và đổi `API_URL` sang địa chỉ không tồn tại, chụp bằng Edge headless cửa sổ **560px** (390px bị cắt mép phải – lỗi của headless, không phải lỗi app). **Cẩn thận: nếu script giả lỗi, trang sẽ gọi server thật.**
- **Thứ tự phát hành khi đổi cả server lẫn web: `clasp push` + `clasp deploy` TRƯỚC, rồi mới `git push` web** (web mới + server cũ → phiếu lỗi).
- `clasp push` báo "User has not enabled the Apps Script API" → Hoàng bật lại ở https://script.google.com/home/usersettings (đã gặp 01/12/2026 dù trước đó clone được).
- Test thật: tạo phiếu ghi chú "TEST APP - se xoa" ở **KHO 19**, kiểm tra sheet, rồi **xoá bằng app** và kiểm tra lại đã sạch.

## 9. Việc còn tồn đọng
- [ ] **Xuất vượt tồn:** Hoàng chưa chọn: (1) giữ cảnh báo, (2) hỏi lại trước khi lưu + đánh dấu trong LICH_SU_APP (Claude đề xuất), (3) chặn hẳn.
- [ ] Dọn ~1.074 dòng rác AppSheet ở Nhập kho (dòng 4–1077) và mã ID trống ở cột A Xuất kho – cần Hoàng đồng ý, sao lưu trước.
- [ ] Mã hàng trùng DV000008 (~98 món) – đề xuất cấp mã riêng.
- [ ] LICH_SU_APP còn vài dòng test – Hoàng tự xoá được.
- [ ] Ý tưởng: đối chiếu tin nhắn nhóm Zalo "KHO PHÚC XUÂN" với phiếu trong app để bắt món bị bỏ sót.
- [ ] Lâu dài: chuyển Apps Script sang tài khoản Google của công ty (hiện chạy bằng tài khoản cá nhân).
- [ ] Tuỳ chọn: tên miền riêng (vd kho.phucxuan.vn) cho GitHub Pages.
