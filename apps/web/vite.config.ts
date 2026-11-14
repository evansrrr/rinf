import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    reactRouter(),
  ],
  optimizeDeps: {
    include: ["markdown-it"],
  },
  ssr: {
    noExternal: [
      "@rinf/core",
      "@rinf/i18n",
      "@rinf/ui",
      "@rinf/plugin-auth",
      "@rinf/plugin-comments",
      "@rinf/plugin-admin",
      "@rinf/plugin-markdown",
      "@rinf/plugin-oauth",
      "markdown-it",
    ],
  },
});
