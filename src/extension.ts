import * as vscode from 'vscode'
import { TasksSidebarProvider } from './providers/TasksSidebarProvider'

export function activate(context: vscode.ExtensionContext): void {
  const provider = new TasksSidebarProvider(context.extensionUri, context.secrets)

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('googleTasks.sidebar', provider)
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('googleTasks.signOut', async () => {
      await provider.signOut()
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
