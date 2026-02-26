import * as vscode from 'vscode'
import { GoogleAuth } from '../auth/GoogleAuth'
import { TasksClient } from '../api/TasksClient'
import { SyncManager } from '../sync/SyncManager'
import type { WebviewMessage, WebviewState } from '../types'

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

export class TasksSidebarProvider implements vscode.WebviewViewProvider {
  private webviewView?: vscode.WebviewView
  private syncManager?: SyncManager
  private tasksClient?: TasksClient
  private readonly auth: GoogleAuth

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly secrets: vscode.SecretStorage
  ) {
    this.auth = new GoogleAuth(secrets)
  }

  async resolveWebviewView(webviewView: vscode.WebviewView): Promise<void> {
    this.webviewView = webviewView
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')]
    }
    webviewView.webview.html = this._getHtml(webviewView.webview)
    webviewView.webview.onDidReceiveMessage((msg: WebviewMessage) => this._handleMessage(msg))

    try {
      const authClient = await this.auth.getAuthenticatedClient()
      if (authClient) {
        this.tasksClient = new TasksClient(authClient)
        await this._startSync()
      } else {
        this._postState({ isAuthenticated: false, taskLists: [], currentListId: '', tasks: [] })
      }
    } catch (err) {
      await this._recoverFromStartupError(err)
    }
  }

  async signOut(): Promise<void> {
    await this.auth.signOut()
    this.syncManager?.stop()
    this.syncManager = undefined
    this.tasksClient = undefined
    this._postState({ isAuthenticated: false, taskLists: [], currentListId: '', tasks: [] })
  }

  private async _handleMessage(msg: WebviewMessage): Promise<void> {
    try {
      switch (msg.type) {
        case 'signIn':
          await this._doSignIn()
          break
        case 'refresh':
          await this.syncManager?.refresh()
          break
        case 'switchList':
          this.syncManager?.switchList(msg.listId)
          break
        case 'addTask':
          await this.tasksClient?.createTask(msg.listId, msg.title, msg.parentId)
          await this.syncManager?.refresh()
          break
        case 'updateTask':
          await this.tasksClient?.updateTask(msg.listId, msg.taskId, { title: msg.title })
          await this.syncManager?.refresh()
          break
        case 'completeTask':
          await this.tasksClient?.setTaskStatus(msg.listId, msg.taskId, msg.completed ? 'completed' : 'needsAction')
          await this.syncManager?.refresh()
          break
        case 'deleteTask':
          await this.tasksClient?.deleteTask(msg.listId, msg.taskId)
          await this.syncManager?.refresh()
          break
      }
    } catch (err) {
      this._postError(err instanceof Error ? err.message : 'Unknown error')
    }
  }

  private async _doSignIn(): Promise<void> {
    const authClient = await this.auth.signIn()
    this.tasksClient = new TasksClient(authClient)
    this._postState({ isAuthenticated: true, taskLists: [], currentListId: '', tasks: [] })
    await this._startSync()
  }

  private async _startSync(): Promise<void> {
    const client = this.tasksClient!
    const lists = await client.getLists()
    const defaultListId = lists[0]?.id ?? ''

    this.syncManager?.stop()
    this.syncManager = undefined

    if (!defaultListId) {
      this._postState({ isAuthenticated: true, taskLists: lists, currentListId: '', tasks: [] })
      return
    }

    this.syncManager = new SyncManager(client, (state) => {
      this._postState({ isAuthenticated: true, ...state })
    })
    await this.syncManager.start(defaultListId)
  }

  private async _recoverFromStartupError(err: unknown): Promise<void> {
    const message = err instanceof Error ? err.message : 'Unknown error'
    this.syncManager?.stop()
    this.syncManager = undefined
    this.tasksClient = undefined
    await this.auth.signOut().catch(() => undefined)
    this._postState({ isAuthenticated: false, taskLists: [], currentListId: '', tasks: [] })
    this._postError(`Google Tasks session could not be restored: ${message}`)
  }

  private _postState(state: WebviewState): void {
    this.webviewView?.webview.postMessage({ type: 'setState', ...state })
  }

  private _postError(message: string): void {
    this.webviewView?.webview.postMessage({ type: 'error', message })
  }

  private _getHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'main.js'))
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'index.css'))
    const nonce = getNonce()
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${styleUri}">
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`
  }
}
