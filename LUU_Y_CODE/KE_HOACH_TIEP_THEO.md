# KẾ HOẠCH CODE TIẾP THEO — HOLA Maps

> **Rà soát:** 16:57 25/11/2026 GMT+7, `main` `c02640c9ec5399c003f3e1a7fd9115921e5a25d5` sau [PR #113](https://github.com/hoanglamvu04/bandohoalac/pull/113).


## 16:04 27/11/2026 GMT+7 — HOLA Core Intelligence V2: mở roadmap kỹ thuật (tài liệu, chưa code)

- Baseline xác minh `main` `526f774f7a721ff45906dd64de49c74e3e23625d`; PR #143 đã merge vào commit này. Các 7 đợt trước đã có code merge; không xác nhận đã nghiệm thu production. Người dùng báo trải nghiệm có vẻ OK, chưa có log smoke/backup/restore/load/device để xác nhận.
- Lập [ROADMAP_CORE_INTELLIGENCE_V2.md](ROADMAP_CORE_INTELLIGENCE_V2.md): 10 đợt, 60 ID con, phạm vi, phụ thuộc, nghiệm thu, P0 gates. Trạng thái mới CHUA_LAM; nền chức năng cũ cần đối chiếu, không làm lại.
- Thứ tự nền tảng 1→2→3→10, sau đó 4→5→6→7→8→9. Không đổi stack hoặc tự cài Redis/microservices; 90% backend/DB/thuật toán/test, 10% admin cần thiết.
- Docs-only PR đang được tạo; không sửa ứng dụng/schema/workflow, không chạy migration, seed, triển khai hay đo load. CI của PR tài liệu cần xác minh trước merge. WA-005 #92 và P0 blockers cũ giữ nguyên; không coi tất cả backlog đã hoàn thành.

| Đợt | ID | Phạm vi | Trạng thái V2 |
|---|---|---|---|
| 1 | HOLA-P1-301 | Database Intelligence | CHUA_LAM |
| 2 | HOLA-P1-302 | Backend Performance Engine | CHUA_LAM |
| 3 | HOLA-P1-303 | Background Job Engine | CHUA_LAM |
| 4 | HOLA-P1-304 | HOLA Search Engine V7 | CHUA_LAM |
| 5 | HOLA-P1-305 | HOLA Ranking Engine | CHUA_LAM |
| 6 | HOLA-P1-306 | Geospatial Intelligence | CHUA_LAM |
| 7 | HOLA-P1-307 | Data Trust Engine V7 | CHUA_LAM |
| 8 | HOLA-P1-308 | Housing Core V3 | CHUA_LAM |
| 9 | HOLA-P1-309 | Real Estate Market Intelligence | CHUA_LAM |
| 10 | HOLA-P0-310 | System Governance & Integration | CHUA_LAM |

**Việc tiếp theo:** HOLA-P1-301.01 — audit database/migration/index/constraints; ghi baseline và blocker staging trước tối ưu. 60 hạng mục chi tiết và cổng nghiệm thu ở roadmap V2.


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


## Quy ước

- Mỗi hạng mục có **ID ổn định**, phạm vi, tiêu chí nghiệm thu, blocker và trạng thái.
- Ưu tiên **P0** = chặn rủi ro/sẵn sàng public; **P1** = hoàn thiện luồng sản phẩm; **P2** = tối ưu/tăng trưởng.
- Trạng thái dùng chung: `CHUA_LAM`, `DANG_LAM`, `CHO_DUYET`, `DA_MERGE_CHUA_DEPLOY`, `DA_DEPLOY_CHUA_NGHIEM_THU`, `DA_NGHIEM_THU`.
- **Không có hạn chót tự suy đoán.** Mỗi phiên nhận việc phải chọn ID và ghi rõ cái gì sẽ làm, cái gì không làm.

## Nhiệm vụ tài liệu đang thực hiện

| ID | Trạng thái tại thời điểm ghi | Kết quả mong đợi |
|---|---|---|
| HOLA-DOC-001 | ĐÃ MERGE — [PR #106](https://github.com/hoanglamvu04/bandohoalac/pull/106), CI PASS | Tiếp tục duy trì nhật ký và kế hoạch ở mỗi PR sửa code; kiểm tra định kỳ PR code có cập nhật ba file |

## P0 — Cổng an toàn và ra mắt

| ID | Trạng thái | Việc cần làm tiếp | Điều kiện hoàn thành |
|---|---|---|---|
| HOLA-P0-001 | CHUA_LAM (cần quyền VPS) | Audit backup offsite, checksum và restore drill độc lập; đối chiếu PostgreSQL 16, Cloudinary/local media | Có log thực tế + bằng chứng restore test, không tác động DB production |
| HOLA-P0-002 | CHUA_LAM (cần thiết bị/hạ tầng thật) | Nghiệm thu Nginx/TLS, PM2, API, cron, mobile Android/iOS, 3G/4G và Web Vitals | Checklist runbook hoàn tất, rủi ro P0 được xử lý và có người duyệt |
| HOLA-P0-003 | CHO_DUYET | Rà WA-005 PR #92 và hợp đồng X-HUB; chỉ merge khi X-HUB chấp thuận dữ liệu/phân quyền/consent | PR đạt CI + nghiệm thu nguồn/đích, không có PII/GPS/token đưa ra frontend |
| HOLA-P0-004 | DA_MERGE_CHUA_DEPLOY #108/#120 (preflight); CHỜ DỮ LIỆU THẬT issue #115 | CLI và Admin dùng cùng điều kiện kiểm toán BĐS công khai. Kiểm toán dữ liệu thật chờ ảnh kết quả từ chủ dự án sau khi chạy [lệnh trong runbook](../docs/PUBLIC_LAUNCH_P0_RUNBOOK.md#kiểm-toán-tiện-ích-và-bđs-trên-bản-sao-postgresql) | Ghi số tổng hợp trên bản sao; rà quyền ảnh, tin hết hạn, thiếu liên hệ và giá/diện tích |
| HOLA-P0-005 | DA_MERGE_CHUA_DEPLOY #120 (cron); vẫn rà bảo mật PR #54/#57 trong issue #116 | Sửa legacy cron installer fail closed; kiểm thử giả lập, rà upload/WebP; đối chiếu PR #54/#57 trên main, không merge nguyên trạng | CI/Security PASS, backlog phần còn lại và VPS chưa nghiệm thu được ghi rõ |
| HOLA-OPS-118 | CHO_QUAN_TRI_VIEN — issue #118 | Bật bảo vệ `main` trong GitHub Settings theo `docs/MAIN_BRANCH_PROTECTION_OPERATOR.md` | Có bằng chứng Ruleset active và branch protected; **chưa được bật bằng mã nguồn** |

## P1 — Hoàn thiện các phần sản phẩm chưa nghiệm thu full

| ID | Sprint | Trạng thái | Việc tiếp theo và tiêu chí nghiệm thu |
|---|---|---|---|
| HOLA-P1-101 | 6 | CHUA_LAM | Đo số mẫu theo loại/vùng từ dữ liệu thật, giữ cảnh báo giá chào; không suy ra giá giao dịch khi thiếu dữ liệu |
| HOLA-P1-102 | 7 | DA_MERGE_CHUA_DEPLOY #113/#120 (cluster WebGL); CHỜ TEST MOBILE THẬT issue #117 | Đợt tiếp theo đo P95, cụm ghim và thao tác Android/iOS thật trên mạng chậm và vùng dày dữ liệu. |
| HOLA-P1-103 | 8 | CHUA_LAM | Kiểm thử từ đăng tin→duyệt→ghim→liên hệ→tạm ẩn→đã giao dịch→báo nghi vấn; không cấp quyền tự xuất bản |
| HOLA-P1-104 | 9 | DA_MERGE_CHUA_DEPLOY — [PR #109](https://github.com/hoanglamvu04/bandohoalac/pull/109), 9 checks PASS | Đưa tiện ích vào trang chi tiết BĐS, chọn 500 m/1 km/2 km, kết quả POI công khai, loading/error/retry, Playwright mobile; tiếp theo đo độ phủ theo khu và chỉ tính thời gian di chuyển khi có routing thật được xác minh |
| HOLA-P1-109 | 9 | DA_MERGE_CHUA_DEPLOY — [PR #111](https://github.com/hoanglamvu04/bandohoalac/pull/111), 9/9 checks PASS | Hiện bằng chứng POI trong 8 nhóm trên trang chi tiết và đo số tin có POI/xác minh gần đây theo khu phục vụ trong 1 km. Kiểm toán dữ liệu thật chờ chủ dự án chạy [lệnh trong runbook](../docs/PUBLIC_LAUNCH_P0_RUNBOOK.md#kiểm-toán-tiện-ích-và-bđs-trên-bản-sao-postgresql) trên bản sao chỉ đọc. Routing chỉ triển khai khi có nguồn được xác minh. |
| HOLA-P1-112 | Housing UX & contact | DA_MERGE_CHUA_DEPLOY — [PR #126](https://github.com/hoanglamvu04/bandohoalac/pull/126), 9/9 CI/Security PASS | Ghim giá bán/thuê trong MapLibre, click mở thẻ BĐS; API liên hệ riêng sau đăng nhập và click, không lộ phone/Zalo trên API công khai; giới hạn rate, test 401/demo/expired, Playwright, build và Security. Sau merge chờ deploy và QA trên web thật. |
| HOLA-P1-111 | DEMO live | DANG_LAM — `feat/production-optin-thachthat-demo-20261126` | Cho phép admin seed 30 tin DEMO trên DB live bằng 2 xác nhận; giữ nhãn DEMO, noindex, không dùng giá giả làm phân vị. Kiểm thử + CI; chỉ chạy VPS sau backup đã kiểm tra. |
| HOLA-P1-110 | QA DEMO | DANG_LAM — nhánh `feat/p1-110-thach-that-demo-30-20261126` | Seed 30 BĐS mô phỏng vùng Thạch Thất cũ (15 phòng trọ, 15 loại khác), 120 ảnh Unsplash; có giá, diện tích, tiện ích, source DEMO; idempotent, clean riêng; CLI từ chối production, test PG16/PostGIS/CI; sau merge chỉ staging chạy thật, kiểm tra ảnh và map |
| HOLA-P1-105 | 10 | CHUA_LAM | Rà thực tế kết quả Data Trust V5, false positive trùng tin và khả năng Admin giải quyết backlog |
| HOLA-P1-106 | 11–12 | CHUA_LAM | Kiểm thử CTV và Partner từ đăng ký, RBAC, duyệt, xác minh, báo cáo, quyền sở hữu; kiểm tra dữ liệu của từng tổ chức |
| HOLA-P1-107 | 13 | CHUA_LAM | Audit sitemap/index/canonical, trang địa phương, ảnh quyền sử dụng; chỉ xuất bản trang SEO đạt điều kiện dữ liệu thật |
| HOLA-P1-108 | 15–16 | CHUA_LAM | Đo P95 API, tải đồng thời, memory cache theo instance, lỗi mạng; tạo ngân sách hiệu năng và kiểm thử hồi quy |

## P2 — Tăng trưởng, quan sát và vận hành dài hạn

| ID | Trạng thái | Mục tiêu |
|---|---|---|
| HOLA-P2-201 | CHUA_LAM | Thiết kế phân tích hiệu quả hành trình BĐS có consent, ẩn danh, chính sách giữ dữ liệu; không âm thầm thu thập PII |
| HOLA-P2-202 | CHUA_LAM | Theo dõi lỗi vận hành, backup/restore định kỳ, dashboard gọn, cảnh báo có người chịu trách nhiệm |
| HOLA-P2-203 | CHUA_LAM | Đánh giá UX, nội dung địa phương, cộng tác viên/đối tác dựa trên phản hồi thật; không thay số liệu bằng dữ liệu giả |

## Lưu ý thực hiện ngày 25/11/2026 — P1-104

Đã merge **tiện ích quanh BĐS ngay ở trang chi tiết** tại [PR #109](https://github.com/hoanglamvu04/bandohoalac/pull/109), SHA `d55f50d5f21d207a2e10d093576018be0ac43f8f`, 9 PR checks PASS. Chưa triển khai hay nghiệm thu VPS. Tiêu chí code: có nút gọi API theo yêu cầu, danh mục, bán kính, lỗi/retry, giao diện mobile, không lấy GPS và không coi khoảng cách thẳng là đường đi. Sau khi CI đạt/merge cần cập nhật trạng thái thực tế vào cả ba file. **Việc tiếp:** HOLA-P1-109 khảo sát dữ liệu thiếu theo xã/khu, mở rộng POI; HOLA-P0-002 thử Android/iOS thật và kiểm chứng VPS; chỉ ước tính thời gian di chuyển khi có routing hợp lệ. HOLA-P0-004 hiện có PR #108 riêng, không làm trùng.

## Nhiệm vụ điều phối 26/11/2026 — P0-004 và P1-102

- **P0-004/#115:** preflight role và transaction read-only đã merge [PR #120](https://github.com/hoanglamvu04/bandohoalac/pull/120). Sau CI/merge vẫn **CHỜ** người vận hành xác minh bản sao độc lập và gửi hai bảng tổng hợp BĐS/POI; không ghi production READY.
- **P1-102/#117:** cluster WebGL và test ghim dày trên mobile giả lập đã merge PR #120. Sau CI/merge cần Android Chrome + iOS Safari trên thiết bị thật, mạng chậm, đo P50/P95 thật và kiểm tra ghim/camera.
- **P0-005/#116:** code cron đã merge qua #120. PR #119 được đóng vì trùng nội dung, không merge riêng; tiếp tục triage draft #54/#57, không merge nguyên trạng.
- **OPS/#118:** cần quản trị viên bật protection/ruleset; CI không thay thế việc này.
- **P0-003:** WA-005 #92 tiếp tục chờ nghiệm thu, không tự merge/bật.

## Trạng thái điều phối sau merge 26/11/2026

- **Đã merge code cả ba đợt:** PR #120 `086c91ac5e543a983da8e444a4709d19e1e13aeb`. Đây là code + CI, **chưa deploy VPS hoặc public launch acceptance**.
- **Blocker P0:** #115 cần bản sao PostgreSQL **độc lập** và tài khoản chỉ đọc, #118 GitHub admin bật protection, P0-001 backup offsite/restore, P0-003 WA-005 chờ phê duyệt.
- **Blocker P1:** #117 Android/iOS thật và P50/P95 mạng chậm. Không lấy Playwright synthetic làm chứng nhận thiết bị thật.
- **Triage còn lại:** issue #116 kiểm tra PR #54/#57, giữ lại phần thực sự chưa có trên main; xử lý từng PR với test riêng.

## 26/11/2026 — HOLA-P1-110: DEMO QA Thạch Thất cũ

**Mục tiêu code:** fixture 30 tin / 15 phòng trọ, 4 ảnh minh họa mỗi tin, giá/diện tích/phòng trống rõ, không chứa dữ liệu bất động sản hoặc điện thoại thật. Seed + clean theo namespace, idempotent, có xác nhận và từ chối DB production. Nhánh `feat/p1-110-thach-that-demo-30-20261126` chờ CI.

**Phụ thuộc ngoài repo:** cần người vận hành tạo database test/staging đã migrate, chạy CLI và kiểm tra 120 URL hình bên ngoài trên UI. Không được dùng demo trong báo cáo độ phủ thật, SEO hoặc production. Sau đó kiểm thử filter giá, 15 room rental, gallery và xóa demo không mất dữ liệu thật. Các P0/#115/#118/WA-005 vẫn giữ nguyên.

## Ưu tiên HOLA-P1-112 (26/11/2026 GMT+7)

- **Code:** giá hiện ngay trên ghim BĐS, giữ cụm ở zoom thấp; số liên hệ chỉ lấy sau login và thao tác chủ động. Liên hệ DEMO ghi rõ không có số thật.
- **Bảo mật:** các API công khai phải ẩn phone/Zalo của BĐS; không chỉ dùng che chữ ở frontend. Hạn mức reveal theo tài khoản; không log/analytics số.
- **Nghiệm thu code:** PR #126 đã merge `9880919a514d36b0855cc44c979cb8356ac8220c`, 9/9 CI/Security PASS. **Chưa nghiệm thu VPS:** cần pull/build/reload đúng backend và kiểm tra 401 khi ẩn danh, số không có trong public JSON. Backlog: xác minh chủ nhà/môi giới thật, chi phí vào ở, lịch hẹn xem và routing.
- **Giữ nguyên:** WA-005 #92 chờ duyệt, P0 backup/restore và mobile Android/iOS chưa nghiệm thu.

## Công việc gần nhất được ưu tiên

1. **HOLA-P0-003:** làm rõ các bước nghiệm thu còn thiếu của WA-005, giữ PR #92 ở trạng thái chờ nếu chưa có phê duyệt.
2. **HOLA-P0-001 / 002:** chuẩn bị checklist, thu bằng chứng VPS thật trước khi tuyên bố đã public-ready.
3. **HOLA-P0-004 / 005:** xử lý dữ liệu công khai có rủi ro và các PR bảo mật đang mở.
4. Sau P0, chọn từng hạng mục P1 có tiêu chí nghiệm thu thực tế, không triển khai “full” chỉ dựa vào tên Sprint.

### Cách cập nhật kế hoạch

Khi bắt đầu task: gắn ID, đổi sang `DANG_LAM` và ghi PR/dự kiến kiểm thử. Sau code: cập nhật nội dung đã làm, trở ngại, thứ tự ưu tiên, bước tiếp. Khi PR chưa merge **không đổi thành đã merge**. Sau merge phải có phiên cập nhật lại cùng bằng chứng.

**Việc tiếp của HOLA-P1-109:** chạy báo cáo trên bản sao PostgreSQL được cấp quyền, rà nhóm và khu có ít quan sát, đối chiếu với nguồn POI độc lập trước khi kết luận độ phủ thực tế.

## 27/11/2026 — HOLA Housing P1 tiếp theo

| ID | Trạng thái | Tiêu chí |
|---|---|---|
| HOLA-P1-113 | DA_MERGE_CHUA_DEPLOY #128 (9/9 PASS) | Calculator giá thuê/cọc/điện/nước/xe, không đánh đồng giá chưa biết với 0; mobile, test tính toán. |
| HOLA-P1-114 | DA_MERGE_CHUA_DEPLOY #128 (vai trò tự khai) | Vai trò người đăng tự khai, qua moderation; không tự cấp xác minh chủ sở hữu. Hồ sơ xác minh đầy đủ cần quy trình bằng chứng riêng. |
| HOLA-P1-115 | DANG_LAM | API, UI lịch xem, requester/owner, trạng thái, chống spam, PG + Playwright; chờ CI. |
| HOLA-P1-116 | DANG_LAM | Tin mới + cập nhật room count khi gia hạn, 0 = FULL; hủy lịch tương lai; chờ CI. |
| HOLA-P1-117 | DANG_LAM | Danh sách lịch khách tới tin của tôi/lịch tôi gửi, trạng thái và RBAC. |
| HOLA-P1-118 | DANG_LAM | Metrics first-party opt-in, 30 ngày, retention 90 ngày; lịch xem/lead #129, rate-limit và kiểm thử; WA-005 không thay đổi. |

Các mục P1 trước đây và P0 blockers giữ nguyên; không coi việc merge các module mới là nghiệm thu toàn bộ P1.

| HOLA-P1-119 | DANG_LAM | Đặc điểm BĐS, history, similar, compare; migration 340; CI và nghiệm thu thật trước hoàn thành. |

| HOLA-P1-120 | DANG_LAM | Parser, subtype/furnishing, market grid + monthly snapshots, dòng tiền; chờ CI + cron thực tế. |
| HOLA-P2-121 | DANG_LAM | Lưu góc nhìn/layers local, không GPS/đồng bộ; chờ CI. |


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


## HOLA-P1-135 — Desktop header V4 (27/11/2026 GMT+7)
| ID | Trạng thái | Phạm vi | Tiêu chí nghiệm thu |
|---|---|---|---|
| HOLA-P1-135 | DANG_LAM — nhánh `fix/desktop-header-v4-20261127` | Header desktop 72px, logo trái, menu chữ một dòng, Đối tác, nút Đóng góp viền/Đăng tin BĐS xanh, More compact, giữ mobile và map safe-area | CI build/E2E/Security xanh; 761/800/980/1024/1180/1280/1440/1920px không chồng lấn; More accessible; test map/mobile và đối chiếu ảnh màn hình thật trước nghiệm thu. |
- Không thay đổi WA-005, dữ liệu, backend hoặc ưu tiên P0. Chưa deploy VPS.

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
