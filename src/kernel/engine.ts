// Pure Transactional Ontology Kernel Engine — clean-room TypeScript reimplementation of the public Persona Spaces edit semantics
// Every mutation returns a new immutable Base snapshot (never mutates inputs in place).

import { checkFlow, findStage, validateTransition } from "./flow";
import { isValidKey, parsePropValue, validatePropDef } from "./kinds";
import {
  KERNEL_LIMITS,
  type Base,
  type Cond,
  type DueConcern,
  type Entity,
  type KernelMutationResult,
  type Order,
  type Prop,
  type PropValue,
  type SchemaProposal,
  type Space,
  type TypeDef,
} from "./types";
import { openWorld } from "./world";

function cloneBase(base: Base): Base {
  return structuredClone(base);
}

function nextId(prefix: "s" | "e", seq: number): { id: string; seq: number } {
  const nextSeq = seq + 1;
  return { id: `${prefix}${nextSeq.toString(36)}`, seq: nextSeq };
}

function getSpaceOrThrow(base: Base, spaceId: string): Space {
  const sp = base.spaces.find((s) => s.id === spaceId);
  if (!sp) throw new Error(`Space "${spaceId}" not found.`);
  return sp;
}

export function createEmptyBase(): Base {
  return { format: 1, seq: 0, spaces: [] };
}

/** Creates a new Space with optional custom ID and initial types. */
export function createSpace(
  base: Base,
  input: { id?: string; name: string; icon?: string; about?: string; types?: TypeDef[] }
): KernelMutationResult<Space> {
  const nb = cloneBase(base);
  if (nb.spaces.length >= KERNEL_LIMITS.MAX_SPACES) {
    throw new Error(`Maximum of ${KERNEL_LIMITS.MAX_SPACES} spaces reached.`);
  }
  const name = input.name.trim();
  if (!name || name.length > KERNEL_LIMITS.MAX_NAME) {
    throw new Error(`Space name must be 1..${KERNEL_LIMITS.MAX_NAME} characters.`);
  }

  let id = input.id?.trim();
  if (id) {
    if (nb.spaces.some((s) => s.id === id)) {
      throw new Error(`Space ID "${id}" already exists.`);
    }
  } else {
    let candidate = nextId("s", nb.seq);
    while (nb.spaces.some((s) => s.id === candidate.id)) {
      candidate = nextId("s", candidate.seq);
    }
    id = candidate.id;
    nb.seq = candidate.seq;
  }

  const space: Space = {
    id,
    name,
    icon: input.icon ?? "layers",
    about: input.about?.trim(),
    types: [],
    entities: [],
  };

  if (input.types && input.types.length > 0) {
    if (input.types.length > KERNEL_LIMITS.MAX_TYPES) {
      throw new Error(`A space can have at most ${KERNEL_LIMITS.MAX_TYPES} types.`);
    }
    // Add all types first so cross-type relations/rollups validate against full space schema
    space.types = structuredClone(input.types);
    validateSpaceTypes(space);
  }

  nb.spaces.push(space);
  return { base: nb, data: space, message: `Created space "${space.name}".` };
}

/** Validates all TypeDefs in a Space (keys, flows, 8 property kinds, relation targets, rollups). */
export function validateSpaceTypes(space: Space): void {
  if (space.types.length > KERNEL_LIMITS.MAX_TYPES) {
    throw new Error(`A space can have at most ${KERNEL_LIMITS.MAX_TYPES} types.`);
  }
  const typeKeys = new Set<string>();
  for (const t of space.types) {
    if (!isValidKey(t.key)) {
      throw new Error(`Type key "${t.key}" must match ^[a-z][a-z0-9_]{0,31}$.`);
    }
    if (typeKeys.has(t.key)) {
      throw new Error(`Duplicate type key "${t.key}" in space "${space.name}".`);
    }
    typeKeys.add(t.key);
    checkFlow(t);
    if (t.props.length > KERNEL_LIMITS.MAX_PROPS) {
      throw new Error(`Type "${t.name}" exceeds max ${KERNEL_LIMITS.MAX_PROPS} properties.`);
    }
    const propKeys = new Set<string>();
    for (const p of t.props) {
      if (propKeys.has(p.key)) {
        throw new Error(`Duplicate property key "${p.key}" in type "${t.name}".`);
      }
      propKeys.add(p.key);
      validatePropDef(p, t, space);
    }
  }
}

/** Adds a new Type or merges/replaces an existing Type in a Space. */
export function putType(
  base: Base,
  spaceId: string,
  typeDef: TypeDef,
  options?: { merge?: boolean }
): KernelMutationResult<TypeDef> {
  const nb = cloneBase(base);
  const space = getSpaceOrThrow(nb, spaceId);
  const idx = space.types.findIndex((t) => t.key === typeDef.key);

  if (idx < 0) {
    space.types.push(structuredClone(typeDef));
  } else if (options?.merge) {
    const existing = space.types[idx];
    const mergedProps = [...existing.props];
    for (const p of typeDef.props) {
      const pIdx = mergedProps.findIndex((ep) => ep.key === p.key);
      if (pIdx >= 0) {
        if (mergedProps[pIdx].kind !== p.kind) {
          throw new Error(
            `Cannot change kind of existing property "${p.key}" from "${mergedProps[pIdx].kind}" to "${p.kind}".`
          );
        }
        mergedProps[pIdx] = { ...mergedProps[pIdx], ...p };
      } else {
        mergedProps.push(structuredClone(p));
      }
    }
    space.types[idx] = {
      ...existing,
      name: typeDef.name || existing.name,
      icon: typeDef.icon ?? existing.icon,
      flow: typeDef.flow ?? existing.flow,
      props: mergedProps,
      card: typeDef.card ?? existing.card,
      views: typeDef.views ?? existing.views,
    };
  } else {
    space.types[idx] = structuredClone(typeDef);
  }

  validateSpaceTypes(space);
  const saved = space.types.find((t) => t.key === typeDef.key)!;
  return {
    base: nb,
    data: saved,
    message: idx < 0 ? `Added type "${saved.name}".` : `Updated type "${saved.name}".`,
  };
}

/** Convenience helper to append new properties to an existing type. */
export function addPropsToType(
  base: Base,
  spaceId: string,
  typeKey: string,
  props: Prop[]
): KernelMutationResult<TypeDef> {
  const sp = getSpaceOrThrow(base, spaceId);
  const existing = sp.types.find((t) => t.key === typeKey);
  if (!existing) throw new Error(`Type "${typeKey}" not found in space "${sp.name}".`);

  return putType(
    base,
    spaceId,
    { ...existing, props },
    { merge: true }
  );
}

/** Creates a new Entity in a Space with full property validation. */
export function createEntity(
  base: Base,
  spaceId: string,
  input: {
    type: string;
    title: string;
    status?: string;
    values?: Record<string, unknown>;
    origin?: string;
  },
  now: Date = new Date()
): KernelMutationResult<Entity> {
  const nb = cloneBase(base);
  const space = getSpaceOrThrow(nb, spaceId);
  if (space.entities.length >= KERNEL_LIMITS.MAX_ENTITIES) {
    throw new Error(`Maximum of ${KERNEL_LIMITS.MAX_ENTITIES} entities reached.`);
  }
  const typeDef = space.types.find((t) => t.key === input.type);
  if (!typeDef) {
    throw new Error(
      `Unknown type "${input.type}". Valid types: ${space.types.map((t) => t.key).join(", ")}.`
    );
  }
  const title = input.title.trim();
  if (!title || title.length > KERNEL_LIMITS.MAX_TITLE) {
    throw new Error(`Entity title must be 1..${KERNEL_LIMITS.MAX_TITLE} characters.`);
  }

  let status: string | undefined;
  const flow = typeDef.flow ?? [];
  if (flow.length > 0) {
    if (input.status) {
      if (!findStage(typeDef, input.status)) {
        throw new Error(
          `Invalid status "${input.status}" for "${typeDef.name}". Valid stages: ${flow.map((s) => s.name).join(", ")}.`
        );
      }
      status = input.status;
    } else {
      status = flow[0].name;
    }
  } else if (input.status) {
    throw new Error(`Type "${typeDef.name}" has no lifecycle; status cannot be set.`);
  }

  const { id, seq } = nextId("e", nb.seq);
  nb.seq = seq;

  const canonicalValues: Record<string, PropValue> = {};
  if (input.values) {
    for (const [k, raw] of Object.entries(input.values)) {
      const prop = typeDef.props.find((p) => p.key === k);
      if (!prop) {
        throw new Error(
          `Unknown property "${k}" on type "${typeDef.name}". Declared properties: ${typeDef.props.map((p) => p.key).join(", ")}.`
        );
      }
      const parsed = parsePropValue(prop, raw, { space, entityId: id });
      if (parsed !== undefined) {
        canonicalValues[k] = parsed;
      }
    }
  }

  const iso = now.toISOString();
  const entity: Entity = {
    id,
    type: typeDef.key,
    title,
    status,
    values: canonicalValues,
    origin: input.origin,
    created: iso,
    updated: iso,
  };

  space.entities.push(entity);
  return {
    base: nb,
    data: entity,
    message: `Created ${typeDef.name} "${entity.title}".`,
  };
}

/** Updates an existing Entity (merges values, null clears a field, enforces single-step lifecycle flow). */
export function updateEntity(
  base: Base,
  spaceId: string,
  entityId: string,
  patch: {
    title?: string;
    status?: string;
    values?: Record<string, unknown>;
  },
  now: Date = new Date()
): KernelMutationResult<Entity> {
  const nb = cloneBase(base);
  const space = getSpaceOrThrow(nb, spaceId);
  const idx = space.entities.findIndex((e) => e.id === entityId);
  if (idx < 0) throw new Error(`Entity "${entityId}" not found.`);

  const entity = space.entities[idx];
  const typeDef = space.types.find((t) => t.key === entity.type);
  if (!typeDef) throw new Error(`Type "${entity.type}" not found.`);

  if (patch.title !== undefined) {
    const trimmed = patch.title.trim();
    if (!trimmed || trimmed.length > KERNEL_LIMITS.MAX_TITLE) {
      throw new Error(`Entity title must be 1..${KERNEL_LIMITS.MAX_TITLE} characters.`);
    }
    entity.title = trimmed;
  }

  if (patch.status !== undefined) {
    validateTransition(typeDef, entity.status, patch.status);
    entity.status = patch.status;
  }

  if (patch.values) {
    for (const [k, raw] of Object.entries(patch.values)) {
      const prop = typeDef.props.find((p) => p.key === k);
      if (!prop) {
        throw new Error(`Unknown property "${k}" on type "${typeDef.name}".`);
      }
      if (raw === null || raw === undefined || raw === "") {
        delete entity.values[k];
      } else {
        const parsed = parsePropValue(prop, raw, { space, entityId: entity.id });
        if (parsed === undefined) {
          delete entity.values[k];
        } else {
          entity.values[k] = parsed;
        }
      }
    }
  }

  entity.updated = now.toISOString();
  return {
    base: nb,
    data: entity,
    message: `Updated "${entity.title}".`,
  };
}

/** Convenience wrapper specifically for lifecycle stage transitions. */
export function transitionEntity(
  base: Base,
  spaceId: string,
  entityId: string,
  toStatus: string,
  now: Date = new Date()
): KernelMutationResult<Entity> {
  const res = updateEntity(base, spaceId, entityId, { status: toStatus }, now);
  return {
    ...res,
    message: `Moved "${res.data.title}" → ${toStatus}.`,
  };
}

/**
 * Derive: creates a new Entity of `targetTypeKey` from `sourceEntityId` in the same space.
 * - Preserves immutable provenance (`origin = sourceEntityId`)
 * - Carries over every shared stored property whose value is valid in the target type
 * - Auto-links any single/many relation property on targetType that targets source's type if not already set!
 * - Starts at target type's first lifecycle stage; source entity is never mutated.
 */
export function deriveEntity(
  base: Base,
  spaceId: string,
  sourceEntityId: string,
  targetTypeKey: string,
  options?: { title?: string; extraValues?: Record<string, unknown> },
  now: Date = new Date()
): KernelMutationResult<{ entity: Entity; carriedProps: string[] }> {
  const nb = cloneBase(base);
  const space = getSpaceOrThrow(nb, spaceId);
  const src = space.entities.find((e) => e.id === sourceEntityId);
  if (!src) throw new Error(`Source entity "${sourceEntityId}" not found.`);

  const srcType = space.types.find((t) => t.key === src.type);
  const dstType = space.types.find((t) => t.key === targetTypeKey);
  if (!srcType) throw new Error(`Source type "${src.type}" not found.`);
  if (!dstType) {
    throw new Error(
      `Target type "${targetTypeKey}" not found. Valid types: ${space.types.map((t) => t.key).join(", ")}.`
    );
  }

  const carriedValues: Record<string, unknown> = {};
  const carriedProps: string[] = [];

  for (const dstProp of dstType.props) {
    if (dstProp.kind === "rollup") continue;
    const srcHasProp = srcType.props.some((p) => p.key === dstProp.key);
    if (!srcHasProp) continue;
    const raw = src.values[dstProp.key];
    if (raw === undefined) continue;

    try {
      const parsed = parsePropValue(dstProp, raw, { space });
      if (parsed !== undefined) {
        carriedValues[dstProp.key] = parsed;
        carriedProps.push(dstProp.key);
      }
    } catch {
      // Incompatible value is gracefully left unset per Persona spec
    }
  }

  // If the target type has a relation pointing to the source type (e.g. Task.goal -> Goal),
  // automatically link it so rollups immediately reflect the derived child!
  for (const dstProp of dstType.props) {
    if (
      dstProp.kind === "relation" &&
      dstProp.target === src.type &&
      carriedValues[dstProp.key] === undefined
    ) {
      carriedValues[dstProp.key] = [src.id];
      carriedProps.push(dstProp.key);
      break;
    }
  }

  if (options?.extraValues) {
    Object.assign(carriedValues, options.extraValues);
  }

  const title = options?.title?.trim() || src.title;
  const created = createEntity(
    nb,
    spaceId,
    {
      type: targetTypeKey,
      title,
      values: carriedValues,
      origin: src.id,
    },
    now
  );

  return {
    base: created.base,
    data: { entity: created.data, carriedProps },
    message: `Derived ${dstType.name} "${created.data.title}" from "${src.title}".`,
  };
}

/**
 * Deletes an entity and automatically cleans up all dangling relation references across the space.
 * Immutable `origin` provenance links on derived children are intentionally preserved (IDs are never reused).
 */
export function deleteEntity(
  base: Base,
  spaceId: string,
  entityId: string
): KernelMutationResult<{ unlinkedCount: number; deletedTitle: string }> {
  const nb = cloneBase(base);
  const space = getSpaceOrThrow(nb, spaceId);
  const idx = space.entities.findIndex((e) => e.id === entityId);
  if (idx < 0) throw new Error(`Entity "${entityId}" not found.`);

  const deletedTitle = space.entities[idx].title;
  space.entities.splice(idx, 1);

  let unlinkedCount = 0;
  for (const e of space.entities) {
    const t = space.types.find((td) => td.key === e.type);
    if (!t) continue;
    for (const p of t.props) {
      if (p.kind !== "relation") continue;
      const val = e.values[p.key];
      if (!val) continue;
      const ids = Array.isArray(val) ? val : [String(val)];
      if (!ids.includes(entityId)) continue;
      unlinkedCount++;
      const remaining = ids.filter((id) => id !== entityId);
      if (remaining.length === 0) {
        delete e.values[p.key];
      } else {
        e.values[p.key] = remaining;
      }
    }
  }

  return {
    base: nb,
    data: { unlinkedCount, deletedTitle },
    message: `Deleted "${deletedTitle}" (cleaned ${unlinkedCount} relation reference${unlinkedCount === 1 ? "" : "s"}).`,
  };
}

/** Atomically applies an AI-proposed SchemaProposal (create space, add type, or add properties). */
export function applySchemaProposal(
  base: Base,
  proposal: SchemaProposal,
  now: Date = new Date()
): KernelMutationResult<{ spaceId: string }> {
  let current = base;
  let spaceId = proposal.spaceId ?? "";

  if (proposal.action === "create_space") {
    const created = createSpace(current, {
      id: proposal.spaceId,
      name: proposal.spaceName || proposal.title,
      icon: proposal.spaceIcon || "sparkles",
      about: proposal.spaceAbout || proposal.summary,
      types: proposal.types ?? [],
    });
    current = created.base;
    spaceId = created.data.id;

    if (proposal.sampleEntities) {
      for (const sample of proposal.sampleEntities) {
        const res = createEntity(current, spaceId, sample, now);
        current = res.base;
      }
    }
    return {
      base: current,
      data: { spaceId },
      message: `Applied schema proposal: created space "${created.data.name}" with ${created.data.types.length} types.`,
    };
  }

  if (proposal.action === "add_type" && proposal.types?.length) {
    for (const t of proposal.types) {
      const res = putType(current, spaceId, t, { merge: true });
      current = res.base;
    }
    if (proposal.sampleEntities) {
      for (const sample of proposal.sampleEntities) {
        const res = createEntity(current, spaceId, sample, now);
        current = res.base;
      }
    }
    return {
      base: current,
      data: { spaceId },
      message: `Applied schema proposal: added ${proposal.types.map((t) => t.name).join(", ")}.`,
    };
  }

  if (proposal.action === "add_props" && proposal.targetTypeKey && proposal.propsToAdd?.length) {
    const res = addPropsToType(current, spaceId, proposal.targetTypeKey, proposal.propsToAdd);
    current = res.base;
    return {
      base: current,
      data: { spaceId },
      message: `Added ${proposal.propsToAdd.map((p) => p.name).join(", ")} to ${res.data.name}.`,
    };
  }

  throw new Error(`Invalid schema proposal "${proposal.id}".`);
}

/** Queries entities in a space with optional type filter, where conditions, and sort keys. */
export function queryEntities(
  space: Space,
  options?: { typeKey?: string; where?: Cond[]; sort?: Order[]; search?: string }
): Entity[] {
  const world = openWorld(space);
  let list = options?.typeKey
    ? space.entities.filter((e) => e.type === options.typeKey)
    : [...space.entities];

  if (options?.search?.trim()) {
    const q = options.search.trim().toLowerCase();
    list = list.filter((e) => {
      if (e.title.toLowerCase().includes(q)) return true;
      if (e.status?.toLowerCase().includes(q)) return true;
      for (const v of Object.values(e.values)) {
        if (String(v).toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }

  if (options?.where?.length) {
    list = list.filter((e) =>
      options.where!.every((cond) => {
        const val = world.value(e, cond.field);
        switch (cond.op) {
          case "eq":
            return val === cond.value;
          case "ne":
            return val !== cond.value;
          case "gt":
            return typeof val === "number" && typeof cond.value === "number" && val > cond.value;
          case "gte":
            return typeof val === "number" && typeof cond.value === "number" && val >= cond.value;
          case "lt":
            return typeof val === "number" && typeof cond.value === "number" && val < cond.value;
          case "lte":
            return typeof val === "number" && typeof cond.value === "number" && val <= cond.value;
          case "contains":
            return String(val ?? "").toLowerCase().includes(String(cond.value ?? "").toLowerCase());
          case "has":
            return Array.isArray(val) && val.includes(cond.value);
          default:
            return true;
        }
      })
    );
  }

  if (options?.sort?.length) {
    list.sort((a, b) => {
      for (const order of options.sort!) {
        const va = world.value(a, order.by);
        const vb = world.value(b, order.by);
        if (va === vb) continue;
        if (va === undefined || va === null) return 1;
        if (vb === undefined || vb === null) return -1;
        const cmp =
          typeof va === "number" && typeof vb === "number"
            ? va - vb
            : String(va).localeCompare(String(vb));
        if (cmp !== 0) return order.desc ? -cmp : cmp;
      }
      return 0;
    });
  }

  return list;
}

/** Collects 7-day Due-Soon Radar concerns across all spaces in the Base. */
export function allDueConcerns(base: Base, now: Date = new Date()): DueConcern[] {
  const all: DueConcern[] = [];
  for (const sp of base.spaces) {
    all.push(...openWorld(sp).dueConcerns(now));
  }
  all.sort((a, b) => {
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return b.entity.updated.localeCompare(a.entity.updated);
  });
  return all;
}
