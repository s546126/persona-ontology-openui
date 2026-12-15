// 4 Built-in Persona-Authentic Space Templates
// 1. Projects & Goals (项目与目标)
// 2. Reading & Knowledge (阅读与知识库)
// 3. Home Inventory (家庭库存清单)
// 4. Hackathon Tracker (黑客松冲刺面板)

import { createEmptyBase, createEntity, createSpace, deriveEntity } from "./engine";
import type { Base, Space, TypeDef } from "./types";

export interface TemplateMeta {
  key: "project" | "reading" | "inventory" | "hackathon";
  name: string;
  subtitle: string;
  icon: string;
  typeNames: string[];
}

export const BUILTIN_TEMPLATES: TemplateMeta[] = [
  {
    key: "project",
    name: "Projects & Goals",
    subtitle: "Ideas incubate into goals, goals break into tasks with auto progress & effort rollups.",
    icon: "target",
    typeNames: ["Idea", "Goal", "Task", "Note"],
  },
  {
    key: "reading",
    name: "Reading & Knowledge",
    subtitle: "Papers, books, notes, and topics connected via bidirectional backlinks & rollups.",
    icon: "book-open",
    typeNames: ["Book", "Note", "Clip", "Topic"],
  },
  {
    key: "inventory",
    name: "Home Inventory",
    subtitle: "Track locations, stock levels, expiry dates, and derive purchased items from wishes.",
    icon: "package",
    typeNames: ["Place", "Item", "Wish", "Kit"],
  },
  {
    key: "hackathon",
    name: "Hackathon Tracker",
    subtitle: "Burn The Chat sprint cockpit: milestones, features, bugs, and judge readiness.",
    icon: "rocket",
    typeNames: ["Milestone", "Feature", "Bug", "DemoAsset"],
  },
];

function relDate(daysOffset: number, now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + daysOffset));
  return d.toISOString().slice(0, 10);
}

export function projectTemplateTypes(): TypeDef[] {
  return [
    {
      key: "idea",
      name: "Idea",
      icon: "lightbulb",
      flow: [
        { name: "Inbox", phase: "todo" },
        { name: "Exploring", phase: "doing" },
        { name: "Incubated", phase: "done" },
        { name: "Parked", phase: "dropped" },
      ],
      props: [
        { key: "summary", name: "Summary", kind: "text" },
        { key: "area", name: "Area", kind: "enum", options: ["Work", "Life", "Learning", "Health"] },
      ],
      card: { lead: "summary", pills: ["area"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "Feed", kind: "feed" },
      ],
    },
    {
      key: "goal",
      name: "Goal",
      icon: "target",
      flow: [
        { name: "Planned", phase: "todo" },
        { name: "Active", phase: "doing" },
        { name: "Achieved", phase: "done" },
        { name: "Dropped", phase: "dropped" },
      ],
      props: [
        { key: "summary", name: "Summary", kind: "text" },
        { key: "area", name: "Area", kind: "enum", options: ["Work", "Life", "Learning", "Health"] },
        { key: "priority", name: "Priority", kind: "enum", options: ["High", "Medium", "Low"] },
        { key: "due", name: "Due Date", kind: "date" },
        { key: "tasks", name: "Tasks", kind: "rollup", via: "task.goal", op: "count" },
        { key: "progress", name: "Completion", kind: "rollup", via: "task.goal", op: "percent_done" },
        { key: "effort", name: "Total Effort", kind: "rollup", via: "task.goal", op: "sum", of: "effort", unit: "hrs" },
      ],
      card: { lead: "summary", pills: ["area", "priority", "due", "tasks"], progress: { of: "progress" } },
      views: [
        { name: "Progress", kind: "progress", sort: [{ by: "due" }] },
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table" },
      ],
    },
    {
      key: "task",
      name: "Task",
      icon: "check-square",
      flow: [
        { name: "Todo", phase: "todo" },
        { name: "Doing", phase: "doing" },
        { name: "Done", phase: "done" },
        { name: "Canceled", phase: "dropped" },
      ],
      props: [
        { key: "goal", name: "Goal", kind: "relation", target: "goal", back: "Tasks" },
        { key: "priority", name: "Priority", kind: "enum", options: ["High", "Medium", "Low"] },
        { key: "due", name: "Due Date", kind: "date" },
        { key: "effort", name: "Estimate", kind: "number", unit: "hrs" },
        { key: "blocked_by", name: "Blocked By", kind: "relation", target: "task", many: true, back: "Blocking" },
      ],
      card: { pills: ["priority", "due", "effort", "goal"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table", sort: [{ by: "due" }], agg: [{ op: "count" }, { op: "sum", of: "effort" }] },
        { name: "List", kind: "list", group: "goal" },
      ],
    },
    {
      key: "note",
      name: "Note",
      icon: "file-text",
      props: [
        { key: "body", name: "Content", kind: "text" },
        { key: "kind", name: "Kind", kind: "enum", options: ["Update", "Decision", "Retro"] },
        { key: "about", name: "About Goal", kind: "relation", target: "goal", back: "Notes" },
      ],
      card: { lead: "body", pills: ["kind", "about"] },
      views: [
        { name: "Feed", kind: "feed" },
        { name: "List", kind: "list", group: "kind" },
      ],
    },
  ];
}

export function readingTemplateTypes(): TypeDef[] {
  return [
    {
      key: "book",
      name: "Book / Paper",
      icon: "book-open",
      flow: [
        { name: "To Read", phase: "todo" },
        { name: "Reading", phase: "doing" },
        { name: "Finished", phase: "done" },
        { name: "Abandoned", phase: "dropped" },
      ],
      props: [
        { key: "author", name: "Author", kind: "text" },
        { key: "pages", name: "Pages", kind: "number", unit: "p" },
        { key: "read", name: "Pages Read", kind: "number", unit: "p" },
        { key: "rating", name: "Rating", kind: "enum", options: ["★", "★★", "★★★", "★★★★", "★★★★★"] },
        { key: "due", name: "Target Finish", kind: "date" },
        { key: "notes_count", name: "Notes", kind: "rollup", via: "note.book", op: "count" },
      ],
      card: { lead: "author", pills: ["rating", "notes_count"], progress: { of: "read", over: "pages" } },
      views: [
        { name: "Progress", kind: "progress" },
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table", agg: [{ op: "count" }, { op: "sum", of: "pages" }] },
      ],
    },
    {
      key: "note",
      name: "Note",
      icon: "sticky-note",
      props: [
        { key: "book", name: "Source", kind: "relation", target: "book", back: "Notes" },
        { key: "gist", name: "Key Insight", kind: "text" },
        { key: "page", name: "Page", kind: "number" },
      ],
      card: { lead: "gist", pills: ["book", "page"] },
      views: [
        { name: "Feed", kind: "feed" },
        { name: "List", kind: "list", group: "book" },
      ],
    },
    {
      key: "clip",
      name: "Web Clip",
      icon: "link",
      props: [
        { key: "url", name: "URL", kind: "url" },
        { key: "source", name: "Publication", kind: "text" },
        { key: "gist", name: "Takeaway", kind: "text" },
        { key: "is_read", name: "Read", kind: "boolean" },
      ],
      card: { lead: "gist", pills: ["source", "is_read"] },
      views: [
        { name: "Table", kind: "table" },
        { name: "List", kind: "list" },
      ],
    },
    {
      key: "topic",
      name: "Topic",
      icon: "compass",
      flow: [
        { name: "Seedling", phase: "todo" },
        { name: "Growing", phase: "doing" },
        { name: "Evergreen", phase: "done" },
      ],
      props: [
        { key: "gist", name: "Thesis", kind: "text" },
        { key: "notes", name: "Evidence", kind: "relation", target: "note", many: true, back: "Topics" },
        { key: "sources", name: "Sources", kind: "rollup", via: "notes", op: "count" },
      ],
      card: { lead: "gist", pills: ["sources"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "List", kind: "list" },
      ],
    },
  ];
}

export function inventoryTemplateTypes(): TypeDef[] {
  return [
    {
      key: "place",
      name: "Place",
      icon: "map-pin",
      props: [
        { key: "note", name: "Notes", kind: "text" },
        { key: "items_count", name: "Items", kind: "rollup", via: "item.place", op: "count" },
        { key: "worth", name: "Total Value", kind: "rollup", via: "item.place", op: "sum", of: "price", unit: "$" },
      ],
      card: { lead: "note", pills: ["items_count", "worth"] },
      views: [{ name: "Table", kind: "table" }],
    },
    {
      key: "item",
      name: "Item",
      icon: "package",
      flow: [
        { name: "Out of Stock", phase: "todo" },
        { name: "Restocking", phase: "doing" },
        { name: "In Stock", phase: "done" },
        { name: "Retired", phase: "dropped" },
      ],
      props: [
        { key: "category", name: "Category", kind: "enum", options: ["Food", "Household", "Medical", "Tech", "Tools"] },
        { key: "place", name: "Place", kind: "relation", target: "place", back: "Items" },
        { key: "qty", name: "Qty", kind: "number" },
        { key: "price", name: "Unit Price", kind: "number", unit: "$" },
        { key: "expires", name: "Expires", kind: "date" },
        { key: "staple", name: "Staple", kind: "boolean" },
      ],
      card: { pills: ["category", "place", "qty", "expires"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table", sort: [{ by: "expires" }], agg: [{ op: "count" }, { op: "sum", of: "price" }] },
      ],
    },
    {
      key: "wish",
      name: "Wishlist",
      icon: "heart",
      flow: [
        { name: "Wanted", phase: "todo" },
        { name: "Comparing", phase: "doing" },
        { name: "Purchased", phase: "done" },
        { name: "Skipped", phase: "dropped" },
      ],
      props: [
        { key: "category", name: "Category", kind: "enum", options: ["Food", "Household", "Medical", "Tech", "Tools"] },
        { key: "price", name: "Budget", kind: "number", unit: "$" },
        { key: "url", name: "Product URL", kind: "url" },
        { key: "priority", name: "Priority", kind: "enum", options: ["High", "Medium", "Low"] },
        { key: "reason", name: "Reason", kind: "text" },
      ],
      card: { lead: "reason", pills: ["priority", "price"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table" },
      ],
    },
    {
      key: "kit",
      name: "Kit",
      icon: "briefcase",
      flow: [
        { name: "Packing", phase: "todo" },
        { name: "Ready", phase: "done" },
      ],
      props: [
        { key: "items", name: "Items", kind: "relation", target: "item", many: true, back: "In Kits" },
        { key: "ready", name: "Readiness", kind: "rollup", via: "items", op: "percent_done" },
        { key: "date", name: "Target Date", kind: "date" },
      ],
      card: { pills: ["date"], progress: { of: "ready" } },
      views: [{ name: "Progress", kind: "progress" }],
    },
  ];
}

export function hackathonTemplateTypes(): TypeDef[] {
  return [
    {
      key: "milestone",
      name: "Milestone",
      icon: "flag",
      flow: [
        { name: "Queued", phase: "todo" },
        { name: "In Flight", phase: "doing" },
        { name: "Shipped", phase: "done" },
        { name: "Cut", phase: "dropped" },
      ],
      props: [
        { key: "summary", name: "Focus", kind: "text" },
        { key: "due", name: "Deadline", kind: "date" },
        { key: "features", name: "Features", kind: "rollup", via: "feature.milestone", op: "count" },
        { key: "completion", name: "Completion", kind: "rollup", via: "feature.milestone", op: "percent_done" },
        { key: "hours", name: "Total Effort", kind: "rollup", via: "feature.milestone", op: "sum", of: "hours", unit: "h" },
      ],
      card: { lead: "summary", pills: ["due", "features", "hours"], progress: { of: "completion" } },
      views: [
        { name: "Progress", kind: "progress", sort: [{ by: "due" }] },
        { name: "Board", kind: "board" },
      ],
    },
    {
      key: "feature",
      name: "Feature",
      icon: "sparkles",
      flow: [
        { name: "Backlog", phase: "todo" },
        { name: "Building", phase: "doing" },
        { name: "Verified", phase: "done" },
        { name: "Dropped", phase: "dropped" },
      ],
      props: [
        { key: "milestone", name: "Milestone", kind: "relation", target: "milestone", back: "Features" },
        { key: "pillar", name: "Judge Criterion", kind: "enum", options: ["Usefulness", "Interface Fit", "UX Polish"] },
        { key: "hours", name: "Effort", kind: "number", unit: "h" },
        { key: "due", name: "Target Day", kind: "date" },
      ],
      card: { pills: ["pillar", "hours", "due", "milestone"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table", agg: [{ op: "count" }, { op: "sum", of: "hours" }] },
      ],
    },
    {
      key: "bug",
      name: "Bug",
      icon: "bug",
      flow: [
        { name: "Open", phase: "todo" },
        { name: "Fixing", phase: "doing" },
        { name: "Closed", phase: "done" },
        { name: "Wontfix", phase: "dropped" },
      ],
      props: [
        { key: "severity", name: "Severity", kind: "enum", options: ["P0", "P1", "P2"] },
        { key: "feature", name: "Affects Feature", kind: "relation", target: "feature", back: "Bugs" },
        { key: "due", name: "Fix By", kind: "date" },
      ],
      card: { pills: ["severity", "feature", "due"] },
      views: [
        { name: "Board", kind: "board" },
        { name: "Table", kind: "table" },
      ],
    },
    {
      key: "demo_asset",
      name: "Demo Asset",
      icon: "film",
      flow: [
        { name: "Draft", phase: "todo" },
        { name: "Polishing", phase: "doing" },
        { name: "Ready", phase: "done" },
        { name: "Archived", phase: "dropped" },
      ],
      props: [
        { key: "url", name: "Link", kind: "url" },
        { key: "milestone", name: "Milestone", kind: "relation", target: "milestone", back: "Demo Assets" },
        { key: "ready_check", name: "Judge Verified", kind: "boolean" },
        { key: "due", name: "Due", kind: "date" },
      ],
      card: { pills: ["ready_check", "due", "milestone"] },
      views: [{ name: "Table", kind: "table" }],
    },
  ];
}

/** Instantiates a single built-in template into an existing Base. */
export function instantiateTemplate(
  base: Base,
  templateKey: TemplateMeta["key"],
  now: Date = new Date()
): { base: Base; space: Space } {
  let b = base;

  if (templateKey === "project") {
    const sp = createSpace(b, {
      id: b.spaces.some((s) => s.id === "projects") ? undefined : "projects",
      name: "Projects & Goals",
      icon: "target",
      about: "Ideas incubate into goals, goals break into tasks, and rollups track every hour.",
      types: projectTemplateTypes(),
    });
    b = sp.base;
    const sid = sp.data.id;

    const idea1 = createEntity(b, sid, {
      type: "idea",
      title: "Schema-Driven AI Workbench",
      status: "Incubated",
      values: { area: "Work", summary: "Let AI stream real interactive workbenches directly over a typed ontology." },
    }, now);
    b = idea1.base;

    const idea2 = createEntity(b, sid, {
      type: "idea",
      title: "Weekly Personal Retro Ritual",
      status: "Exploring",
      values: { area: "Learning", summary: "20-minute Sunday review: wins, blockers, and one lever to tweak." },
    }, now);
    b = idea2.base;

    // Derive Goal from Idea (demonstrates immutable provenance!)
    const goal1 = deriveEntity(b, sid, idea1.data.id, "goal", {
      title: "Launch OpenOntology v1.0",
      extraValues: { priority: "High", due: relDate(4, now) },
    }, now);
    b = goal1.base;
    // Move goal1 to Active
    const goal1Id = goal1.data.entity.id;
    b = {
      ...b,
      spaces: b.spaces.map((s) =>
        s.id !== sid
          ? s
          : {
              ...s,
              entities: s.entities.map((e) => (e.id === goal1Id ? { ...e, status: "Active" } : e)),
            }
      ),
    };

    const goal2 = createEntity(b, sid, {
      type: "goal",
      title: "Run Half Marathon in Spring",
      status: "Planned",
      values: { area: "Health", priority: "Medium", summary: "Build aerobic base with 12-week progressive plan.", due: relDate(45, now) },
    }, now);
    b = goal2.base;

    const t1 = createEntity(b, sid, {
      type: "task",
      title: "Implement 6-Concept Ontology Kernel",
      status: "Done",
      values: { goal: [goal1Id], priority: "High", effort: 6, due: relDate(-1, now) },
    }, now);
    b = t1.base;

    const t2 = createEntity(b, sid, {
      type: "task",
      title: "Bind OpenUI Lang 1.0 Streaming Renderer",
      status: "Doing",
      values: { goal: [goal1Id], priority: "High", effort: 5, due: relDate(1, now) },
    }, now);
    b = t2.base;

    const t3 = createEntity(b, sid, {
      type: "task",
      title: "Record 60s Burn The Chat Demo Video",
      status: "Todo",
      values: { goal: [goal1Id], priority: "High", effort: 3, due: relDate(3, now), blocked_by: [t2.data.id] },
    }, now);
    b = t3.base;

    const t4 = createEntity(b, sid, {
      type: "task",
      title: "Draft 12-Week Running Schedule",
      status: "Todo",
      values: { goal: [goal2.data.id], priority: "Medium", effort: 2, due: relDate(6, now) },
    }, now);
    b = t4.base;

    const n1 = createEntity(b, sid, {
      type: "note",
      title: "Decision: Single-Step Lifecycle Invariant",
      values: {
        kind: "Decision",
        about: [goal1Id],
        body: "Enforcing single-step main-line transitions prevents accidental skips while allowing instant drop/restore.",
      },
    }, now);
    b = n1.base;

    return { base: b, space: b.spaces.find((s) => s.id === sid)! };
  }

  if (templateKey === "reading") {
    const sp = createSpace(b, {
      id: b.spaces.some((s) => s.id === "reading") ? undefined : "reading",
      name: "Reading & Knowledge",
      icon: "book-open",
      about: "Books, papers, notes, and evergreen topics linked by bidirectional backlinks.",
      types: readingTemplateTypes(),
    });
    b = sp.base;
    const sid = sp.data.id;

    const b1 = createEntity(b, sid, {
      type: "book",
      title: "Designing Data-Intensive Applications",
      status: "Reading",
      values: { author: "Martin Kleppmann", pages: 616, read: 420, rating: "★★★★★", due: relDate(5, now) },
    }, now);
    b = b1.base;

    const b2 = createEntity(b, sid, {
      type: "book",
      title: "The Timeless Way of Building",
      status: "Finished",
      values: { author: "Christopher Alexander", pages: 552, read: 552, rating: "★★★★★" },
    }, now);
    b = b2.base;

    const b3 = createEntity(b, sid, {
      type: "book",
      title: "Generative UI & Schema Systems",
      status: "To Read",
      values: { author: "OpenUI Research Collective", pages: 180, read: 0, rating: "★★★★", due: relDate(2, now) },
    }, now);
    b = b3.base;

    const n1 = createEntity(b, sid, {
      type: "note",
      title: "Derived Data Systems Beat Ad-Hoc Caching",
      values: { book: [b1.data.id], page: 441, gist: "Materialized rollups and backlink indexes keep read paths fast without duplicating truth." },
    }, now);
    b = n1.base;

    const n2 = createEntity(b, sid, {
      type: "note",
      title: "Pattern Languages Are Composable Schemas",
      values: { book: [b2.data.id], page: 182, gist: "Small orthogonal primitives compose into infinite living spaces." },
    }, now);
    b = n2.base;

    const clip1 = createEntity(b, sid, {
      type: "clip",
      title: "OpenUI Lang 1.0 Specification",
      values: {
        url: "https://openui.com",
        source: "OpenUI Docs",
        gist: "Declarative streaming UI language designed for LLM token efficiency.",
        is_read: true,
      },
    }, now);
    b = clip1.base;

    const derivedNote = deriveEntity(b, sid, clip1.data.id, "note", {
      title: "Why Streaming ASTs Outperform Static Chat Cards",
    }, now);
    b = derivedNote.base;

    const topic1 = createEntity(b, sid, {
      type: "topic",
      title: "Schema-Driven Generative Interfaces",
      status: "Growing",
      values: {
        gist: "Unifying typed ontology kernels with streaming UI languages eliminates chat-box friction.",
        notes: [n1.data.id, n2.data.id, derivedNote.data.entity.id],
      },
    }, now);
    b = topic1.base;

    return { base: b, space: b.spaces.find((s) => s.id === sid)! };
  }

  if (templateKey === "inventory") {
    const sp = createSpace(b, {
      id: b.spaces.some((s) => s.id === "inventory") ? undefined : "inventory",
      name: "Home Inventory",
      icon: "package",
      about: "Track where things live, unit value rollups, expiry alerts, and derive items from wishes.",
      types: inventoryTemplateTypes(),
    });
    b = sp.base;
    const sid = sp.data.id;

    const p1 = createEntity(b, sid, { type: "place", title: "Kitchen Pantry", values: { note: "Coffee, spices, and dry staples." } }, now);
    b = p1.base;
    const p2 = createEntity(b, sid, { type: "place", title: "Desk Studio", values: { note: "Audio gear, cables, and hardware." } }, now);
    b = p2.base;

    const i1 = createEntity(b, sid, {
      type: "item",
      title: "Single-Origin Coffee Beans",
      status: "Restocking",
      values: { category: "Food", place: [p1.data.id], qty: 1, price: 22, expires: relDate(2, now), staple: true },
    }, now);
    b = i1.base;

    const i2 = createEntity(b, sid, {
      type: "item",
      title: "First-Aid Antiseptic Kit",
      status: "Out of Stock",
      values: { category: "Medical", place: [p1.data.id], qty: 0, price: 35, expires: relDate(-2, now), staple: true },
    }, now);
    b = i2.base;

    const i3 = createEntity(b, sid, {
      type: "item",
      title: "Thunderbolt 5 Dock",
      status: "In Stock",
      values: { category: "Tech", place: [p2.data.id], qty: 1, price: 299, staple: false },
    }, now);
    b = i3.base;

    const w1 = createEntity(b, sid, {
      type: "wish",
      title: "Mechanical Low-Profile Keyboard",
      status: "Comparing",
      values: { category: "Tech", price: 189, url: "https://example.com/keyboard", priority: "Medium", reason: "Quieter switches for demo recordings." },
    }, now);
    b = w1.base;

    const k1 = createEntity(b, sid, {
      type: "kit",
      title: "Weekend Cabin Pack",
      status: "Packing",
      values: { items: [i1.data.id, i2.data.id, i3.data.id], date: relDate(4, now) },
    }, now);
    b = k1.base;

    return { base: b, space: b.spaces.find((s) => s.id === sid)! };
  }

  // hackathon template
  const sp = createSpace(b, {
    id: b.spaces.some((s) => s.id === "hackathon") ? undefined : "hackathon",
    name: "Hackathon Tracker",
    icon: "rocket",
    about: "Burn The Chat (OpenUI Buildathon) sprint cockpit — milestones, features, bugs & demo assets.",
    types: hackathonTemplateTypes(),
  });
  b = sp.base;
  const sid = sp.data.id;

  const m1 = createEntity(b, sid, {
    type: "milestone",
    title: "M1: Ontology Kernel + OpenUI Lang Runtime",
    status: "In Flight",
    values: { summary: "Zero-hallucination @openuidev/react-lang integration with 6-concept kernel.", due: relDate(2, now) },
  }, now);
  b = m1.base;

  const m2 = createEntity(b, sid, {
    type: "milestone",
    title: "M2: Judge Polish & 60s Submission Package",
    status: "Queued",
    values: { summary: "Zero-config streaming demo, BYOK settings, dark mode, and MIT release.", due: relDate(5, now) },
  }, now);
  b = m2.base;

  const f1 = createEntity(b, sid, {
    type: "feature",
    title: "Single-Step Lifecycle Board with Guardrails",
    status: "Verified",
    values: { milestone: [m1.data.id], pillar: "Interface Fit", hours: 4, due: relDate(0, now) },
  }, now);
  b = f1.base;

  const f2 = createEntity(b, sid, {
    type: "feature",
    title: "Live OpenUI Lang Source & Kernel Inspector Drawer",
    status: "Building",
    values: { milestone: [m1.data.id], pillar: "UX Polish", hours: 3, due: relDate(1, now) },
  }, now);
  b = f2.base;

  const f3 = createEntity(b, sid, {
    type: "feature",
    title: "SchemaProposalCard One-Click Apply",
    status: "Backlog",
    values: { milestone: [m2.data.id], pillar: "Usefulness", hours: 3, due: relDate(3, now) },
  }, now);
  b = f3.base;

  const bug1 = createEntity(b, sid, {
    type: "bug",
    title: "Verify Backlink Rollup Recompute After Entity Delete",
    status: "Open",
    values: { severity: "P1", feature: [f1.data.id], due: relDate(1, now) },
  }, now);
  b = bug1.base;

  const demo1 = createEntity(b, sid, {
    type: "demo_asset",
    title: "60-Second Storyboard & Live Walkthrough",
    status: "Polishing",
    values: { url: "https://example.com/openontology-demo", milestone: [m2.data.id], ready_check: false, due: relDate(4, now) },
  }, now);
  b = demo1.base;

  return { base: b, space: b.spaces.find((s) => s.id === sid)! };
}

/** Creates the default pre-seeded Base containing all 4 Persona-style templates. */
export function createDefaultBase(now: Date = new Date()): Base {
  let base = createEmptyBase();
  base = instantiateTemplate(base, "project", now).base;
  base = instantiateTemplate(base, "reading", now).base;
  base = instantiateTemplate(base, "inventory", now).base;
  base = instantiateTemplate(base, "hackathon", now).base;
  return base;
}
