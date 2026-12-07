# Nhật ký phát triển KIMLOAN-ERP

## 07/12/2026

### Thay đổi

- Xác nhận thư mục làm việc của dự án.
- Tạo `AGENTS.md` để lưu vai trò và quy tắc làm việc.
- Tạo `PROJECT.md` để quản lý thông tin dự án, môi trường và trạng thái.
- Tạo `CHANGELOG.md` để theo dõi các thay đổi và lỗi phát sinh.

### Lỗi môi trường và cách xử lý

- WinGet không chạy được trong phiên lệnh. Bộ cài Node.js trả mã 1601 và bộ cài Git trả mã 1.
- Dùng bản chạy trực tiếp trong `tools/`. Đã xác minh Node.js 26.14.0, npm 11.21.3 và Git 2.56.1.windows.2 bằng lệnh kiểm tra phiên bản.

### Thiết lập quản lý phiên bản

- Khởi tạo kho Git cục bộ trên nhánh `main` và thêm `.gitignore` cho công cụ, bộ cài, tệp tạm, thông tin bảo mật và dữ liệu nghiệp vụ.
- Rà soát các tệp dành cho commit đầu tiên. Chưa kết nối hoặc tải tệp lên GitHub.

- Lần đầu chạy thử thêm tệp, Git bị chặn khi ghi chỉ mục. Đã cấp quyền ghi cho thư mục .git và chạy lại thành công.

### Đang chờ

- Tài liệu yêu cầu nghiệp vụ từ Kiệt.
- Kết nối kho GitHub Private khi Kiệt tạo hoặc cung cấp kho.
