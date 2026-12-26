# Biên bản phát hành · mẫu

Chép tệp này thành `evaluations/releases/<ngày>-<môi trường>.md` rồi điền. Chỉ ghi điều đã chạy và có bằng chứng. Không ghi mật khẩu, khóa, email, chuỗi kết nối hay nội dung cá nhân. Repo này công khai.

## Phiên bản

| Mục | Giá trị |
| --- | --- |
| Ngày, môi trường | |
| Phương án trong [bảng so sánh](provider-matrix.md) | A, B, C hoặc D |
| Commit learning-platform | |
| Commit kowledge-base và mã lô đã công bố | |
| Commit learning-infrastructure | |
| Migration đã áp dụng | |
| Bản Windows, SHA-256 của tệp ZIP | |
| Bản quay lui | |

## Hạn mức

| Tài nguyên | Trần của gói | Đã dùng | Tỷ lệ | Bằng chứng khóa cứng |
| --- | --- | --- | --- | --- |
| Dung lượng DB | | | | |
| Tệp tải lên | | | | |
| Compute hoặc CPU | | | | |
| Lượt gọi | | | | |
| Băng thông | | | | |

Dưới 80% là bình thường. Từ 80% dừng việc phụ. Từ 95% hoặc mất số đo thì không phát hành.

## Kiểm thử

Ghi **Đạt**, **Lỗi** hoặc **Chưa chạy**. Ô trống được tính là chưa chạy. Định nghĩa từng ca ở [kế hoạch kiểm thử](https://github.com/organizelearn/learning-platform/blob/main/docs/quality/test-plan.md).

| Ca | Kết quả | Bằng chứng |
| --- | --- | --- |
| TC-01 | | |
| TC-02 | | |
| TC-03 | | |
| TC-04 | | |
| TC-05 | | |
| TC-06 | | |
| TC-07 | | |
| TC-08 | | |
| TC-09 | | |
| TC-10 | | |
| TC-11 | | |
| TC-12 | | |
| TC-13 | | |
| TC-20 | | |

## Sao lưu và khôi phục

| Mục | Giá trị |
| --- | --- |
| SHA-256 của `manifest.json` | |
| Nơi giữ bản sao ngoài nhà cung cấp | |
| Đã khôi phục thử vào DB trống | |
| RTO đo được | |
| Lượt học phát lại, trùng ID | |

## Quyết định

| Mục | Giá trị |
| --- | --- |
| Go hoặc No-Go | |
| Ngoại lệ được chấp nhận và tác động | |
| Chủ dự án xác nhận, ngày | |

**No-Go** khi có lỗi quyền, mất hoặc trùng lượt học, sai điểm, chưa khôi phục được bản sao, hoặc có thể phát sinh chi phí ngoài ý muốn.
