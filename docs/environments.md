# Hồ sơ môi trường và kiểm soát chi phí

> Đề xuất · Rà soát 26/12/2026 · Phương án vận hành, chưa cấp tài nguyên
> Căn cứ từ [khảo sát](https://github.com/organizelearn/learning-platform/blob/main/docs/current-state.md), [ADR-001](https://github.com/organizelearn/learning-platform/blob/main/docs/architecture/decisions/001-backend.md) và nguồn chính thức bên dưới. Cập nhật khi đổi gói, hạn mức, quyền, dịch vụ hoặc trước mỗi lần phát hành.

## Phân ranh giới

| Môi trường | Dữ liệu, quyền | Cổng xác nhận |
| --- | --- | --- |
| Local | Next, PostgreSQL 17 trong [Docker Compose](../docker/docker-compose.yml), fixture, tệp trên đĩa. Secret riêng trong `docker/.env`. Tài khoản `migrator` tách khỏi `runtime` | Đăng nhập, kiểm schema SQL, soft delete và [diễn tập khôi phục](../scripts/rehearse-backup-restore.mjs) |
| CI · đã viết, chưa chạy trên GitHub | DB tạm tạo lại từ migration, build theo commit, không dùng khóa thật. Chỉ đọc fixture đã cho phép | Kiểm kiểu, logic, từ chối truy cập, import lặp và rollback |
| Thử xuyên thiết bị | Dịch vụ HTTPS tách biệt máy học, một DB giả, hai phiên cùng chủ. Không gắn DB thật vào preview | Mô phỏng cạn quota, mất mạng, thu hồi, đóng Windows và restore |
| Dùng thật | Một dịch vụ Next, một DB chính, cùng origin cho web và Windows. Tách vai trò runtime, migration và backup. Bucket tắt mặc định | Chủ xác nhận giới hạn cứng, bằng chứng M0 và các test liên quan, bản phục hồi đọc được |

Schema và migration thuộc platform. Kho này giữ cách triển khai, quyền tài khoản DB và quyết định go/no-go đã che dữ liệu. Không sao chép secrets hoặc tạo roadmap thứ hai.

## Nguồn chính thức tra ngày 26/12/2026

[Bảng so sánh bốn phương án](../evaluations/provider-matrix.md) có thêm thẻ, cách dừng, kết nối, khởi động nguội và sao lưu. Các con số dưới đây chỉ để đánh giá ứng viên. Chưa xác minh gói thực có, điều khoản tài khoản, vùng hay số đã dùng. Trước khi chọn, đối chiếu lại trên gói đích, gồm cả điều kiện sử dụng cá nhân, thẻ thanh toán, thời điểm reset, cơ chế đình chỉ và phí vượt.

| Ứng viên và căn cứ | Hạn mức tham khảo | Quyết định trước khi dùng |
| --- | --- | --- |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 triệu Function Invocations và 4 CPU-giờ mỗi tháng | Đo cả build, request, RAM, thời lượng, font và kết nối DB. Vượt giới hạn có thể phải chờ. Không nâng hạng |
| [Neon Free](https://neon.com/pricing) | 100 CU-giờ/tháng/dự án, 1 GB lưu trữ và 5 GB egress mỗi dự án trên bảng Free | Có unaccent, pg_trgm trên PG17. Hết trần thì dừng compute hoặc chặn ghi. Cần đo cold start và thử restore trên tài khoản thật |
| [Cloudflare R2 Standard](https://developers.cloudflare.com/r2/pricing/) | Mỗi tháng 10 GB-tháng, 1 triệu thao tác A và 10 triệu B trong phần miễn phí | Có giá ngoài hạn mức. Giữ tắt nếu cần bật billing hoặc không chứng minh được giới hạn cứng. Không dùng làm điều kiện M1 |

Ba repo đã có workflow GitHub Actions, quyền chỉ đọc và không dùng secret. Repo learning-platform là riêng tư nên tốn phút miễn phí của tài khoản. Trước khi push, kiểm mức chi Actions đang đặt là 0. Artifact Windows giữ 14 ngày. Không gắn API Claude/Gemini, không giả định gói cá nhân bao gồm API. Không dựa vào quota miễn phí để bảo đảm không phát sinh chi phí.

## Máy trạng thái đề xuất cho từng tài nguyên

1. Khi chưa xác minh khả năng khóa chi phí, không kích hoạt. Không thêm phương thức thanh toán, không tự mua thêm hay tự đổi gói. Trước phát hành và mỗi lần nhập lớn, tính tỷ lệ = (đã dùng + dự kiến của lô + phần đã đặt chỗ) / trần. Chọn tỷ lệ lớn nhất trong các tài nguyên liên quan.
2. Dưới 80% cho thao tác đã duyệt. Từ 80% cảnh báo, dừng tác vụ phụ, giảm tần suất làm mới và xuất sớm nếu còn đủ dự phòng. Ví dụ 790.000 lượt + lô 20.000 trên 1.000.000 là 81%, chuyển cảnh báo.
3. Từ 95%, mất số đo tin cậy, nhà cung cấp đình chỉ hoặc không đủ chỗ cho thao tác thì khóa yêu cầu liên quan trước khi gửi, không retry tự động. Nếu cloud dừng toàn bộ, chỉ dùng gói có sẵn và outbox đã được bảo vệ. Không hứa xuất online khi dịch vụ bị khóa.
4. Mở lại thủ công sau khi chủ xác minh kỳ mới hoặc giải phóng dung lượng an toàn và kiểm số đo. Thử một lượt giả rồi phát lại cùng ID. Kiểm TC-04 và TC-17. Ngưỡng ứng dụng không thay thế giới hạn cứng tại nhà cung cấp.

## Biên bản dùng lại

Dùng [mẫu biên bản](../evaluations/release-record-template.md). Ghi ngày, môi trường, commit app và nội dung, mã migration, gói và kỳ tính, bằng chứng giới hạn cứng, tỷ lệ từng tài nguyên, test từ chối, checksum bản sao, thời gian restore, bản quay lui, người xác nhận và quyết định. Diễn tập trên máy phát triển đã đạt với dữ liệu giả. Mọi kết quả trên cloud là Chưa xác minh. Nếu chưa có phương án cloud đáp ứng, giữ thử nghiệm local và đánh dấu M1 chưa đạt.
