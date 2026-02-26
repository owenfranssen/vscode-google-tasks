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

  it('signIn stores refresh token and returns client', async () => {
    const mockCode = 'auth-code-123'
    vi.spyOn(auth as any, '_waitForCallback').mockResolvedValue(mockCode)

    const mockTokens = { refresh_token: 'new-refresh-token', access_token: 'new-access-token' }
    vi.spyOn(auth['oauth2Client'], 'getToken').mockResolvedValue({ tokens: mockTokens } as any)

    const client = await auth.signIn()

    expect(ctx.secrets.store).toHaveBeenCalledWith('googleTasks.refreshToken', 'new-refresh-token')
    expect(client).not.toBeNull()
  })

  it('signIn throws when no refresh_token returned', async () => {
    vi.spyOn(auth as any, '_waitForCallback').mockResolvedValue('some-code')
    vi.spyOn(auth['oauth2Client'], 'getToken').mockResolvedValue({ tokens: { access_token: 'only-access' } } as any)

    await expect(auth.signIn()).rejects.toThrow('No refresh token')
  })

  it('signOut skips revokeToken when no access_token', async () => {
    const revokeSpy = vi.spyOn(auth['oauth2Client'], 'revokeToken').mockResolvedValue({} as any)

    await auth.signOut()

    expect(revokeSpy).not.toHaveBeenCalled()
    expect(ctx.secrets.delete).toHaveBeenCalledWith('googleTasks.refreshToken')
  })

  it('getAuthUrl returns a valid Google OAuth URL', () => {
    const url = auth.getAuthUrl()
    expect(url).toContain('accounts.google.com')
    expect(url).toContain('tasks')
  })
})
