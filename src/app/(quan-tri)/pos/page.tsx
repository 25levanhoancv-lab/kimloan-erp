import { requireUser } from '../../../server/auth';
import { database } from '../../../server/db';
import { PosDesk } from '../../ui';
import { StaffSale } from './staff-sale';

export default async function POS() {
  const user = await requireUser(true);
  if(user.role==='staff')return <StaffSale/>;
  if (user.role !== 'owner') return <p>Chỉ chủ dự án được sử dụng mục POS trong ERP.</p>;
  const catalog = await database().query('SELECT sku,name,unit,active FROM products');
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
  return <PosDesk products={catalog.rows} today={today}/>;
}
