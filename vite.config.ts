import { vitePlugin as remix } from "@remix-run/dev";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    server: {
      host: "localhost",
      port: Number(process.env.PORT || env.PORT || 5173),
      allowedHosts: true,
    },
    plugins: [
      remix({
        ignoredRouteFiles: ["**/.*"],
      }),
    ],
  };
});
