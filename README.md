# learning-infrastructure · Hạ tầng Study Hub

**Một phần · 26/12/2026.** Repo giữ cách chạy Study Hub trên một máy, bài diễn tập sao lưu và khôi phục, bảng so sánh nhà cung cấp và mẫu biên bản phát hành. Chưa chọn nhà cung cấp, chưa cấp tài nguyên cloud, không bật thanh toán. Ứng dụng ở [learning-platform](https://github.com/organizelearn/learning-platform/blob/main/README.md), bài học ở [kowledge-base](https://github.com/organizelearn/kowledge-base/blob/main/README.md).

| Nơi | Nội dung |
| --- | --- |
| [docker](docker/) | PostgreSQL 17, migration và web trong Docker Compose |
| [scripts/rehearse-backup-restore.mjs](scripts/rehearse-backup-restore.mjs) | Diễn tập TC-03 và TC-17 trên hai máy chủ PostgreSQL tạm |
| [evaluations](evaluations/) | [So sánh nhà cung cấp](evaluations/provider-matrix.md), [mẫu biên bản phát hành](evaluations/release-record-template.md), [biên bản diễn tập](evaluations/rehearsals/) |
| [docs/environments.md](docs/environments.md) | Ranh giới môi trường, hạn mức và cách dừng khi gần hết |

Ba repo cần nằm cạnh nhau trong cùng một thư mục.

## Chạy trên một máy

Cần Docker có Compose v2. Trên Windows, Docker Desktop cần WSL.

1. Chép `docker/.env.example` thành `docker/.env` và điền các chuỗi ngẫu nhiên.
2. Chạy từ gốc repo này.

   ```bash
   docker compose -f docker/docker-compose.yml up -d --build
   docker compose -f docker/docker-compose.yml run --rm tools npm run seed:account
   ```

3. Chép mã vừa in vào `STUDY_OWNER_ID`, xóa `SEED_PASSWORD`, rồi chạy lại `up -d`.
4. Xem trước và công bố bài học đã duyệt. Kho bài phải commit hết.

   ```bash
   docker compose -f docker/docker-compose.yml run --rm tools npm run study:preview -- --scope content/languages/zh/hsk/01
   docker compose -f docker/docker-compose.yml run --rm tools npm run study:publish -- --scope content/languages/zh/hsk/01 <mã lô>
   ```

5. Mở `http://localhost:3000`.

Web và DB chỉ mở trên máy này. Để dùng từ máy khác, đặt HTTPS phía trước bằng Caddy hoặc `tailscale serve` và đổi `BETTER_AUTH_URL`. Không mở thẳng cổng 3000 hay 5432 ra mạng.

Tài khoản `migrator` sở hữu bảng và chỉ dùng khi migration. Web dùng `runtime`, chỉ đọc ghi dòng, không sửa được cấu trúc.

## Sao lưu

```bash
docker compose -f docker/docker-compose.yml run --rm tools npm run export -- /backup/2026-12-26
```

Bản sao nằm trong volume `backup`. Chép nó sang ổ khác, vì cùng một ổ thì không phải bản sao dự phòng. Lệnh `npm run restore` chỉ ghi vào kho trống đã có chủ.

## Diễn tập

```bash
npm --prefix ../learning-platform ci --legacy-peer-deps
node scripts/rehearse-backup-restore.mjs
```

Script tự dựng hai PostgreSQL tạm, tạo dữ liệu giả, sao lưu, làm hỏng thử, khôi phục, so từng dòng, phát lại lượt học rồi xóa sạch. Nó không nhận địa chỉ DB nên không thể chạy nhầm vào dữ liệu thật. Máy không có Docker thì thêm `--pg-bin <thư mục bin của PostgreSQL 17>`.

## Đã kiểm và chưa kiểm

- Đã chạy ngày 26/12/2026 trên Windows với PostgreSQL 17.12 chạy trực tiếp: migration, quyền hai tài khoản, công bố, sao lưu, khôi phục và bản build standalone.
- Đã kiểm cú pháp Compose và Dockerfile. Đã chạy container `db` trong một máy ảo Linux tạm: khởi động, `init.sql` và quyền của `migrator`, `runtime` đều đúng. **Chưa kiểm xong image `web` và `tools`**, chủ dự án sẽ làm sau. Máy phát triển chưa có WSL nên Docker Desktop không chạy.
- Workflow `infra-check` chưa chạy trên GitHub.
