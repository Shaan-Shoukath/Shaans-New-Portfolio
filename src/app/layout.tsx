import type { Metadata, Viewport } from "next";
import { Baloo_Chettan_2, Big_Shoulders_Stencil, Bricolage_Grotesque, Chilanka, Gochi_Hand, Martian_Mono } from "next/font/google";
import { INTRO_SKIP_SCRIPT } from "@/components/layout/IntroLoader";
import { Toaster } from "@/components/ui/sonner";
import { JsonLd } from "@/components/seo/JsonLd";
import { personJsonLd, siteConfig, websiteJsonLd } from "@/lib/seo";
import "./globals.css";

// The bench type system: each face is there to look like something on a real workbench.
// Body: Bricolage Grotesque, a grotesk with ink-trap quirks and opsz + wdth axes: warm and a
// little hand-made at text size, tight at heading size, so it sits beside the crate stencil.
const bricolage = Bricolage_Grotesque({ variable: "--font-sans", subsets: ["latin"], axes: ["opsz", "wdth"], display: "swap" });

// Display: Big Shoulders Stencil, the lettering sprayed on parts crates.
const stencil = Big_Shoulders_Stencil({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  display: "swap",
  adjustFontFallback: false,
});

// Labels and data: Martian Mono, squeezed with its width axis for label-maker strips.
const martian = Martian_Mono({ variable: "--font-mono-ui", subsets: ["latin"], axes: ["wdth"], display: "swap" });

// Handwriting: Gochi Hand, an upright felt-tip marker, for marker notes, tags and the guestbook
// whiteboard. One weight only: never bold it, never body copy.
const gochi = Gochi_Hand({ variable: "--font-hand", subsets: ["latin"], weight: "400", display: "swap" });

// Malayalam, Malayalam subset only: the browser fetches them only on pages that show Malayalam
// letters (unicode-range). Baloo Chettan 2 backs the display/body stacks, Chilanka the handwriting.
const balooChettan = Baloo_Chettan_2({ variable: "--font-ml", subsets: ["malayalam"], weight: ["600", "800"], display: "swap", preload: false });
const chilanka = Chilanka({ variable: "--font-ml-hand", subsets: ["malayalam"], weight: "400", display: "swap", preload: false });

const THEME_SCRIPT = `try{var t=localStorage.getItem("bench-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  title: { default: siteConfig.title, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  authors: [{ name: siteConfig.name, url: siteConfig.url }],
  creator: siteConfig.name,
  publisher: siteConfig.name,
  category: "technology",
  alternates: { canonical: "/" },
  openGraph: {
    title: siteConfig.title,
    description: siteConfig.description,
    url: siteConfig.url,
    siteName: siteConfig.name,
    locale: "en_IN",
    type: "profile",
    firstName: "Shaan",
    lastName: "Shoukath",
    username: "Shaan-Shoukath",
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.title,
    description: siteConfig.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
  other: { "llms-txt": `${siteConfig.url}/llms.txt` },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets landscape iPhones use the full width; the CSS pads with env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#2b2a27" },
    { media: "(prefers-color-scheme: light)", color: "#dcd7ca" },
  ],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en-IN"
      suppressHydrationWarning
      className={`${bricolage.variable} ${stencil.variable} ${martian.variable} ${gochi.variable} ${balooChettan.variable} ${chilanka.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SKIP_SCRIPT }} />
        {/* Applies a saved theme choice before paint; no choice = follow the system. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt" />
      </head>
      <body suppressHydrationWarning className="min-h-full bg-background text-foreground font-sans">
        <JsonLd data={personJsonLd()} />
        <JsonLd data={websiteJsonLd()} />
        {children}
        <Toaster richColors position="bottom-right" />
      </body>
    </html>
  );
}
