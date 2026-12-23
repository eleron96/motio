import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import path from "path";
import { resolveSiteIdentity, siteIdentityPlugin } from "./vite/siteIdentity";
import { readAppVersion, releaseArtifactsPlugin } from "./vite/releaseArtifacts";
import { serverDescriptionPlugin } from "./vite/serverDescription";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Emit source maps only when there is a Sentry token to upload them to: the
  // plugin uploads the maps for error symbolication and then deletes them from
  // the build output (filesToDeleteAfterUpload), so they never land in the served
  // nginx image. Every other build (Docker prod without a token, dev builds)
  // emits no maps at all, and "hidden" keeps the sourceMappingURL comment out of
  // the shipped JS. The nginx "map -> 404" rule stays as a belt-and-suspenders
  // backstop.
  const sentryEnabled = mode === "production" && Boolean(process.env.SENTRY_AUTH_TOKEN);
  const env = loadEnv(mode, process.cwd(), "VITE_");
  // Site address (canonical/social tags, robots, sitemap) and opt-in analytics.
  const siteIdentity = resolveSiteIdentity(env);

  return {
    server: {
      // This computer only: anyone who can reach a Vite 5 dev server over the
      // network can run code here (GHSA-p4f5-76q4-ffq7). The container in
      // infra/docker-compose.yml passes its own --host.
      host: "localhost",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [
      react({
        babel: {
          plugins: ["@lingui/babel-plugin-lingui-macro"],
        },
      }),
      siteIdentityPlugin(siteIdentity),
      releaseArtifactsPlugin(__dirname),
      serverDescriptionPlugin(__dirname, env.VITE_SUPABASE_ANON_KEY),
      sentryEnabled && sentryVitePlugin({
        org: process.env.SENTRY_ORG || "motio",
        project: process.env.SENTRY_PROJECT || "motio-frontend",
        authToken: process.env.SENTRY_AUTH_TOKEN,
        url: process.env.SENTRY_URL || "https://errors.motio.nikog.net",
        // Same name the app reports (APP_VERSION, src/shared/lib/sentry.ts).
        release: { name: readAppVersion(__dirname) },
        sourcemaps: {
          filesToDeleteAfterUpload: ["./dist/**/*.map"],
        },
      }),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      sourcemap: sentryEnabled ? "hidden" : false,
      // Vite ships an inline JS polyfill that emulates <link rel="modulepreload">
      // for browsers that don't support it natively. Every modern browser we
      // target (Chrome 89+, Safari 15+, Firefox 115+) ships native support, so
      // we drop the polyfill from index.html.
      modulePreload: { polyfill: false },
      rollupOptions: {
        output: {
          // Libraries change only with dependency updates, so their chunks keep
          // their hashes across releases and stay in returning visitors' cache.
          manualChunks: {
            'vendor-supabase': ['@supabase/supabase-js'],
            'vendor-date': ['date-fns'],
            'vendor-react': ['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler'],
            'vendor-ui': ['@radix-ui/react-menu', '@radix-ui/react-tooltip', '@radix-ui/react-dialog', '@floating-ui/dom', '@floating-ui/core', 'sonner', 'tailwind-merge', 'lucide-react'],
            'vendor-misc': ['zod', 'dompurify', '@tanstack/react-query', '@sentry/react'],
          },
        },
      },
    },
  };
});
