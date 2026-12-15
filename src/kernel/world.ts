// World Index — Bidirectional Backlinks, Dynamic Rollups & 7-Day Due-Soon Radar
// Clean-room TypeScript reimplementation of the public Persona Spaces world index + due-soon attention concept

import { phaseOfStatus, stagePosition } from "./flow";
import { formatPropValue } from "./kinds";
import {
  KERNEL_LIMITS,
  type DueConcern,
  type Entity,
  type Link,
  type Prop,
  type RollupOp,
  type Space,
  type TypeDef,
} from "./types";

export class World {
  readonly space: Space;
  private readonly typesMap = new Map<string, TypeDef>();
  private readonly entitiesMap = new Map<string, Entity>();
  private readonly outMap = new Map<string, Link[]>();
  private readonly inMap = new Map<string, Link[]>();

  constructor(space: Space) {
    this.space = space;
    for (const t of space.types) {
      this.typesMap.set(t.key, t);
    }
    for (const e of space.entities) {
      this.entitiesMap.set(e.id, e);
    }
    this.buildLinks();
  }

  private buildLinks(): void {
    for (const e of this.space.entities) {
      const links: Link[] = [];
      const typeDef = this.typesMap.get(e.type);

      if (typeDef) {
        for (const p of typeDef.props) {
          if (p.kind !== "relation") continue;
          const raw = e.values[p.key];
          const ids = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
          for (const targetId of ids) {
            links.push({
              from: e.id,
              prop: p.key,
              to: targetId,
              label: p.back || `${typeDef.name} (${p.name})`,
            });
          }
        }
      }

      if (e.origin) {
        links.push({
          from: e.id,
          prop: "origin",
          to: e.origin,
          label: "Derived from",
          isProvenance: true,
        });
      }

      this.outMap.set(e.id, links);
      for (const l of links) {
        const list = this.inMap.get(l.to) ?? [];
        list.push(l);
        this.inMap.set(l.to, list);
      }
    }

    // Sort incoming backlinks deterministically by (source type, prop)
    for (const [, list] of this.inMap) {
      list.sort((a, b) => {
        const ta = this.entitiesMap.get(a.from)?.type ?? "";
        const tb = this.entitiesMap.get(b.from)?.type ?? "";
        if (ta !== tb) return ta.localeCompare(tb);
        return a.prop.localeCompare(b.prop);
      });
    }
  }

  typeOf(entity: Entity): TypeDef | undefined {
    return this.typesMap.get(entity.type);
  }

  typeByKey(key: string): TypeDef | undefined {
    return this.typesMap.get(key);
  }

  entity(id: string): Entity | undefined {
    return this.entitiesMap.get(id);
  }

  titleOf(id: string): string {
    return this.entitiesMap.get(id)?.title ?? `(Deleted ${id})`;
  }

  /** Outgoing links from an entity (relations in schema order + origin provenance). */
  outgoingLinks(entityId: string): Link[] {
    return [...(this.outMap.get(entityId) ?? [])];
  }

  /** Incoming backlinks to an entity (relations pointing here + entities derived from here). */
  backlinks(entityId: string): Link[] {
    return [...(this.inMap.get(entityId) ?? [])];
  }

  /** Direct entities derived from this entity (provenance children "由它新建"). */
  derivedChildren(entityId: string): Entity[] {
    return this.backlinks(entityId)
      .filter((l) => l.isProvenance)
      .map((l) => this.entity(l.from))
      .filter((e): e is Entity => Boolean(e));
  }

  /** Origin entity this entity was derived from (provenance parent "来自"). */
  originEntity(entity: Entity): { id: string; entity?: Entity } | undefined {
    if (!entity.origin) return undefined;
    return { id: entity.origin, entity: this.entity(entity.origin) };
  }

  /** Follows a relation ("prop") or backlink ("type.prop") and returns live related entities. */
  related(entity: Entity, via: string): Entity[] {
    if (!via.includes(".")) {
      const raw = entity.values[via];
      const ids = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
      return ids
        .map((id) => this.entity(id))
        .filter((e): e is Entity => Boolean(e));
    }
    const [srcTypeKey, propKey] = via.split(".");
    const incoming = this.inMap.get(entity.id) ?? [];
    const results: Entity[] = [];
    for (const l of incoming) {
      if (l.prop !== propKey) continue;
      const src = this.entity(l.from);
      if (src && src.type === srcTypeKey) {
        results.push(src);
      }
    }
    return results;
  }

  /** Computes an aggregate over any set of entities. */
  aggregate(entities: Entity[], op: RollupOp, ofProp?: string): number | undefined {
    switch (op) {
      case "count":
        return entities.length;

      case "percent_done": {
        let total = 0;
        let done = 0;
        for (const e of entities) {
          const t = this.typeOf(e);
          if (!t || !t.flow || t.flow.length === 0) continue;
          const phase = phaseOfStatus(t, e.status);
          if (!phase || phase === "dropped") continue;
          total++;
          if (phase === "done") done++;
        }
        if (total === 0) return undefined;
        return done / total;
      }

      case "sum":
      case "avg":
      case "min":
      case "max": {
        if (!ofProp) return undefined;
        const nums: number[] = [];
        for (const e of entities) {
          const v = this.value(e, ofProp);
          if (typeof v === "number" && Number.isFinite(v)) {
            nums.push(v);
          }
        }
        if (nums.length === 0) return undefined;
        if (op === "sum") return nums.reduce((acc, n) => acc + n, 0);
        if (op === "avg") return nums.reduce((acc, n) => acc + n, 0) / nums.length;
        if (op === "min") return Math.min(...nums);
        return Math.max(...nums);
      }
    }
  }

  /** Resolves the canonical value of a built-in field, dynamic rollup, or stored property. */
  value(entity: Entity, key: string): unknown {
    switch (key) {
      case "title":
        return entity.title;
      case "status":
        return entity.status;
      case "phase": {
        const t = this.typeOf(entity);
        return t ? phaseOfStatus(t, entity.status) : undefined;
      }
      case "type":
        return entity.type;
      case "origin":
        return entity.origin ? [entity.origin] : undefined;
      case "created":
        return entity.created.slice(0, 10);
      case "updated":
        return entity.updated.slice(0, 10);
    }

    const t = this.typeOf(entity);
    const prop = t?.props.find((p) => p.key === key);
    if (!prop) return undefined;

    if (prop.kind === "rollup" && prop.via && prop.op) {
      const rels = this.related(entity, prop.via);
      return this.aggregate(rels, prop.op, prop.of);
    }
    return entity.values[key];
  }

  /** Formatted human-readable text for any field of an entity. */
  text(entity: Entity, key: string): string {
    const t = this.typeOf(entity);
    const prop = t?.props.find((p) => p.key === key);
    const v = this.value(entity, key);
    if (!prop) {
      return v == null ? "—" : String(v);
    }
    return formatPropValue(prop, v, (id) => this.titleOf(id));
  }

  /** Computes progress [0..1] for an entity from card.progress or lifecycle position. */
  progress(entity: Entity): number | undefined {
    const t = this.typeOf(entity);
    if (!t) return undefined;

    const ratio = t.card?.progress;
    if (ratio) {
      const num = this.value(entity, ratio.of);
      if (typeof num === "number" && Number.isFinite(num)) {
        if (!ratio.over) {
          return Math.max(0, Math.min(1, num));
        }
        const den = this.value(entity, ratio.over);
        if (typeof den === "number" && den > 0) {
          return Math.max(0, Math.min(1, num / den));
        }
      }
    }

    return stagePosition(t, entity.status);
  }

  /**
   * 7-Day Due-Soon Radar (due-soon attention rule):
   * - Includes entities whose type has a lifecycle, phase is `todo` or `doing`,
   *   and whose `nextDate` is overdue (< 0 days) or within 0..7 days.
   * - `nextDate`: earliest date property >= today; if all dates have passed, the latest past date.
   * - Sorted most urgent first (smallest daysLeft, then newest updated, then id).
   */
  dueConcerns(now: Date = new Date()): DueConcern[] {
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const msPerDay = 86_400_000;
    const out: DueConcern[] = [];

    for (const t of this.space.types) {
      if (!t.flow || t.flow.length === 0) continue;
      const dateProps = t.props.filter((p) => p.kind === "date");
      if (dateProps.length === 0) continue;

      for (const e of this.space.entities) {
        if (e.type !== t.key) continue;
        const phase = phaseOfStatus(t, e.status);
        if (phase !== "todo" && phase !== "doing") continue;

        let ahead: { prop: Prop; date: string; left: number } | undefined;
        let past: { prop: Prop; date: string; left: number } | undefined;

        for (const p of dateProps) {
          const s = e.values[p.key];
          if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) continue;
          const [y, m, d] = s.split("-").map(Number);
          const dayUtc = Date.UTC(y, m - 1, d);
          const left = Math.round((dayUtc - todayUtc) / msPerDay);

          if (left >= 0) {
            if (!ahead || left < ahead.left) ahead = { prop: p, date: s, left };
          } else {
            if (!past || left > past.left) past = { prop: p, date: s, left };
          }
        }

        const best = ahead ?? past;
        if (!best || best.left > KERNEL_LIMITS.DUE_SOON_DAYS) continue;

        const overdue = best.left < 0;
        const badgeText = overdue
          ? `Overdue ${-best.left}d`
          : best.left === 0
            ? "Due today"
            : best.left === 1
              ? "Due tomorrow"
              : `In ${best.left}d`;

        out.push({
          spaceId: this.space.id,
          spaceName: this.space.name,
          entity: e,
          type: t,
          prop: best.prop,
          date: best.date,
          daysLeft: best.left,
          overdue,
          badgeText,
          tone: overdue ? "danger" : "caution",
        });
      }
    }

    out.sort((a, b) => {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      if (a.entity.updated !== b.entity.updated) {
        return b.entity.updated.localeCompare(a.entity.updated);
      }
      return a.entity.id.localeCompare(b.entity.id);
    });

    return out;
  }
}

export function openWorld(space: Space): World {
  return new World(space);
}
