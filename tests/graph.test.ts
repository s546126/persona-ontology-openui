import { describe, expect, it } from "vitest";
import {
  attentionForEntity,
  buildOntologyGraph,
  createDefaultBase,
  openWorld,
  relatedObjects,
} from "../src/kernel";

const NOW = new Date("2026-12-14T12:00:00Z");

describe("Ontology graph and derived attention", () => {
  it("marks open records inside the 7-day window as needs-attention and leaves done records clear", () => {
    const base = createDefaultBase(NOW);
    const projects = base.spaces.find((space) => space.id === "projects")!;
    const world = openWorld(projects);
    const goal = projects.entities.find((entity) => entity.title.includes("Launch OpenOntology"))!;
    const done = projects.entities.find((entity) => entity.title.includes("Implement 6-Concept"))!;
    const later = projects.entities.find((entity) => entity.title.includes("Half Marathon"))!;

    const goalAttention = attentionForEntity(world, goal, NOW);
    expect(goalAttention.needsAttention).toBe(true);
    expect(goalAttention.label).toBe("Needs attention");
    expect(goalAttention.phase).toBe("doing");
    expect(goalAttention.detail).toMatch(/Active/);

    expect(attentionForEntity(world, done, NOW)).toMatchObject({
      needsAttention: false,
      label: "Done",
      phase: "done",
    });
    expect(attentionForEntity(world, later, NOW).needsAttention).toBe(false);
    expect(attentionForEntity(world, later, NOW).label).toBe("Open");

    const inventory = base.spaces.find((space) => space.id === "inventory")!;
    const overdue = inventory.entities.find((entity) => entity.title.includes("Antiseptic"))!;
    expect(attentionForEntity(openWorld(inventory), overdue, NOW).tone).toBe("danger");
  });

  it("builds a linked graph of types, relations, and provenance", () => {
    const projects = createDefaultBase(NOW).spaces.find((space) => space.id === "projects")!;
    const graph = buildOntologyGraph(projects, { now: NOW });
    const nodeIds = new Set(graph.nodes.map((node) => node.id));

    expect(graph.needsAttention).toBeGreaterThan(0);
    expect(graph.nodes.filter((node) => node.kind === "type").map((node) => node.typeKey)).toEqual([
      "idea",
      "goal",
      "task",
      "note",
    ]);
    for (const edge of graph.edges) {
      expect(nodeIds.has(edge.fromId)).toBe(true);
      expect(nodeIds.has(edge.toId)).toBe(true);
    }
    expect(graph.edges.some((edge) => edge.kind === "provenance" && edge.label === "Derived from")).toBe(true);
    expect(graph.edges.some((edge) => edge.kind === "relation" && edge.label === "Goal")).toBe(true);

    const focused = buildOntologyGraph(projects, { now: NOW, focusTypeKey: "goal" });
    const visibleTypes = new Set(
      focused.nodes.filter((node) => node.kind === "entity").map((node) => node.typeKey)
    );
    expect(focused.focusTypeKey).toBe("goal");
    expect(visibleTypes.has("goal")).toBe(true);
    expect(visibleTypes.has("task")).toBe(true);

    const goal = projects.entities.find((entity) => entity.title.includes("Launch OpenOntology"))!;
    const related = relatedObjects(projects, goal.id, NOW);
    expect(related.some((item) => item.label === "Derived from" && item.direction === "out")).toBe(true);
    expect(related.some((item) => item.direction === "in" && item.attention.needsAttention)).toBe(true);
  });
});
