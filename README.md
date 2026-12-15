# OpenOntology — Persona Spaces for OpenUI

> **Burn The Chat · OpenUI Buildathon (Application / Slow Burn Track)**
>
> Stop stuffing static cards into chat bubbles. **OpenOntology** pairs Persona's **Schema-Driven 6-Concept Ontology Kernel** with **OpenUI Lang 1.0** (`@openuidev/react-lang` & `@openuidev/lang-core`) so every AI response streams a real, interactive workbench directly wired to a persistent typed ontology.

## Why OpenOntology?

Most AI chat apps answer structured requests with static Markdown tables or throwaway UI cards that evaporate the moment you scroll away. OpenOntology closes the loop (**"You tap and click, not just type"**):

1. **Pure TypeScript 6-Concept Ontology Kernel (`src/kernel/`)** — 1:1 faithful implementation of Persona's orthogonal ontology primitives:
   - **Space** — isolated workspace container with up to 7 types
   - **Type** — schema definition with up to 24 properties, ordered lifecycle, card projection, and 5 view modes (`board`, `table`, `list`, `progress`, `feed`)
   - **Property (8 Kinds)** — `text`, `number`, `boolean`, `date`, `enum`, `url`, `relation`, and computed `rollup` (`count`, `sum`, `avg`, `min`, `max`, `percent_done`)
   - **Entity** — typed record with validated canonical values and LocalStorage persistence
   - **Link & Bidirectional Backlinks** — stored unidirectionally on relations, indexed bidirectionally at read time, with automatic orphan cleanup on entity deletion
   - **Derive & Immutable Provenance** — spawn a record of another type from an existing record while carrying over compatible properties, auto-linking relations, and preserving immutable `origin` provenance
   - **Ordered Single-Step Lifecycle** — `todo → doing → done / dropped`; main-line transitions advance or retreat one step at a time (illegal cross-stage jumps are rejected with explicit valid target stages)
   - **7-Day Due-Soon Radar** — computed automatically from schema date fields across all open lifecycle records

2. **OpenUI Lang 1.0 Custom Workbench Library (`src/openui/`)** — registered via `defineComponent`, `defineAction`, and `createLibrary` from `@openuidev/react-lang`:
   - `Workbench`, `OntologyOverview`, `LifecycleBoard`, `EntityTable`, `EntityInspector`, `SchemaProposalCard`, `DeriveWorkflowCard`, `ProgressChart`
   - Every click inside the OpenUI-rendered interface immediately mutates the persistent kernel, recomputes backlinks & rollups globally, and logs the action in the right-side Inspector Drawer.

3. **Zero-Config Streaming Demo + Optional BYOK Mode (`src/streaming/`)**:
   - **Default Demo Stream Mode**: 6 built-in real-world scenarios stream valid OpenUI Lang 1.0 token-by-token through the official OpenUI parser — zero API keys required for judges.
   - **Optional BYOK Mode**: Connect any OpenUI Cloud or OpenAI-compatible SSE endpoint + API key (kept strictly in browser session memory).

## Architecture

```mermaid
flowchart LR
  User["User Prompt / Scenario Chip"] --> Engine["Dual-Mode Streaming Engine\n(Zero-Config Demo Stream | BYOK SSE)"]
  Engine -- "Token-by-token\nOpenUI Lang 1.0" --> Renderer["@openuidev/react-lang\n<Renderer /> + createLibrary()"]
  Renderer --> Components["8 Custom Ontology Components\nOverview · Board · Table · Inspector\nSchemaProposal · Derive · Progress"]
  Components -- "Tap / Click Mutations\n(Transition · Derive · Apply Diff · Edit)" --> Kernel["Pure TS Ontology Kernel\n6 Concepts · 8 Prop Kinds\nSingle-Step Flow · Rollups · Backlinks"]
  Kernel -- "Live World Index +\n7-Day Due-Soon Radar" --> Components
  Kernel <--> Storage["LocalStorage Persistence\n+ 4 Built-in Templates"]
```

## Quick Start

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

### Run Tests & Production Build

```bash
npm test
npm run build
```

## Built-in Templates

| Template | Types | Highlights |
| --- | --- | --- |
| **Projects & Goals** | Idea · Goal · Task · Note | Idea→Goal provenance, Goal `percent_done` & `sum(effort)` rollups |
| **Reading & Knowledge** | Book/Paper · Note · Web Clip · Topic | Bidirectional backlinks & own-relation/backlink rollups |
| **Home Inventory** | Place · Item · Wishlist · Kit | Place value rollups, expiry radar, Wish→Item Derive |
| **Hackathon Tracker** | Milestone · Feature · Bug · Demo Asset | Burn The Chat sprint board & milestone readiness progress |

## 60-Second Demo Video Storyboard

- **0:00–0:10 (Hook — Burn The Chat)**: Open OpenOntology. Point out the live token-by-token OpenUI Lang 1.0 stream in the right-side Inspector Drawer rendering a full interactive Goal + Task workbench instead of chat bubbles.
- **0:10–0:22 (Derive & Live Rollups)**: Click **Derive Task** on `DeriveWorkflowCard`. A new Task spawns with immutable `origin` provenance, auto-links to the Goal, and immediately updates the Goal's task count & completion rollup bar.
- **0:22–0:34 (Single-Step Lifecycle Guardrail)**: Advance a task one step on `LifecycleBoard` (`Todo → Doing`). Then click `EntityInspector` and attempt an illegal jump (`Todo → Done`) — show the kernel guardrail rejecting it with the exact allowed next states.
- **0:34–0:46 (AI Schema Diff → One-Click Apply)**: Click the **Create Moving Prep Space** scenario chip. OpenUI streams a `SchemaProposalCard` showing a 3-type diff (`Room`, `Box`, `Move Task` + packing rollups). Click **Apply Schema Change** — the new Space materializes in the sidebar immediately.
- **0:46–0:55 (7-Day Due-Soon Radar & Evolve Schema)**: Click **7-Day Due-Soon Radar** to see overdue & upcoming deadlines across all spaces, then toggle **Dark Mode** and show the **BYOK Live LLM** modal.
- **0:55–1:00 (Closing)**: "Typed ontology underneath. Streaming OpenUI Lang 1.0 on top. MIT open-source — clone and run in 10 seconds."

## License

MIT © 2026 OpenOntology Contributors
