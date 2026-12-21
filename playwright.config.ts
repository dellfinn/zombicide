import process from "node:process";
import { defineConfig } from "@playwright/test";

const baseURL = process.env.BASE_URL ?? "http://localhost:5173";
const isCi = (process.env.CI ?? "") !== "";
const executablePath =
  process.env.CHROMIUM_PATH !== undefined && process.env.CHROMIUM_PATH !== ""
    ? process.env.CHROMIUM_PATH
    : isCi
      ? undefined
      : "/usr/bin/chromium";

export default defineConfig({
  testDir: "tests",
  timeout: 120_000,
  use: {
    baseURL,
    launchOptions: {
      executablePath,
      args: ["--enable-unsafe-swiftshader"],
    },
  },
});
