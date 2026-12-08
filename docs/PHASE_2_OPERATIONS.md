# KIM LOAN ERP — Sử dụng phân hệ Hàng tồn & đã bán

Phạm vi là chi nhánh Túy Loan. Dùng dữ liệu giả lập trong bản chạy thử. Thông tin đăng nhập được lấy cục bộ bằng chế độ Credentials trong scripts/local.ps1.

## 1. Tồn kho và tồn đầu kỳ

1. Đăng nhập tài khoản chủ dự án. Mở **Hàng tồn & đã bán → Tồn kho → Thiết lập tồn đầu kỳ**.
2. Chọn ngày giờ Việt Nam làm mốc bắt đầu, nhập mã hàng và số lượng thực tế đã xác nhận. Bấm **Thêm dòng** để ghi nhiều mã. Nhập lý do rồi lưu. Với giao dịch đã có trước mốc, chỉ đánh dấu xác nhận nếu số tồn nhập đã bao gồm các giao dịch đó.
3. Mã chưa có tồn đầu hiển thị **Chưa xác định**. Bấm mã hàng để xem lịch sử biến động và chọn một mốc xem tồn. **Lịch sử tồn đầu** ghi người thay đổi, ngày giờ, lý do và số lượng.
4. Khi có chứng từ, việc chuyển sang một mốc tồn đầu khác cần đối soát trước. Tồn đầu tại cùng mốc có thể bổ sung theo mã và lưu lịch sử, với điều kiện giữ được tính nhất quán của các mốc điều chỉnh đã duyệt.

## 2. Nhập hàng và bán

- **Nhập hàng → Tạo đợt nhập.** Nhập mã đợt, ngày giờ nghiệp vụ, các mã hàng, số lượng và giá nhập VNĐ. Bấm mã chứng từ trong danh sách để xem hàng, thành tiền và lịch sử. Người có quyền có thể sửa kèm lý do hoặc hủy hiệu lực. Hệ thống kiểm tra tồn và giữ bản ghi lịch sử.
- **Hàng đã bán → Ghi nhận hàng bán.** Chọn **Theo ngày**, nhập ngày, số lượng theo mã và giá bán nếu biết. Có thể ghi giờ nếu có căn cứ. Nếu chỉ có số tổng ngày, để trống giờ.
- Với **Tổng theo kỳ**, chọn mốc bắt đầu và mốc kết thúc, nhập tổng đã bán cho từng mã. Bấm **Đối chiếu lượng đã ghi**, kiểm tra ba cột **Đã ghi**, **Tổng kỳ nhập** và **Cần bổ sung**, rồi xác nhận. Ví dụ đã ghi 30 và tổng kỳ 50 thì lưu thêm 20. Mốc kết thúc là ranh giới không bao gồm giao dịch tại đúng mốc đó.
- Một mã chỉ có một tổng bán theo ngày. Không nhập thêm một tổng ngày cho mã nằm trong kỳ đã tổng hợp khi chưa đối soát. Kỳ cắt qua giờ cần tính tồn có thể làm chỉ tiêu tại giờ đó chưa xác định. Hãy dùng mốc có đủ dữ kiện.
- Giá vốn và giá trị tồn hiển thị **Chưa xác định**. Doanh thu lý thuyết dùng số lượng thực ghi nhân giá bán áp dụng nếu có dữ liệu giá.

## 3. Kiểm kê và điều chỉnh

1. Mở **Kiểm kê → Tạo đợt kiểm kê**, nhập mã đợt, giờ thực tế, mã hàng và lượng đếm được. Có thể ghi nguyên nhân như thiếu, mất, hư hoặc thừa.
2. Mở lại chứng từ để xem tồn hệ thống tại mốc kiểm kê và chênh lệch. Người có quyền **Lập đề nghị điều chỉnh** ghi lý do và gửi đề nghị.
3. Người có quyền **Phê duyệt điều chỉnh** kiểm tra rồi bấm duyệt. Tồn chỉ đổi sau bước này. Đề nghị hiển thị người lập, người duyệt, ngày giờ, tồn trước/sau và dấu tự duyệt nếu cùng một người.
4. Khi dữ liệu trước mốc đã thay đổi làm ảnh chụp kiểm kê hết hiệu lực, thực hiện một đợt đối chiếu mới. Giao dịch sau giờ chốt vẫn được tính riêng.

## 4. Excel và quyền quản lý

- Bấm **Nhập Excel**, chọn loại, tải mẫu XLSX và điền đúng tiêu đề. Ngày nhập mẫu dùng văn bản `YYYY-MM-DD`, thời điểm dùng `YYYY-MM-DDTHH:mm`. Mẫu hàng bán dùng giá trị `ngày` hoặc `kỳ` trong cột kiểu. Mỗi tệp có một bảng tính, tối đa 2 MB và 250 dòng. Dùng giá trị trực tiếp trong ô.
- Bấm **Xem trước**, đối chiếu số dòng, tổng và lỗi. Khi đủ điều kiện, bấm **Xác nhận nhập toàn bộ**. Danh mục Excel tạo mã mới, còn cập nhật mã có sẵn dùng màn hình chỉnh sửa danh mục. Excel giao dịch chỉ nhận mã đã có.
- Chọn tab và bộ lọc rồi bấm **Xuất Excel**. Tệp chỉ chứa dữ liệu được cấp quyền. Số tiền dài được giữ chính xác dưới dạng văn bản trong XLSX.
- Kiệt cấp hoặc thu hồi quyền trong **Cài đặt hệ thống → Quyền người quản lý**. Quyền xem giá nhập tách với quyền quản lý đợt nhập. Khi không có quyền xem giá, người có quyền sửa có thể để trống giá của dòng sẵn có để giữ nguyên. Quản lý chỉ tự duyệt đề nghị nếu đã có quyền duyệt được cấp hợp lệ.

## 5. Vận hành cục bộ

Khởi động từ PowerShell tại thư mục dự án:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\local.ps1 Run
```

Website giai đoạn 2 dùng http://127.0.0.1:3104/. Tập lệnh dùng PostgreSQL ở 127.0.0.1:55435. Có thể chọn cổng bằng tham số WebPort và DbPort nếu cần. Giữ PowerShell mở trong lúc sử dụng. Các thao tác thay đổi phần mềm hoặc dữ liệu nghiệp vụ thật cần được thực hiện sau khi nghiệm thu.

## Chốt bán theo kiểm kê

Mở **Hàng tồn & đã bán → Kiểm kê → Chốt bán theo kiểm kê**. Chọn ngày giờ kiểm kê thực tế và nhập mã, số tồn, hoặc tải mẫu Excel của kỳ. Kiểm tra bảng xem trước và mở chi tiết từng mã để đối chiếu các đợt nhập, lượng bán đã ghi và điều chỉnh. Chọn **Xác nhận chốt kỳ** khi đủ căn cứ.

Mã có số tồn chưa biết cần để ngoài lần chốt. Nếu một dòng đã có mã nhưng để trống số đếm, hãy kiểm đếm trước hoặc bỏ dòng khỏi bản nháp. Danh sách kỳ đã chốt nằm bên dưới bảng, và có ô bổ sung ngày giờ cho kỳ lịch sử đang thiếu mốc. Số liệu tài chính của các kỳ đã chốt xem riêng trong **Tính lợi nhuận**.

Giá trị tồn xem trong cột **Giá trị tồn**, phần chi tiết sản phẩm hoặc ô tổng trên **Tổng quan**. Tổng đã xác định chỉ cộng các mã đủ căn cứ. Lịch sử kiểm kê có thể hiển thị ngày đã xác nhận cùng trạng thái giờ chưa xác định.

Tab **Kiểm kê** mở sẵn kỳ đã chốt gần nhất. Chọn kỳ trong lịch sử để xem lại số liệu và chọn **Xuất Excel kỳ này** để tải đúng kỳ đang xem. Mở **+ Tạo kỳ kiểm kê** để nhập tồn và xem trước kỳ mới.
