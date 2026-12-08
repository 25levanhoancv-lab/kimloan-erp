# Kiểm thử nghiệm thu — dữ liệu giả lập
T01 Nhập 10 sản phẩm giá 60.000, bán trực tiếp 4 giá 100.000, tồn đầu 0: tồn 6, doanh thu lý thuyết 400.000, giá vốn lý thuyết 240.000, lãi lý thuyết 160.000, lãi đơn vị 40.000, tỷ suất 40%.
T02 Cùng dữ liệu T01, tiền mặt 150.000, chuyển khoản 230.000: doanh thu thực tế 380.000, giá vốn hàng đã bán 240.000, lợi nhuận gộp thực tế 140.000, chênh lệch 20.000. Chi phí đầu tư 20.000, hoạt động 10.000: lợi nhuận còn lại 110.000. Tỷ suất chênh lệch chưa xác định.
T03 Kiểm kê 5 trong khi tồn hệ thống 6: chênh lệch -1, không tự tăng số bán.
T04 Nhập lại cùng bản ghi doanh thu: cảnh báo, không cộng đôi; ngày chưa nhập khác ngày 0 đồng.
T05 Giá thay đổi: báo cáo giao dịch cũ không đổi; trường hợp giá vốn chưa xác định phải chặn tính thay vì đoán.
T06 Tạo hạng mục chi phí mới; tổng theo người, hạng mục, loại khớp tổng chi tiết.
T07 Mã trùng, số lượng âm, tiền không hợp lệ: từ chối hoặc yêu cầu xử lý theo nghiệp vụ đã duyệt.
T08 Thiếu giá, thiếu doanh thu, thiếu mốc kỳ: cảnh báo thiếu dữ liệu; không tự điền 0.
T09 Bộ lọc ngày kiểm kê không lấy giao dịch sau ngày chốt; tổng chi tiết khớp báo cáo.
T10 Kiểm tra quyền phía máy chủ, người không được cấp quyền không xem/sửa dữ liệu hạn chế.
T11 Nhập Excel có dòng lỗi/trùng: xem trước, không ghi dữ liệu ngoài xác nhận; xuất khớp bộ lọc.
T12 Sửa giao dịch có lịch sử; sao lưu và khôi phục thử trên dữ liệu giả lập.
