import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "lostfoundportal",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-08",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DJANGO_BACKEND_URL: bindings.text(process.env.DJANGO_BACKEND_URL ?? "http://localhost:8000"),
    },
  }),
});
