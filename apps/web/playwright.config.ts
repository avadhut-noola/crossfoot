import { defineConfig } from "@playwright/test";

const API = "http://127.0.0.1:8788";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: "http://localhost:4173",
    // Uses the installed Chrome, which GitHub's Ubuntu runners also have, so nothing is downloaded.
    channel: "chrome",
  },
  webServer: [
    {
      command: "npm run build && npm run preview -- --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: false,
      env: { VITE_API_URL: API },
    },
    {
      // The real API with saved results, so no GPU is used.
      command: "node ../api/src/local.ts",
      url: `${API}/health`,
      reuseExistingServer: false,
      env: { EXTRACTOR: "saved", PORT: "8788", SAVED_DELAY_MS: "1000" },
    },
  ],
});
