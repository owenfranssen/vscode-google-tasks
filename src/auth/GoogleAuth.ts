import { OAuth2Client } from 'google-auth-library'
import * as http from 'http'
import * as vscode from 'vscode'

const REDIRECT_PORT = 3141
const SECRET_KEY = 'googleTasks.refreshToken'
const SCOPE = 'https://www.googleapis.com/auth/tasks'

export class GoogleAuth {
  private oauth2Client: OAuth2Client

  constructor(private readonly secrets: vscode.SecretStorage) {
    this.oauth2Client = new OAuth2Client({
      redirectUri: `http://localhost:${REDIRECT_PORT}/callback`
    })
  }

  async getAuthenticatedClient(): Promise<OAuth2Client | null> {
    const refreshToken = await this.secrets.get(SECRET_KEY)
    if (!refreshToken) return null
    this._refreshClientFromSettings()
    this.oauth2Client.setCredentials({ refresh_token: refreshToken })
    return this.oauth2Client
  }

  async signIn(): Promise<OAuth2Client> {
    this._refreshClientFromSettings()
    const code = await this._waitForCallback()
    const { tokens } = await this.oauth2Client.getToken(code)
    if (!tokens.refresh_token) {
      throw new Error('No refresh token — ensure prompt: consent is set')
    }
    await this.secrets.store(SECRET_KEY, tokens.refresh_token)
    this.oauth2Client.setCredentials(tokens)
    return this.oauth2Client
  }

  async signOut(): Promise<void> {
    const creds = this.oauth2Client.credentials
    if (creds.access_token) {
      await this.oauth2Client.revokeToken(creds.access_token)
      await this.oauth2Client.revokeCredentials()
    }
    await this.secrets.delete(SECRET_KEY)
  }

  getAuthUrl(): string {
    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [SCOPE],
      prompt: 'consent'
    })
  }

  private _refreshClientFromSettings(): void {
    const config = vscode.workspace.getConfiguration('googleTasks')
    const clientId = (config.get<string>('clientId') ?? '').trim()
    const clientSecret = (config.get<string>('clientSecret') ?? '').trim()

    if (!clientId || !clientSecret) {
      throw new Error(
        'Missing Google OAuth settings. Set googleTasks.clientId and googleTasks.clientSecret in this window/workspace settings.'
      )
    }

    const existingCredentials = this.oauth2Client.credentials
    this.oauth2Client = new OAuth2Client({
      clientId,
      clientSecret,
      redirectUri: `http://localhost:${REDIRECT_PORT}/callback`
    })
    this.oauth2Client.setCredentials(existingCredentials)
  }

  private _waitForCallback(): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false
      const timeout = setTimeout(() => {
        finish(new Error('Timed out waiting for Google OAuth callback'))
      }, 2 * 60_000)

      const finish = (result: string | Error) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        server.close()
        if (typeof result === 'string') {
          resolve(result)
        } else {
          reject(result)
        }
      }

      const server = http.createServer((req, res) => {
        const url = new URL(req.url ?? '/', `http://localhost:${REDIRECT_PORT}`)
        if (url.pathname !== '/callback') {
          res.statusCode = 404
          res.end('Not found')
          return
        }

        const code = url.searchParams.get('code')
        const authError = url.searchParams.get('error')
        res.setHeader('Connection', 'close')
        res.end('Authenticated. You can close this tab.')

        if (code) {
          finish(code)
        } else if (authError) {
          finish(new Error(`Google OAuth error: ${authError}`))
        } else {
          finish(new Error('No auth code received'))
        }
      })

      server.listen(REDIRECT_PORT, async () => {
        try {
          const authUrl = this.getAuthUrl()
          const opened = await vscode.env.openExternal(vscode.Uri.parse(authUrl))
          if (!opened) {
            finish(new Error('Failed to open browser for Google sign-in'))
          }
        } catch (error) {
          finish(error instanceof Error ? error : new Error('Failed to start OAuth flow'))
        }
      })

      server.on('error', (error) => finish(error))
    })
  }
}
