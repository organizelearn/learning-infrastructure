# So sánh nơi chạy Study Hub

> Đề xuất · Rà soát 26/12/2026 · Chưa tạo tài khoản, chưa cấp tài nguyên, chưa chọn
> Căn cứ từ trang chính thức của từng dịch vụ đọc ngày 26/12/2026 và phép đo trên máy phát triển. Ô ghi **Chưa rõ** là trang không nói, **Chưa đo** là cần tài khoản thật mới thử được. Đọc lại trước khi đăng ký vì gói có thể đổi.

## Điều kiện loại

Ứng dụng cần Node chạy liên tục hoặc theo yêu cầu, PostgreSQL có `unaccent` và `pg_trgm`, HTTPS cho cookie phiên, và chỗ lưu tệp bền nếu bật tải tệp lên. Phương án bị loại khi phải thêm thẻ mà không khóa được chi phí ở phía nhà cung cấp.

## Bốn phương án

| Tiêu chí | A · Vercel Hobby và Neon Free | B · Render, Fly.io hoặc Cloudflare với Neon hoặc Supabase Free | C · VPS chạy Docker Compose và Caddy | D · Máy ở nhà, LAN hoặc Tailscale |
| --- | --- | --- | --- | --- |
| Cần thẻ | Neon không cần [1]. Vercel **chưa rõ** [2] | Neon không cần. Fly.io cần thẻ để dùng quá 7 ngày đầu [3]. Render và Supabase **chưa rõ** [4], [5] | Trả tiền hằng tháng, thường cần thẻ hoặc PayPal | Tailscale Personal 0 đồng [6], thẻ **chưa rõ**. LAN không cần |
| Khóa cứng khi hết hạn mức | Neon tạm dừng compute khi hết 100 CU-giờ hoặc 5 GB egress, chặn ghi khi quá 1 GB, không xóa dữ liệu [1]. Vercel có thể tạm dừng nhóm và không tự mở lại [2] | Render dừng dịch vụ nếu chưa gắn thẻ, **tính tiền** nếu đã gắn [4]. Fly.io không nêu trần chi [3]. Cloudflare Free trả lỗi 1027 khi quá 100.000 lượt mỗi ngày [7] | Giá cố định, trừ băng thông vượt gói tùy nơi bán | Không có hóa đơn |
| `unaccent`, `pg_trgm` | Neon có cả hai trên PG17 [8] | Neon có. Supabase ghi hơn 50 extension nhưng trang đọc được không nêu tên hai mục này, **cần thử** [9] | Có, đã chạy với PostgreSQL 17.12 | Có, đã chạy với PostgreSQL 17.12 |
| Kết nối Prisma | Compute 0,25 CU có 112 kết nối, khoảng 105 dùng được. Pooler nhận tới 10.000 ở chế độ transaction [10]. Migration đi đường trực tiếp qua `DIRECT_URL` | Supabase nối trực tiếp chỉ có IPv6 trên gói Free, mạng IPv4 phải qua pooler [11]. Hyperdrive Free khoảng 20 kết nối gốc [12] | Một tiến trình, mặc định 10 kết nối [13] | Như C |
| Khởi động nguội | Neon ngủ sau 5 phút, không tắt được [1]. Thời gian đánh thức **chưa đo** | Render ngủ sau 15 phút, thức khoảng một phút [4]. Supabase dừng dự án sau một tuần không dùng [5] | Không ngủ | Không ngủ khi máy bật. Máy tắt là mất web |
| Độ trễ p95 | **Chưa đo** | **Chưa đo** | **Chưa đo** | Trên loopback, xem [phép đo](#phép-đo-trên-máy-phát-triển) |
| Lưu tệp tải lên | Không có đĩa bền, phải thêm R2 | Render Free mất tệp khi ngủ và không gắn đĩa [4]. Cloudflare cũng cần R2 | Volume trên máy chủ | Ổ đĩa của máy |
| Sao lưu ra ngoài | Lịch sử Neon Free 6 giờ [1], không thay được bản sao riêng. Dùng `npm run export` | Supabase Free không có sao lưu tự động [5]. PostgreSQL miễn phí của Render hết hạn sau 30 ngày và không sao lưu [4], không dùng | `export` rồi chép khỏi máy chủ | `export` rồi chép sang ổ khác |
| Dùng khi laptop tắt | Có | Có | Có | Không |
| Việc phải tự làm | Ít | Vừa, hai nhà cung cấp | Vá hệ điều hành, tường lửa, Caddy, theo dõi đĩa | Giữ máy bật, cập nhật Tailscale |

Cloudflare Workers Free chỉ cho 10 ms CPU mỗi yêu cầu [7]. Băm mật khẩu và dựng trang của ứng dụng khó nằm trong mức đó, và Containers cần gói trả tiền [14]. Vì vậy không thử Cloudflare trước.

## Phép đo trên máy phát triển

Chạy ngày 26/12/2026 với bản build standalone, PostgreSQL 17.12, tài khoản `runtime` bị giới hạn quyền và 5.000 mục thư viện giả. Mọi yêu cầu đi qua loopback nên đây là mức nền của ứng dụng, không phải dự báo trên cloud.

| Phép đo | p50 | p95 |
| --- | --- | --- |
| `/api/study` với 14 bài, 120 lượt | 8 ms | 13 ms |
| Trang Tài liệu với 5.000 mục, 120 lượt | 159 ms | 182 ms |
| Từ lúc chạy `node server.js` tới trang đăng nhập đầu tiên | 2,3 giây | một lần đo |

Trang Tài liệu với 5.000 mục nặng khoảng 2,2 MB trước khi nén vì gửi toàn bộ danh sách. Trên gói có trần egress, nên phân trang trước khi thư viện lớn tới mức này. Ứng dụng hiện lọc danh sách trên trình duyệt. Hàm tìm kiếm có `unaccent` và `pg_trgm` đã nằm trong migration nhưng chưa có truy vấn nào dùng, nên chưa có số đo tìm kiếm phía máy chủ.

[Biên bản diễn tập](rehearsals/) ghi thời gian khôi phục.

## Khuyến nghị

1. **Dùng D ngay** để học trên laptop. Không tốn tiền, không gửi dữ liệu đi đâu. Phương án này chưa đạt mục tiêu học trên điện thoại khi laptop tắt.
2. **Thử A với dữ liệu giả** nếu trang đăng ký Vercel không đòi thẻ. Giữ tải tệp ở trạng thái khóa bằng cách để trống `STUDY_FILES_LIMIT_MB`.
3. **Chọn C** nếu chấp nhận một khoản cố định mỗi tháng và cần lưu tệp. Giá VPS vừa đổi nhiều trong năm 2026, xem lại trước khi mua.

Quyết định thuộc chủ dự án. [ADR-001](https://github.com/organizelearn/learning-platform/blob/main/docs/architecture/decisions/001-backend.md) giữ trạng thái chờ tới khi có bằng chứng cho các ô **Chưa đo** của phương án được chọn, ghi theo [mẫu biên bản phát hành](release-record-template.md).

## Nguồn

1. [Neon pricing](https://neon.com/pricing)
2. [Vercel Hobby](https://vercel.com/docs/plans/hobby) và [fair use](https://vercel.com/docs/limits/fair-use-guidelines)
3. [Fly.io pricing](https://docs.fly.io/about/pricing)
4. [Render free](https://render.com/docs/free)
5. [Supabase pricing](https://supabase.com/pricing)
6. [Tailscale pricing](https://tailscale.com/pricing)
7. [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
8. [Neon extensions](https://neon.com/docs/extensions/pg-extensions)
9. [Supabase extensions](https://supabase.com/docs/guides/database/extensions)
10. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)
11. [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
12. [Hyperdrive limits](https://developers.cloudflare.com/hyperdrive/platform/limits/)
13. [Prisma connection pool](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool)
14. [Cloudflare Containers pricing](https://developers.cloudflare.com/containers/pricing/)
