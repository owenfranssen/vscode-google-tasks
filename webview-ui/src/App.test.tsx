import { render, screen, act } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import App from './App'
import type { HostMessage } from '../../src/types'

function dispatchHostMessage(msg: HostMessage) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: msg }))
  })
}

describe('App', () => {
  it('shows sign-in button when not authenticated', () => {
    render(<App />)
    dispatchHostMessage({
      type: 'setState',
      isAuthenticated: false,
      taskLists: [],
      currentListId: '',
      tasks: []
    })
    expect(screen.getByText(/sign in/i)).toBeInTheDocument()
  })

  it('shows task list selector when authenticated', () => {
    render(<App />)
    dispatchHostMessage({
      type: 'setState',
      isAuthenticated: true,
      taskLists: [{ id: 'l1', title: 'My Tasks' }],
      currentListId: 'l1',
      tasks: []
    })
    expect(screen.getByText('My Tasks')).toBeInTheDocument()
  })

  it('shows error banner when error message received', () => {
    render(<App />)
    dispatchHostMessage({ type: 'error', message: 'Network error' })
    expect(screen.getByText('Network error')).toBeInTheDocument()
  })

  it('clicking sign-in button posts signIn message', async () => {
    const { mockPostMessage } = await import('./test-setup')
    render(<App />)
    dispatchHostMessage({
      type: 'setState',
      isAuthenticated: false,
      taskLists: [],
      currentListId: '',
      tasks: []
    })
    screen.getByText(/sign in/i).click()
    expect(mockPostMessage).toHaveBeenCalledWith({ type: 'signIn' })
  })
})
