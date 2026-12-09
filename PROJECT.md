# KIMLOAN-ERP

**Tên đầy đủ** — Hệ thống quản trị kinh doanh Thời trang Kim Loan.

**Thư mục dự án** — `C:\Users\ADMIN\Documents\Codex\2026-12-07\b-n-s-l-ai-developer`

## Trách nhiệm

| Vai trò | Trách nhiệm |
| --- | --- |
| Kiệt | Chủ dự án và người phê duyệt cuối cùng |
| ChatGPT | Quản lý dự án, phân tích nghiệp vụ và xây dựng yêu cầu |
| Codex | Triển khai kỹ thuật với vai trò Senior Full-stack Developer |

## Môi trường phát triển

| Công cụ | Phiên bản đã xác minh |
| --- | --- |
| Node.js LTS | 26.14.0 |
| npm | 11.21.3 |
| Git for Windows (MinGit) | 2.56.1.windows.2 |

Các công cụ chạy từ thư mục `tools/` của dự án. Để gọi bằng tên lệnh trong PowerShell, thêm hai thư mục công cụ vào đường dẫn tìm lệnh của phiên hiện tại.

## Trạng thái ngày 07/12/2026

- Đã chuẩn bị môi trường và tài liệu quản lý dự án.
- Đã nhận và đối chiếu đủ bảy tài liệu nghiệp vụ phiên bản 1.0 trong `docs/`. Phạm vi chỉ gồm chi nhánh Túy Loan.
- Kiệt đã phê duyệt triển khai giai đoạn 1. Bản chạy thử cục bộ có đăng nhập, quyền chủ dự án và quản lý, danh mục sản phẩm, lịch sử giá và các trang khung. Kiệt đã nghiệm thu giai đoạn 1.
- Giữ nguyên công thức tài chính 1.0. Tỷ suất khuyến mãi và mất hàng chờ Kiệt phê duyệt mẫu số.
- Git cục bộ đã được khởi tạo trên nhánh `main`. Chưa kết nối GitHub.
- Để dữ liệu nghiệp vụ thật trong `private-data/` và giữ thông tin bảo mật bên ngoài mã nguồn. Xem danh sách tệp Git chuẩn bị lưu trước mỗi commit.
- Quy tắc làm việc nằm trong `AGENTS.md`. Lịch sử phát triển và lỗi được ghi trong `CHANGELOG.md`.

## Bản chạy thử giai đoạn 1

- Địa chỉ cục bộ là http://127.0.0.1:3000/. PostgreSQL 18.7 lắng nghe tại 127.0.0.1:55432.
- Từ thư mục dự án, chạy `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\local.ps1 Run`. Kiệt đã phê duyệt RemoteSigned trong tiến trình chạy tập lệnh.
- Dùng chế độ `Credentials` để xem tài khoản và mật khẩu kiểm thử ngay trên máy. Tệp lưu bí mật được bảo vệ bằng DPAPI và nằm ngoài Git.
- Tài khoản quản lý chỉ có quyền mặc định hạn chế. Dữ liệu trong bản thử là giả lập. Giai đoạn 2 đã được Kiệt phê duyệt. Triển khai online chờ phê duyệt riêng.

## Trạng thái nghiệm thu ngày 08/12/2026

- Đã lập trình giai đoạn 1. Đã kiểm tra bản dựng và chạy lại sáu nhóm kiểm thử kỹ thuật.
- Đã xác minh khôi phục kho Git và PostgreSQL vào nơi thử riêng. Bản sao lưu nằm ngoài Git.
- Kiệt đã chấp thuận báo cáo kiểm thử và nghiệm thu giai đoạn 1.
- Đã phê duyệt bổ sung nghiệp vụ tồn đầu kỳ, mốc kiểm kê, đối chiếu bán theo kỳ và quyền duyệt điều chỉnh. Xem docs/PHASE_2_BUSINESS_DECISIONS.md.
- Kiệt đã cấp phép lập trình giai đoạn 2. Giá vốn, định giá tồn và mẫu số tỷ suất chênh lệch còn chờ quyết định.

## Rà soát nghiệm thu kỹ thuật giai đoạn 1

- Kiệt đã xác nhận trực tiếp đăng nhập đúng vai trò Chủ dự án và Tổng quan đúng chi nhánh Túy Loan.
- Tám nhóm kiểm thử tự động và lần phục hồi PostgreSQL vào cơ sở dữ liệu thử riêng đều đạt. Báo cáo nằm trong outputs/PHASE_1_ACCEPTANCE_REPORT.md.
- Kiệt đã duyệt báo cáo nghiệm thu. Mốc phiên bản giai đoạn 1 được lưu trước khi lập trình giai đoạn 2.

## Bàn giao giai đoạn 2 ngày 08/12/2026

- Mốc nghiệm thu giai đoạn 1 là phase-1-accepted, commit 07e039f. Bản sao lưu trước migration nằm ngoài Git.
- Website giai đoạn 2 chạy cục bộ tại http://127.0.0.1:3104/, PostgreSQL tại 127.0.0.1:55435.
- Phân hệ Hàng tồn & đã bán gồm tồn đầu, lịch sử nhập theo đợt, hàng bán theo ngày/kỳ, tồn kho, kiểm kê, đề nghị và phê duyệt điều chỉnh, Excel, quyền chi tiết và nhật ký. Hướng dẫn ở docs/PHASE_2_OPERATIONS.md.
- Tám nhóm kiểm thử giai đoạn 2 và tám nhóm hồi quy giai đoạn 1 đã đạt trên cơ sở dữ liệu thử riêng. Đã phục hồi thử PostgreSQL giai đoạn 2 và đối chiếu dữ liệu. Cơ sở dữ liệu bàn giao chưa được gán tồn đầu.
- Chờ Kiệt nghiệm thu giai đoạn 2. Phương pháp giá vốn, định giá tồn, mẫu số tỷ suất khuyến mãi và mất hàng, triển khai online và giai đoạn 3 vẫn chờ quyết định.

## Chuẩn bị chuyển dữ liệu thật

Kế hoạch chuyển dữ liệu chi nhánh Túy Loan nằm trong docs/DATA_MIGRATION_PLAN.md. ChatGPT phụ trách tổng hợp dữ liệu nguồn. Chờ Kiệt xác nhận đầu vào, cơ sở dữ liệu riêng và mốc tồn đầu trước khi nhập chính thức. Chi phí, doanh thu thực tế và chỉ tiêu lợi nhuận đang ở bước chuẩn bị dữ liệu.

## Tích hợp ChatGPT cục bộ

Bản QA tích hợp chạy tại http://127.0.0.1:3105/cai-dat và dùng cơ sở dữ liệu riêng. JSON và MCP STDIO dùng cùng hàng chờ, có xem trước, phân quyền, chống nhập lặp và nhật ký. Hướng dẫn ở docs/CHATGPT_INTEGRATION.md. Dự án ChatGPT đã đọc được qua quyền hiện có. Bộ nguồn lịch sử giữ riêng ngoài Git và chờ đối soát trước khi nhập thật. Quyền gọi plugin ghi từ ChatGPT qua Secure MCP Tunnel còn cần xác minh.

## Xem trước chuyển dữ liệu kinh doanh

Cơ sở dữ liệu kinh doanh riêng kimloan_business_tuy_loan đang ở chế độ chỉ xem trước. Địa chỉ kiểm tra http://127.0.0.1:3108/cai-dat. Đã sao lưu, khôi phục riêng và diễn tập danh mục thành công. Chờ Kiệt xác nhận bản xem trước trước khi ghi dữ liệu kinh doanh. Dữ liệu nguồn và sao lưu giữ ngoài Git.

### Đối soát danh mục và tồn kho ngày 08/12/2026

Lô danh mục v3 đã được kiểm tra đủ 34 mã trên cơ sở dữ liệu kinh doanh chỉ xem trước. Chờ chủ dự án xác nhận lô trước khi nhập chính thức. Hồ sơ tồn kho T11, phiếu nhập đợt 3 và đầu vào tài chính được giữ riêng để đối chiếu phạm vi giao dịch đã tính vào số dư và dữ liệu còn thiếu.

## Vận hành cục bộ với danh mục đã duyệt

- Website vận hành tại http://127.0.0.1:3110. Dữ liệu Túy Loan dùng cơ sở dữ liệu và thông tin đăng nhập tách biệt với QA. Danh mục v3 đã được sao lưu, phục hồi thử, đối soát và nhập chính thức. Tồn đầu và dữ liệu giao dịch được nhập từ thao tác thực tế của Kiệt.
- Có phân hệ chi phí, doanh thu ngày, báo cáo lợi nhuận 1.0, tổng quan, nhật ký, quyền quản lý và đổi mật khẩu. Các chỉ số thiếu đầu vào hiển thị chưa xác định. Giữ các quyết định giá vốn và tỷ suất ở trạng thái chờ.
- Tích hợp và chuyển lịch sử tạm dừng. Mã tích hợp và dữ liệu nguồn được lưu riêng. Tài khoản thử trước đây đã vô hiệu hóa trên cơ sở dữ liệu kinh doanh. Git cục bộ, chưa cấu hình remote.
- Mở, tắt và sao lưu qua các tệp .cmd. Hướng dẫn và báo cáo được xuất riêng theo yêu cầu. Chờ Kiệt nghiệm thu vận hành trước khi quyết định đưa website online.

## Vận hành theo kỳ kiểm kê

Kiểm kê định kỳ là luồng chính cho số hàng bán. Số bán suy ra và tồn cuối được ghi đồng thời, có đối chiếu giao dịch bán nhập thủ công, nhiều đợt nhập và các điều chỉnh đã duyệt. Báo cáo theo kỳ giữ riêng số bán chưa có ngày giờ và bảo toàn lịch sử. Công thức tài chính 1.0 tiếp tục áp dụng.

## Báo cáo và giao diện vận hành

Tài chính sử dụng giá vốn hàng đã bán cho lãi gộp thực tế. Doanh thu có thể lưu tổng ngày khi chưa biết phương thức thanh toán. Doanh thu theo kỳ và theo ngày có đối soát, chủ dự án xác nhận nguồn nếu chênh lệch. Chi phí đầu tư có thể lưu ngày chưa xác định và chỉ tính vào lũy kế toàn bộ. Website dùng giao diện sáng và logo gốc do Kiệt cung cấp. Địa chỉ vận hành tiếp tục là localhost cổng 3110.

## Báo cáo tài chính
- Doanh thu hằng ngày ghi tổng thực thu và lưu lịch sử cập nhật. Chi tiết phương thức thanh toán cũ tiếp tục được lưu.
- Tính lợi nhuận và Tổng quan dùng chung phạm vi và công thức. Chênh lệch giữa doanh thu ngày và kỳ đã chốt được trình bày tại mục đối soát.

- Báo cáo lợi nhuận áp dụng phạm vi chi phí do chủ dự án xác nhận. Báo cáo kỳ 1 gồm nhóm đầu tư ban đầu đã bàn giao, các kỳ sau tính chi phí phát sinh thuộc kỳ.

## Truy cập ERP từ xa
- Cấu hình dự kiến dùng Caddy trên TCP 443 với xác thực chứng chỉ ACME qua TLS. DNS công cộng phải trỏ tới IP ngoài của modem và đường truyền phải nhận kết nối đến.
- Caddy ghi đè Host và thông tin HTTPS khi chuyển yêu cầu tới ERP trên loopback. Endpoint tích hợp cục bộ bị chặn ở Caddy. PostgreSQL chỉ phục vụ trên loopback.
- Chỉ mở cổng sau khi được phê duyệt; nghiệm thu từ mạng di động trước khi chia sẻ đường dẫn. Duy trì lối tắt cục bộ để mở ERP và sao lưu.

### Phương án ngrok được chọn
Lối tắt Mở website khởi động ERP cục bộ và ngrok khi có tên miền miễn phí cùng token đã lưu bằng Windows DPAPI. Lối tắt Tắt website dừng cả hai. Gateway chỉ lắng nghe loopback, vô hiệu hóa ghi lại nội dung yêu cầu trong trình kiểm tra cục bộ của ngrok, chặn API tích hợp và giới hạn lượt gửi biểu mẫu đăng nhập. PostgreSQL vẫn dùng loopback. Cần kích hoạt tài khoản ngrok và nghiệm thu đường dẫn từ mạng di động trước khi bàn giao.

- Báo cáo giá trị hàng tồn lấy đơn giá nhập lịch sử đã xác nhận khi thống nhất giữa các phiếu và giá bán lẻ mới nhất trong danh mục. Chỉ tiêu lợi nhuận gộp tiềm năng tính riêng trên các mã đủ dữ liệu và không tham gia báo cáo lợi nhuận thực tế.

## Phiếu nhập lịch sử và tồn kiểm kê
Phiếu nhập có ngày thực nhận độc lập với kiểm kê. Nếu phiếu được lưu sau khi một kỳ liên quan đã chốt, hàng chờ đối soát xuất hiện trong tổng phiếu nhập và lịch sử. Hệ thống chỉ cộng thêm vào tồn sổ sách khi chủ dự án xác nhận hàng chưa nằm trong tồn kiểm kê. Mốc áp dụng tồn là mốc kỹ thuật sau kỳ đã chốt, được lưu tách khỏi ngày thực nhận.

## Triển khai Cloud

Xem [kế hoạch triển khai Cloud](docs/CLOUD_DEPLOYMENT.md). Môi trường cục bộ và ngrok tiếp tục phục vụ trong giai đoạn thử nghiệm. Chuyển đổi dữ liệu chính thức sau khi Kiệt phê duyệt.

## Vận hành Production

KIM LOAN ERP sử dụng Render và Neon Production. Hệ thống cục bộ giữ bản dữ liệu gốc để phục hồi và đã khóa ghi đối với tài khoản vận hành. Dùng lối tắt sao lưu Production để tạo bản sao PostgreSQL qua TLS.
