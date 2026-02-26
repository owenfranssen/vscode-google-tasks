import type { TaskNode } from '../../../src/types'

interface Props {
  listId: string
  tasks: TaskNode[]
  onAddTask: (listId: string, title: string, parentId?: string) => void
  onUpdateTask: (listId: string, taskId: string, title: string) => void
  onCompleteTask: (listId: string, taskId: string) => void
  onDeleteTask: (listId: string, taskId: string) => void
}

export function TaskList({ listId, tasks, onAddTask, onUpdateTask, onCompleteTask, onDeleteTask }: Props) {
  return <div data-testid="task-list" />
}
