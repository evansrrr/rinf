import { reactRouter } from "@react-router/dev/vite";
import { cloudflareDevProxy } from "@react-router/dev/vite/cloudflare";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [cloudflareDevProxy(), tailwindcss(), reactRouter()],
  optimizeDeps: {
    include: ["markdown-it"],
  },
  ssr: {
    noExternal: [
      "@rinf/core",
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
