import './globals.css';

export const metadata = {
  title: 'Настоящая цена кредита',
  description: 'Калькулятор переплаты по кредиту и рассрочке с объяснением от ИИ',
};

export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
