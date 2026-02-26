import '@testing-library/jest-dom'

const mockPostMessage = vi.fn()
;(window as any).acquireVsCodeApi = () => ({ postMessage: mockPostMessage })

export { mockPostMessage }
