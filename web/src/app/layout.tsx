import type { Metadata } from "next";
import { Bricolage_Grotesque, JetBrains_Mono, Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-bricolage",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Standoff: Voice Bargaining Studio",
  description: "Practise real-world bargaining with mood-reactive AI sellers powered by Sarvam AI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${bricolage.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#090A0D] text-[#F5F5F2] antialiased selection:bg-[#E8FF47] selection:text-[#090A0D]">
        {children}
      </body>
    </html>
  );
}
