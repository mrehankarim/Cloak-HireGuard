import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";

export const metadata: Metadata = {
  title: "HireGuard AI — Security-Enforced HR Workspace",
  description:
    "NexaWorks Technologies HR Management, Permission-Aware RAG, and Cloak Policy Enforcement Gateway",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col bg-[#F7F7F5] text-[#111113]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
