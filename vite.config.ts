import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    vue(),
    ui({
      router: false,
      colorMode: false,
      autoImport: false,
      theme: { colors: ['primary', 'secondary', 'info', 'success', 'warning', 'error'] },
      ui: { colors: { primary: 'amber', error: 'red', neutral: 'stone' } },
      icon: {
        mode: 'svg',
        clientBundle: { scan: { globInclude: ['src/**/*.{vue,ts}'] } },
      },
      experimental: { componentDetection: true },
    }),
  ],
  server: { port: 4517, strictPort: true },
  preview: { port: 4518, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
})
