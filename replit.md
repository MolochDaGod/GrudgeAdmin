# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Artifacts

### ARPG Game (`artifacts/arpg-game`)
- Full 3D ARPG browser game using Three.js + React
- Three camera modes: First Person, Third Person, ARPG over-the-shoulder
- WASD movement, mouse aiming, LMB attack, RMB block/parry
- Dual weapon system (Q to swap), 1-5 ability hotkeys
- Skill tree (T key) with 4 stat branches + 5 unlockable abilities
- Enemy wave system with AI
- Retro Survivor character model (procedurally built from geometry)
- Particle FX, torch lighting, dungeon environment

### API Server (`artifacts/api-server`)
- Express 5 backend
- Serves health endpoint at `/api/healthz`

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
