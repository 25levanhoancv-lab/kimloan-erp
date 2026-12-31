# Nhật ký phát triển KIMLOAN-ERP

## Giới hạn hủy hóa đơn POS

- Tài khoản nhân viên không còn quyền hủy hoặc hoàn hóa đơn đã lưu. Chủ dự án tiếp tục xử lý hủy qua quầy quản trị.

## Ghi lệnh in POS theo từng hóa đơn

- Quầy nhân viên ghi lệnh in riêng cho hóa đơn đang mở. Máy chủ tự tiếp nhận theo phiên bản lịch sử mới nhất và thử lại khi quầy khác vừa lưu.

## Khắc phục lỗi in ngay sau khi lưu đơn nhân viên

- Bỏ qua tên nhân viên cũ do quầy gửi lại khi cập nhật hóa đơn, giữ tên đã lưu phía máy chủ và tiếp tục kiểm tra các trường còn lại.

## Chẩn đoán lỗi hóa đơn bị khóa trên POS

- Ghi tên trường gây từ chối lưu đối với tài khoản nhân viên, giữ nội dung hóa đơn ngoài nhật ký.

## Ghi nhận lệnh in khi quầy POS vừa được cập nhật

- Cho phép đồng bộ thêm lệnh in của nhân viên vào lịch sử mới nhất sau khi kiểm tra phiếu gốc, kèm nhật ký phân biệt lỗi dữ liệu và xung đột khi lưu.

## Lưu đơn nhân viên khi nhiều quầy cùng bán

- Đối chiếu đơn mới với lịch sử vừa cập nhật, thử lưu lại một lần khi đủ điều kiện và trả về lịch sử mới để quầy tiếp tục mở hóa đơn.

## Thông báo tự động khi lưu đơn POS

- Nhận diện hóa đơn mới từ lịch sử POS khi quầy thiếu tín hiệu thông báo và chỉ gửi sau khi lưu thành công.

## Giá trị hàng tồn theo POS

- Thêm giá trị theo giá nhập, giá bán và lợi nhuận gộp tiềm năng theo số lượng tồn POS. Dùng chung quy tắc giá sổ kho và hiển thị những mã chưa định giá được.

## Tồn theo POS trên Báo cáo tổng

- Hiển thị tồn theo bán hàng POS cùng với tồn sổ sách, dùng chung dữ liệu với phân hệ Hàng tồn và đã bán.

## Tổng hợp tất cả đợt kiểm kê

- Báo cáo sau kiểm kê có chế độ xem tất cả kỳ đã chốt, tổng hợp các nguồn doanh thu đã xác nhận và tính tỷ suất trên số liệu cộng dồn.

## Tên đợt kiểm kê trên báo cáo

- Hiển thị số thứ tự ghi nhận và ngày kiểm kê trong tên kỳ trên các báo cáo, dùng nguyên mã kỳ khi lọc.

## Bộ lọc tuần trước trên Báo cáo tổng

- Báo cáo bán hàng POS có thêm lựa chọn Tuần trước, tính từ thứ Hai đến Chủ nhật theo múi giờ Việt Nam.

## Sửa mã hàng trên báo cáo POS

- Chủ dự án có thể sửa mã hàng theo hóa đơn và số lượng đối soát. Báo cáo bán hàng và tồn POS áp dụng phiếu sửa lưu trong lịch sử, giữ nguyên hóa đơn gốc.

## Tồn kho song song theo POS

- Thêm báo cáo tồn theo POS cạnh báo cáo kiểm kê. Dùng tồn đợt 2 và hóa đơn KL25122026-011 làm mốc, cập nhật nhập sau kiểm kê và bán ròng sau hóa đơn.

## Bổ sung tài chính sau chốt kiểm kê

- Chủ dự án có thể ghi doanh thu thực tế và bổ sung giá vốn cho mã còn thiếu. Lưu căn cứ đối soát riêng và giữ bản kiểm kê đã chốt.

## Tính lại tổng số lượng tồn kho

- Thẻ số lượng tồn lấy tổng nhập trừ lượng xuất đã ghi trong sổ kho.

## 23/12/2026

- Báo cáo sau kiểm kê hiển thị chênh lệch biên lãi gộp với ký hiệu % (lý thuyết trừ thực tế). Giữ nguyên chênh lệch tiền và tỷ lệ hao hụt trên trang Lợi nhuận.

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

- Kiệt nghiệm thu bản chạy thử giai đoạn 1 và duyệt riêng giai đoạn 2.
- Kết nối kho GitHub Private khi Kiệt tạo hoặc cung cấp kho.

## 08/12/2026

### Giai đoạn 1

- Khởi tạo Next.js App Router, React, TypeScript và PostgreSQL cục bộ. Thêm migration, hai tài khoản thử và danh mục giả lập.
- Dựng giao diện tiếng Việt, bảy mục điều hướng, đăng nhập và đăng xuất, danh mục thêm/sửa/tìm kiếm, giá theo lịch sử và nhật ký chỉnh sửa.
- Giới hạn xem và sửa danh mục ở vai trò chủ dự án. Mật khẩu ứng dụng được băm bằng scrypt và mật khẩu kiểm thử được mã hóa bằng DPAPI cho tài khoản Windows.
- Đã chạy kiểm tra TypeScript, bản dựng Next.js, npm audit và sáu nhóm kiểm thử Chromium. Đã mở địa chỉ cục bộ bằng lệnh khởi chạy Microsoft Edge và nhận HTTP 200.

### Lỗi và cách xử lý

- npm và lượt dựng Next.js đầu tiên gặp lỗi EPERM khi tạo thư mục. Chuẩn bị đường dẫn cài đặt tương thích, cài thư viện và dựng lại thành công.
- PowerShell mặc định chặn tập lệnh. Kiệt đồng ý RemoteSigned chỉ trong tiến trình chạy tập lệnh.
- initdb chờ mật khẩu trong chế độ tương tác, sau đó khởi tạo thành công bằng luồng nội bộ truyền bí mật trong bộ nhớ. Playwright với Edge không khởi chạy được trong môi trường kiểm thử, nên chuyển sang Chromium Headless Shell.
- Phiên máy chủ nền khép lại khi lệnh khởi chạy kết thúc. Bản chạy thử được giữ trong một phiên đang chạy và có lệnh khởi động lại.

### Chuẩn bị nghiệm thu trực tiếp

- Xác minh sao lưu và phục hồi thử mã nguồn, PostgreSQL. Chạy lại sáu nhóm kiểm thử kỹ thuật giai đoạn 1.
- Ghi quyết định nghiệp vụ bổ sung của Kiệt vào docs/PHASE_2_BUSINESS_DECISIONS.md. Giữ nguyên công thức tài chính 1.0.
- Bắt đầu hướng dẫn Kiệt nghiệm thu trực tiếp giai đoạn 1. Chưa có xác nhận nghiệm thu và chưa bắt đầu lập trình giai đoạn 2.

### Rà soát nghiệm thu kỹ thuật giai đoạn 1

- Mở rộng kiểm thử Chromium cho điều hướng, đối chiếu số sản phẩm, dữ liệu nhập, sửa thông tin và trạng thái. Chạy tám nhóm kiểm thử thành công.
- Tạo bản sao lưu mới và xác minh khôi phục PostgreSQL vào cơ sở dữ liệu thử riêng, giữ cơ sở dữ liệu nguồn trong quá trình phục hồi.
- Xuất báo cáo nghiệm thu kỹ thuật và đề xuất giai đoạn 2. Kiệt đã xác nhận đăng nhập và trang Tổng quan, chưa xác nhận nghiệm thu toàn giai đoạn.

### Phê duyệt triển khai giai đoạn 2

- Kiệt đã nghiệm thu giai đoạn 1 và cho phép triển khai giai đoạn 2. Đã đối chiếu bản sao lưu PostgreSQL với SHA-256 của lần khôi phục thành công.

### Triển khai và bàn giao giai đoạn 2

- Lưu mốc Git phase-1-accepted và kiểm tra bản sao lưu. Áp dụng migration 002 trên bản phục hồi trước khi mở bản bàn giao cục bộ.
- Bổ sung tồn đầu, nhập hàng theo đợt có phiên bản và hủy hiệu lực, đối chiếu bán ngày/kỳ, biến động tồn, kiểm kê và điều chỉnh có duyệt.
- Bổ sung quyền quản lý mặc định hạn chế, nhật ký, bốn mẫu XLSX, nhập nguyên tử có xem trước và xuất theo bộ lọc/quyền.
- Sửa lỗi Windows tạo thư mục bản dựng, kiểm tra nguồn POST cục bộ, truy vấn hủy đợt nhập và truy vấn ẩn giá của đợt nhiều dòng. Chọn phiên bản thư viện ghi XLSX có kết quả npm audit bằng 0.
- Tám nhóm kiểm thử giai đoạn 2 và tám nhóm hồi quy đã chạy đạt. Đã phục hồi bản sao dữ liệu giả lập giai đoạn 2 vào cơ sở dữ liệu khác. Kiệt chưa nghiệm thu giai đoạn 2.

### Chuẩn bị chuyển dữ liệu thật

- Bổ sung kế hoạch chuẩn hóa, xem trước, kiểm tra trùng, chọn mốc kho, sao lưu, khôi phục thử và đối soát trước/sau nhập.
- Xác định ánh xạ từ sổ bàn giao sang bốn mẫu nhập hiện hành. Các nhóm chưa thể nhập chính thức có trang chuẩn bị riêng.
- Chưa nhận dữ liệu nguồn và chưa nhập hoặc thay đổi cơ sở dữ liệu.

### Tích hợp ChatGPT cục bộ

- Dùng công cụ ChatGPT chính thức để đọc dự án và đối chiếu các tệp nguồn. Chuẩn bị các lô JSON lịch sử có tham chiếu và lưu dữ liệu thật ngoài Git.
- Bổ sung migration 003, API cục bộ, màn hình xem trước và xác nhận, cùng công cụ MCP STDIO có quyền giới hạn.
- Kiểm thử trên PostgreSQL QA riêng bằng dữ liệu giả lập. Bản giai đoạn 2 tiếp tục chạy riêng. Chi phí và doanh thu đang dùng hàng chờ, chưa ghi vào phân hệ nghiệp vụ.

### Diễn tập chuyển dữ liệu Túy Loan

- Đối chiếu lại nguồn từ ChatGPT, bổ sung lô danh mục có tham chiếu và ghi nhận khác biệt giữa nguồn.
- Tách cơ sở dữ liệu kinh doanh khỏi dữ liệu giả lập, khóa ghi sổ khi xem trước. Bổ sung bảng mã, tên, đơn vị và giá trên màn hình đối soát.
- Sao lưu trước diễn tập và khôi phục vào đích riêng. Diễn tập danh mục thành công, không ghi vào dữ liệu kinh doanh.

### Đối soát dữ liệu kinh doanh ngày 08/12/2026

- Đối chiếu danh mục, xác minh đủ giá nhập, giá bán và đơn vị tính cho toàn bộ lô mới.
- Kiểm thử trình duyệt với chế độ xem trước và xác minh máy chủ chặn thao tác ghi chính thức.
- Tách tham chiếu tồn đầu, số dư đợt 1–2 và các bản ghi lịch sử đang cần đối chiếu trước khi ghi sổ.

### Bàn giao vận hành cục bộ ngày 08/12/2026

- Sao lưu và phục hồi thử trước khi nhập danh mục. Đối soát toàn bộ lô trong cơ sở dữ liệu phục hồi trước khi ghi chính thức. Sửa mặc định trạng thái hoạt động được phát hiện trong lần diễn tập.
- Bổ sung chi phí, doanh thu ngày, Excel, tổng quan, báo cáo theo công thức 1.0, phân quyền, đổi mật khẩu và nhật ký.
- Tách tài khoản vận hành, khóa truy cập dữ liệu kinh doanh của tiến trình xem trước cũ và tạm dừng tích hợp.
- Kiểm thử hồi quy danh mục và kho, kiểm thử tài chính, Excel, quyền, giao diện di động và phục hồi sao lưu. Dùng Webpack theo cấu hình dự án và tạo trước thư mục dựng Next.js để xử lý lỗi tạo thư mục trên Windows.
- Tạo lối khởi động, tắt và sao lưu cục bộ. Website vận hành trên loopback.

- Kiểm thử đóng và mở lại website bằng lối vận hành từ hai tiến trình riêng. Tín hiệu dừng chỉ áp dụng cho phiên website hiện tại.

### Chuẩn bị sử dụng hằng ngày

- Tạo bốn lối tắt trên Desktop, cấu hình khởi động website với Chrome và bổ sung hướng dẫn kiểm tra sau khi khởi động lại Windows.
- Kiểm tra đúng danh mục chính thức và chưa có giao dịch, tạo bản sao lưu trước nhập liệu và phục hồi thử vào cơ sở dữ liệu riêng.

### Quản lý hàng bán theo kỳ kiểm kê

- Bổ sung nhập tồn thực tế bằng tay hoặc Excel, xem trước và chốt kỳ. Tồn cuối làm căn cứ của kỳ sau, với đối soát đợt nhập và điều chỉnh đã duyệt.
- Lưu kỳ lịch sử chưa biết ngày giờ theo thứ tự chứng từ. Cập nhật danh mục tồn, số bán lũy kế, xếp hạng và lợi nhuận theo kỳ.
- Kiểm thử trên bản phục hồi trước khi ghi dữ liệu thực. Đã đối chiếu số bán thủ công để tránh trừ tồn hai lần, khóa thao tác ảnh hưởng các kỳ đã chốt và giữ mốc chưa biết ngoài báo cáo theo ngày.

### Hiển thị giá trị tồn kho theo giá nhập lịch sử

- Tính giá trị tồn từ phiếu nhập còn hiệu lực, hiển thị theo mã và tổng trên kho, danh mục chi tiết và Tổng quan. Mã có giá nhập không thống nhất hoặc thiếu căn cứ tiếp tục chưa xác định.
- Sắp xếp mã theo thứ tự số tự nhiên. Lưu ngày kiểm kê đã xác nhận riêng với giờ. Hiển thị tồn đầu lịch sử theo mốc trước phiếu nhập.
- Kiểm thử trên bản phục hồi với giá danh mục thay đổi, phiếu nhập có giá khác và phiếu đã hủy. Đối soát từng mã và xác nhận sổ nhập, bán, tồn giữ nguyên.

### Đồng bộ báo cáo hàng bán và tồn kho

- Tổng kho hiển thị phần đã xác định và liệt kê các mã còn thiếu số tồn. Tổng quan, kho và báo cáo Excel sử dụng cùng tóm tắt.
- Tab Hàng đã bán đọc kỳ kiểm kê đã chốt và chứng từ thủ công còn ngoài số liệu đã đối soát. Phần bán đã gộp vào kỳ chỉ hiển thị một lần. Báo cáo không tạo thêm biến động kho và tách riêng doanh thu lý thuyết.
- Kiểm thử đối chiếu cơ sở dữ liệu kinh doanh và thử trên dữ liệu QA với hai lần nhập, bán thủ công, chốt bổ sung, lọc kỳ và thay đổi số mã đã xác định tồn.

### Giao diện kết quả kiểm kê theo kỳ

- Đưa kỳ gần nhất và các chỉ số lên đầu tab Kiểm kê. Bổ sung lựa chọn lịch sử, bảng chi tiết theo thứ tự số tự nhiên và xuất Excel riêng từng kỳ.
- Dùng lại dữ liệu kỳ đã chốt. Hiển thị riêng điều chỉnh tăng và giảm, giá trị tồn có căn cứ và ngày giờ theo dữ liệu xác nhận.
- Chuyển biểu mẫu nhập tồn sang nút Tạo kỳ. Dữ liệu đã chốt tiếp tục được bảo toàn.

### Doanh thu, chi phí, lợi nhuận và nhận diện

- Hỗ trợ tổng doanh thu ngày chưa phân loại thanh toán. Đối soát doanh thu ngày với tổng kỳ và ghi lịch sử chọn nguồn. Cập nhật công thức lợi nhuận theo chỉ thị của Kiệt.
- Hỗ trợ chi phí chưa xác định ngày, tham chiếu duy nhất, lọc và xuất Excel. Cập nhật số liệu đã duyệt trong giao dịch, kiểm tra chạy lại và giữ kho nguyên vẹn.
- Cập nhật giao diện sáng, menu, Tổng quan và logo từ nguồn đã xác nhận. Địa chỉ cục bộ được giữ theo quyết định của chủ dự án.

## 2026-12-08
- Nâng cấp bảng điều khiển Doanh thu hằng ngày và Tính lợi nhuận. Bổ sung biểu đồ, tỷ suất theo mẫu số đã duyệt và phân biệt lợi nhuận ròng với số còn lại sau chi phí đã ghi.
- Lưu lựa chọn tổng kỳ do chủ dự án xác nhận và bảo toàn các giao dịch doanh thu theo ngày.

- Thống nhất chỉ tiêu lợi nhuận ròng sau chi phí đã ghi trên Tổng quan, Tính lợi nhuận và Excel. Nhóm chi phí đầu tư đã duyệt được tính riêng cho kỳ kiểm kê đợt 1 và chỉ tính một lần khi lũy kế.

- Ghi nhận chi phí đầu tư đã duyệt trong báo cáo khoảng ngày bao trọn kỳ kiểm kê đợt 1. Hiển thị biên lợi nhuận cạnh kết quả chính và hướng dẫn mở kỳ khi bộ lọc cắt ngang kỳ.

## 2026-12-09
- Chuẩn bị hỗ trợ ghi dữ liệu qua tên miền HTTPS bằng danh sách nguồn được phép và cookie bảo mật. Giữ chế độ truy cập cục bộ, chuẩn bị cấu hình Caddy và xác nhận tài khoản kiểm thử đã vô hiệu hóa trên cơ sở dữ liệu kinh doanh.

- Chuẩn bị lối vận hành ngrok miễn phí cùng ERP cục bộ, nhập cấu hình qua cửa sổ Windows, giới hạn lượt thử đăng nhập và chặn API tích hợp ở gateway. Không thay đổi modem, tường lửa hoặc giao dịch kinh doanh.

- Sửa biểu mẫu cục bộ cấu hình ngrok. Kiểm tra nguồn và mã phiên biểu mẫu, chuyển mã qua kênh riêng cho PowerShell, xác minh bản mã hóa DPAPI trước khi lưu và hiển thị nguyên nhân khi lưu thất bại.

- Thêm biểu mẫu cục bộ để lưu mã tài khoản zrok bằng Windows DPAPI. Đã kiểm thử với mã giả và tệp riêng trước khi kích hoạt tài khoản thật.

- Tổng quan và Tồn kho dùng chung số tổng nhập, bán, tồn và giá trị tồn theo giá nhập lịch sử đã xác nhận hoặc giá bán lẻ hiện hành. Lợi nhuận gộp tiềm năng chỉ tính các mã có đủ hai đơn giá và số lượng tồn. Bảng tồn kho và Excel có đơn giá, giá trị và dòng tổng theo bộ lọc.

- Tổng quan đưa doanh thu tháng, doanh thu thực tế và lợi nhuận lên nhóm chính. Doanh thu tháng dùng ngày địa phương Việt Nam và dữ liệu thực thu theo ngày. Nhóm phụ có sáu chỉ số cùng biểu đồ tỷ suất chung mẫu số doanh thu lý thuyết.
- Phiếu nhập trước kỳ đã chốt được lưu độc lập và chờ đối soát tồn. Xác nhận đã phản ánh hoặc chưa phản ánh được lưu vào nhật ký; ngày nhập và kết quả kiểm kê cũ được giữ nguyên.
- Màn hình chốt kỳ cho phép ghi doanh thu thực tế đã xác nhận trong cùng giao dịch. Các phiếu chờ đối soát được cảnh báo trước khi chốt mã liên quan.

## Khôi phục vận hành và chuẩn bị Cloud

- Bổ sung giám sát khởi động lại ERP, ngrok và PostgreSQL cục bộ, cùng cơ chế chống chạy trùng.
- Thêm cấu hình kết nối PostgreSQL qua TLS cho Cloud và tài liệu chuyển đổi. Cloud chưa nhận dữ liệu kinh doanh.

## Bảo vệ đăng nhập trên Cloud

- Giới hạn số lần thử đăng nhập theo tài khoản và toàn dịch vụ trên Cloud. Cơ chế có cửa sổ một phút và khởi tạo lại khi tiến trình khởi động.

## Mở vận hành Production

- Khôi phục dữ liệu lên Neon Production, đối soát và cấp quyền vận hành sau phê duyệt.
- Kiểm tra quyền ghi bằng giao dịch hoàn tác, duy trì phiên và số liệu sau khi khởi động lại Render.
- Thêm sao lưu PostgreSQL Cloud với vai trò chỉ đọc và xác minh bản sao bằng phục hồi riêng.

## Danh sách sản phẩm

- Hiển thị cột STT nối tiếp giữa các trang và tính lại theo kết quả tìm kiếm.

## Kết nối doanh thu và hàng bán POS

- Đồng bộ doanh thu thuần từ POS kể từ 20/12/2026. Ngày nhập tay khác số được đưa ra đối soát.
- Hiển thị hàng bán theo kiểm kê và hàng bán thực tế theo mã và size trong phân hệ kho.
- Chọn size từng dòng tại mục Thanh toán.

## Tổng quan POS

- Sắp xếp lại các thẻ doanh thu, số bán mới, chỉ số trung bình, thanh toán và đổi hàng. Bỏ thẻ Sản phẩm bán ròng khỏi Tổng quan.

- Màn Bán hàng POS có báo cáo xếp hạng sản phẩm và size theo khoảng ngày, dựa trên lượng bán sau đổi hàng.

- Cải thiện khoảng đệm, thêm chỉ số doanh thu thuần và lọc sản phẩm trong Hàng đã bán thực tế.

- Khôi phục ô chọn sản phẩm dạng danh sách trong mục Hàng khách lấy mới của POS.

- POS đổi hàng hỗ trợ gõ tìm sản phẩm, chọn hoặc nhập tay size và sửa giảm giá bill mới ngay khi đối chiếu thanh toán.

- Gộp chức năng gõ và chọn từ danh sách vào cùng một ô Sản phẩm và một ô Size khi đổi hàng POS.

- Mở Đổi hàng POS toàn màn hình, thêm nút về lịch sử và xếp từng mục đối chiếu thanh toán trên một dòng riêng.

- Hiển thị danh mục dạng thẻ bên cạnh phiếu Đổi hàng POS, có tìm theo mã hoặc tên và đánh dấu sản phẩm đang chọn.

- Cho xem trước hóa đơn đổi hàng trước khi in. Lưu phiếu đổi bất đồng bộ, báo tiến độ và mở bill ngay sau khi máy chủ xác nhận.

- POS cho xác nhận hoàn tất từ hóa đơn đổi hàng xem trước và hiển thị thông báo đã lưu kèm mã phiếu sau khi máy chủ xác nhận.

- Gom bộ lọc thời gian Tổng quan POS và bổ sung Tháng này, Tháng trước theo ngày Việt Nam.

- Xếp hạng hàng bán thực tế qua POS theo mã, mở chi tiết size và gom các kỳ vào một bộ lọc thời gian.

- Sắp xếp thanh điều hướng POS theo thứ tự Bán hàng, Khách hàng, Cài đặt in, Sản phẩm, Lịch sử & doanh thu, Tổng quan.

- Thêm Báo cáo tổng cho chủ dự án, gồm doanh thu POS, hiệu quả bán hàng, xếp hạng và chi tiết size theo thời gian, cùng báo cáo lợi nhuận theo đợt kiểm kê.

- Nhóm báo cáo sau kiểm kê theo Lý thuyết, Thực tế và Chênh lệch, dùng nhãn ngắn và giữ công thức hiện hành.

- Báo cáo tổng có mục Hiệu quả kinh doanh, lấy lãi gộp theo ngày kiểm kê và trừ toàn bộ chi phí đã ghi trong phạm vi lọc.

- Hiệu quả kinh doanh hiển thị giá vốn phải trả, làm nổi bật lợi nhuận ròng và tách kết quả bán hàng khỏi nhóm chi phí.

- Đưa Báo cáo tổng lên đầu thanh điều hướng chính và bỏ liên kết Tổng quan khỏi danh sách.

- Bỏ mục Tính lợi nhuận khỏi thanh điều hướng chính của ERP.

- Báo cáo tổng có mục Quản lý tồn kho, dùng chung chỉ số số lượng, giá trị theo giá nhập và giá bán, cùng lãi gộp tiềm năng với phân hệ kho.

- Chuẩn bị thông báo Telegram cho đơn POS đã lưu. Chỉ gửi khi có cấu hình nhóm nhận trên máy chủ.

- Thêm báo cáo Telegram lúc 21:00, 07:00 và theo lệnh /baocao trong nhóm đã cấu hình.

- Tin báo cáo Telegram tách ba nhóm, ưu tiên doanh thu và số đơn trước.

- Các bộ lọc báo cáo POS, tồn kho, hiệu quả kinh doanh và doanh thu dùng Tuần này từ thứ Hai đến hôm nay.

- Thêm quyền nhân viên chỉ bán hàng POS, sắp xếp tab POS và kèm báo cáo lũy kế trong tin đơn mới.

- Nhân viên dùng quầy POS chung. Sản phẩm và Tổng quan bị làm mờ và khóa.
