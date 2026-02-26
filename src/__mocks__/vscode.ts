import { vi } from 'vitest'

export const workspace = {
  getConfiguration: vi.fn().mockReturnValue({
    get: vi.fn()
  }),
  onDidChangeConfiguration: vi.fn()
}

export const window = {
  showErrorMessage: vi.fn(),
  showInformationMessage: vi.fn(),
  onDidChangeWindowState: vi.fn().mockReturnValue({ dispose: vi.fn() })
}

export const env = {
  openExternal: vi.fn().mockResolvedValue(true)
}

export const commands = {
  registerCommand: vi.fn().mockReturnValue({ dispose: vi.fn() })
}

export const Uri = {
  parse: vi.fn((s: string) => ({ toString: () => s })),
  joinPath: vi.fn((_base: unknown, ...parts: string[]) => ({
    fsPath: '/mock/' + parts.join('/'),
    toString: () => 'vscode-resource:/mock/' + parts.join('/')
  }))
}

export class ExtensionContext {
  secrets = {
    get: vi.fn().mockResolvedValue(undefined),
    store: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined)
  }
  extensionUri = Uri.parse('vscode-extension://mock')
  subscriptions: { dispose(): void }[] = []
}
