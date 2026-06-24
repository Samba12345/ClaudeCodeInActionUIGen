# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# First-time setup (install deps, generate Prisma client, run migrations)
npm run setup

# Development server (Turbopack)
npm run dev

# Build for production
npm run build

# Lint
npm lint

# Run all tests
npm test

# Run a single test file
npx vitest run src/components/chat/__tests__/ChatInterface.test.tsx

# Reset database (destructive)
npm run db:reset
```

After schema changes, regenerate the Prisma client:
```bash
npx prisma generate
npx prisma migrate dev
```

The Prisma client is generated into `src/generated/prisma` (not the default location).

## Architecture

### Overview

UIGen is an AI-powered React component generator. Users describe components in a chat interface; Claude generates code using tool calls that mutate a **virtual file system** (in-memory, never touches disk). The generated files are compiled in the browser via Babel and rendered in a sandboxed iframe with an ES module import map.

### Virtual File System

`src/lib/file-system.ts` — `VirtualFileSystem` class that manages files as a tree of `FileNode` objects. It supports create/read/update/delete/rename operations and serializes to/from plain JSON for persistence (stored in the `Project.data` DB column as a JSON string).

### AI Tool Loop

The API route `src/app/api/chat/route.ts` uses Vercel AI SDK's `streamText` with two tools:
- **`str_replace_editor`** (`src/lib/tools/str-replace.ts`): Claude's primary editing tool — creates files, does string replacement, and inserts lines.
- **`file_manager`** (`src/lib/tools/file-manager.ts`): Handles rename and delete operations.

When `ANTHROPIC_API_KEY` is not set, `src/lib/provider.ts` returns a `MockLanguageModel` that emits static responses so the app runs without credentials.

### Client-Side State (React Contexts)

Two nested context providers manage shared state:

1. **`FileSystemProvider`** (`src/lib/contexts/file-system-context.tsx`): Holds the `VirtualFileSystem` instance and exposes `handleToolCall`, which processes incoming AI tool calls to mutate the file system in real time. It drives UI refresh via a `refreshTrigger` counter.

2. **`ChatProvider`** (`src/lib/contexts/chat-context.tsx`): Wraps Vercel AI SDK's `useChat`. Sends the serialized file system with every request so the server can reconstruct its state. Receives tool calls via `onToolCall` and forwards them to `FileSystemProvider.handleToolCall`.

Provider nesting order: `FileSystemProvider` > `ChatProvider` (chat depends on file system).

### Live Preview Pipeline

`src/lib/transform/jsx-transformer.ts` — runs entirely in the browser:
1. `createImportMap()`: Iterates all VFS files, transforms each `.jsx/.tsx/.ts/.js` file using **Babel standalone** (with React automatic runtime), creates Blob URLs for each, and builds an ES module import map. Third-party imports (non-relative, non-`@/`) are mapped to `esm.sh`. Missing local imports get placeholder stub modules.
2. `createPreviewHTML()`: Generates a full HTML document with the import map and a `<script type="module">` that dynamically imports `/App.jsx` (the required entry point). Tailwind is loaded via CDN.
3. `PreviewFrame` (`src/components/preview/PreviewFrame.tsx`): Renders an `<iframe srcdoc={...}>` and regenerates HTML on every `refreshTrigger` change.

### Authentication

Custom JWT auth (no NextAuth). `src/lib/auth.ts` uses `jose` to sign/verify tokens stored in an `httpOnly` cookie named `auth-token`. `src/middleware.ts` protects `/api/projects` and `/api/filesystem` routes. Passwords are hashed with `bcrypt`.

Users can use the app anonymously; anonymous work (messages + VFS state) is tracked in `sessionStorage` via `src/lib/anon-work-tracker.ts` and can be claimed upon sign-up.

### Data Persistence

The database schema is defined in `prisma/schema.prisma` — reference it anytime you need to understand the structure of data stored in the database.

Prisma + SQLite (`prisma/dev.db`). The `Project` model stores:
- `messages`: JSON-serialized chat message array
- `data`: JSON-serialized `VirtualFileSystem.serialize()` output (a flat `Record<string, FileNode>`)

Projects are only saved when the user is authenticated. The `userId` field is nullable to allow anonymous project creation, but saving only happens for authenticated sessions.

## Code Style

Use comments sparingly. Only comment complex code.

### File Conventions

- All generated React components must have `/App.jsx` as the root entry point with a default export.
- Internal imports in generated code use the `@/` alias, which maps to the root of the virtual file system.
- UI components are in `src/components/ui/` (shadcn-style Radix primitives).
- Tests live in `__tests__/` subdirectories next to the code they test, using Vitest + jsdom + Testing Library.
