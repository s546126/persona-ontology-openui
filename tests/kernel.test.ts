import { describe, expect, it } from "vitest";
import {
  addPropsToType,
  allowedMoves,
  applySchemaProposal,
  createDefaultBase,
  createEmptyBase,
  createEntity,
  createSpace,
  deleteEntity,
  deriveEntity,
  openWorld,
  parsePropValue,
  transitionEntity,
  updateEntity,
  type Prop,
  type SchemaProposal,
  type TypeDef,
} from "../src/kernel";

describe("Persona 6-Concept Ontology Kernel", () => {
  it("validates all 8 property kinds accurately", () => {
    const textProp: Prop = { key: "summary", name: "Summary", kind: "text" };
    const numProp: Prop = { key: "effort", name: "Effort", kind: "number", unit: "hrs" };
    const boolProp: Prop = { key: "staple", name: "Staple", kind: "boolean" };
    const dateProp: Prop = { key: "due", name: "Due", kind: "date" };
    const enumProp: Prop = { key: "priority", name: "Priority", kind: "enum", options: ["High", "Medium", "Low"] };
    const urlProp: Prop = { key: "url", name: "URL", kind: "url" };
    const relProp: Prop = { key: "goal", name: "Goal", kind: "relation", target: "goal" };
    const rollupProp: Prop = { key: "tasks", name: "Tasks", kind: "rollup", via: "task.goal", op: "count" };

    expect(parsePropValue(textProp, "  hello  ")).toBe("hello");
    expect(parsePropValue(numProp, "12.5")).toBe(12.5);
    expect(() => parsePropValue(numProp, "NaN")).toThrow(/finite number/i);

    expect(parsePropValue(boolProp, true)).toBe(true);
    expect(parsePropValue(boolProp, "false")).toBe(false);
    expect(() => parsePropValue(boolProp, "maybe")).toThrow(/true or false/i);

    expect(parsePropValue(dateProp, "2026-12-20")).toBe("2026-12-20");
    expect(() => parsePropValue(dateProp, "2026-02-30")).toThrow(/YYYY-MM-DD/i);

    expect(parsePropValue(enumProp, "High")).toBe("High");
    expect(() => parsePropValue(enumProp, "Urgent")).toThrow(/Allowed options: High, Medium, Low/);

    expect(parsePropValue(urlProp, "https://openui.com")).toBe("https://openui.com");
    expect(() => parsePropValue(urlProp, "ftp://invalid.test")).toThrow(/http:\/\/ or https:\/\//i);

    expect(parsePropValue(relProp, ["e1"])).toEqual(["e1"]);
    expect(() => parsePropValue(relProp, ["e1", "e2"])).toThrow(/at most 1/i);

    expect(() => parsePropValue(rollupProp, 5)).toThrow(/computed rollup/i);
  });

  it("enforces ordered single-step lifecycle transitions and rejects illegal jumps with explicit allowed targets", () => {
    const base = createDefaultBase(new Date("2026-12-14T12:00:00Z"));
    const space = base.spaces.find((s) => s.id === "projects")!;
    const taskType = space.types.find((t) => t.key === "task")!;

    // Allowed moves from Todo: Doing (next) or Canceled (dropped)
    expect(allowedMoves(taskType, "Todo")).toEqual(["Doing", "Canceled"]);

    const todoTask = space.entities.find((e) => e.type === "task" && e.status === "Todo")!;

    // Illegal jump: Todo -> Done (skipping Doing) MUST be rejected with allowed targets
    expect(() => transitionEntity(base, "projects", todoTask.id, "Done")).toThrow(
      /Illegal lifecycle jump.*Allowed next states: Doing, Canceled/
    );

    // Legal single-step: Todo -> Doing -> Done
    const step1 = transitionEntity(base, "projects", todoTask.id, "Doing");
    expect(step1.data.status).toBe("Doing");

    const step2 = transitionEntity(step1.base, "projects", todoTask.id, "Done");
    expect(step2.data.status).toBe("Done");

    // Legal single-step retreat: Done -> Doing
    const stepBack = transitionEntity(step2.base, "projects", todoTask.id, "Doing");
    expect(stepBack.data.status).toBe("Doing");

    // Legal drop & restore to any main-line stage
    const dropped = transitionEntity(stepBack.base, "projects", todoTask.id, "Canceled");
    expect(dropped.data.status).toBe("Canceled");

    const restored = transitionEntity(dropped.base, "projects", todoTask.id, "Done");
    expect(restored.data.status).toBe("Done");
  });

  it("computes bidirectional backlinks and dynamic rollups (count, sum, avg, min, max, percent_done)", () => {
    let base = createEmptyBase();
    const types: TypeDef[] = [
      {
        key: "goal",
        name: "Goal",
        flow: [
          { name: "Planned", phase: "todo" },
          { name: "Active", phase: "doing" },
          { name: "Achieved", phase: "done" },
        ],
        props: [
          { key: "task_count", name: "Count", kind: "rollup", via: "task.goal", op: "count" },
          { key: "total_hrs", name: "Sum", kind: "rollup", via: "task.goal", op: "sum", of: "effort", unit: "h" },
          { key: "avg_hrs", name: "Avg", kind: "rollup", via: "task.goal", op: "avg", of: "effort" },
          { key: "min_hrs", name: "Min", kind: "rollup", via: "task.goal", op: "min", of: "effort" },
          { key: "max_hrs", name: "Max", kind: "rollup", via: "task.goal", op: "max", of: "effort" },
          { key: "pct_done", name: "Done %", kind: "rollup", via: "task.goal", op: "percent_done" },
        ],
      },
      {
        key: "task",
        name: "Task",
        flow: [
          { name: "Todo", phase: "todo" },
          { name: "Doing", phase: "doing" },
          { name: "Done", phase: "done" },
          { name: "Dropped", phase: "dropped" },
        ],
        props: [
          { key: "goal", name: "Goal", kind: "relation", target: "goal", back: "Tasks" },
          { key: "effort", name: "Effort", kind: "number", unit: "h" },
        ],
      },
    ];

    const sp = createSpace(base, { id: "work", name: "Work", types });
    base = sp.base;

    const g = createEntity(base, "work", { type: "goal", title: "Ship v1" });
    base = g.base;

    const t1 = createEntity(base, "work", { type: "task", title: "T1", status: "Done", values: { goal: [g.data.id], effort: 2 } });
    base = t1.base;
    const t2 = createEntity(base, "work", { type: "task", title: "T2", status: "Doing", values: { goal: [g.data.id], effort: 6 } });
    base = t2.base;
    const t3 = createEntity(base, "work", { type: "task", title: "T3", status: "Dropped", values: { goal: [g.data.id], effort: 10 } });
    base = t3.base;

    const space = base.spaces[0];
    const world = openWorld(space);
    const goalEntity = world.entity(g.data.id)!;

    // Bidirectional backlinks exist automatically without storing reverse pointers
    expect(world.backlinks(goalEntity.id)).toHaveLength(3);

    expect(world.value(goalEntity, "task_count")).toBe(3);
    expect(world.value(goalEntity, "total_hrs")).toBe(18);
    expect(world.value(goalEntity, "avg_hrs")).toBe(6);
    expect(world.value(goalEntity, "min_hrs")).toBe(2);
    expect(world.value(goalEntity, "max_hrs")).toBe(10);
    // percent_done excludes dropped tasks: 1 done / (1 done + 1 doing) = 0.5
    expect(world.value(goalEntity, "pct_done")).toBe(0.5);
  });

  it("cleans up orphaned relation references on delete while keeping immutable Derive provenance", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    let base = createDefaultBase(now);
    const space = base.spaces.find((s) => s.id === "projects")!;
    const goal = space.entities.find((e) => e.type === "goal")!;

    // Derive a new Task from the Goal
    const derived = deriveEntity(base, "projects", goal.id, "task", { title: "Derived Task" }, now);
    base = derived.base;
    const derivedTask = derived.data.entity;

    // Immutable provenance points to Goal, and Task.goal auto-linked to Goal
    expect(derivedTask.origin).toBe(goal.id);
    expect(derivedTask.values.goal).toEqual([goal.id]);
    expect(derivedTask.status).toBe("Todo");

    // Delete the Goal
    const del = deleteEntity(base, "projects", goal.id);
    expect(del.data.unlinkedCount).toBeGreaterThanOrEqual(1);

    const updatedSpace = del.base.spaces.find((s) => s.id === "projects")!;
    const updatedTask = updatedSpace.entities.find((e) => e.id === derivedTask.id)!;

    // Relation property `goal` was automatically cleaned up (no orphan reference)
    expect(updatedTask.values.goal).toBeUndefined();
    // Immutable `origin` provenance is preserved (IDs are never reused)
    expect(updatedTask.origin).toBe(goal.id);
  });

  it("computes the 7-day Due-Soon Radar accurately (overdue + next 7 days, ignoring done/dropped)", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    const base = createDefaultBase(now);
    const space = base.spaces.find((s) => s.id === "projects")!;
    const world = openWorld(space);

    const concerns = world.dueConcerns(now);
    expect(concerns.length).toBeGreaterThan(0);
    // Every concern must be open (todo or doing) and daysLeft <= 7
    for (const c of concerns) {
      expect(c.daysLeft).toBeLessThanOrEqual(7);
      expect(c.entity.status).not.toBe("Done");
      expect(c.entity.status).not.toBe("Canceled");
    }
    // Sorted most urgent first
    for (let i = 1; i < concerns.length; i++) {
      expect(concerns[i].daysLeft).toBeGreaterThanOrEqual(concerns[i - 1].daysLeft);
    }
  });

  it("applies structured SchemaProposal diffs atomically (create space & add rollup properties)", () => {
    let base = createDefaultBase(new Date("2026-12-14T12:00:00Z"));
    const proposal: SchemaProposal = {
      id: "test-prop-1",
      title: "Add Impact Factor",
      summary: "Adds numeric impact factor and avg note page rollup",
      action: "add_props",
      spaceId: "reading",
      targetTypeKey: "book",
      propsToAdd: [
        { key: "impact_factor", name: "Impact Factor", kind: "number", unit: "IF" },
        { key: "avg_note_page", name: "Avg Note Page", kind: "rollup", via: "note.book", op: "avg", of: "page" },
      ],
    };

    const res = applySchemaProposal(base, proposal);
    base = res.base;
    const reading = base.spaces.find((s) => s.id === "reading")!;
    const bookType = reading.types.find((t) => t.key === "book")!;
    expect(bookType.props.some((p) => p.key === "impact_factor")).toBe(true);
    expect(bookType.props.some((p) => p.key === "avg_note_page")).toBe(true);

    // Updating a book with the new numeric property succeeds and rollup computes live
    const book = reading.entities.find((e) => e.type === "book")!;
    const updated = updateEntity(base, "reading", book.id, { values: { impact_factor: 9.4 } });
    const world = openWorld(updated.base.spaces.find((s) => s.id === "reading")!);
    expect(world.value(updated.data, "impact_factor")).toBe(9.4);
    expect(world.value(updated.data, "avg_note_page")).toBe(441);

    // Rejects rollup-of-rollup
    expect(() =>
      addPropsToType(updated.base, "reading", "book", [
        { key: "bad_rollup", name: "Bad", kind: "rollup", via: "note.book", op: "sum", of: "nonexistent" },
      ])
    ).toThrow(/rollup-of-rollup is forbidden|stored number property/i);
  });
});
