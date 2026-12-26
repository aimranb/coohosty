import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import fr from '../../../messages/fr.json';
export const metadata: Metadata = { title: 'COOHOSTY — Administration', robots: { index: false, follow: false }, manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'COOHOSTY', statusBarStyle: 'default' }, icons: { icon: '/logo/favicon.svg', apple: '/app-admin/apple-180.png' } };
export const viewport: Viewport = { themeColor: '#faf7f2' };
export default function AdminLayout({ children }: { children: React.ReactNode }) { return <NextIntlClientProvider locale="fr" messages={{ admin: fr.admin }}>{children}</NextIntlClientProvider>; }
