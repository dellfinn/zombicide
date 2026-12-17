import {defineConfig} from '@playwright/test'
export default defineConfig({
  testDir:'tests',timeout:120000,
  use:{baseURL:process.env.BASE_URL || 'http://localhost:5173',launchOptions:{
    executablePath:process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'),
    args:['--enable-unsafe-swiftshader']
  }}
})
