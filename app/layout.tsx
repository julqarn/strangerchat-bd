import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'StrangerChat BD — Talk to one random stranger',
  description: 'Anonymous, text-only random chat. No sign-up needed. 18+ only.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
