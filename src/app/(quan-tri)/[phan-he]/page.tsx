import Link from 'next/link';
import { Settings, CircleDashed } from 'lucide-react';
import { forbidden, notFound } from 'next/navigation';
import { requireUser } from '../../../server/auth';
import { readAccess, transaction } from '../../../server/stock-ledger';
import { StockSettings } from '../stock-settings';
import { FinancePanel } from '../finance-panel';
import { RevenueOverview } from '../revenue-overview';
import { PasswordPanel } from '../password-panel';

const sections: Record<string, string> = {
  'hang-ton': 'Hàng tồn & đã bán',
  'chi-phi': 'Quản lý chi phí',
  'loi-nhuan': 'Tính lợi nhuận',
  'doanh-thu': 'Doanh thu hằng ngày',
};

export default async function Section({ params,searchParams }: { params: Promise<{ 'phan-he': string }>;searchParams:Promise<{ky?:string}> }) {
  const account = await requireUser();
  const section = (await params)['phan-he'];
  if (section === 'cai-dat') return <>
    <div className="page-title"><div><h1>Cài đặt hệ thống</h1><p className="muted">Thông tin tài khoản và chi nhánh.</p></div></div>
    <section className="panel"><span className="feature-icon"><Settings size={21}/></span><h2>{account.display_name}</h2>
      <p>{account.role === 'owner' ? 'Chủ dự án' : 'Người quản lý'}</p>
      <p className="muted">Chi nhánh Túy Loan</p>
      {account.role === 'manager' && <p className="notice">Quyền xem danh mục, bảng giá và chỉnh sửa đang chờ chủ dự án phê duyệt.</p>}
    </section>
    <PasswordPanel/>
    {account.role === 'owner' && <><StockSettings/><section className="panel history">
      <Link className="button" href="/cai-dat/nhat-ky">Nhật ký hoạt động</Link>
    </section></>}
  </>;
  if (section === 'chi-phi' || section === 'doanh-thu') {
    const revenue=section==='doanh-thu';
    const access=await transaction(client=>readAccess(client,account));
    if (!access(revenue?'revenueRead':'expenseRead')) forbidden();
    return <><div className="page-title"><h1>{sections[section]}</h1></div>
      {revenue?<RevenueOverview canWrite={access('revenueWrite')} canSyncPos={account.role==='owner'&&access('revenueWrite')} canExport={access('excelOut')} currentMonth={(await searchParams).ky==='thang-nay'}/>:
        <FinancePanel canWrite={access('expenseWrite')} canExport={access('excelOut')} owner={account.role==='owner'}/>}
    </>;
  }
  if (!Object.hasOwn(sections, section)) notFound();
  return <>
    <div className="page-title"><h1>{sections[section]}</h1></div>
    <section className="panel empty"><span className="feature-icon"><CircleDashed size={23}/></span>
      <h2>Đang chờ triển khai</h2>
      <p className="muted">Phân hệ này sẽ được triển khai sau khi giai đoạn tương ứng được phê duyệt.</p>
    </section>
  </>;
}
