# Kế hoạch triển khai KIM LOAN ERP trên Cloud

Ứng dụng Next.js App Router chạy trên Node.js và kết nối PostgreSQL qua `pg`. Giữ nguyên mã nguồn và lược đồ hiện có. Cloud chạy bằng `npm run build` và `npm run start:cloud`, dùng cổng `PORT` do nền tảng cấp. Cấp `KIMLOAN_DB_URL` qua kho bí mật của nền tảng, yêu cầu TLS xác minh chứng chỉ. Đặt `KIMLOAN_HTTPS_HOST` bằng tên miền HTTPS thực tế để kiểm tra nguồn yêu cầu ghi và thiết lập phiên.

## Phương án

| Nền tảng | Chi phí và giới hạn | Sử dụng đề xuất |
| --- | --- | --- |
| Render Free và Neon Free | 0 USD trong hạn mức. Render ngủ sau 15 phút không có lưu lượng. Neon cho 1 GB mỗi dự án và compute có thể ngủ sau 5 phút. | Thử nghiệm với dữ liệu giả lập. Điểm kết nối Neon yêu cầu xác thực và TLS, có thể truy cập qua mạng công cộng. [Render](https://render.com/docs/free) · [Neon](https://neon.com/pricing) |
| Render Free Web và Render Free PostgreSQL | Cơ sở dữ liệu miễn phí hết hạn sau 30 ngày. | Thử nghiệm ngắn hạn. [Render](https://render.com/docs/free) |
| Supabase Free và máy chủ Node riêng | PostgreSQL giới hạn 500 MB, dự án ít hoạt động có thể tạm dừng sau 7 ngày, gói miễn phí thiếu sao lưu tự động. | Lựa chọn thử nghiệm. [Supabase](https://supabase.com/pricing) |
| Oracle Cloud Always Free | Máy ảo miễn phí tùy tài nguyên vùng và có thể bị thu hồi khi ít hoạt động. Đơn vị vận hành tự quản trị cập nhật, sao lưu và phục hồi. | Cân nhắc nếu có nhân lực vận hành. [Oracle](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) |
| Render Web và PostgreSQL trả phí | Ước tính từ 13 USD mỗi tháng trước phí dung lượng và thuế. Máy chủ ứng dụng kết nối PostgreSQL qua mạng nội bộ cùng vùng. | Cân nhắc cho vận hành chính thức sau khi Kiệt duyệt chi phí. [Render](https://render.com/pricing) |

## Thử nghiệm và chuyển đổi

1. Dùng kho mã riêng, ứng dụng thử nghiệm và cơ sở dữ liệu riêng. Lưu bí mật trong cấu hình nhà cung cấp. Cấp tài khoản ứng dụng quyền tối thiểu và dùng tài khoản bảo trì khác cho migration. Tạo dữ liệu và tài khoản giả lập riêng.
2. Xác nhận các chính sách chống dò mật khẩu của ERP vẫn được thực thi khi chạy trực tiếp qua HTTPS Cloud. Hệ thống hiện có lớp bảo vệ tại cổng ngrok cục bộ. Kiểm tra phiên bảo mật, quyền backend, tải đồng thời, tệp xuất, lưu qua lần khởi động lại và toàn bộ nghiệp vụ trên Cloud trước khi xét chuyển đổi.
3. Thử sao lưu PostgreSQL dạng custom và khôi phục sang cơ sở dữ liệu khác. Đối chiếu số dòng, mã phiếu, số lượng theo mã, tổng tiền, tài khoản và quyền. Kiểm tra sao lưu định kỳ và làm rõ thời hạn lưu bản sao.
4. Trình Kiệt duyệt nhà cung cấp, chi phí nếu có, đường dẫn và thời gian chuyển đổi. Sau khi duyệt, tạm ngừng ghi ở môi trường cũ, sao lưu lần cuối, khôi phục vào cơ sở dữ liệu Cloud riêng và đối soát lại trước khi mở ghi trực tuyến.
5. Chỉ một cơ sở dữ liệu chính thức được ghi. Giữ bản cục bộ và ngrok dự phòng trong thời gian thử nghiệm. Khi đã chuyển đổi, khóa ghi ở bản cũ. Nếu cần quay lại sau khi Cloud đã phát sinh giao dịch, khóa ghi Cloud và khôi phục bản sao mới nhất đã đối soát xuống máy trước khi mở lại ghi cục bộ.
