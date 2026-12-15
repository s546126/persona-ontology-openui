// One-click guided stories. Each step is data: the player applies it
// through the same kernel handlers the buttons use.

import { nextStage } from "../kernel/flow";
import { allDueConcerns } from "../kernel/engine";
import type { Base, Entity } from "../kernel/types";
import { DEMO_SCENARIOS } from "./scenarios";

export type GuidedOp =
  | { kind: "stream"; scenarioId: string; focusTypeKey?: string }
  | { kind: "select"; spaceId: string; titleIncludes: string }
  | { kind: "select-urgent" }
  | { kind: "transition-next"; spaceId?: string; titleIncludes?: string }
  | { kind: "transition"; spaceId: string; titleIncludes: string; toStatus: string; expect: "ok" | "reject" }
  | { kind: "derive"; spaceId: string; sourceTitleIncludes: string; targetType: string; title: string }
  | { kind: "apply-moving-space" };

export interface GuidedStep {
  id: string;
  caption: string;
  detail: string;
  op: GuidedOp;
}

export interface GuidedStory {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  steps: GuidedStep[];
}

export interface GuidedMemory {
  spaceId?: string;
  entityId?: string;
}

export interface GuidedEffect {
  prompt?: string;
  focusTypeKey?: string | null;
  openGraph?: boolean;
  select?: { spaceId: string; entityId: string };
  transition?: { spaceId: string; entityId: string; toStatus: string; expect: "ok" | "reject" };
  derive?: { spaceId: string; sourceEntityId: string; targetType: string; title: string };
  applyMovingSpace?: boolean;
}

export interface GuidedSession {
  playId: number;
  status: "playing" | "paused";
  queue: string[];
  storyId: string;
  stepIndex: number;
  phase: "run" | "wait-stream" | "hold";
}

function scenarioPrompt(scenarioId: string): string {
  const scenario = DEMO_SCENARIOS.find((item) => item.id === scenarioId);
  if (!scenario) throw new Error(`Unknown demo scenario "${scenarioId}".`);
  return scenario.prompt;
}

export const GUIDED_STORIES: GuidedStory[] = [
  {
    id: "goal-to-done",
    title: "Goal → Done",
    kicker: "Derive",
    summary: "A goal derives a task, then that task walks Todo → Doing → Done while rollups update.",
    steps: [
      {
        id: "open-derive",
        caption: "The workbench is the ontology, drawn as OpenUI.",
        detail: "Goals, tasks, and provenance stream in as a live surface — not a chat card that disappears.",
        op: { kind: "stream", scenarioId: "derive-goal-tasks", focusTypeKey: "goal" },
      },
      {
        id: "select-goal",
        caption: "This goal is a typed record with a derived phase.",
        detail: "Active, and its due date computes needs-attention. The badge is not stored on the record.",
        op: { kind: "select", spaceId: "projects", titleIncludes: "Launch OpenOntology" },
      },
      {
        id: "derive-task",
        caption: "Derive writes a real task with immutable origin.",
        detail: "The task links back to the goal, so task count and percent-done roll up on the next paint.",
        op: {
          kind: "derive",
          spaceId: "projects",
          sourceTitleIncludes: "Launch OpenOntology",
          targetType: "task",
          title: "Walk judges through the live graph",
        },
      },
      {
        id: "select-task",
        caption: "The new task sits on the graph, linked to its goal.",
        detail: "Provenance stays even if the goal is later removed. Rollups read the relation, not the origin.",
        op: { kind: "select", spaceId: "projects", titleIncludes: "Walk judges through the live graph" },
      },
      {
        id: "to-doing",
        caption: "Todo advances one step to Doing.",
        detail: "The kernel rejects any skip over Doing. Allowed targets stay attached to the record.",
        op: { kind: "transition-next", spaceId: "projects", titleIncludes: "Walk judges through the live graph" },
      },
      {
        id: "to-done",
        caption: "Doing advances to Done.",
        detail: "The goal's completion rollup recomputes from every linked task's phase.",
        op: { kind: "transition-next", spaceId: "projects", titleIncludes: "Walk judges through the live graph" },
      },
    ],
  },
  {
    id: "needs-attention",
    title: "Needs attention",
    kicker: "Radar",
    summary: "The most urgent open record is selected from the 7-day radar, then moved one legal step.",
    steps: [
      {
        id: "open-radar",
        caption: "Needs-attention is computed, never stored.",
        detail: "Open lifecycle records with a date overdue or inside 7 days light up across every space.",
        op: { kind: "stream", scenarioId: "due-soon-radar" },
      },
      {
        id: "select-urgent",
        caption: "The most urgent open record is selected.",
        detail: "Phase and the due-soon window sit on the same object. Follow any link to see what it touches.",
        op: { kind: "select-urgent" },
      },
      {
        id: "advance-urgent",
        caption: "One legal step, then attention is derived again.",
        detail: "If the phase is still open and the date is still inside the window, the record stays on the radar.",
        op: { kind: "transition-next" },
      },
    ],
  },
  {
    id: "guardrail-to-space",
    title: "Guardrail → Space",
    kicker: "Schema",
    summary: "An illegal jump is rejected, a legal step lands, then a schema proposal becomes a new space.",
    steps: [
      {
        id: "open-sprint",
        caption: "Features move Backlog → Building → Verified.",
        detail: "Milestone links are real relations. Milestone completion is a rollup over those features.",
        op: { kind: "stream", scenarioId: "hackathon-cockpit", focusTypeKey: "feature" },
      },
      {
        id: "select-backlog",
        caption: "This feature is still Backlog.",
        detail: "The next legal stage is Building. Verified is two steps away, so the kernel will refuse it.",
        op: { kind: "select", spaceId: "hackathon", titleIncludes: "SchemaProposalCard One-Click Apply" },
      },
      {
        id: "illegal-jump",
        caption: "Backlog cannot jump to Verified.",
        detail: "The kernel names the allowed next states. The record does not move.",
        op: {
          kind: "transition",
          spaceId: "hackathon",
          titleIncludes: "SchemaProposalCard One-Click Apply",
          toStatus: "Verified",
          expect: "reject",
        },
      },
      {
        id: "legal-step",
        caption: "The legal step lands on Building.",
        detail: "Same mutation the board buttons use. The milestone's readiness follows the new phase.",
        op: { kind: "transition-next", spaceId: "hackathon", titleIncludes: "SchemaProposalCard One-Click Apply" },
      },
      {
        id: "open-proposal",
        caption: "A schema change arrives as an OpenUI card.",
        detail: "Room, Box, and Move Task are proposed as data, with rollups for packing progress.",
        op: { kind: "stream", scenarioId: "moving-house-space" },
      },
      {
        id: "apply-space",
        caption: "Apply materializes the space inside the kernel.",
        detail: "The new types and sample records persist. The graph can drill into a room immediately.",
        op: { kind: "apply-moving-space" },
      },
    ],
  },
];

export function storyById(storyId: string): GuidedStory | undefined {
  return GUIDED_STORIES.find((story) => story.id === storyId);
}

function findByTitle(base: Base, spaceId: string, titleIncludes: string): Entity {
  const space = base.spaces.find((item) => item.id === spaceId);
  if (!space) throw new Error(`Space "${spaceId}" not found.`);
  const needle = titleIncludes.toLowerCase();
  const hit = space.entities.find((entity) => entity.title.toLowerCase().includes(needle));
  if (!hit) throw new Error(`No record matching "${titleIncludes}" in ${space.name}.`);
  return hit;
}

function entityInSpace(base: Base, spaceId: string, entityId: string): Entity {
  const space = base.spaces.find((item) => item.id === spaceId);
  const hit = space?.entities.find((entity) => entity.id === entityId);
  if (!space || !hit) throw new Error("The guided demo lost the record it was inspecting.");
  return hit;
}

/** Resolves one story step against the live base. Does not mutate. */
export function planGuidedStep(
  base: Base,
  step: GuidedStep,
  memory: GuidedMemory = {},
  now: Date = new Date()
): { effect: GuidedEffect; memory: GuidedMemory } {
  const op = step.op;
  const effect: GuidedEffect = { openGraph: true };
  let nextMemory: GuidedMemory = { ...memory };

  if (op.kind === "stream") {
    effect.prompt = scenarioPrompt(op.scenarioId);
    effect.focusTypeKey = op.focusTypeKey ?? null;
    return { effect, memory: nextMemory };
  }

  if (op.kind === "select") {
    const entity = findByTitle(base, op.spaceId, op.titleIncludes);
    effect.select = { spaceId: op.spaceId, entityId: entity.id };
    effect.focusTypeKey = entity.type;
    nextMemory = { spaceId: op.spaceId, entityId: entity.id };
    return { effect, memory: nextMemory };
  }

  if (op.kind === "select-urgent") {
    const concerns = allDueConcerns(base, now).filter((item) => nextStage(item.type, item.entity.status));
    const top = concerns[0];
    if (!top) throw new Error("No open record can take a next lifecycle step.");
    effect.select = { spaceId: top.spaceId, entityId: top.entity.id };
    effect.focusTypeKey = top.entity.type;
    nextMemory = { spaceId: top.spaceId, entityId: top.entity.id };
    return { effect, memory: nextMemory };
  }

  if (op.kind === "derive") {
    const source = findByTitle(base, op.spaceId, op.sourceTitleIncludes);
    effect.derive = {
      spaceId: op.spaceId,
      sourceEntityId: source.id,
      targetType: op.targetType,
      title: op.title,
    };
    effect.focusTypeKey = op.targetType;
    nextMemory = { spaceId: op.spaceId };
    return { effect, memory: nextMemory };
  }

  if (op.kind === "apply-moving-space") {
    effect.applyMovingSpace = true;
    effect.focusTypeKey = null;
    return { effect, memory: nextMemory };
  }

  const spaceId = op.kind === "transition" ? op.spaceId : op.spaceId ?? memory.spaceId;
  if (!spaceId) throw new Error("Guided transition has no space.");
  const entity =
    op.kind === "transition" || op.titleIncludes
      ? findByTitle(base, spaceId, op.kind === "transition" ? op.titleIncludes : op.titleIncludes!)
      : memory.entityId
        ? entityInSpace(base, spaceId, memory.entityId)
        : undefined;
  if (!entity) throw new Error("Guided transition has no record.");

  const space = base.spaces.find((item) => item.id === spaceId)!;
  const typeDef = space.types.find((item) => item.key === entity.type);
  if (!typeDef) throw new Error(`Type "${entity.type}" not found.`);

  const toStatus =
    op.kind === "transition" ? op.toStatus : nextStage(typeDef, entity.status);
  if (!toStatus) {
    throw new Error(`"${entity.title}" has no forward step from ${entity.status ?? "unset"}.`);
  }

  effect.transition = {
    spaceId,
    entityId: entity.id,
    toStatus,
    expect: op.kind === "transition" ? op.expect : "ok",
  };
  effect.focusTypeKey = entity.type;
  effect.select = { spaceId, entityId: entity.id };
  nextMemory = { spaceId, entityId: entity.id };
  return { effect, memory: nextMemory };
}

/** Moves to the next step, or the next story in the queue. Null means the tour is finished. */
export function advanceGuidedSession(session: GuidedSession): { session: GuidedSession | null; resetMemory: boolean } {
  const story = storyById(session.storyId);
  if (!story) return { session: null, resetMemory: true };
  if (session.stepIndex + 1 < story.steps.length) {
    return {
      session: { ...session, stepIndex: session.stepIndex + 1, phase: "run", status: "playing" },
      resetMemory: false,
    };
  }
  const nextId = session.queue[session.queue.indexOf(session.storyId) + 1];
  if (!nextId || !storyById(nextId)) return { session: null, resetMemory: true };
  return {
    session: { ...session, storyId: nextId, stepIndex: 0, phase: "run", status: "playing" },
    resetMemory: true,
  };
}
