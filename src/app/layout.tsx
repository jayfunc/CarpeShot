import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const description =
  "Free and open-source screenshot beautifier. Backgrounds, browser frames, annotations, blur redaction, PNG up to 6K and MP4 — no watermark, no account.";

export const metadata: Metadata = {
  title: "CarpeShot — Screenshot beautifier",
  description,
  applicationName: "CarpeShot",
  openGraph: {
    title: "CarpeShot — Screenshot beautifier",
    description,
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "CarpeShot — Screenshot beautifier",
    description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="h-full">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('carpeshot:theme')||'dark';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
