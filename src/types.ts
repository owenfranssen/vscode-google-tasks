export interface TaskList {
  id: string
  title: string
}

export interface Task {
  id: string
  title: string
  status: 'needsAction' | 'completed'
  parent?: string
  position: string
}

export interface TaskNode extends Task {
  children: TaskNode[]
}

export type WebviewState = {
  isAuthenticated: boolean
  taskLists: TaskList[]
  currentListId: string
  tasks: TaskNode[]
}

// Messages: webview → extension host
export type WebviewMessage =
  | { type: 'signIn' }
  | { type: 'refresh' }
  | { type: 'switchList'; listId: string }
  | { type: 'addTask'; listId: string; title: string; parentId?: string }
  | { type: 'updateTask'; listId: string; taskId: string; title: string }
  | { type: 'completeTask'; listId: string; taskId: string; completed: boolean }
  | { type: 'deleteTask'; listId: string; taskId: string }

// Messages: extension host → webview
export type HostMessage =
  | ({ type: 'setState' } & WebviewState)
  | { type: 'error'; message: string }
