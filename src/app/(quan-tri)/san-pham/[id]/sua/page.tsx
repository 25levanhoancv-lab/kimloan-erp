import { forbidden, notFound } from 'next/navigation';
import { requireUser } from '../../../../../server/auth';
import { parseId, productDetail } from '../../../../../server/products';
import { ProductForm } from '../../../../ui';

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  if ((await requireUser()).role !== 'owner') forbidden();
  const { id } = await params;
  if (!parseId(id)) notFound();
  const { product } = await productDetail(id);
  if (!product) notFound();
  return <><div className="page-title"><div><h1>Chỉnh sửa sản phẩm</h1><p className="muted">{product.sku} · {product.name}</p></div></div><ProductForm product={product}/></>;
}
