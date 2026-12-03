import type { Metadata } from "next";
import { RegisterServiceWorker } from "../components/register-service-worker";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kubo Maker",
  description: "Plataforma operativa de Kubo Maker",
  applicationName: "Kubo Maker",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>
        <RegisterServiceWorker />
        {children}
      </body>
    </html>
  );
}
