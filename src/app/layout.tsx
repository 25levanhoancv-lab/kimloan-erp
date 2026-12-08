import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'KIM LOAN ERP', description: 'Quản trị kinh doanh Thời trang Kim Loan · Túy Loan' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
