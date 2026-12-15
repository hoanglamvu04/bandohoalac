# HOLA Maps — BẮT BUỘC CHO MỌI CODING AGENT / CHATGPT

**CHỈ ĐẠO CHỦ DỰ ÁN 15/12/2026 — SENTINELX / HOT RELEASE HOLA MAPS:** Đọc [runbook riêng HOLA MAPS](docs/ops/HOLA_MAPS_CHATGPT_SENTINELX_VPS_RUNBOOK.md) trước mọi thao tác VPS. Quy trình ưu tiên: code → GitHub → main → SentinelX triển khai HOT bằng wrapper HOLA MAPS đã được cấp quyền → kiểm tra commit/build/API/website → vá lỗi. Không yêu cầu SSH/máy tính thường lệ, không đợi full CI cho thay đổi thông thường; giữ CI tự động, kiểm tra bắt buộc GitHub, build, kiểm tra schema chỉ đọc, backup/rollback và smoke. Không tự chạy migration/seed, đổi sudoers/allowlist/quyền, Nginx, hay thao tác ứng dụng khác. Chỉ phát hành code đã merge main khi phạm vi phát hành được owner cho phép. Tài liệu thuần không cần deploy. **Hiện trạng:** SentinelX host label `xhub-vps` online, đã kiểm tra HOLA MAPS read-only, nhưng chưa xác nhận wrapper/quyền triển khai HOLA riêng; HOT đang BỊ CHẶN cho tới khi DevOps cấp quyền riêng và kiểm chứng. Không gọi wrapper xhub-agent cho HOLA. Chỉ thị này thay phương thức SSH thủ công trước đây khi đủ điều kiện, không thay các ràng buộc an toàn. Xem runbook cho điều kiện và fallback.

**Trước bất kỳ tác vụ code nào:** mở `LUU_Y_CODE/README.md`, `LUU_Y_CODE/BAO_CAO_TIEN_DO.md`, `LUU_Y_CODE/KE_HOACH_TIEP_THEO.md`, `LUU_Y_CODE/NHAT_KY_CODE.md` và `LUU_Y_CODE/QUY_TAC_CHATGPT.md`. Đây là sổ giao ca chính thức của repository. Nếu tài liệu cũ hơn Git, xác minh Git/CI và cập nhật lại tài liệu.

## Luật bắt buộc

1. Xác minh SHA nhánh `main`, PR mở/đã merge, trạng thái workflow, migration và code trước khi nói dự án đã có/chưa có tính năng.
2. Nhận nhiệm vụ bằng **ID HOLA-P0/P1/P2** trong kế hoạch; hạng mục mới phải thêm ID, phạm vi, phụ thuộc và tiêu chí nghiệm thu.
3. **Mọi PR sửa code** (`backend/`, `frontend/`, `scripts/`, `.github/workflows/`, package) **phải thay đổi cùng lúc ba file**:
   - `LUU_Y_CODE/BAO_CAO_TIEN_DO.md`
   - `LUU_Y_CODE/KE_HOACH_TIEP_THEO.md`
   - `LUU_Y_CODE/NHAT_KY_CODE.md`
   Ghi chính xác trạng thái **PR đang mở** nếu chưa merge; sau merge cập nhật snapshot/commit trong một thay đổi tài liệu tiếp theo. CI kiểm tra tên file được cập nhật trên PR không phải Dependabot.
4. Ghi ngày giờ GMT+7, task, đường dẫn PR/commit, file được đổi, tests PASS/FAIL/SKIP thực sự, blocker và bước tiếp theo. Nhật ký chỉ được nối thêm, không xóa lịch sử.
5. Không ghi `DONE/FULL/PRODUCTION` nếu chưa có bằng chứng đúng cấp độ: mã merge, đã deploy, nghiệm thu VPS là **ba việc khác nhau**.
6. Giữ an toàn: approval trước khi public tin đóng góp/BĐS; RBAC/2FA; consent cho analytics; không lộ PII/GPS/token, thông tin khách hàng, secrets hay dumps. X-HUB WA-005 cần nghiệm thu riêng.
7. Không tự deploy VPS/PM2/Nginx, chạy production seed, xóa dữ liệu hay đổi backup khi chưa có phê duyệt và phương án an toàn.
8. Ưu tiên PR nhỏ, bảo toàn chức năng cũ; kiểm thử PG16/PostGIS + frontend/build/E2E/security tương ứng. CI lỗi phải sửa rồi ghi lại kết quả.

**Điểm kiểm tra đầu tiên:** `LUU_Y_CODE/README.md`. **Hợp đồng triển khai production:** `docs/PUBLIC_LAUNCH_P0_RUNBOOK.md`. **Chi tiết giao ca:** `LUU_Y_CODE/QUY_TAC_CHATGPT.md`.


### Quy trình đưa code lên main nhanh (chủ dự án xác nhận 02/12/2026; thay thế ngoại lệ UI 30/11)

Với các thay đổi frontend và backend thông thường của HOLA Maps, rà soát phạm vi rồi ưu tiên merge/fast-forward `main` ngay, không bắt buộc đợi toàn bộ CI hoặc xin xác nhận từng lần. CI/Security vẫn chạy bình thường; không tắt workflow, không vô hiệu hóa branch protection hay bypass kiểm tra bắt buộc. Ghi rõ commit và trạng thái kiểm thử thực tế, cập nhật đủ ba file bàn giao; nếu phát hiện lỗi sau merge, ghi nhận và ưu tiên sửa. Không merge khi đã biết có lỗi build nghiêm trọng hoặc nguy cơ mất dữ liệu, lộ thông tin, sai phân quyền. Các thay đổi nhạy cảm về migration/database, auth/RBAC, dữ liệu thật, consent/GPS, WA-005 và triển khai production vẫn cần kiểm tra an toàn phù hợp; không tự deploy VPS hoặc chạy migration production. CI PASS, code đã merge và nghiệm thu VPS là các trạng thái riêng.
