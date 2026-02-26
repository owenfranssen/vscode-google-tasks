# VS Code Google Tasks Extension — Design

**Date:** 2026-02-26
**Status:** Approved

## Summary

A personal VS Code extension that reflects Google Tasks in a sidebar panel. Supports viewing all task lists, adding, editing, completing, and subtasking — similar to Gmail's Tasks panel. For personal use only (never published to the marketplace).

---

## 1. Architecture & Project Structure

The extension splits into two runtime worlds:

**Extension host** (Node.js, full VS Code API access):
- OAuth2, Google Tasks API calls, token storage, polling
- Registers the sidebar as a `WebviewViewProvider`
- Sends/receives messages to/from the webview via `postMessage`

**Webview** (sandboxed browser context inside VS Code):
- React + TailwindCSS UI
- Communicates with extension host via `postMessage`
- Receives full state snapshots; sends user action messages

### Project Structure

```
vscode-google-tasks/
├── src/                                # Extension host (Node.js / VS Code API)
│   ├── extension.ts                    # Entry point, activates extension
│   ├── auth/
│   │   └── GoogleAuth.ts               # OAuth2 flow + SecretStorage
│   ├── api/
│   │   └── TasksClient.ts              # Google Tasks API wrapper
│   ├── providers/
│   │   └── TasksSidebarProvider.ts     # WebviewViewProvider
│   └── sync/
│       └── SyncManager.ts              # Polling + manual refresh
├── webview-ui/                         # React app (bundled separately)
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── index.css                   # Tailwind directives
│   │   └── components/
│   │       ├── TaskListSelector.tsx
│   │       ├── TaskList.tsx
│   │       ├── TaskItem.tsx
│   │       └── SubtaskItem.tsx
│   └── index.html
├── docs/
│   └── plans/
├── package.json                        # Extension manifest + build scripts
├── tsconfig.json                       # Extension host
└── tsconfig.webview.json               # Webview
```

### Tech Stack

| Concern | Tool |
|---------|------|
| Package manager | pnpm |
| Language | TypeScript (both host and webview) |
| Webview framework | React + TailwindCSS |
| Webview bundler | Vite |
| Extension host bundler | esbuild |
| Google API | `@googleapis/tasks`, `google-auth-library` |
| Testing | Vitest + @testing-library/react |
| Extension integration tests | @vscode/test-electron (deferred) |

---

## 2. Auth Flow

### One-Time Google Cloud Console Setup

1. Create project at console.cloud.google.com (personal `owenfranssen@gmail.com` account)
2. Enable **Google Tasks API** (`tasks.googleapis.com`)
3. Configure OAuth consent screen:
   - User type: **External**
   - Publishing status: **Testing** (permanent — no verification needed)
   - Scopes: `https://www.googleapis.com/auth/tasks`
   - Test users: `owenfranssen@gmail.com`, `owen@zarkhq.com`
4. Create OAuth credentials — type: **Desktop app**
5. Copy `client_id` and `client_secret` into VS Code user settings (not workspace settings, never committed)

### VS Code User Settings

```json
// ~/Library/Application Support/Code/User/settings.json
{
  "googleTasks.clientId": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  "googleTasks.clientSecret": "GOCSPX-YOUR_SECRET",
  "googleTasks.syncIntervalMinutes": 5
}
```

### Sign-In Flow (first launch)

```
Extension                    Browser                    Google
    |                            |                          |
    |-- spin up localhost server |                          |
    |-- vscode.env.openExternal(OAuth2 URL) -->            |
    |                            |<-- user signs in ------->|
    |                            |<-- grants Tasks scope -->|
    |<-- GET /callback?code=XXX--|                          |
    |-- shut down local server   |                          |
    |-- exchange code for tokens (google-auth-library)      |
    |-- store refresh_token in SecretStorage (OS keychain)  |
```

### Subsequent Sessions

- On activation, `GoogleAuth.ts` reads `refresh_token` from `SecretStorage`
- `google-auth-library` auto-refreshes `access_token` as needed
- If no token found → webview shows "Sign in with Google" button → triggers flow above

### Sign-Out

- Command palette: `Google Tasks: Sign Out`
- Clears `SecretStorage` + calls Google token revocation endpoint
- Webview receives `setState` with `isAuthenticated: false`

---

## 3. Webview UI & Interactions

### Layout

```
┌──────────────────────────────┐
│ [My Tasks ▾]      [↻]  [+]  │  ← list dropdown, refresh, add
├──────────────────────────────┤
│ ☐  Buy groceries             │
│    ☐  Milk                   │  ← subtask (indented)
│    ☐  Bread                  │
│ ☐  Call dentist              │
│ ☑  Send invoice              │  ← completed: strikethrough + dimmed
│                              │
│ + Add a task                 │  ← inline add at bottom
└──────────────────────────────┘
```

### Interactions

| Action | Behaviour |
|--------|-----------|
| Add task | Click "+ Add a task" → inline input → Enter to save, Escape to cancel |
| Edit task | Click task title → becomes editable input → Enter or blur to save |
| Tick task | Click checkbox → optimistic UI update → API call in background |
| Add subtask | Hover task → indent button appears → inline input opens below |
| Switch list | Click list name dropdown → select list → tasks reload |
| Refresh | Click ↻ icon → manual fetch |

### Components

- `App.tsx` — auth state, message bridge to extension host
- `TaskListSelector.tsx` — list name dropdown
- `TaskList.tsx` — task list + "Add a task" input at bottom
- `TaskItem.tsx` — checkbox, inline edit, hover actions, subtask trigger
- `SubtaskItem.tsx` — same as TaskItem, indented, linked to parent

### Message Protocol

**Webview → Extension host:**

```typescript
{ type: 'addTask',     listId: string, title: string, parentId?: string }
{ type: 'updateTask',  listId: string, taskId: string, title: string }
{ type: 'completeTask', listId: string, taskId: string }
{ type: 'deleteTask',  listId: string, taskId: string }
{ type: 'switchList',  listId: string }
{ type: 'refresh' }
{ type: 'signIn' }
```

**Extension host → Webview:**

```typescript
{ type: 'setState', isAuthenticated: boolean, taskLists: TaskList[], currentListId: string, tasks: TaskNode[] }
{ type: 'error', message: string }
```

State is always pushed as a full snapshot — the webview is stateless.

---

## 4. Google Tasks API Integration

### TasksClient Methods

| Method | API endpoint |
|--------|-------------|
| `getLists()` | `GET /tasks/v1/users/@me/lists` |
| `getTasks(listId)` | `GET /tasks/v1/lists/{listId}/tasks` |
| `createTask(listId, title, parentId?)` | `POST /tasks/v1/lists/{listId}/tasks` |
| `updateTask(listId, taskId, updates)` | `PATCH /tasks/v1/lists/{listId}/tasks/{taskId}` |
| `completeTask(listId, taskId)` | `PATCH` with `{ status: 'completed' }` |
| `deleteTask(listId, taskId)` | `DELETE /tasks/v1/lists/{listId}/tasks/{taskId}` |

### Data Model

```typescript
interface TaskList {
  id: string
  title: string
}

interface Task {
  id: string
  title: string
  status: 'needsAction' | 'completed'
  parent?: string   // set for subtasks — ID of parent task
  position: string  // ordering string
}

// Tree node sent to webview
interface TaskNode extends Task {
  children: TaskNode[]
}
```

### Flat → Tree Conversion

The API returns tasks as a flat list. `TasksClient.getTasks()` builds a tree before returning:

```
API flat: [A, B (parent=A), C (parent=A), D]
Returned: [A { children: [B, C] }, D]
```

---

## 5. Sync Strategy

### SyncManager

- Fetches all lists + tasks for the current list on each sync cycle
- Pushes full `setState` to the webview after every fetch
- Exposes a `refresh()` method for manual and post-mutation triggers

### Sync Triggers

| Trigger | Behaviour |
|---------|-----------|
| Extension activates | Immediate fetch |
| Poll interval | Every N minutes (default 5, configurable) |
| Manual refresh | User clicks ↻ |
| After mutation | Any add/edit/complete/delete triggers re-fetch |
| Window focus | Resume polling if paused |
| Window blur | Pause polling |

Mutations always re-fetch after writing rather than patching local state, keeping the webview consistent with the API.

### Error Handling

- API errors → `postMessage({ type: 'error', message })` → webview shows non-blocking inline error banner
- Auth errors (token expired/revoked) → re-trigger sign-in flow

---

## Out of Scope (This Iteration)

- Due dates
- Task notes/descriptions
- Drag-to-reorder
- Deleting task lists
- Publishing to VS Code Marketplace
