import { defineConfig } from '@playwright/test'
// 5176 is the portal dev server used by dev.sh and restriflow-dev, so the tests get their own port.
const port = 5196
export default defineConfig({ testDir: './tests', use: { baseURL: `http://127.0.0.1:${port}` }, webServer: { command: `bun run dev -- --port ${port} --strictPort`, url: `http://127.0.0.1:${port}`, reuseExistingServer: true }, projects: [{ name: 'desktop', use: { viewport: { width: 1440, height: 900 } } }, { name: 'mobile', use: { viewport: { width: 390, height: 844 } } }] })
