import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = {title:'Smart English AI | English Quest',description:'Học tiếng Anh theo nhiệm vụ và năng lực.'};
export default function RootLayout({children}:{children:ReactNode}) {
 return <html lang="vi"><body><header><Link href="/" className="brand">English Quest <span>SMART ENGLISH AI</span></Link></header>{children}<footer>Smart English AI 2.0 · Foundation Preview</footer></body></html>;
}
