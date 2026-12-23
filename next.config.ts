import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "exceljs"],
  outputFileTracingIncludes: {
    "/api/technology/previews": [
      "./node_modules/@sparticuz/chromium/bin/**",
      "./node_modules/playwright-core/**/*.{js,json}",
    ],
    "/api/data-exchange/**": ["./data/references/*.json"],
    "/api/assistant/knowledge": [
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
  // The Compass switcher arrives as /?from=switcher. Without any session, go
  // straight to sign-in so its hand-off screen continues instead of restarting.
  // Presentation only: every protected page still authorizes its own session.
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "query", key: "from", value: "switcher" }],
        missing: [
          { type: "cookie", key: "__Secure-better-auth.session_token" },
          { type: "cookie", key: "better-auth.session_token" },
        ],
        destination: "/login?reason=expired",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        // CSS Modules need Turbopack's own scoping; this rule would drop it.
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
