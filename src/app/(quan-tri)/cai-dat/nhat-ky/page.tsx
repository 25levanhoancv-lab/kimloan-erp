import Link from 'next/link';
import { forbidden } from 'next/navigation';
import { requireUser } from '../../../../server/auth';
import { database } from '../../../../server/db';
import { dateTime } from '../../../format';

const labels: Record<string,string> = {
  create:'Tạo sản phẩm', edit:'Sửa sản phẩm', password_changed:'Đổi mật khẩu',
  account_created:'Tạo tài khoản', account_disabled:'Vô hiệu hóa tài khoản',
  finance_create:'Ghi giao dịch tài chính', finance_edit:'Sửa giao dịch tài chính',
  opening:'Tồn đầu kỳ', save:'Lưu chứng từ', approve:'Duyệt điều chỉnh',
  cancel:'Hủy chứng từ', grant:'Đổi quyền kho',
};

export default async function Activity({searchParams}:{searchParams:Promise<{trang?:string}>}) {
  if((await requireUser()).role!=='owner') forbidden();
  const page=Math.max(1,Math.min(100000,Number.parseInt((await searchParams).trang??'',10)||1));
  const {rows}=await database().query<{scope:string;entry_id:string;at:Date;display_name:string;event:string;target:string}>(`
    SELECT a.*,u.display_name FROM (
      SELECT 'Sản phẩm' AS scope,a.id::text AS entry_id,a.occurred_at AS at,a.actor_id,a.event,p.sku AS target
        FROM audit_logs a JOIN products p ON p.id=a.product_id
      UNION ALL SELECT 'Kho',id::text,happened_at,actor_id,operation,entity_id FROM stock_audit
      UNION ALL SELECT 'Tài chính',id::text,changed_at,actor_id,
        CASE WHEN before_data IS NULL THEN 'finance_create' ELSE 'finance_edit' END,entry_id::text FROM finance_audit
      UNION ALL SELECT 'Tài khoản',id::text,occurred_at,user_id,event,user_id::text FROM account_audit
    ) a JOIN users u ON u.id=a.actor_id
    ORDER BY a.at DESC,a.scope,a.entry_id DESC LIMIT 51 OFFSET $1
  `,[(page-1)*50]);
  return <><div className="page-title"><h1>Nhật ký hoạt động</h1></div>
    <section className="panel">
      {!rows.length && <p>Chưa có thao tác được ghi nhận.</p>}
      {!!rows.length && <div className="table-scroll"><table>
        <thead><tr><th>Thời điểm</th><th>Phân hệ</th><th>Người dùng</th><th>Hoạt động</th><th>Mã tham chiếu</th></tr></thead>
        <tbody>{rows.slice(0,50).map(row=><tr key={row.scope+row.entry_id}>
          <td>{dateTime(row.at)}</td><td>{row.scope}</td><td>{row.display_name}</td><td>{labels[row.event]??row.event}</td><td>{row.target}</td>
        </tr>)}</tbody>
      </table></div>}
      {page>1&&<Link className="button" href={'?trang='+(page-1)}>Trang trước</Link>}
      {rows.length>50&&<Link className="button" href={'?trang='+(page+1)}>Trang sau</Link>}
    </section>
  </>;
}
