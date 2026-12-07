# KIMLOAN-ERP — Yêu cầu nghiệp vụ BRD 1.0
Ngày: 07/12/2026 | Chủ dự án: Kiệt | Phạm vi: Thời trang Kim Loan, chi nhánh Túy Loan.

## 1. Phạm vi đã xác nhận
Website tiếng Việt, VNĐ, dùng trên máy tính và điện thoại. Người dùng: Kiệt và người quản lý. Không xây dựng quản trị đa chi nhánh, POS từng hóa đơn hay tích hợp AI trong phiên bản đầu. Các đề xuất kỹ thuật và quyền chi tiết cần chủ dự án duyệt.

## 2. Hàng tồn và hàng đã bán
Quản lý danh mục theo mã hàng; nhập hàng theo đợt, lưu ngày, mã đợt, mã hàng, số lượng, giá nhập và thành tiền. Nhập trực tiếp số lượng bán theo mã và ngày hoặc kỳ xác định; không suy ra lượng bán từ kiểm kê. Hiển thị mã, mặt hàng, lượng nhập, lượng bán, tồn, giá nhập, giá bán, thành tiền nhập và bán. Lưu lịch sử nhập, bán và kiểm kê. Tồn tính từ tồn đầu kỳ + nhập - bán + điều chỉnh có dấu đã duyệt. Kiểm kê không tự ghi nhận chênh lệch thành bán hàng. Cách ghi nhận đổi trả, mất hàng và phương pháp giá vốn khi thay đổi giá cần duyệt trước khi triển khai liên quan.

## 3. Chi phí
Hai loại: đầu tư ban đầu và hoạt động. Mỗi khoản gồm ngày, số tiền, nội dung, hạng mục, người chi. Hạng mục tự tạo, không cố định. Lọc và tổng hợp theo loại, người chi, hạng mục, thời gian. Không tính tiền nhập hàng lần nữa vào chi phí trừ khi chủ dự án xác nhận cách xử lý. Không tự suy đoán người chi hoặc ngày thiếu.

## 4. Thông tin sản phẩm
Mã duy nhất, mặt hàng, giá nhập, giá bán, tồn hiện tại, số lượng bán, lãi gộp đơn vị, tỷ suất lợi nhuận, tổng lãi gộp lý thuyết từng mã. Xếp hạng bán chạy theo số lượng bán trong kỳ. Giá gốc do chủ dự án cung cấp; không tự điền mã hoặc giá thiếu. Lưu lịch sử giá; không ghi đè giá giao dịch cũ.

## 5. Lợi nhuận
Chỉ sử dụng phương pháp riêng của Kiệt, xem FORMULAS.md. Chỉ số thực tế trừ toàn bộ tiền hàng nhập đến kỳ kiểm kê, không thay bằng giá vốn hàng bán. Chênh lệch mang tên Khuyến mãi và mất hàng theo yêu cầu, nhưng không phải số thất thoát đã xác minh; có thể bao gồm giá trị tồn chưa bán. Tỷ suất chênh lệch chưa được chốt, không tự chọn mẫu số.

## 6. Doanh thu ngày
Nhập ngày, tiền mặt, chuyển khoản, ghi chú tùy chọn. Tổng ngày = tiền mặt + chuyển khoản. Lọc ngày, tuần, tháng, khoảng ngày; tổng lũy kế đến ngày kiểm kê. Đề xuất một bản ghi tổng hợp mỗi ngày, sửa có lịch sử; không cộng trùng doanh thu lý thuyết. Phân biệt ngày chưa nhập với ngày doanh thu bằng 0.

## 7. Kiểm soát và báo cáo (đề xuất triển khai)
Dashboard lấy dữ liệu từ các phân hệ, không nhập lại tổng. Nhập/xuất Excel, xem trước và đối soát trước khi nhập, phát hiện trùng, báo lỗi từng dòng. Không tự xóa dữ liệu. Lưu người thao tác, thời điểm, giá trị trước/sau. Đăng nhập, phân quyền phía máy chủ, sao lưu và thử khôi phục. Quyền cụ thể của quản lý chưa được duyệt; mặc định không cấp quyền quản trị hoặc xem tài chính nhạy cảm khi chưa xác nhận.

## 8. Điều kiện còn mở
Ngày bắt đầu lũy kế và tồn đầu kỳ; cách nhập lượng bán theo ngày hay đợt; xử lý giá thay đổi, đổi trả, mất hàng; quyền quản lý; mẫu số tỷ suất chênh lệch; dữ liệu gốc Excel và bảng giá chưa được đối chiếu trong lần lập tài liệu này. Không tự quyết các mục này. Chỉ dùng dữ liệu giả lập có nhãn khi phát triển.
