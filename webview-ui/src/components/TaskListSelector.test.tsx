import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { TaskListSelector } from './TaskListSelector'

const lists = [
  { id: 'l1', title: 'My Tasks' },
  { id: 'l2', title: 'Work' }
]

describe('TaskListSelector', () => {
  it('shows the current list title', () => {
    render(<TaskListSelector lists={lists} currentListId="l1" onChange={vi.fn()} />)
    expect(screen.getByDisplayValue('My Tasks')).toBeInTheDocument()
  })

  it('calls onChange with listId when a different list is selected', async () => {
    const onChange = vi.fn()
    render(<TaskListSelector lists={lists} currentListId="l1" onChange={onChange} />)
    await userEvent.selectOptions(screen.getByRole('combobox'), 'l2')
    expect(onChange).toHaveBeenCalledWith('l2')
  })

  it('renders all list options', () => {
    render(<TaskListSelector lists={lists} currentListId="l1" onChange={vi.fn()} />)
    expect(screen.getByRole('option', { name: 'My Tasks' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Work' })).toBeInTheDocument()
  })
})
