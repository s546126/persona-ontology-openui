// Ordered Lifecycle Flow Engine — clean-room TypeScript reimplementation of the public Persona Spaces lifecycle concept
// Rules:
// - Main line = non-dropped stages in order; phases never go backwards (todo -> doing -> done).
// - Single-step only: a record on the main line can move to immediate previous or next stage,
//   or to any dropped stage. A dropped record can restore to any main-line stage.
// - Illegal cross-stage jumps are rejected with an explicit list of valid target stages.

import { KERNEL_LIMITS, type Phase, type Stage, type TypeDef } from "./types";

const PHASE_RANK: Record<Phase, number> = {
  todo: 0,
  doing: 1,
  done: 2,
  dropped: -1,
};

export function mainLineStages(typeDef: TypeDef): Stage[] {
  return (typeDef.flow ?? []).filter((s) => s.phase !== "dropped");
}

export function findStage(typeDef: TypeDef, name: string | undefined): Stage | undefined {
  if (!name || !typeDef.flow) return undefined;
  return typeDef.flow.find((s) => s.name === name);
}

export function phaseOfStatus(typeDef: TypeDef, status: string | undefined): Phase | undefined {
  return findStage(typeDef, status)?.phase;
}

/**
 * Returns all legal target stage names from `fromStatus` in flow order.
 * - On main line: immediate neighbor before, immediate neighbor after, and any dropped stage.
 * - On dropped stage: any main-line stage.
 */
export function allowedMoves(typeDef: TypeDef, fromStatus: string | undefined): string[] {
  const flow = typeDef.flow ?? [];
  const cur = findStage(typeDef, fromStatus);
  if (!cur) return [];

  const main = mainLineStages(typeDef);
  const idx = main.findIndex((s) => s.name === fromStatus);

  const prevMain = idx > 0 ? main[idx - 1].name : undefined;
  const nextMain = idx >= 0 && idx + 1 < main.length ? main[idx + 1].name : undefined;

  const out: string[] = [];
  for (const s of flow) {
    if (s.name === fromStatus) continue;
    if (cur.phase === "dropped") {
      if (s.phase !== "dropped") out.push(s.name);
    } else if (s.phase === "dropped") {
      out.push(s.name);
    } else if (s.name === prevMain || s.name === nextMain) {
      out.push(s.name);
    }
  }
  return out;
}

/** Next single-step advance target along the main line, or undefined if at end / dropped. */
export function nextStage(typeDef: TypeDef, fromStatus: string | undefined): string | undefined {
  const cur = findStage(typeDef, fromStatus);
  if (!cur || cur.phase === "dropped") return undefined;
  const main = mainLineStages(typeDef);
  const idx = main.findIndex((s) => s.name === fromStatus);
  if (idx < 0 || idx + 1 >= main.length) return undefined;
  return main[idx + 1].name;
}

/** Previous single-step retreat target along the main line, or undefined if at start / dropped. */
export function prevStage(typeDef: TypeDef, fromStatus: string | undefined): string | undefined {
  const cur = findStage(typeDef, fromStatus);
  if (!cur || cur.phase === "dropped") return undefined;
  const main = mainLineStages(typeDef);
  const idx = main.findIndex((s) => s.name === fromStatus);
  if (idx <= 0) return undefined;
  return main[idx - 1].name;
}

/** Position along main line in [0, 1]; undefined for dropped or flowless types. */
export function stagePosition(typeDef: TypeDef, status: string | undefined): number | undefined {
  const main = mainLineStages(typeDef);
  if (main.length < 2 || !status) return undefined;
  const idx = main.findIndex((s) => s.name === status);
  if (idx < 0) return undefined;
  return idx / (main.length - 1);
}

/** Validates a status transition; throws descriptive Error listing valid target stages if illegal. */
export function validateTransition(typeDef: TypeDef, fromStatus: string | undefined, toStatus: string): void {
  if (fromStatus === toStatus) return;

  const flow = typeDef.flow ?? [];
  if (flow.length === 0) {
    throw new Error(`Type "${typeDef.name}" does not have a lifecycle flow.`);
  }
  if (!findStage(typeDef, toStatus)) {
    const validStages = flow.map((s) => s.name).join(", ");
    throw new Error(
      `Stage "${toStatus}" does not exist in "${typeDef.name}". Valid stages: ${validStages}.`
    );
  }
  const moves = allowedMoves(typeDef, fromStatus);
  if (moves.includes(toStatus)) return;

  if (moves.length === 0) {
    throw new Error(
      `Illegal transition: "${fromStatus}" cannot jump directly to "${toStatus}". No valid target stages available.`
    );
  }
  throw new Error(
    `Illegal lifecycle jump: "${fromStatus}" cannot jump directly to "${toStatus}". Allowed next states: ${moves.join(", ")}.`
  );
}

/** Validates a TypeDef's flow definition according to Persona kernel invariants. */
export function checkFlow(typeDef: TypeDef): void {
  const flow = typeDef.flow ?? [];
  if (flow.length === 0) return;

  if (flow.length < 2 || flow.length > KERNEL_LIMITS.MAX_STAGES) {
    throw new Error(
      `Type "${typeDef.name}" lifecycle must have between 2 and ${KERNEL_LIMITS.MAX_STAGES} stages.`
    );
  }
  const seen = new Set<string>();
  for (const s of flow) {
    if (!s.name || s.name.length > KERNEL_LIMITS.MAX_SHORT) {
      throw new Error(
        `Stage "${s.name}" name must be 1..${KERNEL_LIMITS.MAX_SHORT} characters.`
      );
    }
    if (seen.has(s.name)) {
      throw new Error(`Duplicate stage name "${s.name}" in "${typeDef.name}".`);
    }
    seen.add(s.name);
    if (!(s.phase in PHASE_RANK)) {
      throw new Error(`Invalid phase "${s.phase}" for stage "${s.name}".`);
    }
  }
  if (flow[0].phase === "dropped") {
    throw new Error(`First stage of "${typeDef.name}" must be on the main line (not dropped).`);
  }
  const main = mainLineStages(typeDef);
  if (main.length < 2) {
    throw new Error(`Main line of "${typeDef.name}" must have at least 2 stages.`);
  }
  for (let i = 1; i < main.length; i++) {
    if (PHASE_RANK[main[i].phase] < PHASE_RANK[main[i - 1].phase]) {
      throw new Error(
        `Main-line phase cannot move backwards: "${main[i].name}" (${main[i].phase}) cannot follow "${main[i - 1].name}" (${main[i - 1].phase}).`
      );
    }
  }
}
