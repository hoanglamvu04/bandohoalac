# BÁO CÁO TIẾN ĐỘ & TRẠNG THÁI — HOLA Maps

> **Chốt kiểm tra:** 16:57 25/11/2026 GMT+7. Xác minh `main` tại `c02640c9ec5399c003f3e1a7fd9115921e5a25d5` sau [PR #113](https://github.com/hoanglamvu04/bandohoalac/pull/113). [Hola Maps CI](https://github.com/hoanglamvu04/bandohoalac/actions/runs/45589817673) và [Security Scan](https://github.com/hoanglamvu04/bandohoalac/actions/runs/45589817721) PASS trên head PR.


## 16:04 27/11/2026 GMT+7 — HOLA Core Intelligence V2: mở roadmap kỹ thuật (tài liệu, chưa code)

- Baseline xác minh `main` `526f774f7a721ff45906dd64de49c74e3e23625d`; PR #143 đã merge vào commit này. Các 7 đợt trước đã có code merge; không xác nhận đã nghiệm thu production. Người dùng báo trải nghiệm có vẻ OK, chưa có log smoke/backup/restore/load/device để xác nhận.
- Lập [ROADMAP_CORE_INTELLIGENCE_V2.md](ROADMAP_CORE_INTELLIGENCE_V2.md): 10 đợt, 60 ID con, phạm vi, phụ thuộc, nghiệm thu, P0 gates. Trạng thái mới CHUA_LAM; nền chức năng cũ cần đối chiếu, không làm lại.
- Thứ tự nền tảng 1→2→3→10, sau đó 4→5→6→7→8→9. Không đổi stack hoặc tự cài Redis/microservices; 90% backend/DB/thuật toán/test, 10% admin cần thiết.
- Docs-only PR đang được tạo; không sửa ứng dụng/schema/workflow, không chạy migration, seed, triển khai hay đo load. CI của PR tài liệu cần xác minh trước merge. WA-005 #92 và P0 blockers cũ giữ nguyên; không coi tất cả backlog đã hoàn thành.


### HOLA-P2-122 — Spatial discovery (27/11/2026)
- Code: POST housing area-search, polygon validity/area cap and service-area clipping predicate; click-drawn 3–24 vertices, cancellation, separate results (normal map markers retained). Route corridor on existing OSRM geometry, public POI only, 200/500/1000 m, length/vertex caps. Viewport profile by published POI categories. No stored GPS or analytics; no claims of administrative coverage or exact detour. Tests added; CI pending. No migration, no production deploy. Real mobile and data-source acceptance still required.


### HOLA-P2-123 — Business services and local activity (27/11/2026)
- Migration 360: catalog and private appointment requests. Only published non-housing active partners with existing owner authority can manage; no auto-verification, payments, phone/email or X-HUB transfer. Public catalog, customer request/cancel, owner inbox/accept/decline/cancel and 30-day aggregate counts; request throttling. Appointment is a request, not a guaranteed slot. Map panel shows existing loaded events/alerts with provenance status. Correct spatial result detail path to /place/:id. Tests added; CI pending. Full real-world partner permission/retention policy and mobile evidence still needed. No production deploy.


### HOLA-P2-124 — SEO readiness, content assistant and price review (27/11/2026)
- #129, #130 and #131 merged; #131 workflow CI/Security completed success and all safety steps passed; check-run summary still returned inconsistent status. #132–135 stacked/pending final CI and merge at time of writing. New: asking-price reference (same-type nearby non-demo inventory, minimum 8 samples; review only), local rules draft from entered fields (no model, no contact), admin SEO filter/internal eligibility and formula-safe CSV, avoid redrawing selection on unrelated MapView rerenders. Tests added. Full 72-item audit in ROADMAP_72.md; do not claim complete/live. External provider approvals, actual sources, room-type inventory, KYC, Q&A, paid product and physical-device evidence remain open. No VPS deploy.

## 27/11/2026 GMT+7 — HOLA-P1-127 — Sidebar V6 (desktop/mobile)

- Baseline `main` `ea41ffd49f8412cfc8b47d614d11ad59884bcd3e`. Người dùng báo đã dọn demo; ảnh VPS trước đó Health/Ready OK, không suy diễn nghiệm thu toàn site. PR #136 vẫn mở, Backend CI FAIL, tách khỏi UI PR.
- Chia sidebar thành Địa điểm/Công cụ/Lớp bản đồ; ưu tiên list, giữ virtual scrolling, bộ lọc, công cụ Housing/travel/area/saved views và lớp dữ liệu. Tools/layers có vùng cuộn riêng, compact mobile sheet, clear free pin khi mở danh sách hoặc chọn POI; bridge nhận diện layer ghim giá/cluster thực tế. Không đổi API/database/consent.
- Sửa test Housing/Travel để mở tab công cụ; thêm desktop/mobile regression tests về tab, layer toggle và foreground pin. CI chưa xác nhận. Không deploy VPS; nghiệm thu thực tế ở 390px và desktop, kiểm tra scroll/pin/consent. Các backlog khác giữ nguyên.

## 27/11/2026 GMT+7 — HOLA-P1-120 / HOLA-P2-121 — search, lưới giá, dòng tiền, góc nhìn

- Stacked sau #131, nhánh `feat/roadmap-search-market-smart-map-20261127`, DANG_LAM. Bổ sung parser tiếng Việt deterministic có giới hạn (ngân sách có đơn vị, bán/thuê, FPT, tiện ích), hiển thị tiêu chí; không gọi AI hay bịa kết quả. Đồng bộ subtype/nội thất vào URL, API, saved search; không lọc lại bằng chuỗi có dấu sau backend.
- Lưới giá 0.025 độ theo viewport, ô tối thiểu 5 mẫu, median giá chào bán/m² hoặc thuê/tháng, loại DEMO/import, click ô mở camera; không phải ranh giới hành chính. Migration 350 lưu snapshot tháng từ lần job thực sự chạy, không hồi tố; job prune hiện hữu gọi snapshot. Calculator đầu tư chỉ từ thông số người dùng, ghi rõ giả định.
- Góc nhìn/lớp bản đồ lưu local browser do người dùng chủ động bấm, giới hạn 10, không đồng bộ tài khoản/GPS. Chưa polygon drawing/corridor routing hoặc kiểm thử thiết bị thật. Tests logic/SQL; CI chờ. Không deploy.

## 27/11/2026 GMT+7 — HOLA-P1-119 — Đợt 2–3: đặc điểm tài sản, lịch sử và gợi ý

- Xác minh PR #129 merge `707db62988761d3d5f67ad2ca363d9d5bd853738`, PR #130 merge `e8b6d44e473c393fe7734de2cc7e23018c3d5a15`; cả hai 9/9 CI/Security PASS. Chưa xác minh deploy. 
- Nhánh `feat/roadmap-stage1-housing-depth-20261127`: migration 340 additive, subtype tương thích property_type hiện có, đặc điểm và tiện nghi đi qua duyệt, pháp lý tự khai, không lưu giấy tờ. Lịch sử giá/phòng trống chỉ bắt đầu ghi từ khi migration chạy, không dựng lịch sử. Tin tương tự theo cùng loại/giá/khoảng cách, public active và loại nguồn import/demo. Bộ lọc API/lưu tìm kiếm và so sánh chi phí mở rộng.
- Kiểm thử validation, SQL, công khai/PII; CI chờ. Chưa có quản lý từng tòa/phòng, KYC hoặc dữ liệu thị trường lịch sử đủ mẫu. Không deploy production; WA-005 giữ chờ nghiệm thu.
- Roadmap 72: đối chiếu chi tiết trong `LUU_Y_CODE/ROADMAP_72.md` sẽ được bổ sung ở PR kế tiếp, giữ backlog cũ và tiêu chí nghiệm thu.

## 27/11/2026 GMT+7 — P1: trạng thái #128/#129 và sửa race MapLibre

- PR #128 đã merge `19b13daecdbf1215e58d635f59ed57267216b894`, 9/9 CI/Security PASS; chưa deploy. PR #129 đã retarget `main`; lần CI đầu 8/9 checks PASS, Playwright 69 PASS/1 FAIL tại ghim giá (run 45869287236), không merge khi còn đỏ.
- Sửa vòng đời MapLibre: lấy danh sách mới nhất lúc load, không bỏ qua cập nhật source khi tile khác đang tải; khóa cập nhật chỉ trong lúc đổi style và phục hồi từ refs. Test kiểm tra GeoJSON thật và binding text-field của layer giá, không phụ thuộc tile cache đang tải. Chờ CI lại; chưa nghiệm thu production.


## 27/11/2026 GMT+7 — HOLA-P1-118 — thống kê tin có opt-in

- PR #128 đã merge `main` `19b13daecdbf1215e58d635f59ed57267216b894`, **9/9 checks PASS**, chưa deploy. PR #129 retarget main, chưa merge tại lúc ghi.
- Nhánh `feat/p1-118-housing-consented-metrics-20261127` xếp sau #129, DANG_LAM, chưa CI/merge. Migration 330 tạo counters theo tin/ngày VN; mặc định tắt; DNT/GPC chặn cả UI/server. Chỉ số tổng hợp, không lưu visitor ID/phone/email/IP/GPS trong bảng; tách khỏi WA-005. Hạn mức POST, active publication, loại DEMO/import.
- Dashboard riêng người đăng: lượt xem chi tiết và lần hiện số thành công có consent trong 30 ngày, cùng yêu cầu xem và lịch đã xác nhận. Không gọi unique visitors/giao dịch, không dùng ranking.
- Bổ sung lựa chọn và điều khoản quyền riêng tư, dọn metrics 90 ngày/lịch cũ 180 ngày qua CLI prune (cần xác minh cron VPS), hiển thị dữ liệu tự khai trong admin review, giữ trường chi phí khi lưu nháp.
- Tests backend SQL/consent/HTTP và Playwright opt-in/revoke. Chờ CI. Cần retarget main sau #129, merge khi đủ cổng xanh. Chưa chạy migration hoặc deploy, chưa KYC/phê duyệt xác minh chủ sở hữu.
- Backlog P1 trước đây còn phụ thuộc dữ liệu/hạ tầng/thiết bị thật, WA-005 và P0 giữ nguyên.

## 27/11/2026 GMT+7 — HOLA-P1-115/116/117/118 — lịch xem và quản lý người quan tâm

- Nhánh `feat/p1-115-117-118-housing-viewings-20261127` xếp sau PR #128 (head `eff3ade1b7aaf520fbc6aaa15f0a69a04c3f91a4`), DANG_LAM, chưa merge/deploy. Migration 320 additive.
- Lịch xem riêng giữa tài khoản đăng tin USER/CTV và người gửi; chặn DEMO/import, self-booking, tin ẩn/hết hạn/hết phòng, IDOR, lịch trùng và quá khứ. Chỉ lưu mã tài khoản nội bộ, tên tin snapshot và thời gian; không lấy phone/email/GPS/ghi chú.
- Quản lý lịch vào/ra, xác nhận/từ chối/hủy, giới hạn 10 lịch đang mở và rate-limit; số lượng yêu cầu và lịch đang ACCEPTED 30 ngày riêng chủ tin. Không tuyên bố đã đo lượt xem/hiện số hay giao dịch; analytics consent riêng còn cần thiết kế.
- Chủ tin RENT có thể xác nhận số phòng trống trong luồng gia hạn có sẵn; 0 = FULL, hủy lịch tương lai; không tự xuất bản lại tin archived hoặc thay đổi giá ngoài moderation.
- Tests: backend auth, time, PG16 quyền/trùng/chuyển trạng thái, Playwright login/slot. Chưa có kết quả CI. Phải retarget main sau PR #128, kiểm tra CI đầy đủ trước merge; chưa migration VPS.
- Các P1 cũ cần nghiệm thu thực tế, xác minh hồ sơ chủ nhà và analytics consent chưa hoàn tất; WA-005/P0 giữ nguyên.

## 27/11/2026 GMT+7 — HOLA-P1-113/114/116 — chi phí thuê và vai trò người đăng

- Baseline `main` `d81074a0836773099ea4232d1b19edba1f9f4428` sau PR #127. Nhánh `feat/p1-113-114-116-housing-rental-details-20261127`: DANG_LAM, chờ CI/merge, chưa deploy.
- Bổ sung đơn giá thuê, tiền cọc, điện/nước/xe, số phòng trống tự khai vào form gửi duyệt; lưu vào các cột có sẵn sau duyệt; migration additive chỉ thêm advertiser_role, không xác minh chủ sở hữu. API public chỉ thêm vai trò; không trả phone/Zalo.
- Calculator trang chi tiết RENT dựa trên đơn giá công khai, nhập số người/điện/xe, tách 0 khỏi thiếu dữ liệu; hiển thị ngày người đăng xác nhận riêng khỏi HOLA verification.
- Test validator, phép tính và Playwright mobile bổ sung, chưa có kết quả CI. Chưa hoàn tất lịch xem, CRM lead, thống kê hoặc cập nhật số phòng trên tin cũ.
- Bàn giao: kiểm tra PG16/PostGIS, frontend build/E2E và Security; tiếp tục P1-115/117/118. Không chạy migration VPS hoặc WA-005; P0, dữ liệu thật và thiết bị thật vẫn chờ.

## 26/11/2026 GMT+7 — HOLA-P1-112: ghim giá BĐS, liên hệ sau đăng nhập

- **Đã merge:** [PR #126](https://github.com/hoanglamvu04/bandohoalac/pull/126) vào `main` SHA `9880919a514d36b0855cc44c979cb8356ac8220c`, **9/9 CI/Security checks PASS** trên head PR (frontend build, Playwright 67/67, backend PG16/PostGIS, CodeQL, security, dependency, shell, repository safety, handoff). **DA_MERGE_CHUA_DEPLOY** — chưa pull/build/reload VPS.
- **Ghim bản đồ:** trong HOLA HOUSING hiển thị giá thuê/bán bằng nhãn MapLibre, giữ gom cụm, click/hover như pin thường. Giá rỗng vẫn để biểu tượng mặc định; không áp giá sang lớp POI khác.
- **Liên hệ:** API công khai BĐS không trả `phone` và `contactZalo` trong place/housing; API riêng `GET /api/housing/:placeId/contact` kiểm tra session, published+active+expiry, hạn mức 12 lượt/phút/tài khoản, no-store; demo không trả số giả. Frontend login rồi click mới gọi; có hủy request khi đổi tin/logout.
- **Mở rộng:** thẻ trên map, trang chi tiết mới/cũ có người đăng và nút hiện số; giữ địa điểm không phải BĐS như hiện tại. Không tự đánh dấu chủ nhà đã xác minh.
- **Tests:** backend kiểm tra 401, redaction, hạn chế liên hệ của tin hết hiệu lực và DEMO; Playwright kiểm tra ghim giá, login gate, click reveal và test cũ phù hợp chính sách mới. **9/9 CI/Security checks PASS** trên PR #126; không thay bằng bằng chứng deploy thực tế.
- **Bàn giao VPS:** người vận hành kéo `main`, build `frontend`, reload **chỉ** tiến trình HOLA Maps API, kiểm tra số ẩn trong Network JSON và `GET /api/housing/:id/contact` trả 401 khi chưa đăng nhập. Chưa SSH/deploy, chưa ghi/đọc số điện thoại production trong cuộc trò chuyện này.

## 26/11/2026 GMT+7 — HOLA-P1-111: mở seed demo trên production theo yêu cầu

- **Yêu cầu:** chủ website chấp thuận đưa 30 tin giả (15 nhà trọ/phòng trọ) lên DB live phục vụ QA, công khai tên/giá/ảnh demo.
- **Trạng thái:** nhánh `feat/production-optin-thachthat-demo-20261126`, chờ PR/CI/merge. **Chưa truy cập database VPS, chưa seed hoặc reload PM2.**
- **Code:** hai xác nhận cho database live (`HOLA_DEMO_LIVE_CONFIRM` và `HOLA_DEMO_SEED_CONFIRM`), giữ nguyên NODE_ENV và so khớp DB thực, transaction/cleanup an toàn; trang chi tiết demo `noindex`, loại ảnh/giá demo khỏi SEO địa phương và phân vị giá.
- **Kiểm thử:** bổ sung unit production opt-in/cleanup, SEO noindex và market query, CI/PG16/PostGIS/Playwright đang chờ chạy.
- **Tiếp:** merge sau CI; chủ VPS backup, kéo main, reload API nếu thay đổi backend, chạy seed có xác nhận, kiểm tra 30 tin và ảnh, ghi nhận trạng thái production.

## 26/11/2026 GMT+7 — HOLA-P1-110: 30 bất động sản DEMO huyện Thạch Thất cũ

- **Baseline:** `main` `18cf197b2368828377f5cecc1efbb2535a8b8748` sau [PR #121](https://github.com/hoanglamvu04/bandohoalac/pull/121), CI/Security trên PR #121 PASS. Nhánh: `feat/p1-110-thach-that-demo-30-20261126`; **ĐANG LÀM, chờ PR/CI/merge**, chưa chạy seed lên VPS.
- **Seed:** 30 tin mô phỏng BĐS, gồm 15 phòng trọ cho thuê và 15 tài sản khác (10 bán/5 thuê), toàn bộ có giá, diện tích, tọa độ khu vực minh họa, chú thích DEMO và 4 ảnh Unsplash minh họa mỗi tin (120 image records).
- **Mã:** fixture `backend/src/database/thachThatDemoData.js`; runner `backend/src/scripts/seedThachThatDemo.js` và scripts npm preview/seed/clean; tests `backend/tests/thachThatDemoSeed.test.js`; hướng dẫn `docs/DEMO_THACH_THAT_30.md`.
- **An toàn:** guard từ chối NODE_ENV production, DB không rõ tên staging/test, thiếu xác nhận; chỉ demo source+external ID+slug mới được xóa; transaction rollback và idempotency. Số điện thoại 000... không hợp lệ, ảnh/vị trí/giá hoàn toàn minh họa.
- **Kiểm thử:** đã bổ sung unit và PG16/PostGIS integration, **CI chờ chạy**. Ảnh bên ngoài chưa nghiệm thu tải thành công trên staging; chưa có DB staging được cấp để chạy thật.
- **Bàn giao:** chỉ khi CI xanh mới merge; người vận hành tạo DB staging tách biệt, migrate, seed và mở bản đồ/chi tiết theo hướng dẫn, xóa demo sau test. Không dùng mẫu giả để tính số liệu thị trường/SEO/production.

## 26/11/2026 GMT+7 — BÀN GIAO 3 ĐỢT: P0-005 / P0-004 / P1-102

- **Đã merge:** [PR #120](https://github.com/hoanglamvu04/bandohoalac/pull/120) vào `main` SHA `086c91ac5e543a983da8e444a4709d19e1e13aeb`, **9/9 checks PASS** trên head PR, gồm backend PG16/PostGIS, frontend build, Playwright E2E, CodeQL, dependency, shell, safety và LUU_Y_CODE. [PR #119](https://github.com/hoanglamvu04/bandohoalac/pull/119) đóng **không merge** vì nội dung đã có đầy đủ trong #120; E2E #119 bị giữ ở bước cài Chromium của runner.
- **Đợt 1:** legacy backup cron installer fail-closed, test cron giả, hướng dẫn bảo vệ `main`. Upload ảnh hiện có sanitizer WebP trên main, chưa xác minh quyền ảnh cũ/Cloudinary production. Issue #116 vẫn mở cho adversarial PR #57 & residual review; issue #118 vẫn chờ GitHub admin bật branch protection.
- **Đợt 2:** preflight an toàn cho báo cáo BĐS/POI trên bản sao PostgreSQL độc lập, bắt buộc xác nhận thủ công + role không có quyền ghi. **Chưa có số liệu dữ liệu thật** vì chưa có bản sao/credential chỉ đọc: issue #115 còn bị chặn ngoài Git.
- **Đợt 3:** MapLibre WebGL nhóm ghim gần nhau, nhãn số lượng và chạm phóng to; test 65 POI giả lập mobile. Chưa đo P50/P95 Android/iOS thật, issue #117 vẫn mở cho thiết bị/mạng chậm.
- **Production:** không chạy migration, cron, PM2, deploy, ghi DB hoặc bật WA-005. `CI PASS` khác với nghiệm thu VPS.
- **Việc tiếp:** GitHub admin kích hoạt ruleset #118; data owner cấp PostgreSQL copy readonly để chạy 2 bảng tổng hợp #115; QA thử thực tế Android/iOS #117 và backup/restore P0 trước public.

## 26/11/2026 GMT+7 — HOLA-P0-004 + HOLA-P1-102 — kiểm toán bản sao & cụm ghim mobile

- **Trạng thái:** ĐANG LÀM — nhánh `feat/p0-004-p1-102-audit-cluster-20261126` trên nhánh bảo mật #119; chờ CI/merge. Không chạy truy vấn dữ liệu production hoặc deploy VPS.
- **P0-004 / Issue #115:** Bổ sung `verifyReadOnlyAuditCopy` kiểm tra xác nhận bản sao, transaction `READ ONLY`, tài khoản không phải quản trị và không có quyền INSERT/UPDATE/DELETE/TRUNCATE trên bảng chính. Runbook dừng ngay khi preflight không đạt. **Chưa có số liệu thực tế** — cần bản sao độc lập và tài khoản chỉ đọc do người vận hành xác minh.
- **P1-102 / Issue #117:** Dùng MapLibre WebGL để gom ghim công khai gần nhau ở zoom thấp (cluster radius 48px, zoom ≤14), hiển thị số lượng, chạm mới phóng to; không tự đổi vị trí camera khi đóng chi tiết. Test Playwright với 65 ghim giả lập trên viewport mobile.
- **Kiểm thử:** đã thêm backend unit preflight và frontend Playwright cluster; chờ CI/PostGIS, CodeQL. Test giả lập không thể chứng minh P95 hoặc trải nghiệm thiết bị Android/iOS thật.
- **Phụ thuộc:** #119 cần merge trước; #118 bảo vệ branch và #115 audit dữ liệu thật còn chờ quản trị viên/DB copy. WA-005 #92 chưa được phê duyệt.

## 26/11/2026 GMT+7 — HOLA-P0-005 / OPS-118 — Security (đang PR)

- **Nhánh:** `fix/p0-005-cron-fail-closed-20261126`, PR chờ CI/merge, chưa triển khai VPS.
- **Code:** sửa script legacy `scripts/install-backup-cron.sh` để thiếu crontab hoặc ghi cron thất bại trả lỗi; thêm Node tests giả lập crontab, không sửa cron máy chủ; hướng dẫn cấu hình bảo vệ `main`.
- **Đối chiếu:** Cloudinary/main đã re-encode WebP trước upload; PR #54 và #57 cũ phải review riêng, không merge hàng loạt. Issue #116 vẫn theo dõi.
- **Blocker:** Issue #118 cần GitHub admin bật branch protection; backup offsite và restore drill vẫn cần VPS, không có bằng chứng đã nghiệm thu.
- **CI:** đang chờ kết quả, không coi PR đã merge.

## HOLA-P1-102 — Smart Map V4 (16:54 25/11/2026 GMT+7)

- **Trạng thái:** [PR #113](https://github.com/hoanglamvu04/bandohoalac/pull/113) đã merge tại `c02640c9ec5399c003f3e1a7fd9115921e5a25d5`. Chưa triển khai VPS.
- **Thay đổi:** Kéo bản đồ chỉ khởi động lại truy vấn theo khung nhìn. Tìm kiếm theo chữ và danh sách BĐS giữ truy vấn đang chạy khi bộ lọc không đổi. Trên điện thoại, nút xem kết quả luôn có thể bấm khi cuộn bộ lọc; giá thuê thấp trước có nhãn rõ hơn.
- **Kiểm thử:** 9/9 checks PASS, 231/231 bài backend và 64/64 bài Playwright; ca mobile xác nhận giữ một truy vấn qua thao tác kéo rồi gửi truy vấn mới khi đổi lọc giao dịch.
- **Việc tiếp:** Đo độ trễ và độ ổn định cụm ghim trên Android/iOS thật, kiểm tra mạng chậm và vùng dày dữ liệu.

## HOLA-P0-004 — Rà dữ liệu công khai (16:49 25/11/2026 GMT+7)

- **Trạng thái:** [PR #108](https://github.com/hoanglamvu04/bandohoalac/pull/108) đã merge tại `2e58863e79280a1393f8854c9a72a39170c4d065`. Chưa triển khai VPS.
- **Phạm vi:** Dùng cùng phép tổng hợp và điều kiện báo lỗi cho CLI và Admin. Đếm tin cũ chưa có hồ sơ BĐS, giá/diện tích không hợp lệ, tin hết hạn hoặc thiếu liên hệ.
- **Kiểm thử:** 9/9 checks PASS, gồm [CI](https://github.com/hoanglamvu04/bandohoalac/actions/runs/45589166739), PG16/PostGIS, Playwright, CodeQL và [Security Scan](https://github.com/hoanglamvu04/bandohoalac/actions/runs/45589166792).
- **Dữ liệu thật (P0-004/P1-109):** BỊ CHẶN. VPS từ chối xác thực SSH từ phiên làm việc này. Chủ dự án sẽ chạy [lệnh trong runbook](../docs/PUBLIC_LAUNCH_P0_RUNBOOK.md#kiểm-toán-tiện-ích-và-bđs-trên-bản-sao-postgresql) trên bản sao được phép và gửi ảnh hai bảng tổng hợp. Chưa chạy truy vấn dữ liệu thật trong phiên này.

## HOLA-P1-109 — Độ phủ và độ mới dữ liệu tiện ích (16:21 25/11/2026 GMT+7)

- **Trạng thái:** ĐÃ MERGE — CHƯA XÁC MINH DEPLOY. [PR #111](https://github.com/hoanglamvu04/bandohoalac/pull/111) đã vào `main` tại `eb8b7f3abb58852e7703129158caca3aab072ca4`.
- **Trang chi tiết BĐS:** Hiện số nhóm được ghi nhận trong 8 nhóm và số POI xác minh bởi HOLA trong 180 ngày, xác minh cũ hơn hoặc chưa có ngày hợp lệ. Khi chạm giới hạn 100, số liệu mô tả mẫu; kết quả rỗng chỉ phản ánh dữ liệu đang có.
- **Rà soát theo khu:** Lệnh chỉ đọc báo cáo theo 9 khu phục vụ, thêm nhóm ngoài vùng. Mỗi nhóm tiện ích có số tin công khai còn hiệu lực, số tin có POI trong 1 km và số tin có POI được xác minh gần đây. Khu phục vụ là xấp xỉ địa lý của sản phẩm.
- **Kiểm thử:** 9/9 checks của PR PASS, gồm frontend build, Playwright, PostGIS, CodeQL, kiểm toán phụ thuộc, shell và cổng bàn giao. Backend đạt 228/228 bài kiểm thử, gồm ca truy vấn PostGIS của báo cáo.
- **Bước tiếp:** Chạy báo cáo trên bản sao dữ liệu được cấp quyền, xác nhận mẫu thấp/rỗng và chọn khu cần bổ sung hoặc xác minh POI. Routing và nghiệm thu VPS chờ bằng chứng riêng.

## Hoàn thành mã nguồn — HOLA-P1-104 (13:50 25/11/2026 GMT+7)

- **PR:** [#109](https://github.com/hoanglamvu04/bandohoalac/pull/109) — đã merge, frontend build, E2E Playwright, backend/PostGIS, CodeQL, dependency, repository safety, shell và LUU_Y_CODE gate đều PASS.
- **Trạng thái:** ĐÃ MERGE — CHƯA XÁC MINH DEPLOY. [PR #109](https://github.com/hoanglamvu04/bandohoalac/pull/109) đã merge vào `main` tại `d55f50d5f21d207a2e10d093576018be0ac43f8f`.
- **Nâng cấp:** Trang chi tiết BĐS công khai có tìm tiện ích trong bán kính 500 m / 1 km / 2 km, hiển thị nhóm địa điểm, khoảng cách đường thẳng, link POI, retry và cảnh báo dữ liệu chưa đầy đủ.
- **Phạm vi mã:** component/CSS trang chi tiết, Playwright, tài liệu chức năng. Không đổi schema/API server, tracking, moderation hoặc quyền riêng tư.
- **Kiểm thử:** 9 checks của PR #109 đều PASS (frontend build, frontend E2E, backend migrate/test/PostGIS, CodeQL 2 kiểm tra, dependency audit, repository safety, shell security, handoff). CI chạy lại trên merge commit `main` cần kiểm tra riêng.
- **Phụ thuộc:** đánh giá độ phủ POI và routing thật vẫn là việc cần làm; production backup/restore và WA-005 PR #92 vẫn chưa nghiệm thu.

## Tóm tắt có thể kiểm chứng

- **Repository:** [hoanglamvu04/bandohoalac](https://github.com/hoanglamvu04/bandohoalac), branch chính `main`.
- **Kết quả tại baseline:** GitHub Actions **Hola Maps CI = PASS**, **Security Scan = PASS** trên head PR #111.
- **Mã nguồn:** React/Vite, Express, PostgreSQL 16 + PostGIS, MapLibre; đã có bản đồ, địa điểm, đóng góp/duyệt, BĐS, cộng đồng/CTV, đối tác, SEO và vận hành.
- **Trạng thái phát hành production:** **CHƯA NGHIỆM THU / không có bằng chứng triển khai VPS của các PR mới**. GitHub CI không xác nhận Nginx, PM2, PostgreSQL/ảnh thật hay thiết bị thật.
- **Bộ bàn giao LƯU Ý CODE:** [PR #106](https://github.com/hoanglamvu04/bandohoalac/pull/106) **ĐÃ MERGE**, CodeQL, PostGIS/backend, Playwright/frontend, dependency audit, shell và handoff policy đều PASS. Đây là bộ hồ sơ/CI, không phải deploy VPS.
- **Tích hợp X-HUB WA-005:** [PR #92](https://github.com/hoanglamvu04/bandohoalac/pull/92) **OPEN, chưa merge**, cần nghiệm thu/cấp nguồn theo hợp đồng X-HUB. Không bật tracking ngoài consent.
- **Quy tắc:** Địa điểm/BĐS công khai phải qua kiểm duyệt; không tự xuất bản khi người dùng chỉ gửi yêu cầu.

## Các đợt đã merge gần nhất (mã nguồn)

| PR | Nhóm | Trạng thái tại thời điểm kiểm tra | Phạm vi thực tế |
|---|---|---|---|
| [#99](https://github.com/hoanglamvu04/bandohoalac/pull/99) | Sprint 6 + 9 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Phân vị giá chào BĐS và tiện ích quanh tin |
| [#100](https://github.com/hoanglamvu04/bandohoalac/pull/100) | Sprint 7 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Tìm BĐS theo khung nhìn PostGIS, phân trang |
| [#101](https://github.com/hoanglamvu04/bandohoalac/pull/101) | Sprint 5 + 16 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Bảng chỉ dấu dữ liệu ra mắt và các bước nghiệm thu thủ công |
| [#102](https://github.com/hoanglamvu04/bandohoalac/pull/102) | Sprint 13 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Chặn SEO/sitemap cho tin BĐS hết hiệu lực; chỉnh CI runner |
| [#103](https://github.com/hoanglamvu04/bandohoalac/pull/103) | Sprint 10 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Data Trust V5 — phân loại ưu tiên kiểm duyệt |
| [#104](https://github.com/hoanglamvu04/bandohoalac/pull/104) | Sprint 8 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Báo tin BĐS đáng ngờ vào hàng chờ Admin |
| [#105](https://github.com/hoanglamvu04/bandohoalac/pull/105) | Sprint 15 | ĐÃ MERGE — CHƯA XÁC MINH DEPLOY | Cache 60 giây/singleflight thống kê giá, giới hạn bộ nhớ |

**Lưu ý:** 7 PR trên đều có kiểm tra CI/Security PASS trước khi merge. Đây là những **phần việc** đã triển khai; không có nghĩa tất cả yêu cầu trong Sprint 5–16 đã hoàn thành.

## Đánh giá tiến độ theo Sprint

| Sprint | Mức thực hiện | Điều còn chưa khẳng định đã xong |
|---|---|---|
| 5 — Public Launch | Có nền tảng kiểm tra vận hành | Thiếu bằng chứng backup/restore, kiểm thử VPS, mobile và nghiệm thu public |
| 6 — Property Intelligence | Có thống kê giá chào đã duyệt | Chưa có lịch sử giao dịch thật, định giá đáng tin cậy hay đo độ phủ mẫu production |
| 7 — Smart Map | Có tìm BĐS theo vùng | Chưa nghiệm thu toàn bộ Smart Map V4, tải lớn và điều kiện mobile thật |
| 8 — Real Estate Marketplace | Có đăng tin/duyệt, so sánh, theo dõi và báo tin nghi vấn | Chưa kiểm chứng đầy đủ hành trình lead, chống gian lận và hiệu quả thực tế |
| 9 — Location Intelligence | Có thống kê tiện ích theo đường thẳng | Chưa coi đó là thời gian lái xe/độ phủ tiện ích toàn vùng |
| 10 — Data Trust V5 | Có phân loại ưu tiên xử lý | Cần đánh giá bằng dữ liệu thật; không tự động khẳng định tin gian lận |
| 11 — CTV & Community | Đã có phân quyền/kiểm định/cộng đồng | Cần rà soát backlog và nghiệm thu hành trình CTV end-to-end |
| 12 — Partner | Đã có dashboard/quản lý đối tác | Cần kiểm thử quyền, dữ liệu báo cáo và hành trình đối tác production |
| 13 — SEO V2 | Có trang SEO và chặn tin hết hạn | Cần rà soát index/canonical và chất lượng nội dung/dữ liệu thật |
| 14 — X-HUB WA-005 | Có PR chờ | BỊ CHẶN bởi hợp đồng, phê duyệt X-HUB và nghiệm thu dữ liệu |
| 15 — Performance | Có cache và test đồng thời | Cần đo Web Vitals/tải cao trên hạ tầng thật |
| 16 — Operations | Có Admin evidence dashboard | Chưa có kiểm tra production và ký nghiệm thu |

## Cổng bắt buộc trước public launch (tất cả CHƯA XÁC MINH)

1. Backup PostgreSQL + media có xác minh bản sao **ngoài VPS**, checksum, lưu giữ phù hợp.
2. **Restore drill** từ backup production thật vào DB/thư mục test hoàn toàn tách biệt.
3. Rà soát quyền sử dụng ảnh, metadata ảnh gốc lịch sử, quyền riêng tư.
4. Kiểm thử Android/iOS thực, 3G/4G, thao tác bản đồ và đường dẫn chính.
5. Kiểm thử TLS/Nginx/PM2, quyền Admin/2FA, rate limit và nguồn dữ liệu đang hoạt động.
6. Audit tin BĐS còn hiệu lực, consent, dữ liệu cũ/thiếu và thủ tục kiểm duyệt.
7. WA-005 chỉ hoạt động khi hợp đồng X-HUB được nghiệm thu riêng; có thể ra mắt HOLA Maps độc lập nếu tính năng này chưa bật và không là yêu cầu bắt buộc của đợt launch.

**Thực hiện:** [KE_HOACH_TIEP_THEO.md](KE_HOACH_TIEP_THEO.md). **Bằng chứng:** `docs/PUBLIC_LAUNCH_P0_RUNBOOK.md`. Các đầu việc mở/PR cũ cần được rà theo trạng thái **hiện tại** trên GitHub, không suy diễn là đã merge.

## Mẫu cập nhật mỗi phiên

- **Ngày giờ (GMT+7):** …
- **ID công việc / người hoặc AI thực hiện:** …
- **Trước:** SHA/PR và trạng thái đã kiểm tra: …
- **Sau:** SHA/PR và trạng thái có bằng chứng: …
- **Điểm thay đổi:** …
- **CI / tests:** tên kiểm thử, PASS/FAIL/SKIP, liên kết nếu có: …
- **Production:** chưa triển khai / triển khai có bằng chứng / nghiệm thu có bằng chứng: …
- **Chặn / rủi ro:** …
- **Việc tiếp theo:** … (phải đối chiếu với kế hoạch).


## 27/11/2026 GMT+7 — HOLA-P1-128 — #136 / room search and moderated QA
- Main baseline eb35db9faa9bc2b4281b13b8fab8be4288b244f7, #137 merged. PR #136 created 23 files for room catalog and moderated POI Q&A. Head 37b9ea68abf849984b575e8a509274cb16992005: Backend migrate and test FAIL (migration 370 syntax at CASE/END; 8/9 other checks passed). Reconciled Sidebar V6, fixed parenthesized CASE, prevented null property type, serialized per-author QA limits, refresh expiry on approved inventory.
- Same-room price/area/availability filtering in search and saved-search matching, SQL regression. Pin/sort still representative; no real-time booking. Migration 370 has never merged; fix only on PR. CI re-run pending; no VPS deployment.
- Seven-wave IDs: P1-128 Housing/QA, P1-129 Smart Search, P1-130 Smart Map, P1-131 Data Intelligence, P2-132 Community, P2-133 SEO/PWA, P0-134 readiness. External source/KYC, devices and staging remain separate gates.


## 27/11/2026 GMT+7 — HOLA-P1-129 — Smart Search V6
- Baseline main eb35db9faa9bc2b4281b13b8fab8be4288b244f7; #136 sửa migration/room match đang CI, PR này độc lập. Tận dụng pg_trgm và Smart Rank V3, bổ sung one-edit typo score, search active partner service title qua POI, chọn kết quả theo danh mục, Enter/Escape/outside dismissal và stale request guard.
- Tùy chọn lưu tối đa 8 từ khóa mặc định tắt; chặn chuỗi liên hệ/toạ độ hiển nhiên, xóa history, chọn tối đa 5 danh mục yêu thích thủ công; dữ liệu local device, không truyền sang X-HUB. Không có AI/cá nhân hóa theo hành vi. Tests bổ sung, CI chưa xác nhận. Không migration/deploy. Tiêu chí: exact/typo/relevance, service visibility, navigation, privacy, regression.

- #136 đã merge `4207d9f` sau 9/9 CI/Security PASS; đồng bộ main và chạy lại CI.


## 27/11/2026 GMT+7 — HOLA-P1-130 — Smart Map V7
- #136 merged 4207d9f (9/9 PASS), #138 stacked base ffa91dadc82db97c653d78123b389747f117f024 đang CI. Lớp lưới giá địa lý MapLibre từ aggregate hiện hữu, minimum sample 5, màu đồng nhất sidebar, xóa khi đổi loại giao dịch/tài sản; phục hồi khi đổi nền map. Không hiển thị giá từng cá nhân hoặc tự tạo mẫu; không phải quy hoạch. Bộ lọc nhanh Housing/Food, truy cập công cụ tìm vùng sẵn có; chia sẻ góc nhìn đã lưu qua URL allowlist (không query text, GPS, token), camera validation. Tests logic bổ sung; CI pending. Không migration/deploy; performance/device benchmark cần môi trường thật.


### 2026-11-27 — HOLA-P1-131 Data Intelligence V6 / HOLA-P1-132 Community area feed
- Reuse existing Data Trust scores, duplicate/image scanners, history/rollback and permissions. Add combined issue/priority/category/accent-insensitive search, selected/current queue CSV (formula neutralization, no contact fields), explicit sample scope; no bulk destructive or auto-verification action.
- Community: explicit bounded viewport activity fetch independent of enabled map layers, type filtering, expiration/status checks, deduplication and source labels; moderated Q&A from #136. No event creation workflow or notification subscription added in this PR.
- Tests added for filtering/export and feed bounds/expiry; CI pending at PR creation. No migration or VPS action. Physical verification, full-coverage audits and per-event submission remain follow-up.


### 2026-11-27 — HOLA-P1-133 SEO, PWA and aggregate search operations
- Migration 380 adds two rental SEO drafts (FPT uses the existing verified campus anchor; VNU remains blocked until a confirmed anchor). No auto-publish. Rental SEO gate requires active, non-demo, structured, available rental inventory and the existing editorial quality checks; housing phone redaction on local API and detail HTML. Existing region/category draft content remains unchanged.
- PWA v6 caches only static offline page/manifest/icon, clears previous HOLA caches, no personalized navigation/API/media cache or forced reload; rental shortcut. Expanded client noindex for account/editor/embed routes.
- Admin Operations counts keyword-bearing HTTP requests by existing places/housing route group in the existing rolling window; no terms, identifiers or new persistent tracking. Counts are not unique users or transactions; no Search Console or WA-005 connection.
- Added migration/SEO/privacy/metrics tests. CI pending at creation; VPS migration and publication remain unexecuted.


### 2026-11-27 — HOLA-P1-128/132 follow-up: advertiser role review and event proposals
- Migration 390 adds private moderated request workflows; owner-only eligible advertiser requests, ADMIN-only approval with explicit offline identity/role checks, no document upload, expiry 90 days and revocation. Public status returns only role/review state, not legal title or KYC; changes in ownership/role/account/listing invalidate the badge.
- Members can submit upcoming public events at existing published non-housing places, source URL required, bounded schedule and duplicate/rate limits; ADMIN/MODERATOR review with explicit source check and no self-approval. Only approved event creates EVENT map feature, revoke archives it; unpublished/moved venue hides it. No automated source fetching or invented events.
- Added owner/detail/admin UI and PostgreSQL integration/validation tests. Real identity/source verification requires staff SOP and evidence outside this system. No production action. CI pending at creation.


### 27/11/2026 (GMT+7) — HOLA-P0-134: seven-wave readiness
- Git evidence: #136, #138, #139, #140, #141 merged with CI 9/9; latest confirmed main at start of readiness work: 45b444fa9660556cefba6f59f91624b30e9ec766. #142 open (f87776b), CI pending when this PR created; readiness is stacked on it. No production deploy or VPS tests performed.
- Added `scripts/release-smoke.mjs`, mock tests in `backend/tests/release-smoke.test.js`, `docs/RELEASE_7_WAVES_RUNBOOK.md`, and `LUU_Y_CODE/ROADMAP_7_WAVES.md` (36-item audit). Read-only anonymous checks, no response body/credential logging; empty sample explicitly incomplete. CI pending for new tests.
- Remaining: batch edit/moderation with rollback, unified relevance/evaluation, area follow/recommendation, full feed, device/load and restore drill, real role/source verification, VNU anchor, draft editorial/data gates, long-term growth analytics. External rights/integrations still blocked. Do not claim full production acceptance; retarget and merge only after checks.


## 27/11/2026 GMT+7 — HOLA-P1-135 — Desktop header V4
- Baseline main `526f774f7a721ff45906dd64de49c74e3e23625d`; #143 merged, main CI/Security successful. New branch `fix/desktop-header-v4-20261127` in progress; PR/CI pending at writing. Desktop 72px, single-line text navigation, partner in navigation, blue property CTA, outlined contribution, compact install/notification/account, More menu at <=1180px, narrower layouts preserve posting through map menu. No changes to mobile paths, backend, auth or migrations. New Playwright tests cover 761–1920px signed-in with install action, secondary menu/Escape and mobile regression. CI and real-browser visual acceptance not yet verified; no VPS deployment.

- PR #145 first CI: Vite build succeeded, CSS performance budget failed (121 KiB gzip > 120 KiB); Security Scan and backend passed, frontend E2E skipped. Consolidated superseded desktop rules in header-clean-v2.css and header-balanced-v3.css; V4 owns desktop geometry, retained dropdown/mobile rules, made install-event test deterministic. Budget unchanged; rerun CI pending. No deployment.


## 27/11/2026 17:05 GMT+7 — Đồng bộ roadmap V2 với #145
- Main `509b077d56685f861a62ad5c4b9d5303a9a4afe6` đã merge #145 Desktop header V4 (HOLA-P1-135). PR #144 trước đồng bộ có 9/9 CI PASS nhưng xung đột ba file LUU_Y_CODE do #145 cập nhật. Giữ nguyên toàn bộ lịch sử #145, chuyển ID mới V2 sang HOLA-P1-301–309 và HOLA-P0-310 để không trùng; giữ đúng 60 hạng mục, thứ tự 1→2→3→10→4–9. #144 chờ CI lại sau đồng bộ. Hạng mục tiếp theo HOLA-P1-301.01; chưa triển khai production.


## 27/11/2026 GMT+7 — HOLA-P1-301.01–.06 — Database Intelligence first slice
- Main baseline 509b077, roadmap #144 reconciled at 0930078c43ac4e596dd2126d90d2ca282e1de719; #145 retains ID HOLA-P1-135. Static audit: historical migration replay including FPT republish, no migration lock, no connection acquisition timeout, rollback masking, missing candidate geography/owner indexes and repeated aggregates. See docs/CORE_DATABASE_AUDIT_V2.md for evidence/limits.
- Added migrationPlan.js and dedicated migration session advisory lock/dry SHA256 plan (legacy replay unchanged; no fabricated ledger). Configurable bounded pool/acquisition, optional timeouts, original transaction error preservation; read-only metadata/FK/index/EXPLAIN tool with staging-only ANALYZE guard. Migration 400 adds geography GiST and owner/date/id index with lock/statement caps. Owner metrics single aggregate per relation and stable tie-breaker. Added unit and PG integration tests; CI pending. No production deploy, no live DB measurement.
- .01 static audit + catalog tool partial, .02 index candidate migration pending CI/staging, .03 probe tool partial, .04 pool/transaction implementation pending CI/tuning, .05 query aggregate optimization partial (no new persistent aggregate table), .06 deterministic owner order only (cursor remains CHUA_LAM). Next: verify CI, obtain isolated staging audit/backup baseline and implement explicit migration ledger adoption/cursor without breaking contracts. Existing P0/WA-005 unchanged.


## 28/11/2026 GMT+7 — HOLA-P1-136 — Desktop Map V8
- Baseline main `e2a72ab5dbf0f1e06a6bb851a5604108e718c607` (#147, CI/Security PASS); #148 backend remains open. Scope /map desktop layout, lazy route CSS `map-ui-v8.css`: search and labelled quick filters on separate rows, compact 320–380px rail with flat photo rows and blue selection, existing tools/layers tabs, responsive map-column offsets, right-edge native GPS/zoom/3D/basemap, existing contribution shortcuts. Price badges use white sprites and a filtered blue selected WebGL symbol, preserving existing price labels, clustering, pointer interaction, approval and contact gating. Mobile and embed/local SEO layout unchanged; price sprite styling shared by housing mode. No new routing/measurement algorithm, API, database, tracking or data changes. Added six Playwright layout/interaction tests and extended existing housing-price test. Branch `feat/desktop-map-v8-20261128`, PR/CI pending; verify CSS gzip budget, desktop widths 800–1536, mobile 390 and all existing map regressions. No production deploy; physical screen/visual acceptance remains owner step. Core Intelligence roadmap, P0 and WA-005 unchanged.

- PR #149 review before CI: explicitly match the higher-specificity legacy open-sidebar search selector, so the search begins at the real rail edge on wide screens; use split rail title selector for typography. No feature/DB changes; CI pending.

 
## 29/11/2026 11:00 GMT+7 — HOLA-P1-137 — Quick inspector V9
- Baseline main `790994a7c892ceced4c1ced5322f5330ec57d8b1` (#149 Map V8 merged; PR CI/Security 9/9 PASS, Playwright 89/89 PASS; latest main CI and Security PASS runs 46171531934/46171532023). User reported V8 photo banner too short and preview too bulky. Scope public /map: large 190px desktop photo, 175px compact desktop, 150px short viewport, 64px no-photo category strip, inline facts instead of empty statistic boxes, smaller trust/status/description/actions, side-by-side Trip and collection actions, blue brand accents. Actual price and area remain, contact gate and safety note unchanged. Preserve gallery arrows/swipes/count, favorite, route, details, trip, collection, source data; embed/local SEO retain old stats and geometry, mobile retains bottom-sheet layout with compact real facts. No backend/API/migration/production data changes. CSS in lazy map-ui-v8.css so global CSS budget unchanged.
- Files: frontend/src/pages/MapPage.jsx, frontend/src/map-ui-v8.css, frontend/e2e/map-inspector-v9.spec.js; branch `feat/compact-place-inspector-v9-20261129`, PR/CI pending. Acceptance: gallery 190/175/150px at 1440/1280/1024, no-photo strip <=66px, no empty stats, no clipping/map-control overlap, gallery navigation, close, all existing housing contact, mobile, trip, collection E2E and CSS budget PASS. Real VPS visual acceptance pending. Core roadmap/P0/WA-005 unchanged. #150 older docs PR remains open; merge evidence above supersedes stale V8 pending snapshot.

 
## 29/11/2026 21:06 GMT+7 — HOLA-P1-137.01 — Quick inspector V9.1
- Baseline main `4a4d5b6fd4fddd5d8225ea85f363378aea048c4b` (#151 merged; CI/Security 9/9 PASS, Playwright 93/93 PASS; main CI/Security runs 46223471310/46223471342 PASS). User screenshot confirms deployment of V9 appearance; requests larger photo/card and less space above. Adjust desktop only in lazy `frontend/src/map-ui-v8.css`: width 390px (380px at <=1366), photo 220px (195px compact, up to 170px short screen), top 90px (86px compact); <=1180px top 116px to avoid overlapping the filter row. Max-height follows top offset; title 20px. Maintain 64px no-photo strip, right-side map control clearance, scrolling/contact actions, all mobile/embed behavior. No backend, data or migration changes.
- Branch `fix/map-inspector-v9-size-20261129`; PR/CI pending. Update `frontend/e2e/map-inspector-v9.spec.js` to verify real photo height, width, top relative to workspace, right/left control clearance, no filter overlap, directions reachability at 1440/1280/1024/800px; preserve gallery/close/no-photo tests. Acceptance: CI/Security and full E2E PASS, then main merge and VPS owner visual verification. Core/P0/WA-005 unchanged.


## 30/11/2026 10:03 GMT+7 — HOLA-P1-138 — Mobile map V10
- Baseline main `dbfb1c2b768f1b256f53ca4a2b72a7c2d82b69ad`: #153 merged, CI/Security 9/9 PASS, Playwright 94/94 PASS, main runs 46271406330/46271406322 PASS. User screenshots indicate mobile header/search/action stacking, account menu occlusion, small type, cramped result/preview sheets. Scope public /map at <=760px: route-scoped header slot and real search portal, 16px input; horizontal 44px chips (location, near, filters, list, modes and layers); accessible filter dialog portalled outside chips with backdrop/keyboard dismissal; sheet sizes from measured safe viewport; flat 16px result titles, existing virtual offsets adjusted; place preview title/facts/actions before 200px image, expandable handle, real housing details/contact unchanged; account and bottom nav readability. No changes to desktop, embed/local maps, API, DB, privacy or data. No production deployment.
- Files: frontend/src/App.jsx, components/Navbar.jsx, components/MapSearchV2.jsx, pages/MapDiscoveryPage.jsx, pages/MapPage.jsx, route-lazy map-mobile-v10.css, e2e/map-mobile-v10.spec.js; branch `feat/mobile-map-v10-20261130`, PR/CI pending. Acceptance: 320/390/430px viewport geometry, search portal count, filter modal selection/Escape/results, account menu stacking, list/tool sheet and preview expansion, existing desktop/mobile/contact regression and CSS budget PASS. Real iOS Safari/PWA and production visual acceptance remain owner checks; core/P0/WA-005 unchanged.

- Pre-merge review #155: use measured layout viewport height with visual-bottom inset so keyboard shrink is not subtracted twice; remove header backdrop transform containing-block risk; keep the existing open layer panel layout. Adapt existing camera-dismissal regression to open the list before waiting for a visible row (closed sheet is intentionally inaccessible), retain all camera assertions. Initial frontend build PASS; revised head CI pending.

- 30/11/2026 GMT+7 — CI follow-up #155: head `4bcb997a39f75e60e3ca211c46f8f3f53fe3d5a0`, [CI](https://github.com/hoanglamvu04/bandohoalac/actions/runs/46345209610): 8/9 checks PASS, E2E 97/100 PASS. All six new V10 tests PASS; three pre-existing tests failed because they still expected a hidden result sheet to appear in the accessibility tree or the mobile filter to be a region instead of a modal dialog. Update only test contracts to reflect V10 accessibility: assert mounted but hidden sheet, inaccessible until reopened; assert visible modal and aria-modal. Preserve cluster/single-pin, map camera, tool tab, pending housing request, filter API and footer viewport checks. Revised full CI pending; no production deployment.


## 30/11/2026 GMT+7 — HOLA-P1-138.01 — Mobile V10.1 logo/GPS/all-map
- Baseline main `9c3209e594e9cf8cb78d902c10762be923c7346e`, #155 merged; CI/Security 9/9, E2E 100/100; main runs 46346046993/46346047028 PASS. Owner iPhone screenshot verifies V10 deployed; wrong compact app icon and clipped GPS label observed, asks All to include food and real estate. Restore configured full brand lockup in single-row mobile header; move existing consent-driven location action to an independent 44px floating control with readable label, above bottom/list sheet and hidden under full overlays. No change to geolocation permission or telemetry. Put Tất cả first, clear filters via /map. General POIs API already covers all categories; add existing public bounded housing endpoint supplement (max 100 per valid padded viewport, dedup by place ID, retain normal pagination), real price pins/list and protected contact preview, fetch missing structured listing only on select. Generic POIs preserved if housing request fails; broad viewport beyond API's 0.6-degree limit uses existing generic feed. No backend, migration, seed or production data change. Desktop header and dedicated vertical modes retained.
- Branch `fix/mobile-v101-brand-gps-all-20261130`; PR/CI pending. Files: frontend/src/pages/MapPage.jsx, components/MapMobileLocationButton.jsx, map-mobile-v10.css, e2e/map-mobile-v10.spec.js. Acceptance: 320/390/430px full configured logo, one GPS control with no clipped label, geolocation only on tap, switching food to all clears vertical and shows normal/food/housing in one map without duplicate rows, real prices and authenticated contact gate, full regression and CSS budget PASS. Actual iPhone visual/GPS and production inventory remain owner checks. Core/P0/WA-005 unchanged.

- Review #157: public housing detail returns `{ item }` (verified controller); unwrap only this response in the selected-property enrichment. Strengthen tests to check no browser GPS request before explicit tap, MapLibre actual housing price feature, lazy public housing detail with no private contact fetch. Re-run full CI; production not deployed.

- Use the same public MapLibre `source.getData()` test as the existing housing price regression, so real price data is checked even when the POIs are clustered; no viewport tile-cache assumption. Latest CI pending.

- 30/11/2026 11:04 GMT+7 — #157 follow-up: user still sees GPS defect because main remains V10 `9c3209e`. Previous head `3655324ddc91763df7707d0b7fa2ff1a55b47028` had 99/103 E2E PASS, 8/9 checks PASS; GPS tap/permission and public listing detail tests passed, four tests failed because All chip was offscreen and could not be clicked. Move All outside horizontal scroller, reserve its own fixed-width flex item, disable legacy scroll snapping; keep real filter buttons scrolling in remaining width. Separate floating GPS from legacy hm-quick-filter styling and retain visible 22px target icon even after successful location. Verify actual icon bounds and hit-test, All full viewport visibility and mixed results. No changes to data, backend or permission flow. Re-run CI before merge; real iOS validation pending.


## 30/11/2026 GMT+7 — HOLA-P1-138.02 — Bản đồ không số cụm trên PC/mobile
- Main `91d7da5d675f382a17a22f37f93569ae064dd7f2`: #157 đã merge, CI/Security main 46352124277/46352124283 PASS; user screenshot xác nhận V10.1 GPS hiển thị. User yêu cầu xem nhiều ghim ở góc rộng hơn và bỏ số đếm cụm trên cả PC/mobile. Phạm vi frontend: `components/MapView.jsx` bỏ layer text point_count, cụm xa dùng chấm xanh nhỏ còn tương tác; clusterRadius 28, clusterMaxZoom 11 (ghim thật từ zoom 12), GPS flyTo DEFAULT_ZOOM 12.8 thay 14.5/16; giữ tọa độ, vòng sai số, cảnh báo ngoài vùng, quyền GPS, lớp giá BĐS và dữ liệu thật. Bỏ layer count khỏi bridge tương tác; không đổi API, DB/migration (main mới nhất 400), auth hay consent. Không loại bỏ việc gom cụm ở zoom xa, không tự deploy.
- Branch `fix/map-pin-density-no-count-20261130`, PR/CI pending. Tests `map-dense-clusters.spec.js` và `map-mobile-v10.spec.js`: mobile 390px + desktop 1440px có chấm cụm zoom 11.9 không số, nhiều ghim riêng ở 12.8, GPS camera center/zoom sau thao tác, giữ full regression và budget/security. Nghiệm thu thực tế: kéo main sau khi CI pass, kiểm tra pin khi zoom và GPS; core/P0/WA-005 giữ nguyên.


## 30/11/2026 GMT+7 — HOLA-P1-138.03 — Mobile map layer picker V11
- Baseline main `663d65dfd074ef0c89fe2a903bd2bfaf61961904`: #159 merged, CI/Security 9/9 PASS, E2E 104/104, main runs 46354272197/46354272031 PASS; migration latest 400. User requests Google Maps-inspired mobile layers picker instead of full sidebar grid. Scope public /map mobile only: dedicated floating Layers action at upper right, remove duplicated scrolling Layers chip and old basemap switcher on this route/viewport; sidebar Layers tab becomes shortcut to independent modal. Combine all six existing supported basemaps (first three default/satellite/hybrid, additional modes expandable) and ten existing data overlays with original schematic local SVG thumbnails, compact icon grid, pressed states, close/backdrop/Escape/focus restore. Preserve state, map rendering, actual layer requests, saved views, desktop sidebar and embed. No unsupported traffic/street view/air quality/terrain basemap claimed; existing terrain data toggle remains. No API/database/data changes or deployment.
- Branch `feat/mobile-map-layers-v11-20261130`, PR/CI pending. Files: MapPage.jsx, new MobileMapLayers.jsx, map-mobile-v10.css, map-mobile-v10.spec.js. Acceptance: independent modal, 3/6 basemaps, ten overlays, toggles persist across close/reopen, no duplicate switcher, 320/390/430px and sidebar shortcut, existing PC/mobile/map regressions, CI/security/budget. Owner real iPhone visual acceptance pending. Core/P0/WA-005 unchanged.


## 30/11/2026 GMT+7 — HOLA-P1-138.03: merge giao diện lớp bản đồ V11
- [PR #161](https://github.com/hoanglamvu04/bandohoalac/pull/161) merged main `3da5e875e1104d8a8dadfaf7b92e32f02af18fa2`, tested head `be41a53c896c51fab6e9ce28bf5def1b492000c8`. Chủ dự án yêu cầu merge ngay không chờ toàn bộ CI đối với giao diện. Tại thời điểm merge: 8/9 checks PASS, E2E còn chạy. Tại thời điểm ghi nhận: 8/9 PASS; Frontend E2E stability: in_progress/pending. [CI](https://github.com/hoanglamvu04/bandohoalac/actions/runs/46355506137), [Security](https://github.com/hoanglamvu04/bandohoalac/actions/runs/46355506212). DA_MERGE_CHUA_XAC_MINH_DEPLOY. Owner pull/build frontend, kiểm tra iPhone. Không đổi API/database. Phạm vi chính sách nhanh chỉ UI/UX; các cổng kiểm thử nhạy cảm giữ nguyên, core/P0/WA-005 không đổi.


## 30/11/2026 13:37 GMT+7 — HOLA-P1-138.04 — Mobile V11.1 đồng bộ Bộ lọc và Công cụ
- Baseline main `fabded4319644c2b41bac20fe6e9aa76473bd64e`: V11 layers #161 merged; main CI/Security runs 46355816335/46355816311 PASS, migration 400 unchanged. User confirms V11 visual standard and asks to apply to filter/tools. Public /map <=760px only: same white rounded sheet, blue selected outlines/check, pastel icons; category/rating/sort tile groups use original option values/handlers, category overflow with search and selected choice retained. Real active-filter count/labels, fixed reset/results footer (mobile reset remains open; existing advanced reset semantics preserved), existing HALO link restyled. Housing's long price/area/subtype selects retain all original options and validation; add icon field presentation. Tools use native existing accordions, per-tool colors, real category count after lookup/activity loaded count/saved-view count, no fabricated metrics. Desktop, embed, layers V11, API, database, auth, GPS, analytics and data unchanged. Files: MapPage.jsx, map-mobile-v10.css, SpatialDiscovery.jsx, MapSavedViews.jsx, map-mobile-v10.spec.js. Owner-approved fast UI policy: direct fast-forward main after source review; CI/E2E pending, no claim of deployment or PASS. Added tests for 320/390/430 widths, selection/reset/URL/disabled nearest/sticky results, real tool expansion. Existing housing dropdown regression retained. Next: inspect GitHub CI; owner pull/build frontend and verify iPhone. Core/P0/WA-005 unchanged.


## 30/11/2026 GMT+7 — HOLA-P1-138.05 — Mobile V11.2 báo tình trạng không bị đè
- Baseline main `437f46c1d7ac86e683d4f2d35ef79b5efc442762`: V11.1 CI/Security runs 46368027308/46368027293 completed success; migration 400 unchanged. Owner screenshot confirms report overlay under new chip/layers/GPS/statistics controls. Fix UI only: portal mobile report to body above map stacking contexts; make map shell inert during dialog, temporarily hide conflicting controls without changing consent preference, restore controls and focus on close. Respect measured header/bottom-nav/visual viewport; independent body scroll, separate fixed-in-form footer, 44px+ touch targets and V11 blue/pastel styling. Retain all existing input values, upload, GPS opt-in, login gate, submission API and desktop/embed behavior; no backend/data/auth/consent changes. Files: MapPage.jsx, map-mobile-v10.css, map-mobile-v10.spec.js. Added signed-in mobile viewport tests (320x568,390x844,430x932) for real hit-testing, visibility, scroll, field state and dismissal; signed-out gate. Owner-approved fast UI delivery direct main after source review, CI pending; not deployed/real iPhone tested. Owner specifically requests agents implement directly on Git, not merely suggest patches. Core/P0/WA-005 unchanged.


## 30/11/2026 GMT+7 — HOLA-P1-138.06 — Mobile V11.3 phạm vi bản đồ và lọc giá
- Baseline main `892765e1f31313393b67b6e68ded504d06436742`: V11.2 CI/Security 46369587062/46369587096 success; migration 400 unchanged. Owner reports missing general/mixed scope inside housing filter and wants price UI restyled. Public /map mobile: independent three scope tiles (Bản đồ chung, Ăn uống, BĐS) always available in filter; explicit switch clears prior vertical/category/query/rating/open/sort/housing URL fields, selected place and discovery scope, retains region/camera and filter modal; top All control uses same reset. Mixed bounds/public housing supplement remains unchanged. Housing transaction segmented choices; prominent budget before property details, rent vs sale VND fields separate, four quick ranges plus existing min/max values/custom deep-link values; atomic range update, invalid new reversed ranges blocked; keep original housing price semantics when no listing type (rent controls, choose Cần bán for sale). No fake data or new backend/API contract; desktop and embed controls remain. Files: MapPage.jsx, map-mobile-v10.css, map-mobile-v10.spec.js. Added viewport 320/390/430 tests for scope change, API params, rental/sale reset, mixed results and footer. Existing V10.1 mixed pin/price/privacy regressions retained. Source review then owner-approved direct main; CI/physical iPhone pending, no VPS deployment. Core/P0/WA-005 unchanged.


## 30/11/2026 14:02 GMT+7 — HOLA-P1-138.07 — Mobile V11.4 tiêu chí đang áp dụng
- Baseline main `1a2d14e22536ef860f3bfbebecd4513b314ba684` V11.3: Security Scan 46370511922 success; CI 46370511930 in progress at review (frontend build, backend migrate/test and repository safety success; E2E pending). Continue owner-requested UI polish without changing API, backend, migrations (latest recorded 400), data, auth, GPS, consent or desktop/embed. Mobile public /map only: scope tiles are idempotent when already selected (including a generic category in common scope); selecting a different scope still clears vertical filters as V11.3. Applied advanced-filter chips now show real URL/controlled state for both general/food and housing, with accessible 44px removal controls and exact VND amounts. Reuse existing handlers, including listing type/property type dependent resets; keep existing advanced count/reset contract. Files: MapPage.jsx, map-mobile-v10.css, map-mobile-v10.spec.js. Four new Playwright cases: 320/390/430 widths and food, preserve same-scope filters, remove one criterion without changing unrelated URL filters, validate dependent removal, sticky footer and control geometry. Acceptance pending CI/build/E2E and real iPhone; no deployment. Owner-approved fast UI direct main after source review, no bypass; next verify main/CI and device. Core/P0/WA-005 unchanged.


## 30/11/2026 14:07 GMT+7 — HOLA-P1-138.08 — Mobile typography/readability
- Baseline main `8f84139429bdc6eef19a6ee463f598c3cb1d1802`. Owner iPhone screenshot of homepage/account menu shows tiny text. Add scoped mobile stylesheet at <=760px for public non-map pages: 15px account actions, 16px name, 13px email, 46px actions, wider opaque scrollable menu bounded by measured safe viewport; 12–13px bottom nav, 16px intro, 14px CTA, larger discovery cards/metadata, common auth/form and detail text. Preserve desktop and map/embed layout, all links, auth, API and data. Public map keeps V10 route-specific type scale. No change to consent behavior. 
- V11.3 CI 46370511930 failed E2E (115 passed, 4 failed): three exact native budget label locators timed out; smart-map-v4 used old transaction dropdown. Add explicit accessible names to native selects and update legacy test to use current segmented transaction control, keeping its request/camera/result assertions. V11.4 Security 46370975147 success; CI 46370975193 in progress at review. New homepage/short menu tests at 320x568,390x844,430x932. Source review, no local browser execution; revised CI and physical iPhone acceptance pending. Owner-approved fast UI commit to main; no VPS deploy. Core/P0/WA-005 unchanged.


## 30/11/2026 14:18 GMT+7 — HOLA-P1-138.09 — Smart mobile navigation & official compact mark
- Baseline main `09993182dc9bb6467790f1cbfadd5dd8d813ceac`. User screenshot: large sticky header/bottom nav during homepage browsing, legacy PWA square icon. Mobile <=760px home and explore/article routes: fade header/bottom navigation after sustained downward scroll (56px), show on upward scroll (24px), near top/bottom, route/viewport change and active form/navigation; accessible 44px reveal pill; reduced-motion support and preserved geometry. Keep /map, embed, forms, profile and admin nav unchanged. Reuse official logo.svg mark (crop icon paths into logo-compact.svg), default and legacy PWA URL fallback in header; preserve custom brand URL, full header logo, PWA manifest/favicon and installation icon. No backend/auth/data/consent/GPS or VPS change.
- Prior 46372295498 build generated assets but CSS gzip budget exceeded 120 KiB, E2E skipped; Security 46372295395 and backend/safety success. Move exclusively admin-import stylesheet from global main import to lazy AdminPlaceImports route; retain stylesheet and existing budget threshold. V11.4 previous E2E failures at exact native budget select labels and legacy transaction dropdown addressed in 138.08, full rerun pending. Add scroll/reveal/official mark/map navigation E2E. Source review only, build/perf/E2E and real iPhone acceptance pending. Owner-approved UI direct main after review; Core/P0/WA-005 unchanged.


## 30/11/2026 GMT+7 — HOLA-P1-138.10 — Mobile V12.2 public form experience
- Baseline main `ba43d4089576724f728bbb8be0ebbdb5c150a484`; CI 46373461771 and Security 46373461722 success (frontend build/perf/E2E, backend migrate/test, safety green; handoff PR-only skipped). Migration 400 unchanged; open PRs reviewed and none required for this UI task. Owner requests the submission/contribution pages match the polished mobile browsing UI.
- Add route-loaded form-experience-v12.css for /contribute, /dang-tin-bat-dong-san, /tin-bat-dong-san-cua-toi and /gop-y. Mobile: consistent blue/white cards, 14–16px readable labels/help/inputs, 44px touch targets, compact header/intro, safe bottom padding and focus/section scroll margins; inline category picker to avoid covering fields. Add 3-section jump navigation (no validation bypass/step completion claim), shortcuts to estate and feedback on contribute, authenticated owner management link and post-submit management destination. Existing draft/location/auth/validation/consent/upload/approval/request contracts, desktop behavior (except useful new links/section navigation), PWA, map and production data unchanged. No auto-hidden navigation on forms. New Playwright viewport tests for navigation, computed sizes, responsive form bounds and retained input. Local source review only; CI and physical iPhone pending; no VPS deploy. Owner-approved direct UI main; Core/P0/WA-005 unchanged.


## 30/11/2026 14:53 GMT+7 — HOLA-P1-138.11 — Mobile V12.2.1 contribution shortcuts
- Baseline main `00701e6ac8fdf0056352cd49f45a732a0719c5bb`: CI 46375081011 and Security 46375081036 both success. Owner screenshot asks BĐS and feedback shortcuts on one row. Replace mobile one-column layout with full-width equal two-column grid on /contribute, including 320px; compact icon/chevron row above wrapped 14px title and 12px description, equal card heights. Preserve link text/destinations, form logic, desktop and other pages; no backend, migration, data, auth, consent, GPS or VPS change. Extend existing 320/390/430 Playwright cases to verify equal card geometry, same row, full-width container, no viewport overflow and both hrefs. Source review only; new CI and physical iPhone check pending. Core/P0/WA-005 and next plan unchanged.


## 30/11/2026 GMT+7 — HOLA-P1-138.12 — V12.3 search & enter a location in public forms
- Baseline main `3d9fb3b009b9a9069b719f967a7340304ad84a85`: CI 46377645191 and Security 46377645247 success; no related open PR. Owner requests location search/entry on map in contribution and real-estate forms. Reuse existing public GET /places (smart name/address/map-feature search) and existing REGION_PRESETS camera centers explicitly marked approximate; no external forward-geocoder, new API, permissions or tracking. Explicit search via button/Enter, local lat,lng parsing and service polygon validation, cancellable requests, bounded results, empty/error states and optional user-click address suggestion. Do not send raw coordinate entries to search API; no GPS auto-request. Search selection updates actual controlled point, map centers on latest position even during async PMTiles preflight. BĐS confirmation resets; contribution search opens map and requires explicit confirmation or existing manual drag; preserve form values, draft, moderation and consent. Existing standalone/embed picker layout unchanged. Added E2E tests for 390px search, coordinates, out-of-coverage, explicit confirmation and form preservation. Source review only; CI and physical iPhone pending. Frontend UI direct main under owner policy; no backend, migrations (400), production data or VPS deployment. Core/P0/WA-005 unchanged.


## 30/11/2026 15:13 GMT+7 — HOLA-P1-138.13 — V12.4 footer redesign
- Baseline main `b2c1d1e7158d8ad32811920efda9833a0b9cbee6`: CI 46378479145 and Security 46378479753 success, including frontend build/perf and E2E; no relevant open PR. Owner iPhone screenshot requests improved footer. Consolidate previous layered footer CSS (remove dedicated legacy blocks from home-reference and redundant mobile override; keep brand runtime sizes). Replace warm ivory with clean white/blue, compact official logo, labeled contact chips with existing destinations, two readable navigation columns on mobile and three on desktop. Keep public help/privacy/terms/feedback, add estate shortcut, consolidate duplicate contact links, show existing 9 service areas in native expandable details, developer attribution and year. Reserve mobile bottom space for floating navigation and analytics launcher; no consent behavior change. All footer links remain available at narrow sizes. Add E2E geometry/link/coverage tests at 320/390/1440 widths. No API, backend, DB migration (400), auth, tracking, production data or deployment changes. Source review only; new CI and physical iPhone acceptance pending. Core/P0/WA-005 unchanged.


## 30/11/2026 15:21 GMT+7 — HOLA-P1-138.14 — V12.5 typography/readability audit
- Baseline main `fbfdf6868047bad554aec06f643ae0b8634bd55c`; CI 46380133799 and Security 46380133803 success; previous initial CSS 118 KiB gzip under 120 KiB budget. No related open PR; migration 400 unchanged. Owner screenshot shows very small notification text and asks broader typography polish. Audited shared header, home, profile, community, discovery/article, place/housing detail, map mobile and admin styles; replaced many 7–12px copy/metadata sizes with readable 13–16px sizes. Notification title 19px, item title 16px, body 15px, date 13px, unread count 14px; opaque panel, sticky head, bounded safe viewport scroll, explicit expanded state, unread highlight; preserve notification API/read behavior. Mobile home/community/metadata actions, profile statistics (stack icon above copy for 3 columns), community, explore, housing/places and selected admin copy improved. Public map keeps measured fixed control geometry and enlarges selected scrollable filter/inspector metadata only; tiny badge sizes may remain where needed. Analytics UI font only, no consent logic changes. New notification E2E at 320x568, 390x844, 430x932, desktop 1440x900 for computed fonts, panel bounds and scroll. Existing E2E/size budget unchanged. Source review only, new CI and real iPhone pending; no VPS deploy, backend/data/API/auth/GPS/WA-005 change. Next verify CI and device, then remaining specialist screens.


## 30/11/2026 GMT+7 — HOLA-P1-138.15 — V13.0 secondary public pages redesign
- Baseline main `3da72b77ed7d99fb400ae380a8600da740bb67c5`; CI 46381421284 and Security 46381421300 success. Migration 20261127_400 unchanged, no relevant open PR. Owner requests stronger CSS on /doi-tac and other secondary screens. Introduce lazy route-scoped public-pages-v13.css with shared visual tokens (navy/blue, white panels, 15–16px body copy, 13px metadata, accessible focus, responsive card grids); no global map changes. Redesign /doi-tac and /cong-tac-vien hero panels into real workflow illustrations (no fabricated metrics), benefits and process cards, CTA and cross-navigation. Add program navigation to /rewards, /missions and /leaderboard. Five public info routes get a table of contents and single-column readable article cards, preserve policy content and consent controls. Style existing rewards/missions, claim, verification, partner dashboard, developer docs/embed request, login/register and private/public collections with responsive panels and readable controls. Existing routes, requests, roles, 2FA, approval, redemption, QR scanner, privacy and production data unchanged; /partner/scanner and map/editor unchanged. Dependencies: existing lazy page routing and lucide icons. New browser tests for public landing cards/CTAs, program links, info table of contents, auth input size, rewards/missions and docs at 320/390/1440 widths. Code reviewed; new CI/perf/E2E and physical iPhone pending; no VPS deployment. Next verify and refine specialist screens after device testing. Core/P0/WA-005 unchanged.


## 30/11/2026 GMT+7 — HOLA-P1-138.16 — V13.1 account dashboard redesign
- Baseline main `3eec3ae81e7511699a96ad81c8ec92ff58709790`; CI 46382612991 and Security 46382612992 success; migration 20261127_400 unchanged; no related open PR. Owner iPhone screenshots show clipped reputation/reward scores, header stripped of actions, oversized shortcut tiles, raw APPROVED status and excessive gap/marketing footer. Redesign /profile only via lazy profile-v13.css, preserve existing stats/modal hooks and all real account data. Full-width identity, two equal score tiles, three contribution stats before reputation summary; preserve expertise and reputation history via native disclosure, localized labels and progressbar semantics. Group existing six shortcuts, keep partner portal for entitled users and link partner intro otherwise. Translate known moderation states (unknown states unchanged); improve recent activity, badges and favorites, replace decorative arrows with actual links where useful. Use normal site chrome instead of old profile-app-shell CSS and compact account support footer instead of full marketing footer on this route. Consent launcher/behavior, auth/logout, RBAC, reputation calculations, user API, map and data unchanged. Test 320/390/1440 mock profile with long name, large points, expertise expansion, stat modal, header actions and account links; source review only, CI and actual iPhone pending. Owner-approved UI fast-forward main; no VPS deployment. Next verify CI and device. Core/P0/WA-005 unchanged.


## 30/11/2026 15:45 GMT+7 — HOLA-P1-138.17 — V13.1.1 compact profile statistics
- Baseline main `35c3a1ccb6da5c6f38972277dc708104cc551c75`; Security 46383735061 success; CI 46383735049 frontend build/backend/safety passed, E2E failed two /profile cases (320/390px: notification bell hidden), desktop profile case passed. Reviewed open PRs; no overlap with this profile-only fix; migration 20261127_400 unchanged. Owner requests icons aligned horizontally with labels on the three contribution tiles. Refactor ExplorerProfile stats markup and profile-v13.css: icon + heading on first row, value below, equal three-column cards, 76px min height, wrap long labels rather than clip; shorter visible approval label 'Tỷ lệ duyệt' with full title. Preserve stats/modal click and calculation. Restore profile-only notification bell hidden by non-home mobile header CSS; align its dropdown with right edge. Extend existing profile E2E to assert same-row icon/label center, value below, equal card geometry/no overflow and unchanged values at 320/390/1440; retain existing bell and modal assertions (not weakening failed tests). Source review only, new CI and iPhone pending; no backend, auth, database, data, map, consent or VPS change. Direct-main UI exception. Core/P0/WA-005 and next plan unchanged; verify new CI first.


## 30/11/2026 GMT+7 — HOLA-P1-138.18 — V13.1.2 fix vertically wrapped profile percentages
- Baseline main `d7031223e30a1b79117442447cfdbdfd082f73cf`: CI 46384940295 and Security 46384940106 success. Prior geometry test missed actual digit wrapping; owner iPhone screenshot shows 100% split vertically and all three cards stretched. Root cause: inherited .explorer-stats span grid-column:2 and legacy wrapping/sizing rules compete with single-column stat cards. Replace stats-specific markup/classes with isolated hm-profile-stat-* namespace, remove previous conflicting profile-v13 stats overrides, set full-width single-line tabular numeric values and independent equal-width three-column grid; icons and labels remain on first row, values below. Keep existing click handlers, exact numeric values and calculations. No other route/API/auth/consent/database changes; migration 20261127_400 unchanged, open PRs reviewed and no overlap. Dependency: existing ExplorerProfile/lazy profile stylesheet. Local isolated Chromium HTML/CSS fixture (with conflicting legacy selector included) PASS at 320/360/375/390/414/430/1440px: all three cards equal height (79–87px rounded), icon/label aligned, 100% on one line, no numeric overflow. Layout fixture only, not full application or Safari. Extend real app Playwright regression to 320/360/390/414/430/1440px; 100% at mobile widths, exact text line count and value width/height, maximum card height 106px, preserve prior modal/header/other assertions. New CI and real iPhone pending, no VPS deployment. Owner-approved direct-main UI fix. Core/P0/WA-005 unchanged; verify fresh CI and device next.


## 30/11/2026 16:16 GMT+7 — HOLA-P1-138.19 — V13.2 account tools visual polish
- Baseline main `bdeb286163dacfc87e8a9f9a678c4437202f88bf`: CI 46388199757 and Security 46388199789 success. Owner screenshots request /tin-bat-dong-san-cua-toi and /security CSS and translation of SESSION_CREATED/raw UA. Scope: presentation-only, preserve all security requests, 2FA/validation/permissions/confirmations, session revocation, password handling, listings/approval/viewing actions and consent. Translate SESSION_CREATED to 'Đã tạo phiên đăng nhập'; display user-agent-derived device/browser and optional OS version (approximate, unknown fallback; no identity/location inference), readable 13–15px events and session rows, 16px form inputs; compact account footer links on both routes; move security CSS to lazy page with shared auth toggle kept global. Owner listings dashboard: counts from already loaded arrays (dash on loading/error), guide disclosure, published/reviewed content and compact viewing manager, privacy note retained. New responsive account-tools-v13.css scoped to routes and browser tests at 320/390/1440. Open PR #148 owner cursor pagination not modified or merged; unrelated PRs not changed. Migration 20261127_400 unchanged. Code reviewed, new CI/browser tests and actual iPhone pending; no local full-app test or VPS deploy. Owner-approved direct main only for frontend presentation; Core/P0/WA-005 unchanged. Next verify CI and device.


## 30/11/2026 GMT+7 — HOLA-P1-138.20 — V13.2.1 confirm new password in account form
- Baseline main `861ddaa4c5bc8d31aa00211c9887de2df9c304f8`: CI 46389256528 and Security 46389256666 success. Owner requests typing the new password twice on /security. UI-only typo prevention: add a required masked confirmation field with new-password autocomplete, mismatch message/accessible invalid state, disabled submit until both new entries match and meet the existing 10-character form minimum, and submit-handler guard. Confirmation remains component-local and is never sent to the API, persisted, logged or tracked. Keep existing API payload, backend password policy, authorization, 2FA, session revocation and successful logout flow unchanged. Scoped CSS; mocked browser regression verifies missing/mismatched confirmation, revalidation on editing the new password, direct form submit guard and exact existing two-field request. Open PRs reviewed; no overlap; migration 20261127_400 unchanged. Code review only; new CI and device acceptance pending. No production password change or VPS deployment. Direct-main UI-only scope per owner policy; Core/P0/WA-005 unchanged. Next verify CI and device.


## 01/12/2026 10:50 GMT+7 — HOLA-P1-138.21 — V14.0 Home & community refresh
- Baseline main `4deca96f2f848015bb4579e31eeb9d813163299e`: CI 46390232596 and Security Scan 46390232676 / 46413413173 success. Open PRs reviewed (including #148 and #92, unchanged); migration 20261127_400 unchanged. Owner mobile screenshots request homepage redesign and show the leaderboard's tall hero and uneven program navigation. Replace home-specific JSX with isolated hm-home-* classes and lazy home-v14.css; preserve the reference-home root for smart nav. Compact intro with search routed through the existing /map?q= contract, existing housing/food links and eight directly accessible shortcuts, preserve six category sections/order and existing approved data/favorites/advertisement modal. Two visible cards per mobile rail (four wide desktop), two-line name/address, image links, truthful missing/broken image and no-review states, keyboard-scrollable rails, larger touch controls; explicit load/error/empty states and compact community/partner CTAs. Leaderboard only: compact intro, expandable value explanation, five program links in one row, accessible period selection; no ranking or API change. Add mock browser tests for 320/390/430/1440 card geometry, links, search, fallback states, leaderboard nav; update prior home font test selectors without relaxing assertions. Scope UI only, no change to shared map/header/consent/auth or database, no VPS deploy. Code review only, full CI and physical iPhone acceptance pending. Owner-approved direct-main UI scope; verify new CI and device next. Core/P0/WA-005 and plan unchanged.


## 01/12/2026 GMT+7 — HOLA-P1-138.22 — V14.1 refine homepage place cards
- Baseline main `ce11d09f027ef034eba73d1276c9af3311b5a743`; CI 46571848868 and Security Scan 46571848929 success. Open PRs reviewed; migration 20261127_400 unchanged. Owner screenshot shows repeated colored category chips, oversized missing-photo panels, fixed two-line title/address heights producing visible gaps. Refine only HomePage card markup and home-v14.css: remove repeated category chip, real photo 16:9, neutral missing-photo state, compact 50/54px image-free media strip in all-no-photo rails via :has (mixed rails keep equal media height), smaller visible save circle but retain 44px hit target, natural title/address flow with 5px gap, ordinary word wrapping and 2-line clamp, subdued unrated metadata and no extra divider. Keep 2-column mobile/4-column desktop, approved data/order, favorite behavior, routes and image error fallback; no fabricated photographs or ranking/data changes. Extend existing Playwright mock with all-no-photo section and short/long titles to verify card height, 5px name/address spacing, 44px target, no overflow, equal card heights, existing search/category links and other regressions. Dependencies: V14.0 HomePage and modern CSS :has (Safari 15.4+/Chromium 105+; unsupported browsers retain normal 16:9 missing-photo layout). Code review only; new CI and iPhone acceptance pending, no VPS deployment. Direct-main UI exception; core/P0/WA-005 unchanged.


## 01/12/2026 GMT+7 — HOLA-P1-138.23 — V14.2 image galleries + local guides
- Baseline main `91febfd2fba13597ba955155f6a77957e4923fb8`; Security Scan 46572905903 success, CI 46572905893 build/backend/safety success, E2E 158 passed / 1 failed (320px text-only card height 190.97px exceeded 180px, job 142388296989). Owner selects visual models 2 + 4. Refactor HomePage and lazy home-v14.css: Cafe/food/check-in use borderless 5:4 photo gallery, two columns mobile/four desktop; homestay/villa/experience use first available supplied photo as 16:9 lead and up to four compact list rows with expandable remaining results, preserving source order of other places. Missing-only categories use compact text rows; mixed galleries show short text entries without any artificial photo block. Failed image URLs fall back to other supplied URLs or honest text; no fabricated image or change in public data, ratings or ranking. Natural 3–4px title/address spacing, readable 15–22px titles and 13–14px copy, 44px save action, no zero save count or redundant unrated label on text rows. Preserve home shortcuts, search, public detail links, auth/favorite API (parent state sync preserves saves on expand/collapse), community, ads, analytics, map and consent. Tests updated for six categories, 320/390/430/1440 geometry and natural spacing, actual missing/broken image fallback, 180px text row threshold retained, editorial ordering/expansion and mocked favorite persistence. Open PRs reviewed, #148/#92 and others unchanged, migration 20261127_400 unchanged. Code review only; new build/CI and iPhone acceptance pending; no VPS deploy. Owner-approved direct-main UI exception, existing failure addressed by replacing layout rather than raising limit. Verify CI and device next; Core/P0/WA-005 unchanged.


## 01/12/2026 GMT+7 — HOLA-P1-138.24 — V14.3 strictly alternating photo-only home layouts
- Baseline main `5263db5a023fc7260008dda62324b3ce10f4266c`: CI 46574346553 and Security Scan 46574346430 success; confirms V14.2 resolved previous 320px regression. Owner screenshot rejects text-only place lists and rounded photos; requests only models 2+4 alternating, square images. Keep current CATEGORY_ORDER and existing public home API (confirmed SQL ranks by image count first and only PUBLISHED within service area). Filter only frontend suggestion items using existing image candidates; skip entire sections with no candidate. Track failed URLs at HomePage level, try remaining supplied URLs, drop exhausted items/sections, recompute alternating gallery/editorial by actual visible section index starting gallery. Preserve source order, all category counts and full category links, quick links, search and full map access; no data deletion, external/fake photos, new API or DB change. Gallery 2 mobile/4 desktop and editorial lead + max four supporting photo rows, expandable to remaining supplied photos, square 1:1 crops and zero radius on all image wrappers/img; editorial rows in independent list column to avoid stretched vertical gaps. Keep existing favorite controls/parent state, auth, consent, advertisements and community/leaderboard. If no qualifying photos, show concise map entry rather than a third place layout. Files: HomePage.jsx, home-v14.css, home-v14.spec.js, three handoff files. Regression tests check alternation after skipped/failed categories, fallback URL, no text-only cards/zero-count saves, 1:1 and computed zero corner radii, geometry and existing navigation/favorites at 320/390/430/1440, empty discovery map access. Open PRs reviewed and not changed; migration 20261127_400 unchanged. Source review only, new CI and real device pending, no VPS deploy. UI-only direct-main exception; Core/P0/WA-005 and plan unchanged.


## 01/12/2026 GMT+7 — HOLA-P1-138.25 — Restore owner-selected V14.1 home snapshot
- Owner rejects V14.2/V14.3 and explicitly requests return to commit `91febfd2fba13597ba955155f6a77957e4923fb8`. Current main `73fd480b34bcbe892891ce2deb94a71321da5acc`: CI 46575341866 and Security Scan 46575342028 success; comparison to requested snapshot confirms only three frontend home files and three handoff files changed in the two intervening commits. Restore HomePage.jsx, home-v14.css and home-v14.spec.js exactly from requested commit via a new fast-forward commit, not a force push/reset. Preserve all prior handoff history. No additional design changes, backend, data, database, security, auth, consent, GPS, map, migration (20261127_400) or VPS changes. Open PRs reviewed and untouched. Known limitation of requested snapshot: prior CI 46572905893 frontend build/backend/safety success, Security Scan 46572905903 success, frontend E2E 158 passed / 1 failed (job 142388296989, 320px missing-photo card height 190.97px vs 180px threshold). Exact owner-requested restoration intentionally preserves that minor layout regression; no weakened test or claim of passing CI. New CI and device acceptance pending. Acceptance: exact equality of all three restored frontend files with 91febfd, all other code unchanged, history retained. Next: owner pulls and reviews V14.1; only adjust layout separately if requested. Core/P0/WA-005 and other plans unchanged.


## 01/12/2026 GMT+7 — HOLA-P1-138.26 — V14.4 home quick filters and recommendation (frontend)
- Baseline `22986a97e301c84662453d1ef2710cc804b9773f`, Security Scan 46576212458 success; CI 46576212451 build/backend/safety success, E2E failure (320px existing V14.1 missing-photo card height 190.97px vs 180px, job 142399403312). Owner approves quick filters and ranking while keeping V14.1 cards. UI-only direct-main scope: Home fetches existing bounded public API at supported limit 16 per category; filter by normalized address text matching nine existing configured areas (not official commune boundary), photo availability and authenticated favorite IDs; sort recommended, weighted rating, last update, saves; quality-first recommendation with stable per-page seeded tie rotation, photo URL fallback, favorite state sync, filter count scoped to suggestions, reset and full map links with existing region preset. No new data collection or network route. In-flow compact controls do not overlap smart navigation; fix narrow 320px padding/line spacing without replacing cards or raising threshold. New pure helper homeDiscovery.js; nine inline deterministic helper checks passed in code review execution; full app tests not executed here. Existing home E2E adjusted to assert stable IDs because ranking can reorder, added responsive filter, empty/guest and reset checks. Backend home SQL does not select last_verified_at although mapRow exposes it; verified filter and explicit local GPS ranking require separate reviewed PR (outside UI direct-main exception), not claim available in this commit. Full-dataset server filtering and authoritative boundaries remain separate backlog; no production deploy, migration 20261127_400 unchanged, open PRs not modified, P0/Core/WA-005 unchanged. Next check CI/device and review follow-up PR.


## 01/12/2026 GMT+7 — HOLA-P1-138.27 — V14.4 verified and nearby suggestions (PR pending CI)
- Follow-up to frontend main `341fb75567a177e9ef4b4e268199f8f397eb9181`, CI 46578222157 pending at review. Scope includes backend and GPS, so normal PR gate applies, not direct-main UI exception. Add existing places.last_verified_at to bounded public home SQL projection and prefer verified after photo count, preserving PUBLISHED/service-area predicates, cap, shape, auth and all existing fields. No DB migration. Enable verified filter from actual lastVerifiedAt and local Haversine near sorting within fetched suggestions. Explicit sort selection invokes one browser location request; keep coordinates only in mounted component memory, clear on reset/sort change/unmount, ignore stale callbacks, no API/URL/analytics/storage transmission; denied/error falls back to recommended. Three inline distance helper checks passed (near order, null coordinate, zero distance), add backend mocked projection/guard test and E2E verified, permission success/denial, no location request before selection, reset and no GPS API transmission. Full build/CI and real device not yet verified. Current PR pending review/merge; no VPS deploy. Full-dataset filters and official commune boundary remain outside scope; plan/Core/P0/WA-005 unchanged. Next review CI and merge only if green.
