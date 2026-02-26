import { useState, useEffect, useCallback } from 'react'
import type { HostMessage, WebviewMessage, WebviewState } from '../../src/types'
import { TaskListSelector } from './components/TaskListSelector'
import { TaskList } from './components/TaskList'

const vscode = (window as any).acquireVsCodeApi?.()

function postMessage(msg: WebviewMessage) {
  vscode?.postMessage(msg)
}

export default function App() {
  const [state, setState] = useState<WebviewState>({
    isAuthenticated: false,
    taskLists: [],
    currentListId: '',
    tasks: []
  })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data as HostMessage
      if (msg.type === 'setState') {
        const { type: _, ...rest } = msg
        setState(rest as WebviewState)
        setError(null)
      } else if (msg.type === 'error') {
        setError(msg.message)
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  const handleSwitchList = useCallback((listId: string) => {
    postMessage({ type: 'switchList', listId })
  }, [])

  const handleRefresh = useCallback(() => {
    postMessage({ type: 'refresh' })
  }, [])

  if (!state.isAuthenticated) {
    return (
      <div className="flex flex-col h-full">
        {error && (
          <div className="px-2 py-1 text-xs text-red-400 bg-red-900/20 border-b border-red-900/40">
            {error}
          </div>
        )}
        <div className="flex flex-col items-center justify-center flex-1 gap-4 p-4">
          <p className="text-sm text-center opacity-70">Connect your Google account to view tasks.</p>
          <button
            className="px-3 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700"
            onClick={() => postMessage({ type: 'signIn' })}
          >
            Sign in with Google
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-2 py-1 border-b border-[var(--vscode-panel-border)]">
        <TaskListSelector
          lists={state.taskLists}
          currentListId={state.currentListId}
          onChange={handleSwitchList}
        />
        <div className="flex gap-1">
          <button
            className="p-1 opacity-60 hover:opacity-100"
            title="Refresh"
            onClick={handleRefresh}
          >
            ↻
          </button>
        </div>
      </div>

      {error && (
        <div className="px-2 py-1 text-xs text-red-400 bg-red-900/20 border-b border-red-900/40">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        <TaskList
          listId={state.currentListId}
          tasks={state.tasks}
          onAddTask={(listId, title, parentId) => postMessage({ type: 'addTask', listId, title, parentId })}
          onUpdateTask={(listId, taskId, title) => postMessage({ type: 'updateTask', listId, taskId, title })}
          onCompleteTask={(listId, taskId, completed) => postMessage({ type: 'completeTask', listId, taskId, completed })}
          onDeleteTask={(listId, taskId) => postMessage({ type: 'deleteTask', listId, taskId })}
        />
      </div>
    </div>
  )
}
