# Google Tasks VS Code Extension — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a personal VS Code sidebar extension that displays and manages Google Tasks with add/edit/complete/subtask support.

**Architecture:** Extension host (Node.js) handles OAuth2, Google Tasks API, and sync. A React + TailwindCSS webview renders the UI. The two worlds communicate via `postMessage` with full-state snapshots pushed from host to webview.

**Tech Stack:** TypeScript, React 18, TailwindCSS, Vite (webview), esbuild (extension host), Vitest + @testing-library/react, `google-auth-library`, `@googleapis/tasks`, pnpm

---

## Task 1: Root scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.vscode/launch.json`
- Create: `.vscode/extensions.json`

**Step 1: Create `package.json`**

```json
{
  "name": "vscode-google-tasks",
  "displayName": "Google Tasks",
  "description": "Google Tasks sidebar for VS Code",
  "version": "0.0.1",
  "engines": { "vscode": "^1.85.0" },
  "categories": ["Other"],
  "activationEvents": [],
  "main": "./dist/extension.js",
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        { "id": "google-tasks", "title": "Google Tasks", "icon": "$(checklist)" }
      ]
    },
    "views": {
      "google-tasks": [
        { "type": "webview", "id": "googleTasks.sidebar", "name": "Tasks" }
      ]
    },
    "commands": [
      { "command": "googleTasks.signIn", "title": "Google Tasks: Sign In" },
      { "command": "googleTasks.signOut", "title": "Google Tasks: Sign Out" },
      { "command": "googleTasks.refresh", "title": "Google Tasks: Refresh" }
    ],
    "configuration": {
      "title": "Google Tasks",
      "properties": {
        "googleTasks.clientId": {
          "type": "string",
          "description": "Google OAuth2 client ID (Desktop app type)"
        },
        "googleTasks.clientSecret": {
          "type": "string",
          "description": "Google OAuth2 client secret"
        },
        "googleTasks.syncIntervalMinutes": {
          "type": "number",
          "default": 5,
          "description": "How often to poll Google Tasks (minutes)"
        }
      }
    }
  },
  "scripts": {
    "build:ext": "esbuild src/extension.ts --bundle --outfile=dist/extension.js --external:vscode --platform=node --format=cjs --sourcemap",
    "build:webview": "cd webview-ui && pnpm build",
    "build": "pnpm build:ext && pnpm build:webview",
    "watch:ext": "esbuild src/extension.ts --bundle --outfile=dist/extension.js --external:vscode --platform=node --format=cjs --sourcemap --watch",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/vscode": "^1.85.0",
    "esbuild": "^0.20.0",
    "typescript": "^5.3.0",
    "vitest": "^1.3.0"
  },
  "dependencies": {
    "@googleapis/tasks": "^3.0.0",
    "google-auth-library": "^9.6.0"
  }
}
```

**Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "webview-ui"]
}
```

**Step 3: Create `.gitignore`**

```
node_modules/
dist/
webview-ui/node_modules/
webview-ui/dist/
*.vsix
.DS_Store
```

**Step 4: Create `.vscode/launch.json`** (enables F5 debug)

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run Extension",
      "type": "extensionHost",
      "request": "launch",
      "args": ["--extensionDevelopmentPath=${workspaceFolder}"],
      "outFiles": ["${workspaceFolder}/dist/**/*.js"],
      "preLaunchTask": "npm: build"
    }
  ]
}
```

**Step 5: Create `.vscode/extensions.json`**

```json
{
  "recommendations": ["dbaeumer.vscode-eslint"]
}
```

**Step 6: Install root deps**

```bash
cd /Users/owen/Projects/vscode-google-tasks
pnpm install
```

Expected: `node_modules/` created, lockfile written.

**Step 7: Commit**

```bash
git add package.json tsconfig.json .gitignore .vscode/
git commit -m "chore: root project scaffold"
```

---

## Task 2: Shared types

**Files:**
- Create: `src/types.ts`

**Step 1: Create `src/types.ts`**

```typescript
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
  | { type: 'completeTask'; listId: string; taskId: string }
  | { type: 'deleteTask'; listId: string; taskId: string }

// Messages: extension host → webview
export type HostMessage =
  | ({ type: 'setState' } & WebviewState)
  | { type: 'error'; message: string }
```

**Step 2: Commit**

```bash
git add src/types.ts
git commit -m "chore: add shared types"
```

---

## Task 3: Test infrastructure

**Files:**
- Create: `vitest.config.ts`
- Create: `src/__mocks__/vscode.ts`

**Step 1: Create `vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    alias: {
      vscode: resolve(__dirname, 'src/__mocks__/vscode.ts')
    }
  }
})
```

**Step 2: Create `src/__mocks__/vscode.ts`**

This mock covers every VS Code API used in the extension host:

```typescript
import { vi } from 'vitest'

export const workspace = {
  getConfiguration: vi.fn().mockReturnValue({
    get: vi.fn()
  }),
  onDidChangeConfiguration: vi.fn()
}

export const window = {
  showErrorMessage: vi.fn(),
  showInformationMessage: vi.fn(),
  onDidChangeWindowState: vi.fn().mockReturnValue({ dispose: vi.fn() })
}

export const env = {
  openExternal: vi.fn().mockResolvedValue(true)
}

export const commands = {
  registerCommand: vi.fn().mockReturnValue({ dispose: vi.fn() })
}

export const Uri = {
  parse: vi.fn((s: string) => ({ toString: () => s })),
  joinPath: vi.fn((_base: unknown, ...parts: string[]) => ({
    fsPath: '/mock/' + parts.join('/'),
    toString: () => 'vscode-resource:/mock/' + parts.join('/')
  }))
}

export class ExtensionContext {
  secrets = {
    get: vi.fn().mockResolvedValue(undefined),
    store: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined)
  }
  extensionUri = Uri.parse('vscode-extension://mock')
  subscriptions: { dispose(): void }[] = []
}
```

**Step 3: Verify the test infrastructure works**

Create a temporary smoke test `src/__mocks__/vscode.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import * as vscode from 'vscode'

describe('vscode mock', () => {
  it('workspace.getConfiguration returns a mock', () => {
    const config = vscode.workspace.getConfiguration('googleTasks')
    expect(config).toBeDefined()
  })
})
```

Run: `pnpm test`

Expected: 1 test passes.

**Step 4: Delete the smoke test**

```bash
rm src/__mocks__/vscode.test.ts
```

**Step 5: Commit**

```bash
git add vitest.config.ts src/__mocks__/vscode.ts
git commit -m "chore: add test infrastructure and vscode mock"
```

---

## Task 4: webview-ui scaffold

**Files:**
- Create: `webview-ui/package.json`
- Create: `webview-ui/vite.config.ts`
- Create: `webview-ui/tailwind.config.js`
- Create: `webview-ui/postcss.config.js`
- Create: `webview-ui/tsconfig.json`
- Create: `webview-ui/vitest.config.ts`
- Create: `webview-ui/index.html`
- Create: `webview-ui/src/index.css`
- Create: `webview-ui/src/main.tsx`
- Create: `webview-ui/src/__mocks__/vsCodeApi.ts`

**Step 1: Create `webview-ui/package.json`**

```json
{
  "name": "vscode-google-tasks-webview",
  "private": true,
  "scripts": {
    "build": "vite build",
    "dev": "vite",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "@testing-library/react": "^14.2.0",
    "@testing-library/user-event": "^14.5.0",
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.2.0",
    "autoprefixer": "^10.4.0",
    "jsdom": "^24.0.0",
    "postcss": "^8.4.0",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.3.0",
    "vite": "^5.1.0",
    "vitest": "^1.3.0"
  }
}
```

**Step 2: Create `webview-ui/vite.config.ts`**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../dist/webview',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'main.js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]'
      }
    }
  }
})
```

**Step 3: Create `webview-ui/tailwind.config.js`**

```javascript
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: []
}
```

**Step 4: Create `webview-ui/postcss.config.js`**

```javascript
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {}
  }
}
```

**Step 5: Create `webview-ui/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true
  },
  "include": ["src"]
}
```

**Step 6: Create `webview-ui/vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts']
  }
})
```

**Step 7: Create `webview-ui/src/test-setup.ts`**

```typescript
import '@testing-library/jest-dom'

// Mock acquireVsCodeApi — not available in jsdom
const mockPostMessage = vi.fn()
;(window as any).acquireVsCodeApi = () => ({ postMessage: mockPostMessage })

export { mockPostMessage }
```

Add `@testing-library/jest-dom` to devDependencies in `webview-ui/package.json`:
```json
"@testing-library/jest-dom": "^6.4.0"
```

**Step 8: Create `webview-ui/index.html`**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Google Tasks</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 9: Create `webview-ui/src/index.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  background: transparent;
  color: var(--vscode-foreground);
  font-family: var(--vscode-font-family);
  font-size: var(--vscode-font-size);
}
```

**Step 10: Create `webview-ui/src/main.tsx`** (minimal — App.tsx comes later)

```typescript
import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="p-2 text-sm">Loading...</div>
  </React.StrictMode>
)
```

**Step 11: Install webview-ui deps**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm install
```

Expected: `node_modules/` created.

**Step 12: Verify webview builds**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm build
```

Expected: `dist/webview/main.js` and `dist/webview/main.css` created.

**Step 13: Commit**

```bash
cd /Users/owen/Projects/vscode-google-tasks
git add webview-ui/
git commit -m "chore: webview-ui scaffold with React, Tailwind, Vite"
```

---

## Task 5: GoogleAuth

**Files:**
- Create: `src/auth/GoogleAuth.ts`
- Create: `src/auth/GoogleAuth.test.ts`

**Step 1: Write the failing tests**

Create `src/auth/GoogleAuth.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GoogleAuth } from './GoogleAuth'
import { ExtensionContext } from 'vscode'

describe('GoogleAuth', () => {
  let ctx: ExtensionContext
  let auth: GoogleAuth

  beforeEach(() => {
    ctx = new ExtensionContext()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({
      get: (key: string) => key === 'clientId' ? 'test-client-id' : 'test-secret'
    } as any)
    auth = new GoogleAuth(ctx.secrets)
  })

  it('getAuthenticatedClient returns null when no token stored', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue(undefined)
    const client = await auth.getAuthenticatedClient()
    expect(client).toBeNull()
  })

  it('getAuthenticatedClient returns OAuth2Client when token exists', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue('mock-refresh-token')
    const client = await auth.getAuthenticatedClient()
    expect(client).not.toBeNull()
  })

  it('signOut deletes the stored token', async () => {
    vi.mocked(ctx.secrets.get).mockResolvedValue('mock-refresh-token')
    const client = await auth.getAuthenticatedClient()
    // Set fake credentials so revokeToken has something to work with
    client!.setCredentials({ access_token: 'fake-access-token' })
    vi.spyOn(client!, 'revokeToken').mockResolvedValue({} as any)

    await auth.signOut()

    expect(ctx.secrets.delete).toHaveBeenCalledWith('googleTasks.refreshToken')
  })
})
```

**Step 2: Run tests to verify they fail**

```bash
cd /Users/owen/Projects/vscode-google-tasks && pnpm test
```

Expected: FAIL — `GoogleAuth` not found.

**Step 3: Implement `src/auth/GoogleAuth.ts`**

```typescript
import { OAuth2Client } from 'google-auth-library'
import * as http from 'http'
import * as vscode from 'vscode'

const REDIRECT_PORT = 3141
const SECRET_KEY = 'googleTasks.refreshToken'
const SCOPE = 'https://www.googleapis.com/auth/tasks'

export class GoogleAuth {
  private oauth2Client: OAuth2Client

  constructor(private readonly secrets: vscode.SecretStorage) {
    const config = vscode.workspace.getConfiguration('googleTasks')
    const clientId = config.get<string>('clientId') ?? ''
    const clientSecret = config.get<string>('clientSecret') ?? ''
    this.oauth2Client = new OAuth2Client({
      clientId,
      clientSecret,
      redirectUri: `http://localhost:${REDIRECT_PORT}/callback`
    })
  }

  async getAuthenticatedClient(): Promise<OAuth2Client | null> {
    const refreshToken = await this.secrets.get(SECRET_KEY)
    if (!refreshToken) return null
    this.oauth2Client.setCredentials({ refresh_token: refreshToken })
    return this.oauth2Client
  }

  async signIn(): Promise<OAuth2Client> {
    const code = await this._waitForCallback()
    const { tokens } = await this.oauth2Client.getToken(code)
    if (!tokens.refresh_token) {
      throw new Error('No refresh token — ensure prompt: consent is set')
    }
    await this.secrets.store(SECRET_KEY, tokens.refresh_token)
    this.oauth2Client.setCredentials(tokens)
    return this.oauth2Client
  }

  async signOut(): Promise<void> {
    const creds = this.oauth2Client.credentials
    if (creds.access_token) {
      await this.oauth2Client.revokeToken(creds.access_token)
    }
    this.oauth2Client.revokeCredentials()
    await this.secrets.delete(SECRET_KEY)
  }

  getAuthUrl(): string {
    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [SCOPE],
      prompt: 'consent'
    })
  }

  private _waitForCallback(): Promise<string> {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const url = new URL(req.url!, `http://localhost:${REDIRECT_PORT}`)
        const code = url.searchParams.get('code')
        res.end('Authenticated. You can close this tab.')
        server.close()
        if (code) resolve(code)
        else reject(new Error('No auth code received'))
      })
      server.listen(REDIRECT_PORT, async () => {
        const authUrl = this.getAuthUrl()
        await vscode.env.openExternal(vscode.Uri.parse(authUrl))
      })
      server.on('error', reject)
    })
  }
}
```

**Step 4: Run tests to verify they pass**

```bash
pnpm test
```

Expected: 3 tests pass.

**Step 5: Commit**

```bash
git add src/auth/
git commit -m "feat: GoogleAuth — OAuth2 flow and token storage"
```

---

## Task 6: TasksClient

**Files:**
- Create: `src/api/TasksClient.ts`
- Create: `src/api/TasksClient.test.ts`

**Step 1: Write the failing tests**

Create `src/api/TasksClient.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { buildTree } from './TasksClient'
import type { TaskNode } from '../types'

// Test the pure flat→tree conversion in isolation
describe('buildTree', () => {
  it('returns root tasks with no parent', () => {
    const flat: TaskNode[] = [
      { id: 'a', title: 'A', status: 'needsAction', position: '1', children: [] },
      { id: 'b', title: 'B', status: 'needsAction', position: '2', children: [] }
    ]
    const result = buildTree(flat)
    expect(result).toHaveLength(2)
    expect(result[0].id).toBe('a')
    expect(result[1].id).toBe('b')
  })

  it('nests children under their parent', () => {
    const flat: TaskNode[] = [
      { id: 'a', title: 'A', status: 'needsAction', position: '1', children: [] },
      { id: 'b', title: 'B', status: 'needsAction', position: '2', parent: 'a', children: [] },
      { id: 'c', title: 'C', status: 'needsAction', position: '3', parent: 'a', children: [] }
    ]
    const result = buildTree(flat)
    expect(result).toHaveLength(1)
    expect(result[0].children).toHaveLength(2)
    expect(result[0].children[0].id).toBe('b')
    expect(result[0].children[1].id).toBe('c')
  })

  it('handles empty list', () => {
    expect(buildTree([])).toEqual([])
  })
})
```

**Step 2: Run to verify failure**

```bash
pnpm test
```

Expected: FAIL — `buildTree` not found.

**Step 3: Implement `src/api/TasksClient.ts`**

```typescript
import { google } from '@googleapis/tasks'
import type { OAuth2Client } from 'google-auth-library'
import type { TaskList, Task, TaskNode } from '../types'

export class TasksClient {
  private client: ReturnType<typeof google.tasks>

  constructor(auth: OAuth2Client) {
    this.client = google.tasks({ version: 'v1', auth })
  }

  async getLists(): Promise<TaskList[]> {
    const res = await this.client.tasklists.list()
    return (res.data.items ?? []).map(l => ({ id: l.id!, title: l.title! }))
  }

  async getTasks(listId: string): Promise<TaskNode[]> {
    const res = await this.client.tasks.list({
      tasklist: listId,
      showCompleted: true,
      showHidden: false
    })
    const flat: TaskNode[] = (res.data.items ?? []).map(t => ({
      id: t.id!,
      title: t.title ?? '',
      status: (t.status ?? 'needsAction') as Task['status'],
      parent: t.parent ?? undefined,
      position: t.position ?? '',
      children: []
    }))
    return buildTree(flat)
  }

  async createTask(listId: string, title: string, parentId?: string): Promise<void> {
    await this.client.tasks.insert({
      tasklist: listId,
      requestBody: { title, ...(parentId ? { parent: parentId } : {}) }
    })
  }

  async updateTask(listId: string, taskId: string, updates: { title: string }): Promise<void> {
    await this.client.tasks.patch({
      tasklist: listId,
      task: taskId,
      requestBody: updates
    })
  }

  async completeTask(listId: string, taskId: string): Promise<void> {
    await this.client.tasks.patch({
      tasklist: listId,
      task: taskId,
      requestBody: { status: 'completed' }
    })
  }

  async deleteTask(listId: string, taskId: string): Promise<void> {
    await this.client.tasks.delete({ tasklist: listId, task: taskId })
  }
}

export function buildTree(flat: TaskNode[]): TaskNode[] {
  const map = new Map(flat.map(t => [t.id, t]))
  const roots: TaskNode[] = []
  for (const task of flat) {
    if (task.parent) {
      map.get(task.parent)?.children.push(task)
    } else {
      roots.push(task)
    }
  }
  return roots
}
```

**Step 4: Run tests to verify pass**

```bash
pnpm test
```

Expected: all tests pass.

**Step 5: Commit**

```bash
git add src/api/
git commit -m "feat: TasksClient — Google Tasks API wrapper with flat→tree conversion"
```

---

## Task 7: SyncManager

**Files:**
- Create: `src/sync/SyncManager.ts`
- Create: `src/sync/SyncManager.test.ts`

**Step 1: Write the failing tests**

Create `src/sync/SyncManager.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SyncManager } from './SyncManager'
import type { TasksClient } from '../api/TasksClient'

function makeClient(): TasksClient {
  return {
    getLists: vi.fn().mockResolvedValue([{ id: 'list1', title: 'My Tasks' }]),
    getTasks: vi.fn().mockResolvedValue([]),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    completeTask: vi.fn(),
    deleteTask: vi.fn()
  } as unknown as TasksClient
}

describe('SyncManager', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('calls onState immediately on start', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 5 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')

    expect(client.getLists).toHaveBeenCalledOnce()
    expect(client.getTasks).toHaveBeenCalledWith('list1')
    expect(onState).toHaveBeenCalledOnce()
  })

  it('calls onState again after interval', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 1 } as any) // 1 min

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')

    vi.advanceTimersByTime(60_000)
    await vi.runAllTimersAsync()

    expect(onState).toHaveBeenCalledTimes(2)
  })

  it('refresh triggers an immediate fetch', async () => {
    const client = makeClient()
    const onState = vi.fn()
    const { workspace } = await import('vscode')
    vi.mocked(workspace.getConfiguration).mockReturnValue({ get: () => 5 } as any)

    const mgr = new SyncManager(client, onState)
    await mgr.start('list1')
    await mgr.refresh()

    expect(onState).toHaveBeenCalledTimes(2)
  })
})
```

**Step 2: Run to verify failure**

```bash
pnpm test
```

Expected: FAIL — `SyncManager` not found.

**Step 3: Implement `src/sync/SyncManager.ts`**

```typescript
import * as vscode from 'vscode'
import type { TasksClient } from '../api/TasksClient'
import type { TaskList, TaskNode, WebviewState } from '../types'

type StateCallback = (state: Omit<WebviewState, 'isAuthenticated'>) => void

export class SyncManager {
  private timer: ReturnType<typeof setInterval> | null = null
  private currentListId: string = ''

  constructor(
    private readonly client: TasksClient,
    private readonly onState: StateCallback
  ) {}

  async start(listId: string): Promise<void> {
    this.currentListId = listId
    await this._fetch()
    this._scheduleInterval()
    vscode.window.onDidChangeWindowState(state => {
      if (state.focused) {
        this._fetch()
        this._scheduleInterval()
      } else {
        this.stop()
      }
    })
  }

  async refresh(): Promise<void> {
    await this._fetch()
  }

  switchList(listId: string): void {
    this.currentListId = listId
    this._fetch()
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private async _fetch(): Promise<void> {
    if (!this.currentListId) return
    const [taskLists, tasks] = await Promise.all([
      this.client.getLists(),
      this.client.getTasks(this.currentListId)
    ])
    this.onState({ taskLists, currentListId: this.currentListId, tasks })
  }

  private _scheduleInterval(): void {
    this.stop()
    const minutes = vscode.workspace.getConfiguration('googleTasks').get<number>('syncIntervalMinutes') ?? 5
    this.timer = setInterval(() => this._fetch(), minutes * 60_000)
  }
}
```

**Step 4: Run tests to verify pass**

```bash
pnpm test
```

Expected: all tests pass.

**Step 5: Commit**

```bash
git add src/sync/
git commit -m "feat: SyncManager — polling, manual refresh, window focus/blur handling"
```

---

## Task 8: TasksSidebarProvider

**Files:**
- Create: `src/providers/TasksSidebarProvider.ts`
- Create: `src/providers/TasksSidebarProvider.test.ts`

**Step 1: Write the failing tests**

Create `src/providers/TasksSidebarProvider.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TasksSidebarProvider } from './TasksSidebarProvider'
import { ExtensionContext, Uri } from 'vscode'

function makeWebviewView() {
  const postMessage = vi.fn()
  return {
    webview: {
      options: {},
      html: '',
      postMessage,
      onDidReceiveMessage: vi.fn().mockImplementation((cb: Function) => {
        // store callback for manual invocation in tests
        ;(makeWebviewView as any)._messageHandler = cb
        return { dispose: vi.fn() }
      })
    }
  }
}

describe('TasksSidebarProvider', () => {
  it('posts isAuthenticated:false when no token exists', async () => {
    const ctx = new ExtensionContext()
    vi.mocked(ctx.secrets.get).mockResolvedValue(undefined)

    const provider = new TasksSidebarProvider(ctx.extensionUri as any, ctx.secrets as any)
    const view = makeWebviewView()
    await provider.resolveWebviewView(view as any)

    expect(view.webview.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setState', isAuthenticated: false })
    )
  })
})
```

**Step 2: Run to verify failure**

```bash
pnpm test
```

Expected: FAIL — `TasksSidebarProvider` not found.

**Step 3: Implement `src/providers/TasksSidebarProvider.ts`**

```typescript
import * as vscode from 'vscode'
import { GoogleAuth } from '../auth/GoogleAuth'
import { TasksClient } from '../api/TasksClient'
import { SyncManager } from '../sync/SyncManager'
import type { WebviewMessage, WebviewState } from '../types'

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

export class TasksSidebarProvider implements vscode.WebviewViewProvider {
  private webviewView?: vscode.WebviewView
  private syncManager?: SyncManager
  private tasksClient?: TasksClient
  private readonly auth: GoogleAuth

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly secrets: vscode.SecretStorage
  ) {
    this.auth = new GoogleAuth(secrets)
  }

  async resolveWebviewView(webviewView: vscode.WebviewView): Promise<void> {
    this.webviewView = webviewView
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')]
    }
    webviewView.webview.html = this._getHtml(webviewView.webview)
    webviewView.webview.onDidReceiveMessage((msg: WebviewMessage) => this._handleMessage(msg))

    const authClient = await this.auth.getAuthenticatedClient()
    if (authClient) {
      this.tasksClient = new TasksClient(authClient)
      await this._startSync()
    } else {
      this._postState({ isAuthenticated: false, taskLists: [], currentListId: '', tasks: [] })
    }
  }

  private async _handleMessage(msg: WebviewMessage): Promise<void> {
    try {
      switch (msg.type) {
        case 'signIn':
          await this._doSignIn()
          break
        case 'refresh':
          await this.syncManager?.refresh()
          break
        case 'switchList':
          this.syncManager?.switchList(msg.listId)
          break
        case 'addTask':
          await this.tasksClient?.createTask(msg.listId, msg.title, msg.parentId)
          await this.syncManager?.refresh()
          break
        case 'updateTask':
          await this.tasksClient?.updateTask(msg.listId, msg.taskId, { title: msg.title })
          await this.syncManager?.refresh()
          break
        case 'completeTask':
          await this.tasksClient?.completeTask(msg.listId, msg.taskId)
          await this.syncManager?.refresh()
          break
        case 'deleteTask':
          await this.tasksClient?.deleteTask(msg.listId, msg.taskId)
          await this.syncManager?.refresh()
          break
      }
    } catch (err) {
      this._postError(err instanceof Error ? err.message : 'Unknown error')
    }
  }

  private async _doSignIn(): Promise<void> {
    const authClient = await this.auth.signIn()
    this.tasksClient = new TasksClient(authClient)
    await this._startSync()
  }

  private async _startSync(): Promise<void> {
    const lists = await this.tasksClient!.getLists()
    const defaultListId = lists[0]?.id ?? ''
    this.syncManager = new SyncManager(this.tasksClient!, (state) => {
      this._postState({ isAuthenticated: true, ...state })
    })
    await this.syncManager.start(defaultListId)
  }

  private _postState(state: WebviewState): void {
    this.webviewView?.webview.postMessage({ type: 'setState', ...state })
  }

  private _postError(message: string): void {
    this.webviewView?.webview.postMessage({ type: 'error', message })
  }

  private _getHtml(webview: vscode.Webview): string {
    const scriptUri = webview.assetUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'main.js'))
    const styleUri = webview.assetUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'main.css'))
    const nonce = getNonce()
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${styleUri}">
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`
  }
}
```

**Step 4: Run tests to verify pass**

```bash
pnpm test
```

Expected: all tests pass.

**Step 5: Commit**

```bash
git add src/providers/
git commit -m "feat: TasksSidebarProvider — webview registration and message dispatch"
```

---

## Task 9: extension.ts

**Files:**
- Create: `src/extension.ts`

No unit tests here — this is pure wiring. Verified manually via F5 launch in Task 13.

**Step 1: Create `src/extension.ts`**

```typescript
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
```

**Step 2: Verify the extension host builds**

```bash
cd /Users/owen/Projects/vscode-google-tasks && pnpm build:ext
```

Expected: `dist/extension.js` created with no errors.

**Step 3: Commit**

```bash
git add src/extension.ts
git commit -m "feat: extension activation and command registration"
```

---

## Task 10: App.tsx — webview message bridge

**Files:**
- Create: `webview-ui/src/App.tsx`
- Create: `webview-ui/src/App.test.tsx`

The webview communicates with the extension host via `window.acquireVsCodeApi().postMessage()` (host-bound) and `window.addEventListener('message', ...)` (host-to-webview).

**Step 1: Write the failing tests**

Create `webview-ui/src/App.test.tsx`:

```typescript
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import App from './App'
import type { HostMessage } from '../../src/types'

function dispatchHostMessage(msg: HostMessage) {
  window.dispatchEvent(new MessageEvent('message', { data: msg }))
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

  it('shows task list when authenticated', () => {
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
})
```

**Step 2: Run to verify failure**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: FAIL — `App` not found.

**Step 3: Implement `webview-ui/src/App.tsx`**

```typescript
import { useState, useEffect, useCallback } from 'react'
import type { HostMessage, WebviewMessage, WebviewState, TaskList, TaskNode } from '../../src/types'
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
      <div className="flex flex-col items-center justify-center h-full gap-4 p-4">
        <p className="text-sm text-center opacity-70">Connect your Google account to view tasks.</p>
        <button
          className="px-3 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700"
          onClick={() => postMessage({ type: 'signIn' })}
        >
          Sign in with Google
        </button>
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
          <button
            className="p-1 opacity-60 hover:opacity-100"
            title="Add task"
            onClick={() => {/* handled by TaskList */}}
          >
            +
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
          onCompleteTask={(listId, taskId) => postMessage({ type: 'completeTask', listId, taskId })}
          onDeleteTask={(listId, taskId) => postMessage({ type: 'deleteTask', listId, taskId })}
        />
      </div>
    </div>
  )
}
```

**Step 4: Update `webview-ui/src/main.tsx`** to import App

```typescript
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

**Step 5: Run tests to verify pass**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: all App tests pass.

**Step 6: Commit**

```bash
cd /Users/owen/Projects/vscode-google-tasks
git add webview-ui/src/App.tsx webview-ui/src/main.tsx
git commit -m "feat: App.tsx — webview message bridge and auth state"
```

---

## Task 11: TaskListSelector component

**Files:**
- Create: `webview-ui/src/components/TaskListSelector.tsx`
- Create: `webview-ui/src/components/TaskListSelector.test.tsx`

**Step 1: Write the failing tests**

Create `webview-ui/src/components/TaskListSelector.test.tsx`:

```typescript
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
    expect(screen.getByText('My Tasks')).toBeInTheDocument()
  })

  it('calls onChange with listId when a list is selected', async () => {
    const onChange = vi.fn()
    render(<TaskListSelector lists={lists} currentListId="l1" onChange={onChange} />)
    await userEvent.selectOptions(screen.getByRole('combobox'), 'l2')
    expect(onChange).toHaveBeenCalledWith('l2')
  })
})
```

**Step 2: Run to verify failure**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: FAIL.

**Step 3: Implement `webview-ui/src/components/TaskListSelector.tsx`**

```typescript
import type { TaskList } from '../../../src/types'

interface Props {
  lists: TaskList[]
  currentListId: string
  onChange: (listId: string) => void
}

export function TaskListSelector({ lists, currentListId, onChange }: Props) {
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
```

**Step 4: Run tests to verify pass**

```bash
pnpm test
```

Expected: all tests pass.

**Step 5: Commit**

```bash
cd /Users/owen/Projects/vscode-google-tasks
git add webview-ui/src/components/TaskListSelector.tsx webview-ui/src/components/TaskListSelector.test.tsx
git commit -m "feat: TaskListSelector component"
```

---

## Task 12: TaskItem and SubtaskItem components

**Files:**
- Create: `webview-ui/src/components/TaskItem.tsx`
- Create: `webview-ui/src/components/TaskItem.test.tsx`

SubtaskItem reuses TaskItem with an `indent` prop — no separate file needed.

**Step 1: Write the failing tests**

Create `webview-ui/src/components/TaskItem.test.tsx`:

```typescript
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { TaskItem } from './TaskItem'
import type { TaskNode } from '../../../src/types'

const task: TaskNode = {
  id: 't1',
  title: 'Buy groceries',
  status: 'needsAction',
  position: '1',
  children: []
}

const handlers = {
  listId: 'l1',
  onComplete: vi.fn(),
  onUpdate: vi.fn(),
  onDelete: vi.fn(),
  onAddSubtask: vi.fn()
}

describe('TaskItem', () => {
  it('renders task title', () => {
    render(<TaskItem task={task} {...handlers} />)
    expect(screen.getByText('Buy groceries')).toBeInTheDocument()
  })

  it('calls onComplete when checkbox is clicked', async () => {
    render(<TaskItem task={task} {...handlers} />)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(handlers.onComplete).toHaveBeenCalledWith('l1', 't1')
  })

  it('entering edit mode shows an input with task title', async () => {
    render(<TaskItem task={task} {...handlers} />)
    await userEvent.click(screen.getByText('Buy groceries'))
    expect(screen.getByDisplayValue('Buy groceries')).toBeInTheDocument()
  })

  it('pressing Enter in edit mode calls onUpdate and exits edit mode', async () => {
    render(<TaskItem task={task} {...handlers} />)
    await userEvent.click(screen.getByText('Buy groceries'))
    const input = screen.getByDisplayValue('Buy groceries')
    await userEvent.clear(input)
    await userEvent.type(input, 'Buy milk{Enter}')
    expect(handlers.onUpdate).toHaveBeenCalledWith('l1', 't1', 'Buy milk')
    expect(screen.queryByDisplayValue('Buy milk')).not.toBeInTheDocument()
  })

  it('pressing Escape cancels editing without calling onUpdate', async () => {
    render(<TaskItem task={task} {...handlers} />)
    await userEvent.click(screen.getByText('Buy groceries'))
    await userEvent.keyboard('{Escape}')
    expect(handlers.onUpdate).not.toHaveBeenCalled()
    expect(screen.getByText('Buy groceries')).toBeInTheDocument()
  })

  it('renders completed task with strikethrough', () => {
    const completed = { ...task, status: 'completed' as const }
    render(<TaskItem task={completed} {...handlers} />)
    expect(screen.getByText('Buy groceries')).toHaveClass('line-through')
  })

  it('renders with indent when indent prop is true', () => {
    const { container } = render(<TaskItem task={task} {...handlers} indent />)
    expect(container.firstChild).toHaveClass('pl-6')
  })
})
```

**Step 2: Run to verify failure**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: FAIL.

**Step 3: Implement `webview-ui/src/components/TaskItem.tsx`**

```typescript
import { useState } from 'react'
import type { TaskNode } from '../../../src/types'

interface Props {
  task: TaskNode
  listId: string
  indent?: boolean
  onComplete: (listId: string, taskId: string) => void
  onUpdate: (listId: string, taskId: string, title: string) => void
  onDelete: (listId: string, taskId: string) => void
  onAddSubtask: (listId: string, parentId: string) => void
}

export function TaskItem({ task, listId, indent = false, onComplete, onUpdate, onDelete, onAddSubtask }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(task.title)
  const [hovered, setHovered] = useState(false)

  const startEdit = () => {
    setDraft(task.title)
    setEditing(true)
  }

  const commitEdit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== task.title) {
      onUpdate(listId, task.id, trimmed)
    }
    setEditing(false)
  }

  const cancelEdit = () => {
    setDraft(task.title)
    setEditing(false)
  }

  const isComplete = task.status === 'completed'

  return (
    <div
      className={`flex items-center gap-2 px-2 py-1 group ${indent ? 'pl-6' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <input
        type="checkbox"
        checked={isComplete}
        onChange={() => onComplete(listId, task.id)}
        className="shrink-0 cursor-pointer"
      />

      {editing ? (
        <input
          autoFocus
          className="flex-1 bg-transparent border-b border-[var(--vscode-focusBorder)] outline-none text-sm"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') commitEdit()
            if (e.key === 'Escape') cancelEdit()
          }}
          onBlur={commitEdit}
        />
      ) : (
        <span
          className={`flex-1 text-sm cursor-text ${isComplete ? 'line-through opacity-50' : ''}`}
          onClick={startEdit}
        >
          {task.title}
        </span>
      )}

      {hovered && !editing && (
        <div className="flex gap-1 opacity-60">
          <button
            className="text-xs hover:opacity-100"
            title="Add subtask"
            onClick={() => onAddSubtask(listId, task.id)}
          >
            ⤷
          </button>
          <button
            className="text-xs hover:opacity-100"
            title="Delete"
            onClick={() => onDelete(listId, task.id)}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
```

**Step 4: Run tests to verify pass**

```bash
pnpm test
```

Expected: all tests pass.

**Step 5: Commit**

```bash
cd /Users/owen/Projects/vscode-google-tasks
git add webview-ui/src/components/TaskItem.tsx webview-ui/src/components/TaskItem.test.tsx
git commit -m "feat: TaskItem component — inline edit, complete, subtask trigger"
```

---

## Task 13: TaskList component

**Files:**
- Create: `webview-ui/src/components/TaskList.tsx`
- Create: `webview-ui/src/components/TaskList.test.tsx`

**Step 1: Write the failing tests**

Create `webview-ui/src/components/TaskList.test.tsx`:

```typescript
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { TaskList } from './TaskList'
import type { TaskNode } from '../../../src/types'

const tasks: TaskNode[] = [
  {
    id: 't1',
    title: 'Buy groceries',
    status: 'needsAction',
    position: '1',
    children: [
      { id: 't2', title: 'Milk', status: 'needsAction', position: '2', parent: 't1', children: [] }
    ]
  },
  { id: 't3', title: 'Call dentist', status: 'needsAction', position: '3', children: [] }
]

const handlers = {
  listId: 'l1',
  onAddTask: vi.fn(),
  onUpdateTask: vi.fn(),
  onCompleteTask: vi.fn(),
  onDeleteTask: vi.fn()
}

describe('TaskList', () => {
  it('renders all root tasks', () => {
    render(<TaskList tasks={tasks} {...handlers} />)
    expect(screen.getByText('Buy groceries')).toBeInTheDocument()
    expect(screen.getByText('Call dentist')).toBeInTheDocument()
  })

  it('renders subtasks indented', () => {
    render(<TaskList tasks={tasks} {...handlers} />)
    expect(screen.getByText('Milk')).toBeInTheDocument()
  })

  it('typing in add-task input and pressing Enter calls onAddTask', async () => {
    render(<TaskList tasks={[]} {...handlers} />)
    await userEvent.click(screen.getByPlaceholderText(/add a task/i))
    await userEvent.type(screen.getByPlaceholderText(/add a task/i), 'New task{Enter}')
    expect(handlers.onAddTask).toHaveBeenCalledWith('l1', 'New task', undefined)
  })
})
```

**Step 2: Run to verify failure**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: FAIL.

**Step 3: Implement `webview-ui/src/components/TaskList.tsx`**

```typescript
import { useState } from 'react'
import { TaskItem } from './TaskItem'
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
  const [addingSubtaskFor, setAddingSubtaskFor] = useState<string | null>(null)
  const [subtaskDraft, setSubtaskDraft] = useState('')
  const [newTaskDraft, setNewTaskDraft] = useState('')

  const commitSubtask = () => {
    const trimmed = subtaskDraft.trim()
    if (trimmed && addingSubtaskFor) {
      onAddTask(listId, trimmed, addingSubtaskFor)
    }
    setAddingSubtaskFor(null)
    setSubtaskDraft('')
  }

  const commitNewTask = () => {
    const trimmed = newTaskDraft.trim()
    if (trimmed) {
      onAddTask(listId, trimmed, undefined)
    }
    setNewTaskDraft('')
  }

  return (
    <div className="flex flex-col py-1">
      {tasks.map(task => (
        <div key={task.id}>
          <TaskItem
            task={task}
            listId={listId}
            onComplete={onCompleteTask}
            onUpdate={onUpdateTask}
            onDelete={onDeleteTask}
            onAddSubtask={(_, parentId) => {
              setAddingSubtaskFor(parentId)
              setSubtaskDraft('')
            }}
          />
          {task.children.map(child => (
            <TaskItem
              key={child.id}
              task={child}
              listId={listId}
              indent
              onComplete={onCompleteTask}
              onUpdate={onUpdateTask}
              onDelete={onDeleteTask}
              onAddSubtask={(_, parentId) => {
                setAddingSubtaskFor(parentId)
                setSubtaskDraft('')
              }}
            />
          ))}
          {addingSubtaskFor === task.id && (
            <div className="pl-6 pr-2 py-1">
              <input
                autoFocus
                className="w-full bg-transparent border-b border-[var(--vscode-focusBorder)] outline-none text-sm"
                placeholder="Subtask title"
                value={subtaskDraft}
                onChange={e => setSubtaskDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') commitSubtask()
                  if (e.key === 'Escape') { setAddingSubtaskFor(null); setSubtaskDraft('') }
                }}
                onBlur={commitSubtask}
              />
            </div>
          )}
        </div>
      ))}

      <div className="px-2 py-1">
        <input
          className="w-full bg-transparent outline-none text-sm opacity-50 focus:opacity-100 placeholder:text-[var(--vscode-foreground)]"
          placeholder="+ Add a task"
          value={newTaskDraft}
          onChange={e => setNewTaskDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') commitNewTask()
            if (e.key === 'Escape') setNewTaskDraft('')
          }}
          onBlur={() => { if (newTaskDraft.trim()) commitNewTask() }}
        />
      </div>
    </div>
  )
}
```

**Step 4: Run all tests to verify pass**

```bash
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: all tests pass.

**Step 5: Commit**

```bash
cd /Users/owen/Projects/vscode-google-tasks
git add webview-ui/src/components/TaskList.tsx webview-ui/src/components/TaskList.test.tsx
git commit -m "feat: TaskList component — task rendering, subtasks, add-task input"
```

---

## Task 14: Full build and F5 launch verification

**Files:**
- Create: `.vscode/tasks.json`

**Step 1: Create `.vscode/tasks.json`** (required for the preLaunchTask in launch.json)

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "npm: build",
      "type": "shell",
      "command": "pnpm build",
      "group": "build",
      "problemMatcher": []
    }
  ]
}
```

**Step 2: Run the full build**

```bash
cd /Users/owen/Projects/vscode-google-tasks && pnpm build
```

Expected output:
```
> pnpm build:ext
  dist/extension.js    (no errors)

> pnpm build:webview
  dist/webview/main.js
  dist/webview/main.css
```

Fix any TypeScript errors before proceeding.

**Step 3: Run all tests across both packages**

```bash
# Extension host tests
cd /Users/owen/Projects/vscode-google-tasks && pnpm test

# Webview tests
cd /Users/owen/Projects/vscode-google-tasks/webview-ui && pnpm test
```

Expected: all tests pass in both.

**Step 4: Verify VS Code settings are set**

Before launching, confirm `~/Library/Application Support/Code/User/settings.json` contains:
```json
{
  "googleTasks.clientId": "YOUR_ACTUAL_CLIENT_ID.apps.googleusercontent.com",
  "googleTasks.clientSecret": "GOCSPX-YOUR_ACTUAL_SECRET"
}
```

If not set, add them via VS Code Settings UI (search "Google Tasks").

**Step 5: Press F5 in VS Code**

- A new Extension Development Host VS Code window opens
- Click the checklist icon in the Activity Bar — the Google Tasks panel should appear
- If no token: "Sign in with Google" button is shown
- Click it → browser opens → sign in → tasks load in the panel
- Add a task → it appears in Google Tasks
- Tick a task → it marks complete
- Edit a task title → click, type, Enter → saves

**Step 6: Commit**

```bash
cd /Users/owen/Projects/vscode-google-tasks
git add .vscode/tasks.json
git commit -m "chore: add VS Code tasks config for F5 launch"
```

---

## Done

The extension is complete when:
- F5 opens the sidebar, auth flow works, tasks load from Google
- Add / edit / complete / delete / subtask all sync back to Google Tasks
- Auto-poll refreshes every 5 minutes
- All unit tests pass in both packages
