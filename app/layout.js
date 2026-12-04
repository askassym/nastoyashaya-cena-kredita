import './globals.css';
import { Analytics } from '@vercel/analytics/next';

export const metadata = {
  title: 'Настоящая цена кредита',
  description: 'Калькулятор переплаты по кредиту и рассрочке с объяснением от ИИ',
};

export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
