import { defineConfig } from "@playwright/test";

// Set E2E_PORT when another program already uses the usual port.
const PORT = Number(process.env.E2E_PORT ?? 4173);
const API_PORT = PORT + 4615;
const SITE = `http://localhost:${PORT}`;
const API = `http://127.0.0.1:${API_PORT}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: SITE,
    // A missing button should fail fast, not after the whole test time.
    actionTimeout: 10_000,
    // Uses the installed Chrome, which GitHub's Ubuntu runners also have, so nothing is downloaded.
    channel: "chrome",
  },
  webServer: [
    {
      command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
      url: SITE,
      reuseExistingServer: false,
      env: { VITE_API_URL: API },
    },
    {
      // The real API with saved results, so no GPU is used.
      command: "node ../api/src/local.ts",
      url: `${API}/health`,
      reuseExistingServer: false,
      env: { EXTRACTOR: "saved", PORT: String(API_PORT), SITE, SAVED_DELAY_MS: "1000" },
    },
  ],
});
