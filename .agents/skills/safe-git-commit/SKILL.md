---
name: safe-git-commit
description: >
  Quy trình kiểm tra bảo mật, chống lộ secret/credentials/.env và rà soát file trước khi git add,
  git commit hoặc git push (up code). Kích hoạt mỗi khi người dùng yêu cầu commit, push, đẩy code,
  up code lên Git, tạo PR, hoặc kiểm tra xem repo có bị lộ thông tin nhạy cảm hay không.
---

# Safe Git Commit & Anti-Leak Checklist

Skill này đảm bảo **không bao giờ commit/push nhầm file nhạy cảm, secret, mật khẩu, API key hoặc file tạm** lên Git.

## Quy tắc tuyệt đối trước khi commit / push

1. **Cấm `git add .` hoặc `git add -A` mù quáng:** Luôn chạy `git status --short` trước và chỉ stage đích danh file cần commit (`git add <file1> <file2>`).
2. **Không bao giờ commit file chứa secret thật:** `.env`, `.env.local`, `.env.production`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*credentials*.json`, `*service-account*.json`, `secrets.*`, local database dumps.
3. **Chỉ commit file mẫu `.env.example`** với giá trị placeholder giả lập (ví dụ `username:password`, `your-jwt-secret-key-here`), tuyệt đối không để mật khẩu, IP nội bộ, domain riêng tư hay token thật.
4. **Không hardcode secret trong code/docs/skill:** Mọi biến nhạy cảm phải đọc từ biến môi trường (ví dụ `ConfigService.getOrThrow(...)` ở backend, `import.meta.env.*` ở frontend cho biến công khai `VITE_*`). Không bao giờ viết fallback dạng `process.env.JWT_SECRET || 'secret123'`.
5. **Không commit file rác/dữ liệu xuất tạm:** File log, file Excel/CSV xuất dữ liệu thật, script test cá nhân chứa tài khoản thật.

---

## Quy trình bắt buộc trước mỗi lần commit / up code

### Bước 1: Kiểm tra trạng thái & file thay đổi
```powershell
git status --short
```
- Xác nhận không có file `.env` (trừ `.env.example`), key/cert, hoặc file tạm ngoài ý muốn.
- Kiểm tra nhanh `.gitignore` đã chặn `.env` thật:
```powershell
git check-ignore -v .env backend/.env frontend/.env
```

### Bước 2: Stage có chọn lọc & chạy script quét secret
Stage đúng các file dự định commit, sau đó chạy bộ quét tự động ở [scripts/check-secrets.mjs](./scripts/check-secrets.mjs):

```powershell
# Quét các file đang staged (chạy trước mỗi git commit)
node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --staged

# Quét toàn bộ file đang được git track (chạy định kỳ hoặc trước khi push repo mới)
node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --all
```

- Nếu script trả về **exit code `0`**: An toàn để tiếp tục bước 3.
- Nếu script trả về **exit code `1`**: **DỪNG NGAY, KHÔNG COMMIT/PUSH.** Gỡ file/nội dung vi phạm, thay bằng biến môi trường hoặc thêm vào `.gitignore`, rồi chạy lại script đến khi pass `0`.

### Bước 3: Soát diff cuối cùng trước khi commit & push
```powershell
git diff --cached --stat
git diff --cached
```
Kiểm tra:
- Không còn `console.log` in token/password/cookie.
- Không có thay đổi ngoài phạm vi công việc.
- Chỉ thực hiện `git commit` và `git push` sau khi mọi bước trên đều sạch.

---

## Xử lý sự cố khi lỡ stage hoặc lỡ commit secret

1. **Mới `git add` (chưa commit):**
   ```powershell
   git reset HEAD <duong-dan-file>
   ```
   Thêm file vào `.gitignore` nếu cần.

2. **Đã `git commit` local (chưa push):**
   - Sửa code / gỡ file khỏi index (`git rm --cached <duong-dan-file>`), thêm vào `.gitignore`, rồi amend hoặc reset mềm commit trước khi push.

3. **Đã `git push` lên remote (GitHub/GitLab):**
   - **Bắt buộc đổi (rotate) ngay lập tức** mọi mật khẩu DB, `JWT_SECRET`, API key, token đã lỡ đẩy lên (vì commit cũ vẫn còn trong lịch sử Git).
   - Untrack file khỏi nhánh hiện tại (`git rm --cached <file>`) và cân nhắc dọn lịch sử bằng `git filter-repo` nếu là repo public.

---

## Cài đặt tự động chặn ở máy local & tái sử dụng cho dự án mới

- **Bật Git `pre-commit` hook** (chặn cứng ngay cả khi tự gõ tay `git commit`):
  Tạo file `.git/hooks/pre-commit` với nội dung:
  ```sh
  #!/bin/sh
  node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --staged
  ```
- **Dùng chung cho mọi bài/dự án mới:** Copy thư mục `.agents/skills/safe-git-commit/` sang dự án mới hoặc đặt vào `~/.gemini/config/skills/safe-git-commit/` để áp dụng toàn cục trên máy.
