---
name: open-pr
description: Commit, đẩy nhánh và mở pull request cho myPortfolio theo quy ước Git của repo. Dùng khi một việc đã xong và cần tạo PR.
---

# Mở pull request

## Trước khi commit

1. `git status`, giữ nguyên các thay đổi không liên quan.
2. Stage từng đường dẫn cụ thể: `git add <đường dẫn>`. Không dùng `git add -A` hay `git commit -a`.
3. Không commit `dist/`, bí mật, `.env*`, thông tin cá nhân hay file bàn giao nội bộ (repo công khai).

## Commit

Theo kiểu lịch sử repo: `<type>(<scope>): <mô tả>`, ví dụ `docs: ...`, `fix(app): ...`, `chore(ci): ...`.

## Trước khi tạo PR

1. `git fetch origin`
2. `git diff origin/main...HEAD` và đọc hết.
3. Chạy `npm run verify` (xem skill `verify-change`).
4. `gh pr list --head <nhánh>` để không tạo PR trùng.

## Tạo và merge

```
gh pr create --base main --head <nhánh> --title "<tiêu đề>" --body-file <file>
```

Chỉ merge khi PR không xung đột và các check (`Workers Builds` của Cloudflare, CI GitHub Actions) đã thành công. Phương thức theo AGENTS.md của repo là `merge` (không squash hay rebase) kèm `--match-head-commit <sha đầy đủ>`:

```
gh pr merge <số> --merge --match-head-commit <sha>
```

Sau merge: `git fetch` rồi `git merge --ff-only origin/main`. Việc phá huỷ (ghi đè lịch sử, xoá nhánh hay repo) phải hỏi trước.
