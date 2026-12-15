import { describe, expect, it } from "vitest";
import { applySchemaProposal, createDefaultBase, deriveEntity, transitionEntity, type Base } from "../src/kernel";
import {
  GUIDED_STORIES,
  advanceGuidedSession,
  planGuidedStep,
  type GuidedEffect,
  type GuidedMemory,
  type GuidedSession,
} from "../src/streaming/guided";
import { movingHouseProposal } from "../src/streaming/scenarios";

const NOW = new Date("2026-12-14T12:00:00Z");

function applyEffect(base: Base, effect: GuidedEffect): Base {
  let next = base;
  if (effect.derive) {
    next = deriveEntity(
      next,
      effect.derive.spaceId,
      effect.derive.sourceEntityId,
      effect.derive.targetType,
      { title: effect.derive.title },
      NOW
    ).base;
  }
  if (effect.transition) {
    if (effect.transition.expect === "reject") {
      expect(() =>
        transitionEntity(next, effect.transition!.spaceId, effect.transition!.entityId, effect.transition!.toStatus)
      ).toThrow(/Illegal lifecycle jump/);
      return next;
    }
    next = transitionEntity(
      next,
      effect.transition.spaceId,
      effect.transition.entityId,
      effect.transition.toStatus
    ).base;
  }
  if (effect.applyMovingSpace) {
    next = applySchemaProposal(next, movingHouseProposal(NOW)).base;
  }
  return next;
}

function play(storyId: string, base: Base): Base {
  const story = GUIDED_STORIES.find((item) => item.id === storyId)!;
  let memory: GuidedMemory = {};
  let current = base;
  for (const step of story.steps) {
    const planned = planGuidedStep(current, step, memory, NOW);
    memory = planned.memory;
    current = applyEffect(current, planned.effect);
  }
  return current;
}

describe("Guided demo stories", () => {
  it("ships three end-to-end stories and advances the queue", () => {
    expect(GUIDED_STORIES.map((story) => story.id)).toEqual([
      "goal-to-done",
      "needs-attention",
      "guardrail-to-space",
    ]);
    const session: GuidedSession = {
      playId: 1,
      status: "playing",
      queue: GUIDED_STORIES.map((story) => story.id),
      storyId: "goal-to-done",
      stepIndex: GUIDED_STORIES[0].steps.length - 1,
      phase: "hold",
    };
    const advanced = advanceGuidedSession(session);
    expect(advanced.resetMemory).toBe(true);
    expect(advanced.session?.storyId).toBe("needs-attention");
    expect(advanced.session?.stepIndex).toBe(0);

    const finished = advanceGuidedSession({
      ...session,
      storyId: "guardrail-to-space",
      stepIndex: GUIDED_STORIES[2].steps.length - 1,
      queue: ["guardrail-to-space"],
    });
    expect(finished.session).toBeNull();
  });

  it("derives a task from a goal and walks it Todo → Doing → Done", () => {
    const base = play("goal-to-done", createDefaultBase(NOW));
    const projects = base.spaces.find((space) => space.id === "projects")!;
    const task = projects.entities.find((entity) => entity.title === "Walk judges through the live graph");
    const goal = projects.entities.find((entity) => entity.title.includes("Launch OpenOntology"))!;
    expect(task?.status).toBe("Done");
    expect(task?.origin).toBe(goal.id);
    expect(task?.values.goal).toEqual([goal.id]);
  });

  it("advances the most urgent open record one legal step", () => {
    const base = play("needs-attention", createDefaultBase(NOW));
    const item = base.spaces
      .find((space) => space.id === "inventory")!
      .entities.find((entity) => entity.title.includes("Antiseptic"));
    expect(item?.status).toBe("Restocking");
  });

  it("rejects Backlog → Verified, then applies the legal step and the new space", () => {
    const base = play("guardrail-to-space", createDefaultBase(NOW));
    const feature = base.spaces
      .find((space) => space.id === "hackathon")!
      .entities.find((entity) => entity.title.includes("SchemaProposalCard"));
    expect(feature?.status).toBe("Building");
    expect(base.spaces.some((space) => space.id === "moving-prep")).toBe(true);
    expect(base.spaces.find((space) => space.id === "moving-prep")!.types).toHaveLength(3);
  });
});
