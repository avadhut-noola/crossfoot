import { execSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** The commit this build came from. The release job waits until the live site shows it. */
function commit() {
  if (process.env.AWS_COMMIT_ID) return process.env.AWS_COMMIT_ID;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: "commit",
      transformIndexHtml: () => [
        { tag: "meta", attrs: { name: "commit", content: commit() }, injectTo: "head" },
      ],
    },
  ],
  test: { environment: "jsdom", include: ["test/**/*.test.{ts,tsx}"] },
});
