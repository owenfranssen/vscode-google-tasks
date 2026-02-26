import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GoogleAuth } from './GoogleAuth'
import { ExtensionContext, workspace } from 'vscode'

describe('GoogleAuth', () => {
  let ctx: ExtensionContext
  let auth: GoogleAuth

  beforeEach(() => {
    ctx = new ExtensionContext()
    vi.mocked(workspace.getConfiguration).mockReturnValue({
      get: (key: string) => key === 'clientId' ? 'test-client-id' : 'test-secret'
    } as any)
    auth = new GoogleAuth(ctx.secrets as any)
  })

  it('getAuthenticatedClient returns null when no token stored', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue(undefined)
    const client = await auth.getAuthenticatedClient()
    expect(client).toBeNull()
  })

  it('getAuthenticatedClient returns OAuth2Client when token exists', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue('mock-refresh-token')
    const client = await auth.getAuthenticatedClient()
    expect(client).not.toBeNull()
  })

  it('signOut deletes the stored token', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue('mock-refresh-token')
    const client = await auth.getAuthenticatedClient()
    client!.setCredentials({ access_token: 'fake-access-token' })
    vi.spyOn(client!, 'revokeToken').mockResolvedValue({} as any)

    await auth.signOut()

    expect(ctx.secrets.delete).toHaveBeenCalledWith('googleTasks.refreshToken')
  })
})
