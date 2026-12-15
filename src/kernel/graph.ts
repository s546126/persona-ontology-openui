// Ontology graph projection — derived, never stored.
// Types, records, relations, and provenance become nodes and links.
// Needs-attention is computed from the 7-day due radar plus lifecycle phase.

import { phaseOfStatus } from "./flow";
import type { DueConcern, Entity, Phase, Space } from "./types";
import { openWorld, type World } from "./world";

export type AttentionTone = "danger" | "caution" | "open" | "clear" | "neutral";

export interface EntityAttention {
  tone: AttentionTone;
  /** Derived status word, e.g. "Needs attention" or "Open". */
  label: string;
  /** Phase and due detail, e.g. "Overdue 2d · Out of Stock". */
  detail: string;
  phase?: Phase;
  status?: string;
  needsAttention: boolean;
}

export interface GraphNode {
  id: string;
  kind: "type" | "entity";
  label: string;
  typeKey: string;
  typeName: string;
  entityId?: string;
  column: number;
  /** 0 for a type node, 1..n for records stacked under that type. */
  row: number;
  attention?: EntityAttention;
  entityCount?: number;
  attentionCount?: number;
}

export interface GraphEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: "relation" | "provenance";
  label: string;
}

export interface OntologyGraphModel {
  spaceId: string;
  spaceName: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  hiddenEntityCount: number;
  recordCount: number;
  linkCount: number;
  needsAttention: number;
  focusTypeKey?: string;
}

export interface RelatedObject {
  entityId: string;
  title: string;
  typeName: string;
  label: string;
  direction: "out" | "in";
  attention: EntityAttention;
  missing?: boolean;
}

export const GRAPH_METRICS = {
  columnWidth: 232,
  paddingX: 12,
  paddingTop: 8,
  typeHeight: 54,
  typeGap: 16,
  entityHeight: 64,
  entityGap: 8,
  paddingBottom: 14,
} as const;

const MISSING_ATTENTION: EntityAttention = {
  tone: "neutral",
  label: "Missing",
  detail: "Record was deleted",
  needsAttention: false,
};

function describeAttention(world: World, entity: Entity, concern?: DueConcern): EntityAttention {
  const typeDef = world.typeOf(entity);
  const phase = typeDef ? phaseOfStatus(typeDef, entity.status) : undefined;
  const status = entity.status;

  if (concern) {
    return {
      tone: concern.tone,
      label: "Needs attention",
      detail: `${concern.badgeText} · ${status ?? phase ?? "open"}`,
      phase,
      status,
      needsAttention: true,
    };
  }
  if (phase === "doing") {
    return { tone: "open", label: "In progress", detail: status ?? "Doing", phase, status, needsAttention: false };
  }
  if (phase === "todo") {
    return { tone: "open", label: "Open", detail: status ?? "Todo", phase, status, needsAttention: false };
  }
  if (phase === "done") {
    return { tone: "clear", label: "Done", detail: status ?? "Done", phase, status, needsAttention: false };
  }
  if (phase === "dropped") {
    return { tone: "neutral", label: "Dropped", detail: status ?? "Dropped", phase, status, needsAttention: false };
  }
  return {
    tone: "neutral",
    label: "No lifecycle",
    detail: typeDef?.name ?? entity.type,
    needsAttention: false,
  };
}

/** Derived phase + needs-attention for one record. */
export function attentionForEntity(world: World, entity: Entity, now: Date = new Date()): EntityAttention {
  const concern = world.dueConcerns(now).find((item) => item.entity.id === entity.id);
  return describeAttention(world, entity, concern);
}

function attentionRank(attention: EntityAttention): number {
  if (attention.tone === "danger") return 0;
  if (attention.tone === "caution") return 1;
  if (attention.phase === "doing") return 2;
  if (attention.phase === "todo") return 3;
  if (attention.phase === "done") return 4;
  return 5;
}

export interface BuildGraphOptions {
  focusTypeKey?: string | null;
  now?: Date;
  maxEntities?: number;
}

/** Projects one space into a column layout of types, records, and links. */
export function buildOntologyGraph(space: Space, options: BuildGraphOptions = {}): OntologyGraphModel {
  const now = options.now ?? new Date();
  const maxEntities = options.maxEntities ?? 24;
  const world = openWorld(space);
  const concernById = new Map(world.dueConcerns(now).map((item) => [item.entity.id, item]));
  const described = space.entities.map((entity) => ({
    entity,
    attention: describeAttention(world, entity, concernById.get(entity.id)),
  }));

  const focusTypeKey =
    options.focusTypeKey && space.types.some((typeDef) => typeDef.key === options.focusTypeKey)
      ? options.focusTypeKey
      : undefined;

  let chosen = described;
  if (focusTypeKey) {
    const primary = described.filter((item) => item.entity.type === focusTypeKey);
    const primaryIds = new Set(primary.map((item) => item.entity.id));
    const neighborIds = new Set<string>();
    for (const item of primary) {
      for (const link of world.outgoingLinks(item.entity.id)) neighborIds.add(link.to);
      for (const link of world.backlinks(item.entity.id)) neighborIds.add(link.from);
    }
    const extras = described.filter(
      (item) => neighborIds.has(item.entity.id) && !primaryIds.has(item.entity.id)
    );
    chosen = [...primary, ...extras];
  }

  chosen.sort((a, b) => {
    const byAttention = attentionRank(a.attention) - attentionRank(b.attention);
    if (byAttention !== 0) return byAttention;
    return a.entity.title.localeCompare(b.entity.title);
  });

  const hiddenEntityCount = Math.max(0, chosen.length - maxEntities);
  const visible = chosen.slice(0, maxEntities);
  const visibleIds = new Set(visible.map((item) => item.entity.id));

  const nodes: GraphNode[] = [];
  space.types.forEach((typeDef, column) => {
    const ofType = described.filter((item) => item.entity.type === typeDef.key);
    nodes.push({
      id: `type:${typeDef.key}`,
      kind: "type",
      label: typeDef.name,
      typeKey: typeDef.key,
      typeName: typeDef.name,
      column,
      row: 0,
      entityCount: ofType.length,
      attentionCount: ofType.filter((item) => item.attention.needsAttention).length,
    });

    const rows = visible.filter((item) => item.entity.type === typeDef.key);
    rows.forEach((item, index) => {
      nodes.push({
        id: `entity:${item.entity.id}`,
        kind: "entity",
        label: item.entity.title,
        typeKey: typeDef.key,
        typeName: typeDef.name,
        entityId: item.entity.id,
        column,
        row: index + 1,
        attention: item.attention,
      });
    });
  });

  const edges: GraphEdge[] = [];
  for (const item of visible) {
    const typeDef = world.typeOf(item.entity);
    for (const link of world.outgoingLinks(item.entity.id)) {
      if (!visibleIds.has(link.to)) continue;
      const propName = typeDef?.props.find((prop) => prop.key === link.prop)?.name;
      edges.push({
        id: `${link.isProvenance ? "provenance" : "relation"}:${item.entity.id}:${link.prop}:${link.to}`,
        fromId: `entity:${item.entity.id}`,
        toId: `entity:${link.to}`,
        kind: link.isProvenance ? "provenance" : "relation",
        label: link.isProvenance ? "Derived from" : propName || link.label,
      });
    }
  }

  let linkCount = 0;
  for (const entity of space.entities) {
    linkCount += world.outgoingLinks(entity.id).length;
  }

  return {
    spaceId: space.id,
    spaceName: space.name,
    nodes,
    edges,
    hiddenEntityCount,
    recordCount: space.entities.length,
    linkCount,
    needsAttention: described.filter((item) => item.attention.needsAttention).length,
    focusTypeKey,
  };
}

export function nodeFrame(node: GraphNode): { x: number; y: number; w: number; h: number } {
  const metrics = GRAPH_METRICS;
  const w = metrics.columnWidth - 28;
  const x = metrics.paddingX + node.column * metrics.columnWidth + 6;
  if (node.kind === "type") {
    return { x, y: metrics.paddingTop, w, h: metrics.typeHeight };
  }
  const y =
    metrics.paddingTop +
    metrics.typeHeight +
    metrics.typeGap +
    (node.row - 1) * (metrics.entityHeight + metrics.entityGap);
  return { x, y, w, h: metrics.entityHeight };
}

export function graphCanvasSize(model: OntologyGraphModel): { width: number; height: number } {
  const typeCount = Math.max(1, model.nodes.filter((node) => node.kind === "type").length);
  const maxRow = model.nodes.reduce((max, node) => (node.kind === "entity" ? Math.max(max, node.row) : max), 0);
  const width = GRAPH_METRICS.paddingX * 2 + typeCount * GRAPH_METRICS.columnWidth;
  const height =
    GRAPH_METRICS.paddingTop +
    GRAPH_METRICS.typeHeight +
    GRAPH_METRICS.typeGap +
    Math.max(1, maxRow) * (GRAPH_METRICS.entityHeight + GRAPH_METRICS.entityGap) +
    GRAPH_METRICS.paddingBottom;
  return { width, height };
}

/** Outgoing links, backlinks, and provenance for the drill-down tray. */
export function relatedObjects(space: Space, entityId: string, now: Date = new Date()): RelatedObject[] {
  const world = openWorld(space);
  const entity = world.entity(entityId);
  if (!entity) return [];

  const concernById = new Map(world.dueConcerns(now).map((item) => [item.entity.id, item]));
  const typeDef = world.typeOf(entity);
  const related: RelatedObject[] = [];

  for (const link of world.outgoingLinks(entity.id)) {
    const target = world.entity(link.to);
    const propName = typeDef?.props.find((prop) => prop.key === link.prop)?.name;
    related.push({
      entityId: link.to,
      title: target?.title ?? `Deleted ${link.to}`,
      typeName: target ? world.typeOf(target)?.name ?? target.type : "Missing",
      label: link.isProvenance ? "Derived from" : propName || link.label,
      direction: "out",
      attention: target ? describeAttention(world, target, concernById.get(target.id)) : MISSING_ATTENTION,
      missing: !target,
    });
  }

  for (const link of world.backlinks(entity.id)) {
    const source = world.entity(link.from);
    if (!source) continue;
    related.push({
      entityId: source.id,
      title: source.title,
      typeName: world.typeOf(source)?.name ?? source.type,
      label: link.isProvenance ? "Derived into" : link.label,
      direction: "in",
      attention: describeAttention(world, source, concernById.get(source.id)),
    });
  }

  return related;
}
