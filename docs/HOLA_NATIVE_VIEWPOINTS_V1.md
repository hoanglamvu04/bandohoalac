# Góc nhìn Hòa Lạc — quản trị nội bộ V1 (HOLA-P1-316.01)

Admin → **Quản lý Góc nhìn Hòa Lạc** hoặc Quản lý địa điểm → **Thêm Góc nhìn** (/admin/viewpoints).
Tạo bản nháp, nhập tiêu đề/địa chỉ/câu chuyện/tác giả/ngày chụp/căn cứ quyền ảnh,
chọn vị trí trong vùng phục vụ, lưu, tải ảnh JPG/PNG/WebP, đặt ảnh đại diện, xem trước,
xác nhận quyền công bố và xuất bản. Muốn chỉnh sửa nội dung đã xuất bản, phải ẩn trước.
Bản nháp/ẩn không xuất hiện trên bản đồ, API công khai hoặc đường dẫn media.
Ảnh đã tải có thể xóa riêng khi bản ghi chưa xuất bản, có xác nhận; không có xóa cả hồ sơ.
Phiên bản lạc hậu trả 409: tải lại trước khi ghi.

Dữ liệu native ở native_viewpoints/native_viewpoint_images (migration 470), không sửa
halo_posts/halo_spots/halo_media hoặc places. Public /api/halo/v1/spots hợp nhất hai nguồn
và id native-UUID, detail /spots/native-UUID; /places/:placeId vẫn giữ HALO contract.
API /api/admin/viewpoints và media nháp đòi ADMIN + 2FA hiện hữu; ảnh công khai chỉ được đọc
khi trạng thái PUBLISHED. Ảnh đầu là ảnh đại diện, tối đa 10 ảnh, 20 MB (20 MiB) đầu vào riêng cho mỗi ảnh native, 2 MB
WebP sau cwebp (loại metadata EXIF/GPS). Lưu ảnh đã làm sạch trong PG để nháp không
bị lộ qua thư mục uploads/CDN, đổi lại backup DB tăng kích thước; cần giám sát dung lượng.
Mọi thao tác ghi có audit chỉ ghi event/actor/ID, không ghi căn cứ quyền ảnh.
Không tự tải ảnh URL ngoài hoặc tự xác nhận quyền; không tự động xuất bản.
Mỗi lần tải tối đa 5 ảnh qua UI, backend nhận từng ảnh có giới hạn tốc độ.
Kiểm tra dung lượng ngay ở form và multipart backend; upload khác giữ giới hạn cũ.
Reverse proxy phải cho phép request lớn hơn 20 MiB để tính cả overhead multipart.
Nếu proxy trả 413, báo operator kiểm tra vhost HOLA; không tự sửa proxy. Không cần migration cho 316.02.
Khung kéo bản đồ Admin được cô lập CSS khỏi trang picker toàn màn hình; mở bản đồ không tự điền tọa độ mặc định.
Ảnh HALO đồng bộ: thử URL stable ở halohola.xspace.vn, fallback halohola.vn nếu lỗi;
nếu cả hai không tải được hiện biểu tượng ảnh, không tạo ảnh giả. Chưa xác minh upstream live.

Triển khai: cần CI PostGIS/build/E2E/Security; backup + xác nhận schema 470 và cwebp bởi
operator trước khi phát hành; không tự chạy migration. Nếu schema chưa có, phần public
HALO cũ tiếp tục đọc, Admin native trả 503. SentinelX deploy chỉ wrapper HOLA được duyệt.
Test nghiệm thu trên VPS: tạo nháp không public, upload ảnh hợp lệ + ảnh không hợp lệ,
chọn vị trí, xuất bản đúng nguồn HOLA MAPS, mở ảnh/chi tiết, ẩn và kiểm tra URL ảnh 404,
HALO sync cũ giữ nguyên, mobile 390px và desktop. Không cần giả dữ liệu production.
