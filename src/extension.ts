import * as vscode from 'vscode'
import { TasksSidebarProvider } from './providers/TasksSidebarProvider'
import { GoogleAuth } from './auth/GoogleAuth'

export function activate(context: vscode.ExtensionContext): void {
  const provider = new TasksSidebarProvider(context.extensionUri, context.secrets)

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('googleTasks.sidebar', provider)
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('googleTasks.signOut', async () => {
      const auth = new GoogleAuth(context.secrets)
      await auth.signOut()
      vscode.window.showInformationMessage('Signed out of Google Tasks')
    })
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('googleTasks.refresh', () => {
      vscode.commands.executeCommand('googleTasks.sidebar.focus')
    })
  )
}

export function deactivate(): void {}
