# Lead Console

Mod cho Claude Code: một panel cạnh khung chat để đổi giao diện, theo dõi tiến trình và ghi các dự định nâng cấp.

## Có gì

- **Tiến trình:** công cụ đang chạy, thời gian, bước đã xong/lỗi, danh sách việc của Claude.
- **Giao diện:** 4 theme (Mặc định, Giấy ấm, Đêm xanh, Tương phản cao), màu nhấn riêng, bật/tắt dải thông tin, dòng trạng thái, thông báo.
- **Ý tưởng:** thêm, xếp ưu tiên, gắn sao, đánh dấu xong, xóa.

## Lệnh

| Lệnh | Tác dụng |
|---|---|
| `/console` | mở panel |
| `/console close` | đóng panel |
| `/console theme default\|paper\|night\|contrast` | đổi theme |
| `/console accent #ff8800` hoặc `off` | đổi màu nhấn |
| `/console band\|status\|toast on\|off` | bật/tắt |
| `/console idea <nội dung>` | thêm ý tưởng |

## Lưu trữ

Cấu hình và ý tưởng lưu trong `$.store` của máy. Nếu thư mục gốc của project có file `.lead-console.json` thì file đó được dùng và được cập nhật (cần commit để giữ lại).

## Giới hạn

Theme chỉ hiện trên app desktop và mobile. Hộp nhập, khung xin quyền và khối code giữ kiểu của app. Mod không biết % hoàn thành hay thời gian còn lại.

## Phát triển

```bash
claude plugin validate mods/lead-console
```

```bash
claude plugin test mods/lead-console
```

`hooks/make-colors.js` được sao chép từ bộ công cụ viết mod của Claude Code; không sửa tay.
