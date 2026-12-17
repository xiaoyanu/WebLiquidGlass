import { defineConfig } from 'vite'

export default defineConfig({
  optimizeDeps: { entries: ['index.html', 'examples/html/index.html'] },
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'LiquidGlass',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'es' ? 'index.js' : 'liquid-glass.iife.js'),
    },
  },
})
