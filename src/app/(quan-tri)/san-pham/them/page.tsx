import { forbidden } from 'next/navigation';
import { requireUser } from '../../../../server/auth';
import { ProductForm } from '../../../ui';

export default async function NewProduct() {
  if ((await requireUser()).role !== 'owner') forbidden();
  return <><div className="page-title"><h1>Thêm sản phẩm</h1></div><ProductForm/></>;
}
