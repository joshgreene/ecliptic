import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: at("."), base: "./", publicDir: at("../public"),
  define: { "process.env.NEXT_PUBLIC_ASSETS": '"."', "process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY": "undefined", "process.env.NEXT_PUBLIC_CONVEX_URL": "undefined", "process.env.NEXT_PUBLIC_SOURCE_URL": "undefined" },
  resolve: { alias: { "@/lib/shared": at("./shared-demo.tsx"), "./shared": at("./shared-demo.tsx"), "@/lib/assistant": at("./assistant-demo.tsx"), "next/link": at("./shims.tsx"), "next/navigation": at("./shims.tsx"), "@clerk/nextjs": at("./shims.tsx"), "@": at("../src") } },
  worker: { format: "es" }, build: { outDir: at("../preview-dist"), emptyOutDir: true },
});
