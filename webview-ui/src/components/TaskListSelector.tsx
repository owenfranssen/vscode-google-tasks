import type { TaskList } from '../../../src/types'

interface Props {
  lists: TaskList[]
  currentListId: string
  onChange: (listId: string) => void
}

export function TaskListSelector({ lists, currentListId, onChange }: Props) {
  const current = lists.find(l => l.id === currentListId)
  return (
    <select
      className="bg-transparent text-sm font-medium focus:outline-none cursor-pointer"
      value={currentListId}
      onChange={e => onChange(e.target.value)}
    >
      {lists.map(l => (
        <option key={l.id} value={l.id}>{l.title}</option>
      ))}
    </select>
  )
}
