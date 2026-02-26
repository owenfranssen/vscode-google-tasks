import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    exclude: ['webview-ui/**', 'node_modules/**'],
    alias: {
      vscode: resolve(__dirname, 'src/__mocks__/vscode.ts')
    }
  }
})
