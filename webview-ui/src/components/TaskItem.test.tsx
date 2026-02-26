import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TaskItem } from './TaskItem'
import type { TaskNode } from '../../../src/types'

const task: TaskNode = {
  id: 't1',
  title: 'Buy groceries',
  status: 'needsAction',
  position: '1',
  children: []
}

const makeHandlers = () => ({
  listId: 'l1',
  onComplete: vi.fn(),
  onUpdate: vi.fn(),
  onDelete: vi.fn(),
  onAddSubtask: vi.fn()
})

describe('TaskItem', () => {
  it('renders task title', () => {
    render(<TaskItem task={task} {...makeHandlers()} />)
    expect(screen.getByText('Buy groceries')).toBeInTheDocument()
  })

  it('calls onComplete when checkbox is clicked', async () => {
    const h = makeHandlers()
    render(<TaskItem task={task} {...h} />)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(h.onComplete).toHaveBeenCalledWith('l1', 't1', true)
  })

  it('clicking title enters edit mode with current value', async () => {
    render(<TaskItem task={task} {...makeHandlers()} />)
    await userEvent.click(screen.getByText('Buy groceries'))
    expect(screen.getByDisplayValue('Buy groceries')).toBeInTheDocument()
  })

  it('pressing Enter in edit mode calls onUpdate and exits edit mode', async () => {
    const h = makeHandlers()
    render(<TaskItem task={task} {...h} />)
    await userEvent.click(screen.getByText('Buy groceries'))
    const input = screen.getByDisplayValue('Buy groceries')
    await userEvent.clear(input)
    await userEvent.type(input, 'Buy milk{Enter}')
    expect(h.onUpdate).toHaveBeenCalledWith('l1', 't1', 'Buy milk')
    expect(screen.queryByDisplayValue('Buy milk')).not.toBeInTheDocument()
  })

  it('pressing Escape cancels editing without calling onUpdate', async () => {
    const h = makeHandlers()
    render(<TaskItem task={task} {...h} />)
    await userEvent.click(screen.getByText('Buy groceries'))
    await userEvent.keyboard('{Escape}')
    expect(h.onUpdate).not.toHaveBeenCalled()
    expect(screen.getByText('Buy groceries')).toBeInTheDocument()
  })

  it('renders completed task with line-through styling', () => {
    const completed = { ...task, status: 'completed' as const }
    render(<TaskItem task={completed} {...makeHandlers()} />)
    expect(screen.getByText('Buy groceries')).toHaveClass('line-through')
  })

  it('renders with extra left padding when indent prop is true', () => {
    const { container } = render(<TaskItem task={task} {...makeHandlers()} indent />)
    expect(container.firstChild).toHaveClass('pl-6')
  })
})
