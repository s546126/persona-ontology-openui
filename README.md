# OpenOntology — Persona Spaces for OpenUI

> **Burn The Chat · OpenUI Buildathon (Application / Slow Burn Track)**
>
> Stop stuffing static cards into chat bubbles. **OpenOntology** pairs Persona's **Schema-Driven 6-Concept Ontology Kernel** with **OpenUI Lang 1.0** (`@openuidev/react-lang` & `@openuidev/lang-core`) so every AI response streams a real, interactive workbench directly wired to a persistent typed ontology.

**Repository:** https://github.com/s546126/persona-ontology-openui · **License:** MIT

![Streaming OpenUI Lang 1.0 workbench](artifacts/01-streaming-workbench.png)

## Screenshots

| | |
| --- | --- |
| ![Derive + single-step lifecycle with live rollups](artifacts/02-lifecycle-rollups.png) **Derive + single-step lifecycle** — Goal task count and `percent_done` recompute live | ![Illegal jump rejected by the kernel guardrail](artifacts/03-guardrail-backlinks.png) **Kernel guardrail** — `Backlog → Verified` rejected with the allowed next states |
| ![SchemaProposalCard applied](artifacts/04-schema-proposal-applied.png) **SchemaProposalCard** — one click materializes a new typed Space | ![Dark mode 7-day radar](artifacts/05-dark-mode-radar.png) **Dark mode** — 7-Day Due-Soon Radar across every Space |

All screenshots are produced by `npm run e2e` (headless Chromium against `vite preview`).

## Judge quick start

Open the app and the ontology graph is already live — no API key, no seed step.

1. `npm install && npm run dev`, then open the local URL Vite prints.
2. The graph shows every type, record, and link in the active space. **Needs attention** is derived from lifecycle phase plus the 7-day due window. Click a record, a type, or a link.
3. Press **Play guided demo** (or `G`) to run three stories back to back:
   - **Goal → Done** — derive a task with provenance, then walk Todo → Doing → Done while the goal rollup updates.
   - **Needs attention** — select the most urgent open record on the radar and advance it one legal step.
   - **Guardrail → Space** — `Backlog → Verified` is rejected, the legal step lands, then one click materializes Moving House Prep.
4. The scenario chips under the player jump straight to any workbench. Reset Demo Kernel in the sidebar restores the factory spaces.

## Why OpenOntology?

Most AI chat apps answer structured requests with static Markdown tables or throwaway UI cards that evaporate the moment you scroll away. OpenOntology closes the loop (**"You tap and click, not just type"**):

1. **Pure TypeScript 6-Concept Ontology Kernel (`src/kernel/`)** — a clean-room TypeScript reimplementation of the public Persona Spaces orthogonal ontology concepts (no Persona source code is included):
   - **Space** — isolated workspace container with up to 7 types
   - **Type** — schema definition with up to 24 properties, ordered lifecycle, card projection, and 5 view modes (`board`, `table`, `list`, `progress`, `feed`)
   - **Property (8 Kinds)** — `text`, `number`, `boolean`, `date`, `enum`, `url`, `relation`, and computed `rollup` (`count`, `sum`, `avg`, `min`, `max`, `percent_done`)
   - **Entity** — typed record with validated canonical values and LocalStorage persistence
   - **Link & Bidirectional Backlinks** — stored unidirectionally on relations, indexed bidirectionally at read time, with automatic orphan cleanup on entity deletion
   - **Derive & Immutable Provenance** — spawn a record of another type from an existing record while carrying over compatible properties, auto-linking relations, and preserving immutable `origin` provenance
   - **Ordered Single-Step Lifecycle** — `todo → doing → done / dropped`; main-line transitions advance or retreat one step at a time (illegal cross-stage jumps are rejected with explicit valid target stages)
   - **7-Day Due-Soon Radar** — computed automatically from schema date fields across all open lifecycle records
   - **Derived attention** — `Needs attention` is computed (never stored) from an open phase plus a date that is overdue or inside 7 days (`src/kernel/graph.ts`)

2. **OpenUI Lang 1.0 Custom Workbench Library (`src/openui/`)** — registered via `defineComponent`, `defineAction`, and `createLibrary` from `@openuidev/react-lang`:
   - `Workbench`, `OntologyGraph`, `OntologyOverview`, `LifecycleBoard`, `EntityTable`, `EntityInspector`, `SchemaProposalCard`, `DeriveWorkflowCard`, `ProgressChart`
   - `OntologyGraph` is also the always-on explorer above the streamed workbench. Click a type, record, or link to drill into related objects, phase, needs-attention, and a legal lifecycle step. Arrow keys move; Enter inspects.
   - Every click inside the OpenUI-rendered interface immediately mutates the persistent kernel, recomputes backlinks & rollups globally, and logs the action in the right-side Inspector Drawer.

3. **Zero-Config Streaming Demo + Guided Playback + Optional BYOK (`src/streaming/`)**:
   - **Guided demo**: three end-to-end stories (`src/streaming/guided.ts`) drive the same kernel handlers as the buttons — derive, transition, guardrail rejection, and schema apply — with pause, skip, and stop.
   - **Default Demo Stream Mode**: 6 built-in real-world scenarios stream valid OpenUI Lang 1.0 token-by-token through the official OpenUI parser — zero API keys required for judges.
   - **Optional BYOK Mode**: Connect any OpenUI Cloud or OpenAI-compatible SSE endpoint + API key (kept strictly in browser session memory).

## Architecture

```mermaid
flowchart LR
  User["Prompt / Scenario Chip / Guided Demo"] --> Engine["Dual-Mode Streaming Engine\n(Zero-Config Demo Stream | BYOK SSE)"]
  Engine -- "Token-by-token\nOpenUI Lang 1.0" --> Renderer["@openuidev/react-lang\n<Renderer /> + createLibrary()"]
  Renderer --> Components["OpenUI Ontology Components\nGraph · Overview · Board · Table\nInspector · SchemaProposal · Derive · Progress"]
  Components -- "Tap / Click Mutations\n(Transition · Derive · Apply Diff · Edit)" --> Kernel["Pure TS Ontology Kernel\n6 Concepts · 8 Prop Kinds\nSingle-Step Flow · Rollups · Backlinks · Derived Attention"]
  Kernel -- "Live World Index +\n7-Day Due-Soon Radar" --> Components
  Kernel <--> Storage["LocalStorage Persistence\n+ 4 Built-in Templates"]
```

## Quick Start

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

### Run Tests, Production Build & E2E

```bash
npm test            # Vitest: kernel, graph attention, guided stories, OpenUI renderer
npm run build       # tsc --noEmit && vite build
npm run e2e         # headless Chromium E2E on vite preview, writes artifacts/*.png
                    # (CHROME_PATH=/path/to/chrome to override /usr/bin/chromium)
node scripts/record-demo.mjs /path/outside/repo/demo.mp4   # 1080p H.264 demo (needs ffmpeg)
```

The E2E run asserts: token-by-token streaming with 0 parse errors, Derive → rollup & backlink recompute,
single-step `Todo → Doing → Done` with Goal `percent_done` update, illegal-jump rejection, one-click
`SchemaProposalCard` apply, dark-mode toggle, and **0 `console.error` / 0 `pageerror`**.

## Built-in Templates

| Template | Types | Highlights |
| --- | --- | --- |
| **Projects & Goals** | Idea · Goal · Task · Note | Idea→Goal provenance, Goal `percent_done` & `sum(effort)` rollups |
| **Reading & Knowledge** | Book/Paper · Note · Web Clip · Topic | Bidirectional backlinks & own-relation/backlink rollups |
| **Home Inventory** | Place · Item · Wishlist · Kit | Place value rollups, expiry radar, Wish→Item Derive |
| **Hackathon Tracker** | Milestone · Feature · Bug · Demo Asset | Burn The Chat sprint board & milestone readiness progress |

## Demo Video (~57 s, 1080p)

Recorded end-to-end from the production build with `scripts/record-demo.mjs` (the MP4 itself is distributed separately, not committed):

- **0:00–0:04** Title card.
- **0:04–0:10** Click a scenario chip — OpenUI Lang 1.0 streams a Goal + Task workbench token-by-token (0 parse errors).
- **0:10–0:13** **Derive Task** — provenance is kept, the Goal's task-count rollup and backlinks recompute instantly.
- **0:13–0:19** Single-step lifecycle `Todo → Doing → Done`; Goal `percent_done` jumps 25% → 50%.
- **0:19–0:29** Kernel guardrail: clicking `Backlog → Verified` is rejected with `Allowed next states: Building, Dropped`.
- **0:29–0:46** Type a prompt — a `SchemaProposalCard` diff streams in; **Apply Schema Change** materializes the new *Moving House Prep* Space.
- **0:46–0:53** Cross-space 7-Day Due-Soon Radar, then dark mode.
- **0:53–0:57** Closing card with the repository URL.

## Clean-room Note

The kernel is an independent TypeScript implementation of the publicly described Persona Spaces concepts
(Space · Type · Property · Entity · Link/Backlink · Derive, ordered lifecycle). No Persona source code,
private services, or credentials are included. BYOK keys are kept in browser `sessionStorage` only.

## License

MIT © 2026 OpenOntology Contributors
