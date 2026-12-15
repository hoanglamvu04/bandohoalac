# HOLA MAPS — GitHub → SentinelX → VPS HOT (15/12/2026)

ID HOLA-P1-315.01. Quy trình owner yêu cầu; đọc cùng AGENTS.md, LUU_Y_CODE và PUBLIC_LAUNCH_P0_RUNBOOK.md. Phạm vi duy nhất: hoanglamvu04/bandohoalac, origin/main, /var/www/bandohoalac, https://maps.dothihoalac.vn. Không suy rộng quyền X-HUB hay website khác.

## 1. Hiện trạng đã kiểm chứng và blocker

Kiểm tra trực tiếp bằng SentinelX ngày 15/12/2026 (không lấy làm bằng chứng vĩnh viễn):
- Label host xhub-vps online, operational=true; gói Free 1/1 host. Cùng máy có checkout HOLA MAPS /var/www/bandohoalac. Không đổi label và không đăng ký thêm host.
- HTTPS /, /map, /api/health, /api/ready đều 200. Đây là kiểm tra sống, không xác nhận version runtime, schema hoặc nghiệp vụ.
- GitHub main tại lúc kiểm tra: 14af7ca3667f350df27c2016d36034f5b2b24b42; không xác minh AI V3 đã chạy production.
- Không phát hiện wrapper HOLA trong các tên kiểm tra /usr/local/sbin/hola-maps-agent, holamaps-agent, hola-agent, bandohoalac-agent; sudo -n -l không thấy rule HOLA-specific. Chưa có bằng chứng được cấp quyền deploy.
- X-HUB có wrapper riêng xhub-agent, tuyệt đối không dùng cho HOLA.
- Trạng thái: READ-ONLY khả dụng; HOT DEPLOY BLOCKED. Lần này chỉ sửa docs, không build/migrate/reload/đổi quyền hoặc deploy.

## 2. Quy trình HOT mặc định cho thay đổi thông thường

Khi owner yêu cầu phát hành: code trên GitHub → main → kiểm tra host/quyền/scope → gọi đúng wrapper HOLA được duyệt → xác minh build, SHA runtime, API, website → vá lỗi qua GitHub nếu cần. Không đợi toàn bộ suite CI trước mỗi sửa thông thường; CI và Security tự chạy như trước, không tắt workflow, bypass branch protection hay merge lỗi nghiêm trọng đã biết. Ghi rõ CI PASS/FAIL/PENDING/NOT_RUN theo thực tế. Không tự phát hành PR chưa merge; chỉ tài liệu không cần deploy.

Không bỏ build, schema compatibility chỉ đọc, backup và rollback. Khi DB/migration/RBAC/PII hoặc thay đổi nhạy cảm cần kiểm tra thích hợp, phê duyệt riêng. HOT không tự chạy migration/DDL, seed, thay quyền, cài cron, sửa Nginx, đọc backend/.env, token, dump hay khởi động lại site khác. Nếu schema thiếu hoặc build/startup lỗi thì STOP, rollback đúng HOLA nếu đã chuyển bản, báo lỗi. Không dùng reset --hard, chmod/chown diện rộng, sudo tùy ý hay sửa source live thay cho Git.

## 3. Điều kiện cần provision một lần (chưa thực hiện)

DevOps/owner xác nhận tên wrapper HOLA, user vận hành, đúng checkout/origin, tài khoản chạy backend, process PM2 duy nhất theo pm_cwd/pm_exec_path, release layout và schema ledger. Không mặc định PM2 ID 1, không pm2 reload all. Hợp đồng đề xuất: /usr/local/sbin/hola-maps-agent với 3 action cố định status, fetch, deploy (tên đề xuất, CHƯA được cài/cấp quyền). Nếu có wrapper hiện hữu đã được duyệt, ghi path và contract thực tế thay cho đề xuất. Chỉ người quản trị có thẩm quyền mới cài/đánh giá wrapper và cấp quyền. ChatGPT không tự sửa sudoers, allowlist hoặc quyền filesystem để mở đường.

Wrapper phải nằm ở path tin cậy, thuộc quản trị, không cho agent sửa hoặc truyền lệnh/path tùy ý; phân tách user build/runtime không đặc quyền, không chạy mã/npm từ Git dưới root; pin repo, action và app. Kiểm tra clean/locked release, exact origin/main SHA; không ghi đè uploads, env, tiles, backups hay dữ liệu. Xác minh migration ledger bằng tài khoản/transaction read-only; db:migrate:plan là replay plan chứ không chứng minh đã áp dụng migration. Dừng nếu thiếu migration, không chạy thay. Build trong staging, cài dependency khi cần, giữ artifact/runtime rollback, backup phù hợp, switch an toàn và reload đúng HOLA app; khi health thất bại rollback về bản trước. Đối chiếu SHA frontend/backend với main bằng cơ chế version tin cậy đã provision, không suy từ git checkout HEAD. Báo mã thoát, commit, build, rollback và trạng thái API/site. Không ghi thông tin bí mật vào output. Tách rõ schema check khỏi migration.

Nghiệm thu quyền tối thiểu: wrapper status read-only thành công; xác nhận hợp đồng fetch/deploy và isolation đúng HOLA, không cấp sudo rộng; test build/release và rollback trên phạm vi được duyệt; kiểm tra runtime SHA và HTTPS. Chỉ sau khi ghi bằng chứng nghiệm thu mới chuyển trạng thái HOT ENABLED trong LUU_Y_CODE.

## 4. Thao tác ChatGPT ngay bây giờ

1. Đọc AGENTS, runbook này và LUU_Y_CODE; xác minh GitHub main/PR/CI. Gọi SentinelX sentinel_list_hosts và lấy host_id của label xhub-vps khi operational=true. Nếu không thấy host/connector, báo lý do; không tạo enrollment mới.
2. Dùng sentinel_script_run (bash, sudo=false) cho các phép kiểm tra read-only đã được phép; ví dụ lệnh dưới. Không đọc file bí mật, không quét website khác. Kết quả HTTP không phải version hoặc acceptance.

```bash
set -eu
test -d /var/www/bandohoalac
for path in / /map /api/health /api/ready; do
  printf '%s ' "$path"
  curl -sS -o /dev/null -w 'http=%{http_code}\n' --max-time 10 "https://maps.dothihoalac.vn$path"
done
```

3. Nếu chưa xác nhận wrapper HOLA và quyền thực thi, dừng trước mọi deploy. Không gọi sudo xhub-agent, không chạy git/npm/PM2 trực tiếp lên worktree bằng sentinelx hoặc tìm cách bypass. Chỉ yêu cầu hỗ trợ quản trị một lần khi cần provision; SSH là fallback cuối cùng nếu thật sự cần.
4. Sau khi provision và xác minh: gọi đúng status/fetch/deploy wrapper theo contract thực tế đã ghi, không truyền script tùy ý; chỉ deploy khi owner yêu cầu hoặc nhiệm vụ được cho phép phát hành. Với job lâu có thể dùng background job của SentinelX và đọc notifications/job exit code; không chạy lại song song, không hứa thành công trước khi xác nhận. Nếu kết thúc lượt chưa có kết quả, ghi rõ chưa xác minh và job id.
5. Sau deploy kiểm tra exact SHA build và runtime, API health/readiness (200, ok và database up), / và /map (200), đúng PM2 HOLA, log lỗi không chứa bí mật; có thể dùng scripts/release-smoke.mjs với HTTPS origin HOLA để kiểm tra ẩn liên hệ, auth và SEO mà không in body. Không chạy full suite nếu không cần; smoke/readiness không thay E2E có đăng nhập. Ghi kết quả và rollback nếu lỗi; vá trên GitHub rồi phát hành lại.

## 5. Báo cáo và bàn giao

Ghi rõ main SHA, deployed SHA (hoặc chưa xác minh), phạm vi, build/exit code, CI/Security thực tế, API health/ready, website, rollback, các bài kiểm thử chưa chạy và blocker. Cập nhật BAO_CAO_TIEN_DO, KE_HOACH_TIEP_THEO, NHAT_KY_CODE. Nếu mất kết nối, ghi nguyên nhân cụ thể. Không coi docs-only commit là runtime deploy. Mọi sửa đổi production ngoài HOLA phải được yêu cầu và phê duyệt riêng.
