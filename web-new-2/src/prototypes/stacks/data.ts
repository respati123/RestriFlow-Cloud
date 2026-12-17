export type StackRole = 'backend' | 'frontend' | 'mobile'
export type AllRole = 'pm' | 'tech_lead' | 'backend' | 'frontend' | 'mobile' | 'qa' | 'ui_ux' | 'devops'
export type ViewerMode = 'admin' | 'member'

export interface StackReference {
  name: string
  content: string
}

export interface StackEntry {
  name: string
  summary: string
  appliesTo: StackRole[]
  activeInRoles: StackRole[]
  rulesSnippet: string
  references: StackReference[]
  updatedAt: string
}

export const STACK_ROLES: Array<{ id: StackRole; label: string; short: string }> = [
  { id: 'backend', label: 'Backend', short: 'BE' },
  { id: 'frontend', label: 'Frontend', short: 'FE' },
  { id: 'mobile', label: 'Mobile', short: 'MB' },
]

export const ALL_ROLES: Array<{ id: AllRole; label: string; hasStacks: boolean }> = [
  { id: 'pm', label: 'PM', hasStacks: false },
  { id: 'tech_lead', label: 'Tech Lead', hasStacks: false },
  { id: 'backend', label: 'Backend', hasStacks: true },
  { id: 'frontend', label: 'Frontend', hasStacks: true },
  { id: 'mobile', label: 'Mobile', hasStacks: true },
  { id: 'qa', label: 'QA', hasStacks: false },
  { id: 'ui_ux', label: 'UI/UX', hasStacks: false },
  { id: 'devops', label: 'DevOps', hasStacks: false },
]

export const INITIAL_STACKS: StackEntry[] = [
  {
    name: 'go',
    summary: 'Clean architecture Go microservices, typed contracts, structured JSON logging, and reference playbooks.',
    appliesTo: ['backend'],
    activeInRoles: ['backend'],
    rulesSnippet: `# Go Stack Rules

- Follow inward dependency flow (delivery -> use case -> port <- adapter).
- Define typed request, response, entity, and message contracts; avoid any/interface{}.
- Pass context.Context as the first parameter for I/O; wrap errors with %w.
- Run gofmt, goimports, golangci-lint, govulncheck, and go test -race.`,
    references: [
      {
        name: 'GO-CODE-STYLE.md',
        content: `# Go Code Style

- Run gofmt and goimports on every changed file.
- Package names are short, lowercase, singular, and do not stutter.
- Accept interfaces, return concrete types.
- Wrap errors with operation context using %w and compare with errors.Is / errors.As.`,
      },
      {
        name: 'ARCHITECTURE.md',
        content: `# Architecture

delivery (HTTP, gRPC, consumer) -> use case -> port (interface) <- adapter (repo, client)

- Dependencies point inward. Use cases import nothing from delivery or adapter packages.
- All wiring happens in cmd/<binary> via explicit constructor injection.`,
      },
      {
        name: 'DATABASE-AND-TRANSACTIONS.md',
        content: `# Database and Transactions

- Transactions live in the use case boundary via a unit-of-work port.
- Use parameterized queries only and explicit context deadlines on every query.
- Lock rows deterministically to prevent deadlocks.`,
      },
      {
        name: 'TESTING.md',
        content: `# Testing

- Write a focused failing test before production edits.
- Run unit, integration, contract, and -race suites before handoff.
- Keep integration tests isolated against a disposable test database.`,
      },
    ],
    updatedAt: 'Today, 09:40',
  },
  {
    name: 'bun',
    summary: 'Bun + TypeScript strict backend services with Zod boundary validation and parameterized SQL.',
    appliesTo: ['backend'],
    activeInRoles: [],
    rulesSnippet: `# Bun & TypeScript Stack Rules

- Keep TypeScript strict clean; avoid any and non-null assertions in domain code.
- Validate all external inputs at the boundary with Zod before passing inward.
- Always use parameterized queries (Bun.sql) and wrap multi-step writes in db.begin.`,
    references: [
      {
        name: 'BUN-HTTP-AND-ZOD.md',
        content: `# Bun HTTP & Zod Validation

- Parse params, query, and JSON body at the route boundary using Zod schemas.
- Map validation failures to a stable 400/422 error envelope without leaking stack traces.`,
      },
    ],
    updatedAt: 'Today, 09:40',
  },
  {
    name: 'react-vite',
    summary: 'React 19 + Vite + TanStack Query + shadcn/ui tokens with strict effect and JSX boundaries.',
    appliesTo: ['frontend'],
    activeInRoles: ['frontend'],
    rulesSnippet: `# React + Vite Stack Rules

- Keep state derived during render; reserve effects for external subscriptions only.
- Use Tailwind semantic CSS tokens and shadcn primitives; never hardcode literal hex colors.
- Co-locate query keys, API clients, and optimistic mutation boundaries per feature.`,
    references: [
      {
        name: 'COMPONENT-TOKENS.md',
        content: `# Component & Token Rules

- Keep native HTML tags inside src/components/ui primitives only.
- Never hardcode hex color values in feature components; use theme tokens.`,
      },
      {
        name: 'STATE-AND-QUERY.md',
        content: `# State & TanStack Query

- Derive values during render instead of syncing state inside useEffect.
- Key forms on loaded record IDs or timestamps to reset local draft state cleanly.`,
      },
    ],
    updatedAt: 'Yesterday',
  },
  {
    name: 'nextjs',
    summary: 'App Router server components, server actions validation, and edge caching boundaries.',
    appliesTo: ['frontend'],
    activeInRoles: [],
    rulesSnippet: `# Next.js App Router Stack Rules

- Default to Server Components; push 'use client' down to interactive leaf widgets.
- Validate every Server Action and Route Handler payload with Zod on the server.`,
    references: [
      {
        name: 'RSC-BOUNDARIES.md',
        content: `# RSC Boundaries

- Keep secrets, DB clients, and server-only helpers out of client bundles.
- Serialize only minimal DTOs across server/client boundaries.`,
      },
    ],
    updatedAt: 'Dec 11',
  },
  {
    name: 'flutter',
    summary: 'Feature-first Flutter architecture with Riverpod state isolation and integration testing.',
    appliesTo: ['mobile'],
    activeInRoles: ['mobile'],
    rulesSnippet: `# Flutter Stack Rules

- Separate presentation widgets, Riverpod notifiers, and typed repository adapters.
- Never block the UI isolate; parse large payloads off-thread via compute.`,
    references: [
      {
        name: 'STATE-MANAGEMENT.md',
        content: `# Riverpod State Management

- Keep async notifiers focused per screen/feature and dispose auto-dispose providers cleanly.
- Handle loading, empty, error, and offline cached states explicitly.`,
      },
    ],
    updatedAt: 'Dec 10',
  },
  {
    name: 'typescript-shared',
    summary: 'Shared strict TypeScript conventions, Zod schema patterns, and monorepo type exports.',
    appliesTo: ['backend', 'frontend'],
    activeInRoles: ['backend'],
    rulesSnippet: `# Shared TypeScript Rules

- Export explicit contract types from shared packages; ban implicit any and enums.
- Prefer discriminated unions for async state and API error envelopes.`,
    references: [
      {
        name: 'TS-STRICT-PATTERNS.md',
        content: `# TypeScript Strict Patterns

- Enable strict, noUncheckedIndexedAccess, and exactOptionalPropertyTypes where supported.
- Prefer type-safe exhaustiveness checks with never.`,
      },
    ],
    updatedAt: 'Dec 9',
  },
]
