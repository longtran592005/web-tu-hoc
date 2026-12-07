# CUR-12b (B4 & B5): E2E Playwright Gõ Tay Tìm kiếm & Bộ lọc

| Trang | Từ khóa | Kỳ vọng | Thực tế | Đạt/Không |
|---|---|---|---|---|
| `/code` | `ngôi sao` | ≥ 1 (khớp `kid-loop-22..25`) + URL sync | 5 (URL: OK) | Đạt |
| `/code` | `ngoi sao` (không dấu) | 5 (bằng có dấu) | 5 | Đạt |
| `/code` | `xyznotfound999` | 0 + trạng thái rỗng | 0 (rỗng: true) | Đạt |
| `/library` | `co so` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
| `/essays` | `bao cao` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
| `/forum` | `vong lap` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
| `/groups` | `nhom` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
| `/notes` | `ghi` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
| `/bookmarks` | `video` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
| `/search (Ctrl+K)` | `vong lap` | HTTP 200 + param search/q + URL sync | HTTP 200, 0 mục, URL=OK | Đạt |
