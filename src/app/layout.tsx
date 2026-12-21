import type { Metadata } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme, themeBootScript } from "@/lib/theme";
import { arrivalScript } from "@/components/compass/compass-arrival";
import "./globals.css";
import "@/components/compass/compass-arrival.css";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    default: "Domains | Program Compass",
    template: "%s | Program Compass",
  },
  robots: { index: false, follow: false },
  icons: {
    icon: [
      {
        url: "/branding/program-compass-favicon-light-v1.png",
        type: "image/png",
        sizes: "32x32",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/branding/program-compass-favicon-dark-v1.png",
        type: "image/png",
        sizes: "32x32",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    apple: "/branding/program-compass-apple-v1.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const preference = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="en"
      className={inter.variable}
      data-theme={preference === "dark" ? "dark" : "light"}
      data-theme-preference={preference}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: themeBootScript + arrivalScript }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
