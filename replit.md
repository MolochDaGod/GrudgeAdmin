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
- Full 3D ARPG browser game using Three.js 0.183 + React
- Three camera modes: F1 First Person, F2 Third Person, F3 ARPG over-the-shoulder
- WASD movement, mouse aiming, LMB attack, RMB block/parry, Shift roll, Space jump
- Dual weapon system (Q to swap), 1-5 ability hotkeys, T for skill tree
- Skill tree with 4 stat branches + 5 unlockable abilities
- Enemy wave system with AI state machine
- **Real 3D character models via GLTFLoader / FBXLoader:**
  - Player: Retro Survivors GLB (male_survivor_1.glb) with AnimationMixer support
  - Enemies: 6 Killers Pack FBX types (clown/doctor/masked/miner/scarecrow/seaexplorer) each with texture
  - Procedural fallback if model fails to load
- **Three.js Best Practices Applied:**
  - AssetManager: LoadingManager, GLTFLoader, FBXLoader, model template caching & cloning
  - MeshStandardMaterial (PBR) throughout, replacing MeshLambertMaterial
  - outputColorSpace = SRGBColorSpace, ACESFilmicToneMapping
  - PCFShadowMap, proper shadow.bias
  - HemisphereLight + DirectionalLight + PointLights for atmospheric lighting
  - Shared geometries/materials (BufferGeometry, instancing pattern for rocks/pillars)
  - Proper dispose() for all geometries, materials, textures
  - AnimationMixer per character instance (mixer.update(dt))
  - Loading progress bar in GameCanvas with assetsReady gate on Enter Dungeon
- Models location: `artifacts/arpg-game/public/models/`
  - `characters/` - 4 Retro Survivor GLBs
  - `enemies/clown|doctor|masked|miner|scarecrow|seaexplorer/` - FBX + texture.png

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
