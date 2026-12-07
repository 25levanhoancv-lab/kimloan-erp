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

### Tiếp nhận yêu cầu nghiệp vụ 1.0

- Đọc và lưu nguyên bản bảy tệp Markdown từ ZIP của Kiệt vào `docs/`. Đã so sánh từng byte với bản trong ZIP và rà soát nội dung trước khi chuẩn bị đưa vào Git cục bộ.
- Đối chiếu phạm vi chi nhánh Túy Loan với quy tắc dự án. Rà soát phép tính giả lập T01–T03, chưa chạy kiểm thử ứng dụng.
- Ghi nhận các điểm còn chờ duyệt về kỳ lũy kế, tồn đầu kỳ, giá vốn, kỳ bán, quyền quản lý, điều chỉnh tồn và mẫu số tỷ suất chênh lệch.
- Git yêu cầu cấp lại quyền ghi chỉ mục trong phiên hiện tại.

### Đang chờ

- Kiệt phê duyệt kế hoạch kỹ thuật trước khi bắt đầu lập trình.
- Kết nối kho GitHub Private khi Kiệt tạo hoặc cung cấp kho.
