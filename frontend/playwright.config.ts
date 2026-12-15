import { defineConfig, devices } from "@playwright/test";

const PORT = 8001;

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  // A separate container built from the current code, without a volume, so
  // every run starts with an empty database and never touches real data
  webServer: {
    command: `docker rm -f pm-e2e >/dev/null 2>&1; docker build -q -t pm-app .. && docker run --rm --name pm-e2e -p 127.0.0.1:${PORT}:8000 pm-app`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
