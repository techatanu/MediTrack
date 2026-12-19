import { defineConfig } from '@playwright/test';

// Runs against the Docker setup: start it with `docker compose up` first.
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.js',
  reporter: process.env.CI ? [['github'], ['list']] : 'list', // 'github' shows failures on the run page
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
});
