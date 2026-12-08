# Kế hoạch chuyển dữ liệu thật KIMLOAN-ERP

**Phạm vi:** Thời trang Kim Loan, chi nhánh Túy Loan.
**Trạng thái:** Chuẩn bị cấu trúc bàn giao. Chờ ChatGPT tổng hợp dữ liệu nguồn và Kiệt duyệt mốc chuyển. Chưa nhập dữ liệu thật.

## 1. Gói bàn giao từ ChatGPT

Giữ bản nguồn nguyên trạng và lập một bản chuẩn hóa có thể truy ngược đến tệp, trang hoặc mã chứng từ. Dùng sổ Excel bàn giao để thu thập dữ liệu. Tách tệp nguồn và dữ liệu đã điền vào vùng lưu trữ riêng trên máy, chẳng hạn `private-data/`. Chỉ đưa cấu trúc mẫu trống và tài liệu quy trình vào kho mã nguồn nếu cần.

| Nhóm dữ liệu | Dữ liệu cần bàn giao | Đích sử dụng |
| --- | --- | --- |
| Danh mục 34 mã và giá | SKU gốc, tên, đơn vị, giá nhập và bán tại mốc bàn giao. Nếu có lịch sử giá, lưu giá và thời điểm hiệu lực riêng. | Danh mục nhập XLSX hiện có. Mẫu danh mục chỉ tạo mã mới. Lịch sử giá theo ngày nguồn được đối soát riêng, vì mẫu hiện ghi giá tại lúc nhập và chưa tiếp nhận mốc hiệu lực lịch sử. |
| Nhập hàng đợt 1, 2, 3 và tiếp theo | Mã đợt ổn định, ngày giờ nguồn, SKU, số lượng, đơn giá từng dòng, ghi chú và tham chiếu. | Mẫu XLSX nhập hàng. Giữ giá từng đợt độc lập với bảng giá hiện tại. |
| Hàng đã bán | Mã ghi nhận, SKU, ngày hoặc khoảng kỳ, số lượng hoặc tổng khai, giá bán áp dụng nếu có. | Mẫu XLSX hàng bán. Bán theo kỳ đối chiếu lượng đã ghi và chỉ lưu phần bổ sung. |
| Tồn đầu, tồn thực tế, điều chỉnh | Tồn xác nhận theo SKU tại mốc bắt đầu, danh sách chứng từ đã phản ánh trong mốc, số đếm tại giờ kiểm kê và chứng từ điều chỉnh có phê duyệt nếu có. | Thiết lập tồn đầu bằng giao diện hiện hành. Tồn hiện tại tính từ chi tiết. Số đếm nhập qua mẫu kiểm kê. Điều chỉnh đi qua luồng đề nghị và duyệt. |
| Chi phí | Mã chứng từ, ngày chi, loại đầu tư ban đầu hoặc hoạt động, hạng mục, người chi, nội dung và số tiền. | Trang chuẩn hóa. Chờ phân hệ chi phí được triển khai và nghiệm thu trước khi nhập. |
| Doanh thu thực tế | Ngày nghiệp vụ, tiền mặt, chuyển khoản, tổng theo chứng từ nếu có và ghi chú nguồn. | Trang chuẩn hóa. Chờ phân hệ doanh thu ngày được triển khai và nghiệm thu trước khi nhập. |
| Dữ liệu phục vụ lợi nhuận | Mốc lũy kế, mốc chốt kiểm kê, tổng theo nguồn và độ đầy đủ của dữ liệu nhập, bán, thu và chi. | Trang đối soát. Chỉ tiêu lợi nhuận lấy từ chi tiết sau khi đủ điều kiện và giữ công thức 1.0. Giá vốn, định giá tồn kho và mẫu số tỷ suất khuyến mãi, mất hàng chờ quyết định. |

## 2. Chuẩn hóa và xem trước

1. Đếm đủ 34 SKU khác nhau và so từng mã với nguồn, gồm số 0 đầu mã, tên và đơn vị. Dùng một bảng ánh xạ được xác nhận nếu nguồn dùng mã khác. Tra mã trong mọi tệp giao dịch. Dòng tham chiếu mã lạ cần xử lý trước khi nhập.
2. Ghi mã đợt, mã ghi nhận hoặc mã chứng từ nguồn ổn định để phát hiện gửi lại và dữ liệu lặp giữa nhiều tệp. Kiểm tra mã trùng trong từng đợt, tổng bán ngày lặp và kỳ bán giao nhau. Nếu kỳ tổng hợp đã có nhật ký ngày hoặc bổ sung trước đó, dùng tổng kỳ nguồn để hệ thống xác định phần còn thiếu. Kỳ không thể đối chiếu chính xác được giữ lại để Kiệt xử lý.
3. Để trống dữ liệu thiếu. Số 0 chỉ dùng khi nguồn xác nhận. Giữ nguyên chứng từ có dữ liệu thiếu và ghi vấn đề trong trang Đối soát. Một dòng nhập hàng thiếu giá hoặc thời điểm bắt buộc cần chờ bổ sung, tránh gán một giá hay một giờ giả định. Với doanh thu, ngày chưa nhập khác ngày xác nhận có 0 đồng. Quy tắc gộp nhiều bản ghi theo ngày chờ duyệt khi triển khai phân hệ.
4. Khi tải vào website, dùng đúng mẫu một trang với tiêu đề ở dòng 1. Từ sổ bàn giao, chỉ chuyển giá trị của các cột nghiệp vụ vào mẫu tương ứng. Giữ các cột truy vết trong sổ bàn giao. Mỗi tệp nhận tối đa 250 dòng và 2 MB. Tách theo đợt hoặc theo kỳ để giữ nguyên một chứng từ và nghĩa của tổng kỳ.
5. Chạy xem trước trên cơ sở dữ liệu thử riêng. Kiểm tra số dòng hợp lệ/lỗi, tổng lượng, tổng tiền và từng mã đã bị chặn. Thử nhập lại cùng tệp, thử nội dung trùng từ tệp khác và xem một kỳ có dữ liệu ngày. Chỉ xác nhận tệp sau khi kết quả khớp và các ngoại lệ đã được xử lý.

## 3. Chọn mốc kho trước khi chuyển

- **Chuyển lịch sử đầy đủ:** Ưu tiên chốt mốc trước giao dịch đầu tiên có thể xác minh. Nhập tồn thực tế được chứng minh ở mốc đó theo từng mã. Sau đó nhập theo trình tự thời gian các đợt nhập và lượng bán chưa phản ánh trong tồn đầu. Đối chiếu bằng kiểm kê tại một mốc cuối chung.
- **Bắt đầu từ một mốc kiểm kê đã xác nhận:** Nếu thiếu cơ sở về tồn đầu lịch sử, đề nghị Kiệt chọn mốc kiểm kê làm mốc mở kho. Giữ lịch sử trước mốc trong hồ sơ riêng có truy vết. Chỉ cộng vào kho giao dịch sau mốc và chưa phản ánh. Nếu cần dùng giao dịch trước mốc cho báo cáo lợi nhuận lũy kế, xử lý phạm vi lịch sử độc lập sau khi Kiệt duyệt để tránh cộng lại vào kho.
- Lập danh sách chứng từ đã nằm trong tồn đầu. Xử lý riêng chứng từ nằm đúng mốc hoặc kỳ bán cắt qua mốc trước khi nhập. Tồn thực tế từ kiểm kê làm căn cứ đối chiếu. Chênh lệch chỉ làm thay đổi tồn qua đề nghị và phê duyệt điều chỉnh.

## 4. Sao lưu, chạy thử và nhập chính thức

1. Sau khi nhận bộ chuẩn hóa, chuẩn bị một cơ sở dữ liệu thật riêng dùng cấu trúc đã nghiệm thu. Dùng một bản thử riêng để kiểm tra quá trình chuyển. Giữ kho mẫu DEMO và QA tách biệt. Kiểm tra đích nhập không chứa dữ liệu giả lập trước khi chạy.
2. Trước mỗi lần nhập chính thức, tạo bản sao lưu cơ sở dữ liệu đích, ghi dấu kiểm SHA-256, thử khôi phục vào một cơ sở dữ liệu khác và xác minh nội dung. Không ghi đè cơ sở dữ liệu đang sử dụng khi thử phục hồi.
3. Lập bảng số liệu trước nhập theo cùng phạm vi và mốc. Đối chiếu 34 mã, số đợt và số dòng từng đợt, tổng lượng và tiền nhập, lượng bán theo ngày/kỳ và tồn theo từng mã. Khi các phân hệ tương ứng đã nghiệm thu, bổ sung tổng chi theo loại, doanh thu theo từng phương thức và tổng nguồn.
4. Chờ Kiệt duyệt đích nhập, mốc tồn đầu, kết quả xem trước và danh sách ngoại lệ. Sau đó nhập danh mục, tồn đầu đã xác nhận, chứng từ nhập/bán theo trình tự và cuối cùng đối chiếu kiểm kê. Tạm giữ chi phí, doanh thu thực tế và dữ liệu lợi nhuận cho đến khi các phân hệ đủ điều kiện.
5. Sau nhập, xuất bảng từ ERP và so từng chỉ tiêu với bảng nguồn, gồm định danh chứng từ, số dòng, số lượng và VNĐ. Đối với sai lệch, dừng đợt tiếp theo, ghi nhận nguyên nhân và đề xuất xử lý hoặc phục hồi sang môi trường riêng để Kiệt duyệt. Lưu biên bản kiểm tra trước/sau cùng dấu vết lô nhập.

Cả nguồn, bản chuẩn hóa và bản sao lưu thật được giữ trong khu vực riêng trên máy. Website tiếp tục chạy cục bộ trong phạm vi đã duyệt. Chuyển dữ liệu thật chỉ bắt đầu sau khi Kiệt xác nhận cách bàn giao và đích nhập.
