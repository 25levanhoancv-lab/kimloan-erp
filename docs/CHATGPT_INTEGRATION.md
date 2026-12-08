# Tích hợp ChatGPT và KIMLOAN-ERP

Chỉ áp dụng Thời trang Kim Loan, chi nhánh Túy Loan. Phần tiếp nhận nhận cùng định dạng lô JSON cho giao diện ERP và công cụ MCP. Các gói được giữ ở dạng bản nháp đến khi chủ dự án xác nhận. Không đặt dữ liệu kinh doanh hoặc khóa kết nối trong Git.

## Bản chạy thử

Bản tích hợp tại http://127.0.0.1:3105/cai-dat dùng cơ sở dữ liệu QA riêng. Bản chạy giai đoạn 2 tại cổng 3104 tiếp tục sử dụng dữ liệu hiện có. Bản QA chỉ nhận dữ liệu giả lập. Các gói lịch sử thật đã chuẩn bị được giữ riêng trong private-data/chatgpt-tuy-loan-import.

Trên bản QA, đăng nhập tài khoản chủ dự án, chọn **Cài đặt hệ thống → Tiếp nhận dữ liệu từ ChatGPT**. Chọn một gói JSON rồi bấm **Xem trước gói JSON**. Đối chiếu trạng thái, dòng lỗi, tổng lượng và tổng tiền nếu xác định được. **Làm mới đối soát** khi dữ liệu đích thay đổi. **Xác nhận lô** chỉ xuất hiện khi không còn dòng lỗi hoặc chờ quyết định. Lô đã gửi qua MCP hiển thị qua **Xem lô đã nhận**.

Để khởi động lại bản thử, chạy từ PowerShell ở thư mục dự án:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\integration-local.ps1 Run -Database kimloan_qa_20261208_102714
```

## Một gói JSON

Gói nhận phiên bản schema 1, nhánh tuy-loan, mã lô duy nhất phía nguồn, một loại dữ liệu và mảng records từ 1 đến 250 bản ghi. Giới hạn yêu cầu 512 KB. Mỗi bản ghi có externalId ổn định, sourceRef dẫn về tài liệu nguồn và data. Ví dụ hoàn toàn giả lập:

```json
{
  "version": 1,
  "branch": "tuy-loan",
  "batchId": "demo-qa-danh-muc-001",
  "kind": "products",
  "records": [
    {
      "externalId": "qa-san-pham-001",
      "sourceRef": "Ví dụ giả lập",
      "data": {
        "sku": "SYNC-DEMO",
        "name": "Áo mẫu kiểm thử",
        "unit": "Cái",
        "purchasePrice": null,
        "retailPrice": "0"
      }
    }
  ]
}
```

Tiền, số lượng và phiên bản gửi dưới dạng chuỗi số nguyên. Null thể hiện thiếu dữ liệu. Khi cập nhật danh mục có sẵn, gửi một externalId mới và expectedVersion đúng với phiên bản ERP. Ô giá thiếu giữ giá hiện có, ô giá bằng 0 chỉ được ghi khi nguồn xác nhận. Danh mục, nhập hàng, bán ngày/kỳ và kiểm kê dùng các kiểm tra nghiệp vụ chung. Luồng chỉnh sửa chứng từ kho hiện có tiếp tục xử lý các bản sửa. Tồn đầu do Kiệt xác nhận theo mốc trong giao diện. Lịch sử giá theo mốc, tồn báo cáo, chi phí, doanh thu và lợi nhuận nguồn vào hàng chờ.

## Quyền và khả năng khôi phục

- API chỉ phục vụ loopback. Tài khoản Kiệt xem, làm mới và xác nhận qua phiên ERP có kiểm tra nguồn POST. Khóa tích hợp riêng chỉ gửi bản nháp và xem trạng thái lô của kênh MCP. Khóa được giữ mã hóa bằng DPAPI trên Windows. Tiến trình ERP chỉ cần hàm băm khóa.
- Mã lô cùng nội dung trả lại kết quả hiện có. Bản ghi cùng mã nguồn và dữ liệu đã áp dụng được đánh dấu trùng. Cùng mã nguồn nhưng khác dữ liệu sinh xung đột. Khi xác nhận, ERP kiểm tra lại token xem trước, quyền và dữ liệu rồi ghi nguyên tử trong một giao dịch.
- Kiểm thử MCP dùng STDIO cục bộ. Để ChatGPT Project gọi trực tiếp, cần xác minh workspace hỗ trợ thao tác ghi, quyền tạo plugin, quyền Platform và Secure MCP Tunnel. Khi đủ quyền, cấu hình plugin riêng, cho phép hai công cụ gửi bản nháp và tra cứu trạng thái. Không mở website hoặc PostgreSQL ra Internet.
- Chuyển dữ liệu thật theo DATA_MIGRATION_PLAN.md. Xác nhận cơ sở dữ liệu sạch riêng, sao lưu và thử khôi phục, kiểm tra mã và mốc mở kho. Giai đoạn 3 chờ phê duyệt riêng.
