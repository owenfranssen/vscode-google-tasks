import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TasksSidebarProvider } from './TasksSidebarProvider'
import { ExtensionContext, Uri, workspace } from 'vscode'

function makeWebviewView() {
  const postMessage = vi.fn()
  let messageHandler: Function | undefined
  return {
    webview: {
      options: {} as any,
      html: '',
      postMessage,
      asWebviewUri: vi.fn((uri: any) => uri),
      cspSource: 'vscode-resource:',
      onDidReceiveMessage: vi.fn().mockImplementation((cb: Function) => {
        messageHandler = cb
        return { dispose: vi.fn() }
      })
    },
    _fire: (msg: any) => messageHandler?.(msg)
  }
}

describe('TasksSidebarProvider', () => {
  let ctx: ExtensionContext

  beforeEach(() => {
    ctx = new ExtensionContext()
    vi.mocked(workspace.getConfiguration).mockReturnValue({
      get: (key: string) => key === 'clientId' ? 'test-id' : 'test-secret'
    } as any)
  })

  it('posts isAuthenticated:false when no token exists', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue(undefined)

    const provider = new TasksSidebarProvider(ctx.extensionUri as any, ctx.secrets as any)
    const view = makeWebviewView()
    await provider.resolveWebviewView(view as any)

    expect(view.webview.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setState', isAuthenticated: false })
    )
  })

  it('sets webview html when resolved', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue(undefined)

    const provider = new TasksSidebarProvider(ctx.extensionUri as any, ctx.secrets as any)
    const view = makeWebviewView()
    await provider.resolveWebviewView(view as any)

    expect(view.webview.html).toContain('<html')
    expect(view.webview.html).toContain('id="root"')
  })
})
