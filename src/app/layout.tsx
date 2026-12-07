import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import "./globals.scss";

const display = Inter_Tight({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const serif = Instrument_Serif({ subsets: ["latin"], variable: "--font-serif", weight: "400", style: ["italic", "normal"] });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "500"] });

const url = process.env.NEXT_PUBLIC_SITE_URL ?? "https://washflow.app";

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: "WashFlow — Car wash management software, in 3D",
  description:
    "Scroll through a car wash: arrival, rinse, snow foam and air dry, then watch the finished job land in the WashFlow dashboard. Car wash management software for jobs, billing, customers and staff.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "WashFlow",
    title: "WashFlow — Every wash, in flow",
    description: "A scroll-driven 3D tour of a car wash, from the bay to the books.",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: "WashFlow — Every wash, in flow" },
};

export const viewport: Viewport = {
  themeColor: "#05060a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable} ${serif.variable} ${mono.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
