# Mô hình dữ liệu đề xuất — chưa phê duyệt kỹ thuật
products: id, sku unique, name, unit, active.
product_prices: id, product_id, purchase_price, retail_price, effective_at.
import_batches: id, batch_code unique, date, note.
import_lines: id, batch_id, product_id, quantity, purchase_price_snapshot.
sales_entries: id, product_id, period_start, period_end, quantity, retail_price_snapshot, purchase_price_snapshot (quy tắc giá vốn chờ duyệt), status.
opening_stock: product_id, as_of_date, quantity, cost (chờ xác nhận mốc).
stocktakes / stocktake_lines: id, date, product_id, counted_quantity; lưu lịch sử.
stock_adjustments: id, product_id, date, signed_quantity, reason, approved_by.
expense_categories: id, name; expenses: id, date, type, amount, description, category_id, payer, status.
daily_revenues: id, business_date unique, cash, transfer, note, status (mô hình một bản ghi/ngày là đề xuất).
users / roles: id, role; không lưu mật khẩu dạng rõ.
audit_logs: actor, timestamp, entity, entity_id, before, after, reason.
Dùng khóa ngoại, ràng buộc dữ liệu, giao dịch nguyên tử và mã chống nhập trùng. Không lưu tổng dẫn xuất làm nguồn dữ liệu chính. Múi giờ nghiệp vụ Asia/Ho_Chi_Minh. Không đưa dữ liệu thật hoặc bí mật vào Git. Codex phải đề xuất schema cụ thể và phương án migration trước khi áp dụng.
