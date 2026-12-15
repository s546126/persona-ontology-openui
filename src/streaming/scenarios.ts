import type { Base, SchemaProposal } from "../kernel";

export interface DemoScenario {
  id: string;
  label: string;
  prompt: string;
  badge: string;
  targetSpaceId?: string;
  buildOpenUILang: (base: Base, activeSpaceId: string) => string;
}

function esc(str: string): string {
  return JSON.stringify(str);
}

function relDate(daysOffset: number, now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + daysOffset));
  return d.toISOString().slice(0, 10);
}

/** Schema proposal used by the Moving House scenario and the guided demo. */
export function movingHouseProposal(now: Date = new Date()): SchemaProposal {
  return {
    id: "prop-moving-house-v1",
    title: "Create Space: Moving House Prep",
    summary:
      "Adds a complete Moving House Prep ontology with Room, Box, and Task types, bidirectional backlinks, and automatic packing readiness + cost rollups.",
    action: "create_space",
    spaceId: "moving-prep",
    spaceName: "Moving House Prep",
    spaceIcon: "truck",
    spaceAbout: "Coordinate rooms, labeled boxes, utility transfers, and moving-day deadlines.",
    types: [
      {
        key: "room",
        name: "Room",
        icon: "home",
        props: [
          { key: "floor", name: "Floor", kind: "enum", options: ["1F", "2F", "Garage", "Storage"] },
          { key: "boxes", name: "Boxes", kind: "rollup", via: "box.room", op: "count" },
          { key: "packed_pct", name: "Packed %", kind: "rollup", via: "box.room", op: "percent_done" },
        ],
        card: { pills: ["floor", "boxes"], progress: { of: "packed_pct" } },
        views: [{ name: "Progress", kind: "progress" }],
      },
      {
        key: "box",
        name: "Box",
        icon: "box",
        flow: [
          { name: "Empty", phase: "todo" },
          { name: "Packing", phase: "doing" },
          { name: "Sealed", phase: "done" },
          { name: "Donated", phase: "dropped" },
        ],
        props: [
          { key: "room", name: "Room", kind: "relation", target: "room", back: "Boxes" },
          { key: "fragile", name: "Fragile", kind: "boolean" },
          { key: "weight", name: "Weight", kind: "number", unit: "kg" },
          { key: "due", name: "Pack By", kind: "date" },
        ],
        card: { pills: ["room", "fragile", "weight", "due"] },
        views: [{ name: "Board", kind: "board" }, { name: "Table", kind: "table" }],
      },
      {
        key: "move_task",
        name: "Move Task",
        icon: "clipboard-check",
        flow: [
          { name: "Todo", phase: "todo" },
          { name: "Doing", phase: "doing" },
          { name: "Done", phase: "done" },
          { name: "Skipped", phase: "dropped" },
        ],
        props: [
          { key: "cost", name: "Est. Cost", kind: "number", unit: "$" },
          { key: "due", name: "Deadline", kind: "date" },
          { key: "vendor_url", name: "Vendor Link", kind: "url" },
        ],
        card: { pills: ["cost", "due"] },
        views: [{ name: "Board", kind: "board" }],
      },
    ],
    sampleEntities: [
      { type: "room", title: "Kitchen & Dining", values: { floor: "1F" } },
      { type: "room", title: "Home Office", values: { floor: "2F" } },
      {
        type: "move_task",
        title: "Transfer Fiber Internet & Electricity",
        status: "Doing",
        values: { cost: 65, due: relDate(2, now), vendor_url: "https://example.com/utilities" },
      },
      {
        type: "move_task",
        title: "Confirm Moving Van Reservation",
        status: "Todo",
        values: { cost: 420, due: relDate(4, now) },
      },
      {
        type: "box",
        title: "Monitor & Audio Gear Box #1",
        status: "Packing",
        values: { fragile: true, weight: 14, due: relDate(3, now) },
      },
    ],
  };
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "due-soon-radar",
    label: "7-Day Due-Soon Radar",
    badge: "Radar",
    prompt: "Check everything overdue or due in the next 7 days across all spaces",
    buildOpenUILang: (_base, activeSpaceId) => {
      return [
        `root = Workbench(`,
        `  "7-Day Due-Soon Radar",`,
        `  "Computed live from every lifecycle type with date properties across all spaces. Click any record to inspect or advance one step.",`,
        `  [overview, board, inspector]`,
        `)`,
        `overview = OntologyOverview("all", true, "Cross-Space Attention Radar")`,
        `board = LifecycleBoard(${esc(activeSpaceId)}, "task", "Immediate Action Board", "board")`,
        `inspector = EntityInspector(${esc(activeSpaceId)})`,
      ].join("\n");
    },
  },
  {
    id: "derive-goal-tasks",
    label: "Derive Goal → Task + Board",
    badge: "Derive",
    targetSpaceId: "projects",
    prompt: "Derive execution tasks from my top goal and open the lifecycle board",
    buildOpenUILang: (base) => {
      const space = base.spaces.find((s) => s.id === "projects") ?? base.spaces[0];
      const goal =
        space?.entities.find((e) => e.type === "goal" && e.values.priority === "High") ??
        space?.entities.find((e) => e.type === "goal") ??
        space?.entities[0];
      const sid = space?.id ?? "projects";
      const gid = goal?.id ?? "";

      return [
        `root = Workbench(`,
        `  "Goal Execution & Derive Workbench",`,
        `  "Derive a new Task with immutable provenance — watch Goal completion & effort rollups update automatically.",`,
        `  [deriveCard, progress, board, inspector]`,
        `)`,
        `deriveCard = DeriveWorkflowCard(`,
        `  ${esc(sid)},`,
        `  ${esc(gid)},`,
        `  "task",`,
        `  "Ship OpenUI Lang 1.0 Interactive Demo",`,
        `  "Derived tasks auto-link to this Goal and preserve immutable provenance (origin → Goal)."`,
        `)`,
        `progress = ProgressChart(${esc(sid)}, "goal", "Goal Completion & Effort Rollups")`,
        `board = LifecycleBoard(${esc(sid)}, "task", "Task Lifecycle Board", "board")`,
        `inspector = EntityInspector(${esc(sid)}, ${esc(gid)})`,
      ].join("\n");
    },
  },
  {
    id: "moving-house-space",
    label: "Create Moving Prep Space",
    badge: "Schema Diff",
    prompt: "Create a Moving House Prep space with rooms, boxes, tasks, and packing rollups",
    buildOpenUILang: () => {
      const proposal = movingHouseProposal();

      return [
        `root = Workbench(`,
        `  "Schema Proposal: Moving House Prep",`,
        `  "Review the proposed 3-type ontology diff below. Click Apply Schema Change to instantiate it live into your kernel.",`,
        `  [proposalCard, overview]`,
        `)`,
        `proposalCard = SchemaProposalCard(`,
        `  ${esc(proposal.id)},`,
        `  ${esc(proposal.title)},`,
        `  ${esc(proposal.summary)},`,
        `  "create_space",`,
        `  ${esc(JSON.stringify(proposal))}`,
        `)`,
        `overview = OntologyOverview("moving-prep", true, "Target Space Live Preview")`,
      ].join("\n");
    },
  },
  {
    id: "evolve-reading-rollup",
    label: "Add Impact Factor + Avg Rollup",
    badge: "Evolve Schema",
    targetSpaceId: "reading",
    prompt: "Add an Impact Factor property to Reading & Knowledge and compute an auto Average Score rollup",
    buildOpenUILang: () => {
      const proposal: SchemaProposal = {
        id: "prop-reading-impact-v1",
        title: "Evolve Reading Schema: Impact Factor & Avg Page Rollup",
        summary:
          "Adds a numeric `impact_factor` property to Book / Paper and an automatic `avg_note_page` rollup (`avg` over `note.book`) so every book computes note depth live.",
        action: "add_props",
        spaceId: "reading",
        targetTypeKey: "book",
        propsToAdd: [
          { key: "impact_factor", name: "Impact Factor", kind: "number", unit: "IF" },
          { key: "avg_note_page", name: "Avg Note Page", kind: "rollup", via: "note.book", op: "avg", of: "page", unit: "p" },
        ],
      };

      return [
        `root = Workbench(`,
        `  "Evolve Reading & Knowledge Ontology",`,
        `  "Apply the schema diff to add Impact Factor and an automatic Avg Rollup — existing records migrate cleanly without losing data.",`,
        `  [proposalCard, table, inspector]`,
        `)`,
        `proposalCard = SchemaProposalCard(`,
        `  ${esc(proposal.id)},`,
        `  ${esc(proposal.title)},`,
        `  ${esc(proposal.summary)},`,
        `  "add_props",`,
        `  ${esc(JSON.stringify(proposal))}`,
        `)`,
        `table = EntityTable("reading", "book", "Books & Papers (Live Rollups)")`,
        `inspector = EntityInspector("reading")`,
      ].join("\n");
    },
  },
  {
    id: "hackathon-cockpit",
    label: "Hackathon Sprint Cockpit",
    badge: "Sprint",
    targetSpaceId: "hackathon",
    prompt: "Open the Burn The Chat hackathon sprint board and milestone progress",
    buildOpenUILang: () => {
      return [
        `root = Workbench(`,
        `  "Burn The Chat · Sprint Cockpit",`,
        `  "Track milestones, judge-criterion features, and P0/P1 bugs. Move any feature to Verified to watch Milestone completion roll up.",`,
        `  [overview, progress, board, inspector]`,
        `)`,
        `overview = OntologyOverview("hackathon", true, "Sprint Health & Deadlines")`,
        `progress = ProgressChart("hackathon", "milestone", "Milestone Readiness")`,
        `board = LifecycleBoard("hackathon", "feature", "Feature Lifecycle Board", "board")`,
        `inspector = EntityInspector("hackathon")`,
      ].join("\n");
    },
  },
  {
    id: "inventory-wish-derive",
    label: "Inventory Value & Wish → Item",
    badge: "Rollups",
    targetSpaceId: "inventory",
    prompt: "Inspect Home Inventory value rollups and derive a Wishlist item into Stock",
    buildOpenUILang: (base) => {
      const space = base.spaces.find((s) => s.id === "inventory") ?? base.spaces[0];
      const wish = space?.entities.find((e) => e.type === "wish") ?? space?.entities[0];
      const sid = space?.id ?? "inventory";
      const wid = wish?.id ?? "";

      return [
        `root = Workbench(`,
        `  "Home Inventory · Rollups & Purchase Derive",`,
        `  "Place rollups sum item values automatically. Derive a Wishlist record into an Inventory Item while keeping its purchase provenance.",`,
        `  [placeTable, deriveCard, itemBoard]`,
        `)`,
        `placeTable = EntityTable(${esc(sid)}, "place", "Storage Locations & Total Value Rollups")`,
        `deriveCard = DeriveWorkflowCard(`,
        `  ${esc(sid)},`,
        `  ${esc(wid)},`,
        `  "item",`,
        `  ${esc(wish?.title || "New Purchased Item")},`,
        `  "Carries over Category and Price automatically when converting a Wish into a tracked Item."`,
        `)`,
        `itemBoard = LifecycleBoard(${esc(sid)}, "item", "Stock Lifecycle Board", "board")`,
      ].join("\n");
    },
  },
];

/** Matches any free-form user prompt to the best Demo Mode OpenUI Lang 1.0 workbench. */
export function buildDemoProgramForPrompt(
  prompt: string,
  base: Base,
  activeSpaceId: string
): { code: string; matchedScenarioId?: string; switchSpaceId?: string } {
  const q = prompt.toLowerCase();

  // Check exact scenario matches first
  for (const s of DEMO_SCENARIOS) {
    if (s.prompt.toLowerCase() === q.trim()) {
      return {
        code: s.buildOpenUILang(base, activeSpaceId),
        matchedScenarioId: s.id,
        switchSpaceId: s.targetSpaceId,
      };
    }
  }

  // Keyword intent routing for free-form prompts in Demo Mode
  if (/(moving|搬家|new space|新建空间|create.*space)/i.test(q)) {
    const s = DEMO_SCENARIOS.find((x) => x.id === "moving-house-space")!;
    return { code: s.buildOpenUILang(base, activeSpaceId), matchedScenarioId: s.id };
  }
  if (/(impact|影响因子|rollup|平均|avg|evolve|加一个.*属性|add.*prop)/i.test(q)) {
    const s = DEMO_SCENARIOS.find((x) => x.id === "evolve-reading-rollup")!;
    return { code: s.buildOpenUILang(base, activeSpaceId), matchedScenarioId: s.id, switchSpaceId: "reading" };
  }
  if (/(due|到期|7 ?day|7 ?天|overdue|radar|雷达|deadline)/i.test(q)) {
    const s = DEMO_SCENARIOS.find((x) => x.id === "due-soon-radar")!;
    return { code: s.buildOpenUILang(base, activeSpaceId), matchedScenarioId: s.id };
  }
  if (/(derive|派生|goal.*task|目标.*任务|kanban|看板)/i.test(q)) {
    const s = DEMO_SCENARIOS.find((x) => x.id === "derive-goal-tasks")!;
    return { code: s.buildOpenUILang(base, activeSpaceId), matchedScenarioId: s.id, switchSpaceId: "projects" };
  }
  if (/(hackathon|黑客松|sprint|冲刺|milestone|burn the chat)/i.test(q)) {
    const s = DEMO_SCENARIOS.find((x) => x.id === "hackathon-cockpit")!;
    return { code: s.buildOpenUILang(base, activeSpaceId), matchedScenarioId: s.id, switchSpaceId: "hackathon" };
  }
  if (/(inventory|库存|wish|心愿|home|物品)/i.test(q)) {
    const s = DEMO_SCENARIOS.find((x) => x.id === "inventory-wish-derive")!;
    return { code: s.buildOpenUILang(base, activeSpaceId), matchedScenarioId: s.id, switchSpaceId: "inventory" };
  }

  // Default: build a tailored full workbench for the currently active space!
  const space = base.spaces.find((s) => s.id === activeSpaceId) ?? base.spaces[0];
  const primaryFlowType = space?.types.find((t) => (t.flow?.length ?? 0) > 0) ?? space?.types[0];
  const secondaryType = space?.types.find((t) => t.key !== primaryFlowType?.key) ?? primaryFlowType;
  const sid = space?.id ?? activeSpaceId;

  const code = [
    `root = Workbench(`,
    `  ${esc(`${space?.name ?? "Ontology"} Workbench`)},`,
    `  ${esc(`Generated live for: "${prompt.trim()}"`)},`,
    `  [overview, board, table, inspector]`,
    `)`,
    `overview = OntologyOverview(${esc(sid)}, true, ${esc(`${space?.name ?? "Space"} Overview`)})`,
    `board = LifecycleBoard(${esc(sid)}, ${esc(primaryFlowType?.key ?? "task")}, ${esc(`${primaryFlowType?.name ?? "Records"} Board`)}, "board")`,
    `table = EntityTable(${esc(sid)}, ${esc(secondaryType?.key ?? "goal")}, ${esc(`${secondaryType?.name ?? "Records"} Table`)})`,
    `inspector = EntityInspector(${esc(sid)})`,
  ].join("\n");

  return { code };
}
