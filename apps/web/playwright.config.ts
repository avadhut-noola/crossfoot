import { defineConfig } from "@playwright/test";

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
  webServer: {
    command: "npm run build && npm run preview -- --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: false,
  },
});
