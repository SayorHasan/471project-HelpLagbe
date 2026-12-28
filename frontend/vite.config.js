import nightColors from "./nightColors.js"
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  css: { postcss: { plugins: [nightColors] } },
  plugins: [react()],
})
