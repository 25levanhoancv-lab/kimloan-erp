# Quyết định nghiệp vụ giai đoạn 2

Xác nhận của Kiệt ngày 08/12/2026. Áp dụng tại chi nhánh Túy Loan sau khi có phê duyệt triển khai.

## Đã được phê duyệt về nghiệp vụ

- **Tồn đầu kỳ.** Kiệt chọn ngày giờ bắt đầu và nhập số lượng thực tế theo từng mã tại thời điểm đó. Lưu lịch sử thiết lập, kiểm soát quyền sửa và ghi nhật ký. Giá trị thiếu vẫn để chưa xác định. Giao dịch đã phản ánh trong tồn đầu kỳ chỉ tính một lần.
- **Kiểm kê.** Chọn ngày giờ thực tế theo múi giờ Việt Nam. Tính tồn hệ thống đúng thời điểm chốt. Đối chiếu giao dịch trước và sau mốc, kể cả biến động trong lúc kiểm kê.
- **Hàng bán theo kỳ.** Đối chiếu toàn bộ lượng đã ghi trong kỳ, gồm ghi theo ngày và phần bổ sung trước đó. Hiển thị lượng đã ghi, tổng người dùng nhập và chênh lệch. Chỉ lưu phần thiếu sau xác nhận và kiểm tra lại tại thời điểm lưu. Giữ phần bổ sung ở cấp kỳ. Nếu kỳ chồng lấn không thể đối chiếu chính xác hoặc tổng mới thấp hơn lượng đã ghi, dừng và yêu cầu đối soát. Ví dụ giả lập đã ghi 30, tổng kỳ 50, bổ sung 20, kết quả 50.
- **Điều chỉnh tồn.** Tách quyền lập đề nghị và quyền duyệt. Kiệt có toàn quyền duyệt. Quản lý có thể duyệt đề nghị do chính mình lập khi được Kiệt cấp quyền duyệt tương ứng. Đánh dấu tự duyệt. Lưu ai lập, ai duyệt, thời điểm, lý do và lượng trước/sau. Chặn duyệt trùng và tự cấp quyền.

## Chờ quyết định

- Phương pháp giá vốn giữa các đợt nhập có giá khác nhau.
- Phương pháp định giá tồn kho.
- Mẫu số tỷ suất khuyến mãi và mất hàng.

Công thức tài chính nghiệp vụ 1.0 giữ nguyên. Các quyết định bổ sung ở trên đã được chốt về nghiệp vụ và chưa được lập trình hoặc kiểm thử.

## Điểm dừng triển khai

Giai đoạn 1 đã có bản chạy thử và đã kiểm thử kỹ thuật. Kiệt chưa nghiệm thu trực tiếp. Bản sao mã nguồn và PostgreSQL đã được khôi phục thử. Bắt đầu giai đoạn 2 sau khi Kiệt hoàn tất nghiệm thu trực tiếp, xử lý lỗi nghiêm trọng nếu có và gửi xác nhận chính thức “Nghiệm thu giai đoạn 1, cho phép triển khai giai đoạn 2.”

## Xác nhận triển khai

Kiệt đã nghiệm thu giai đoạn 1 và phê duyệt triển khai giai đoạn 2 ngày 08/12/2026.

## Tình trạng thực hiện

Đã triển khai và kiểm thử các quy tắc đã duyệt. Bản chạy thử cục bộ chờ Kiệt nghiệm thu. Quy trình thao tác ở PHASE_2_OPERATIONS.md. Các quyết định về giá vốn, giá trị tồn và tỷ suất tiếp tục chờ Kiệt.

## Ghi bán theo kiểm kê định kỳ

Phương thức chính là ghi tồn thực tế và chốt kỳ kiểm kê. Số bán của từng mã bằng tồn thực tế kỳ trước cộng nhập và điều chỉnh đã duyệt có dấu, trừ tồn thực tế kỳ này. Số đã bán thủ công được khấu trừ khi ghi phần bổ sung. Ghi nhận tồn thực tế và phần bán bổ sung trong cùng giao dịch. Tồn cuối làm cơ sở kỳ tiếp theo. Phiếu và lịch sử đã chốt được bảo toàn.

Kỳ lịch sử đầu tiên có thể được ghi với ngày giờ chưa xác định. Kỳ đó lưu các phiếu nhập đã xác nhận thuộc kỳ, số tồn đầu đã xác nhận và bảng kiểm kê chi tiết. Ngày ghi vào hệ thống lưu riêng. Khi bổ sung ngày giờ, hệ thống kiểm tra thứ tự các chứng từ. Số bán suy ra qua kiểm kê được xem theo kỳ, không phân bổ theo ngày. Khi thiếu số đếm, mã hàng tiếp tục ở trạng thái chưa xác định.

### Giá trị tồn theo giá nhập đã ghi

Mã có tồn xác định và đúng một đơn giá nhập thống nhất trong các dòng phiếu nhập còn hiệu lực được tính theo số lượng tồn nhân đơn giá lịch sử. Nếu thiếu số tồn, thiếu giá hoặc có nhiều đơn giá nhập, giá trị tiếp tục hiển thị Chưa xác định. Khi còn mã chưa tính được, hiển thị tổng giá trị tồn đã xác định. Quy tắc này không chọn phương pháp giá vốn cho các mã nhiều giá.
