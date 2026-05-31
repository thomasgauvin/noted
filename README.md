# Noted

A local-first markdown note-taking app built with React and Remirror. Write, organize, and edit markdown notes directly in your file system with zero server dependencies.

**[Try it now →](https://noted.appsinprogress.com)**

## Features

- **Local-first**: All notes stored in your filesystem—no cloud account required
- **Live markdown editor**: Real-time editing with Remirror WYSIWYG support
- **File browser**: Organize notes in folders with drag-and-drop support
- **Image support**: Embed local images with relative path resolution
- **Frontmatter support**: YAML frontmatter extraction and preservation
- **Unsaved changes tracking**: Visual indicator for modified files
- **Responsive design**: Works on desktop and mobile (sidebar toggles on mobile)
- **Zero dependencies** for file access (uses native File System Access API)

## Quick Start

```bash
npm install
npm run dev
```

Select a local folder to save your notes, then start writing.

## Desktop App

Run the Electron app in development:

```bash
npm run electron:dev
```

Build the web app and package the Electron app:

```bash
npm run electron:build
```

## Google Drive

Google Drive support uses a visible `Noted` folder in My Drive. Create a Google OAuth client ID and start the app with:

```bash
VITE_GOOGLE_CLIENT_ID="your-client-id" npm run dev
```

For Electron development:

```bash
VITE_GOOGLE_CLIENT_ID="your-client-id" npm run electron:dev
```

The app requests the `https://www.googleapis.com/auth/drive.file` scope and manages files it creates or opens.

## Browser Support

Requires Chrome, Edge, or Opera (desktop versions). Uses the [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API).

## Tech Stack

- **React 18** — UI framework
- **Remirror** — Markdown editor
- **Tailwind CSS** — Styling
- **TypeScript** — Type safety
- **Vite** — Build tool
- **Radix UI** — Accessible components

## Project Status

Early development. Core features (create, read, update, delete, rename, move files) are functional.
