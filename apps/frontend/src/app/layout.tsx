import { Vazirmatn } from "next/font/google";
import type { Metadata } from "next";

import "./globals.css";
import { SidebarProvider } from "@/context/SidebarContext";
import { ThemeProvider } from "@/context/ThemeContext";
import QueryProvider from "@/shared/providers/query-provider";
import PageTransition from "@/shared/components/motion/PageTransition";

export const metadata: Metadata = {
  title: { default: "Support Center", template: "%s | Support Center" },
  description: "Customer support workspace and help center.",
};

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-vazirmatn",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`font-sans dark ${vazirmatn.variable}`}>
      <body className="dark:bg-gray-900">
        <ThemeProvider>
          <SidebarProvider>
            <QueryProvider>
              <PageTransition>{children}</PageTransition>
            </QueryProvider>
          </SidebarProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
