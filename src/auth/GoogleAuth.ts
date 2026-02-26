import { OAuth2Client } from 'google-auth-library'
import * as http from 'http'
import * as vscode from 'vscode'

const REDIRECT_PORT = 3141
const SECRET_KEY = 'googleTasks.refreshToken'
const SCOPE = 'https://www.googleapis.com/auth/tasks'

export class GoogleAuth {
  private oauth2Client: OAuth2Client

  constructor(private readonly secrets: vscode.SecretStorage) {
    const config = vscode.workspace.getConfiguration('googleTasks')
    const clientId = config.get<string>('clientId') ?? ''
    const clientSecret = config.get<string>('clientSecret') ?? ''
    this.oauth2Client = new OAuth2Client({
      clientId,
      clientSecret,
      redirectUri: `http://localhost:${REDIRECT_PORT}/callback`
    })
  }

  async getAuthenticatedClient(): Promise<OAuth2Client | null> {
    const refreshToken = await this.secrets.get(SECRET_KEY)
    if (!refreshToken) return null
    this.oauth2Client.setCredentials({ refresh_token: refreshToken })
    return this.oauth2Client
  }

  async signIn(): Promise<OAuth2Client> {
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

  private _waitForCallback(): Promise<string> {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const url = new URL(req.url!, `http://localhost:${REDIRECT_PORT}`)
        const code = url.searchParams.get('code')
        res.end('Authenticated. You can close this tab.')
        if (code) {
          server.close(() => resolve(code))
        } else {
          server.close(() => reject(new Error('No auth code received')))
        }
      })
      server.listen(REDIRECT_PORT, async () => {
        const authUrl = this.getAuthUrl()
        await vscode.env.openExternal(vscode.Uri.parse(authUrl))
      })
      server.on('error', reject)
    })
  }
}
