import { requireUser } from '../../../server/auth';
import { Warehouse } from './warehouse';

export default async function StockPage() {
  await requireUser();
  return <Warehouse/>;
}
