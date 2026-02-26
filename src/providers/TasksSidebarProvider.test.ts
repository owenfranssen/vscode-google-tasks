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

  it('posts authenticated empty state when no task lists exist', async () => {
    const provider = new TasksSidebarProvider(ctx.extensionUri as any, ctx.secrets as any)
    const view = makeWebviewView()

    ;(provider as any).webviewView = view as any
    ;(provider as any).tasksClient = {
      getLists: vi.fn().mockResolvedValue([])
    }

    await (provider as any)._startSync()

    expect(view.webview.postMessage).toHaveBeenCalledWith({
      type: 'setState',
      isAuthenticated: true,
      taskLists: [],
      currentListId: '',
      tasks: []
    })
  })

  it('recovers to signed-out state when startup sync fails', async () => {
    const provider = new TasksSidebarProvider(ctx.extensionUri as any, ctx.secrets as any)
    vi.spyOn((provider as any).auth, 'getAuthenticatedClient').mockRejectedValue(new Error('invalid_grant'))
    const view = makeWebviewView()

    await expect(provider.resolveWebviewView(view as any)).resolves.toBeUndefined()
    expect(ctx.secrets.delete).toHaveBeenCalledWith('googleTasks.refreshToken')
    expect(view.webview.postMessage).toHaveBeenCalledWith({
      type: 'setState',
      isAuthenticated: false,
      taskLists: [],
      currentListId: '',
      tasks: []
    })
    expect(view.webview.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error'
      })
    )
  })

})
