import "./../styles/globals.css";
import localFont from "next/font/local";
import RQProvider from "@/components/RQProvider";
import Head from "@/components/SEO/Head";

// Pretendard에서 쓰는 글자만 뽑은 것 (라이선스는 fonts/OFL.txt)
const sans = localFont({
  src: "../assets/fonts/CourseFitSans.woff2",
  weight: "45 920",
  display: "swap",
  variable: "--font-scheduler",
  adjustFontFallback: false,
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={sans.variable}>
      <Head />
      <body>
        <RQProvider>{children}</RQProvider>
      </body>
    </html>
  );
}
