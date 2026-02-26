# vscode-google-tasks

A personal VS Code extension that shows Google Tasks in a sidebar panel — add, edit, complete, and manage subtasks without leaving the editor.

## Features

- Sidebar panel with all your Google Task lists
- Switch between task lists via dropdown
- Add tasks inline at the bottom of the list
- Click any task title to edit it inline
- Checkbox to complete/uncomplete tasks
- Add subtasks with the indent button on hover
- Auto-syncs every 5 minutes (configurable)
- Manual refresh button
- Pauses polling when VS Code loses focus

## Setup

### 1. Google Cloud Console

1. Go to [console.cloud.google.com](https://console.cloud.google.com) (use your personal Gmail account)
2. Enable the **Google Tasks API** (`tasks.googleapis.com`)
3. Configure the OAuth consent screen:
   - User type: **External**
   - Publishing status: **Testing**
   - Scope: `https://www.googleapis.com/auth/tasks`
   - Add yourself as a test user
4. Create OAuth credentials — type: **Desktop app**
5. Copy the `client_id` and `client_secret`

### 2. VS Code Settings

Add to `~/Library/Application Support/Code/User/settings.json`:

```json
{
  "googleTasks.clientId": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  "googleTasks.clientSecret": "GOCSPX-YOUR_SECRET"
}
```

### 3. Build and run

```bash
pnpm install
cd webview-ui && pnpm install && cd ..
pnpm build
```

Press **F5** in VS Code to launch the Extension Development Host.

## Development

```bash
# Install dependencies
pnpm install
cd webview-ui && pnpm install && cd ..

# Run extension host tests
pnpm test

# Run webview tests
cd webview-ui && pnpm test

# Build both
pnpm build

# Watch extension host
pnpm watch:ext
```

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `googleTasks.clientId` | — | Google OAuth2 client ID |
| `googleTasks.clientSecret` | — | Google OAuth2 client secret |
| `googleTasks.syncIntervalMinutes` | `5` | Poll interval in minutes |

## Commands

| Command | Description |
|---------|-------------|
| `Google Tasks: Sign Out` | Sign out and clear stored token |
| `Google Tasks: Refresh` | Focus the sidebar |

## Stack

- TypeScript, React 18, TailwindCSS
- Vite (webview), esbuild (extension host)
- Vitest + @testing-library/react
- `google-auth-library`, `@googleapis/tasks`
