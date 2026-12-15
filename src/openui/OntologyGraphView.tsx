import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, GitBranch, Network } from "lucide-react";
import {
  allowedMoves,
  buildOntologyGraph,
  graphCanvasSize,
  nextStage,
  nodeFrame,
  openWorld,
  relatedObjects,
  type GraphEdge,
  type GraphNode,
  type Space,
} from "../kernel";

export interface OntologyGraphViewProps {
  space: Space;
  focusTypeKey?: string | null;
  selectedEntityId?: string | null;
  onFocusType: (typeKey: string | null) => void;
  onSelectEntity: (entityId: string) => void;
  onTransition: (entityId: string, toStatus: string) => void;
  title?: string;
  now?: Date;
  anchored?: boolean;
}

type Drill =
  | { kind: "entity"; entityId: string }
  | { kind: "edge"; edgeId: string }
  | { kind: "type"; typeKey: string };

function curve(from: GraphNode, to: GraphNode): { d: string; x: number; y: number } {
  const a = nodeFrame(from);
  const b = nodeFrame(to);
  const y1 = a.y + a.h / 2;
  const y2 = b.y + b.h / 2;
  let x1: number;
  let x2: number;
  let c1: number;
  let c2: number;
  if (to.column > from.column) {
    x1 = a.x + a.w;
    x2 = b.x;
    const dx = Math.max(40, (x2 - x1) / 2);
    c1 = x1 + dx;
    c2 = x2 - dx;
  } else if (to.column < from.column) {
    x1 = a.x;
    x2 = b.x + b.w;
    const dx = Math.max(40, (x1 - x2) / 2);
    c1 = x1 - dx;
    c2 = x2 + dx;
  } else {
    x1 = a.x + a.w;
    x2 = b.x + b.w;
    c1 = x1 + 46;
    c2 = x2 + 46;
  }
  return {
    d: `M ${x1} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${x2} ${y2}`,
    x: 0.125 * x1 + 0.375 * c1 + 0.375 * c2 + 0.125 * x2,
    y: 0.125 * y1 + 0.375 * y1 + 0.375 * y2 + 0.125 * y2,
  };
}

export const OntologyGraphView: React.FC<OntologyGraphViewProps> = ({
  space,
  focusTypeKey,
  selectedEntityId,
  onFocusType,
  onSelectEntity,
  onTransition,
  title,
  now,
  anchored = false,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const model = useMemo(
    () => buildOntologyGraph(space, { focusTypeKey, now }),
    [space, focusTypeKey, now]
  );
  const size = graphCanvasSize(model);
  const ordered = useMemo(
    () => [...model.nodes].sort((a, b) => a.column - b.column || a.row - b.row),
    [model]
  );
  const byId = useMemo(() => new Map(model.nodes.map((node) => [node.id, node])), [model]);

  const [drill, setDrill] = useState<Drill | null>(
    selectedEntityId ? { kind: "entity", entityId: selectedEntityId } : null
  );
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    if (!selectedEntityId) return;
    setDrill({ kind: "entity", entityId: selectedEntityId });
    const index = ordered.findIndex((node) => node.entityId === selectedEntityId);
    if (index >= 0) setCursor(index);
  }, [selectedEntityId, space.id, ordered]);

  const focusNode = (index: number) => {
    const node = ordered[index];
    if (!node) return;
    setCursor(index);
    const button = stageRef.current?.querySelector<HTMLElement>(`[data-node-id="${node.id}"]`);
    button?.focus();
  };

  const activate = (node: GraphNode) => {
    const index = ordered.findIndex((item) => item.id === node.id);
    if (index >= 0) setCursor(index);
    if (node.kind === "type") {
      const next = focusTypeKey === node.typeKey ? null : node.typeKey;
      onFocusType(next);
      setDrill({ kind: "type", typeKey: node.typeKey });
      return;
    }
    if (node.entityId) {
      setDrill({ kind: "entity", entityId: node.entityId });
      onSelectEntity(node.entityId);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const current = ordered[cursor];
    if (!current) return;
    if (event.key === "Enter") {
      event.preventDefault();
      activate(current);
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown" && event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const dir = event.key === "ArrowDown" ? 1 : -1;
      const column = ordered.filter((node) => node.column === current.column);
      const index = column.findIndex((node) => node.id === current.id);
      const next = column[index + dir];
      if (!next) return;
      focusNode(ordered.findIndex((node) => node.id === next.id));
      return;
    }
    const dir = event.key === "ArrowRight" ? 1 : -1;
    const columnNodes = ordered.filter((node) => node.column === current.column + dir);
    if (columnNodes.length === 0) return;
    const nearest = columnNodes.reduce((best, node) =>
      Math.abs(node.row - current.row) < Math.abs(best.row - current.row) ? node : best
    );
    focusNode(ordered.findIndex((node) => node.id === nearest.id));
  };

  const drilledEdge = drill?.kind === "edge" ? model.edges.find((edge) => edge.id === drill.edgeId) : undefined;
  const drilledType = drill?.kind === "type" ? space.types.find((typeDef) => typeDef.key === drill.typeKey) : undefined;

  return (
    <section
      className="ou-card og-card"
      id={anchored ? "ontology-graph" : undefined}
      data-graph-root={anchored ? "openui" : "shell"}
      aria-label={title || `${space.name} ontology graph`}
    >
      <div className="ou-card-header wrap">
        <div className="ou-card-title-group">
          <Network size={16} className="icon-accent" />
          <h3>{title || `${space.name} graph`}</h3>
        </div>
        <div className="og-legend" aria-hidden="true">
          <span><i className="og-swatch relation" /> Relation</span>
          <span><i className="og-swatch provenance" /> Derived from</span>
          <span><i className="og-swatch attention" /> Needs attention</span>
        </div>
      </div>

      <div className="og-type-row" role="toolbar" aria-label="Filter the graph by type">
        <button
          type="button"
          className={`og-filter ${!focusTypeKey ? "is-on" : ""}`}
          aria-pressed={!focusTypeKey}
          onClick={() => onFocusType(null)}
        >
          All types
        </button>
        {space.types.map((typeDef) => {
          const node = model.nodes.find((item) => item.kind === "type" && item.typeKey === typeDef.key);
          return (
            <button
              key={typeDef.key}
              type="button"
              className={`og-filter ${focusTypeKey === typeDef.key ? "is-on" : ""}`}
              aria-pressed={focusTypeKey === typeDef.key}
              onClick={() => {
                onFocusType(focusTypeKey === typeDef.key ? null : typeDef.key);
                setDrill({ kind: "type", typeKey: typeDef.key });
              }}
            >
              {typeDef.name}
              {(node?.attentionCount ?? 0) > 0 && <span className="og-filter-count">{node?.attentionCount}</span>}
            </button>
          );
        })}
      </div>

      {model.recordCount === 0 ? (
        <div className="state-panel" role="status">
          <AlertTriangle size={16} />
          <strong>No records in {space.name} yet</strong>
          <p>Types are already here. Add a record, derive one, or apply a schema proposal and the links will draw themselves.</p>
        </div>
      ) : (
        <div className="og-scroll">
          <div
            ref={stageRef}
            className="og-stage"
            data-graph-stage
            style={{ width: size.width, height: size.height }}
            tabIndex={0}
            aria-describedby="og-help"
            onKeyDown={onKeyDown}
          >
            <p id="og-help" className="sr-only">
              Arrow keys move between types and records. Enter inspects the focused object. Link buttons open the relationship.
            </p>
            <svg className="og-svg" width={size.width} height={size.height} aria-hidden="true">
              {model.edges.map((edge) => {
                const from = byId.get(edge.fromId);
                const to = byId.get(edge.toId);
                if (!from || !to) return null;
                const geometry = curve(from, to);
                const selected = drill?.kind === "edge" && drill.edgeId === edge.id;
                const touched =
                  selected ||
                  (drill?.kind === "entity" &&
                    (edge.fromId === `entity:${drill.entityId}` || edge.toId === `entity:${drill.entityId}`));
                return (
                  <g key={edge.id}>
                    <path
                      d={geometry.d}
                      className={`og-edge ${edge.kind} ${touched ? "is-hot" : ""} ${selected ? "is-selected" : ""}`}
                    />
                    <path
                      d={geometry.d}
                      className="og-edge-hit"
                      onClick={() => setDrill({ kind: "edge", edgeId: edge.id })}
                    >
                      <title>{`${edge.label}: ${from.label} to ${to.label}`}</title>
                    </path>
                  </g>
                );
              })}
            </svg>

            {model.nodes.map((node) => {
              const frame = nodeFrame(node);
              const selected =
                (node.kind === "entity" && node.entityId === selectedEntityId) ||
                (drill?.kind === "type" && node.kind === "type" && node.typeKey === drill.typeKey) ||
                (drill?.kind === "entity" && node.entityId === drill.entityId);
              if (node.kind === "type") {
                return (
                  <button
                    key={node.id}
                    type="button"
                    data-node-id={node.id}
                    className={`og-node og-type ${selected ? "is-selected" : ""} ${focusTypeKey === node.typeKey ? "is-focus" : ""}`}
                    style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}
                    aria-label={`Focus type ${node.label}`}
                    onClick={() => activate(node)}
                  >
                    <span className="og-kicker">Type</span>
                    <span className="og-title">{node.label}</span>
                    <span className="og-meta">
                      {node.entityCount ?? 0} records
                      {(node.attentionCount ?? 0) > 0 ? ` · ${node.attentionCount} need attention` : ""}
                    </span>
                  </button>
                );
              }
              const attention = node.attention;
              return (
                <button
                  key={node.id}
                  type="button"
                  data-node-id={node.id}
                  data-testid={node.entityId ? `og-node-${node.entityId}` : undefined}
                  className={`og-node og-entity attn-${attention?.tone ?? "neutral"} ${selected ? "is-selected" : ""}`}
                  style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}
                  aria-label={`Inspect ${node.label}`}
                  title={node.label}
                  onClick={() => activate(node)}
                >
                  <span className="og-kicker">{node.typeName}</span>
                  <span className="og-title">{node.label}</span>
                  <span className="og-meta">
                    {attention?.needsAttention && <span className="og-attn">Needs attention</span>}
                    <span>{attention?.detail ?? attention?.label}</span>
                  </span>
                </button>
              );
            })}

          </div>
        </div>
      )}

      {model.recordCount > 0 && (
        <div className="og-stack">
          {space.types.map((typeDef) => {
            const records = model.nodes.filter((node) => node.kind === "entity" && node.typeKey === typeDef.key);
            const typeNode = model.nodes.find((node) => node.kind === "type" && node.typeKey === typeDef.key);
            return (
              <div key={typeDef.key} className="og-stack-group">
                <button
                  type="button"
                  className={`og-node og-type ${focusTypeKey === typeDef.key ? "is-focus" : ""}`}
                  onClick={() => activate(typeNode ?? {
                    id: `type:${typeDef.key}`,
                    kind: "type",
                    label: typeDef.name,
                    typeKey: typeDef.key,
                    typeName: typeDef.name,
                    column: 0,
                    row: 0,
                  })}
                >
                  <span className="og-kicker">Type</span>
                  <span className="og-title">{typeDef.name}</span>
                  <span className="og-meta">{typeNode?.entityCount ?? 0} records</span>
                </button>
                {records.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    className={`og-node og-entity attn-${node.attention?.tone ?? "neutral"} ${node.entityId === selectedEntityId ? "is-selected" : ""}`}
                    aria-label={`Inspect ${node.label}`}
                    onClick={() => activate(node)}
                  >
                    <span className="og-kicker">{node.typeName}</span>
                    <span className="og-title">{node.label}</span>
                    <span className="og-meta">{node.attention?.needsAttention ? "Needs attention · " : ""}{node.attention?.detail}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {model.edges.length > 0 && (
        <div className="og-link-row" aria-label="Links">
          {model.edges.map((edge) => {
            const from = byId.get(edge.fromId);
            const to = byId.get(edge.toId);
            if (!from || !to) return null;
            const selected = drill?.kind === "edge" && drill.edgeId === edge.id;
            return (
              <button
                key={edge.id}
                type="button"
                className={`og-edge-chip ${edge.kind} ${selected ? "is-selected" : ""}`}
                aria-label={`Link ${edge.label}: ${from.label} to ${to.label}`}
                onClick={() => setDrill({ kind: "edge", edgeId: edge.id })}
              >
                <span>{from.label}</span>
                <span className="og-edge-kind">{edge.label}</span>
                <span>{to.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {model.hiddenEntityCount > 0 && (
        <p className="og-hidden">Showing the most urgent records. {model.hiddenEntityCount} more are hidden.</p>
      )}
      {model.focusTypeKey && (
        <p className="og-hidden">
          Showing {space.types.find((typeDef) => typeDef.key === model.focusTypeKey)?.name} and the records linked to it.
        </p>
      )}

      <div className="og-drill" aria-live="polite">
        {drill?.kind === "entity" && (
          <EntityDrill
            space={space}
            entityId={drill.entityId}
            now={now}
            onSelectEntity={(entityId) => {
              setDrill({ kind: "entity", entityId });
              onSelectEntity(entityId);
            }}
            onTransition={onTransition}
          />
        )}
        {drill?.kind === "edge" && drilledEdge && (
          <EdgeDrill
            edge={drilledEdge}
            from={byId.get(drilledEdge.fromId)}
            to={byId.get(drilledEdge.toId)}
            onSelectEntity={(entityId) => {
              setDrill({ kind: "entity", entityId });
              onSelectEntity(entityId);
            }}
          />
        )}
        {drill?.kind === "type" && drilledType && (
          <div className="og-drill-body">
            <div className="og-drill-head">
              <span className="ou-type-tag">Type</span>
              <strong>{drilledType.name}</strong>
            </div>
            <p className="muted-sm">
              {drilledType.flow?.length
                ? `Lifecycle: ${drilledType.flow.map((stage) => stage.name).join(" → ")}`
                : "This type has no lifecycle. Records stay as linked notes."}
            </p>
            <div className="og-rel-row">
              {space.entities
                .filter((entity) => entity.type === drilledType.key)
                .slice(0, 8)
                .map((entity) => (
                  <button
                    key={entity.id}
                    type="button"
                    className="og-rel"
                    onClick={() => {
                      setDrill({ kind: "entity", entityId: entity.id });
                      onSelectEntity(entity.id);
                    }}
                  >
                    <span className="og-rel-label">{entity.status ?? "Record"}</span>
                    {entity.title}
                  </button>
                ))}
            </div>
          </div>
        )}
        {!drill && model.recordCount > 0 && (
          <div className="state-panel compact">
            <GitBranch size={15} />
            <strong>Click any type, record, or link</strong>
            <p>Derived phase and needs-attention open here, with the legal next lifecycle step.</p>
          </div>
        )}
      </div>
    </section>
  );
};

const EntityDrill: React.FC<{
  space: Space;
  entityId: string;
  now?: Date;
  onSelectEntity: (entityId: string) => void;
  onTransition: (entityId: string, toStatus: string) => void;
}> = ({ space, entityId, now, onSelectEntity, onTransition }) => {
  const world = openWorld(space);
  const entity = world.entity(entityId);
  if (!entity) {
    return (
      <div className="state-panel compact" role="status">
        <AlertTriangle size={15} />
        <strong>That record is no longer in this space</strong>
        <p>It may have been deleted. Pick another node to continue.</p>
      </div>
    );
  }
  const typeDef = world.typeOf(entity);
  const attention = world.dueConcerns(now).find((item) => item.entity.id === entity.id);
  const moves = typeDef ? allowedMoves(typeDef, entity.status) : [];
  const forward = typeDef ? nextStage(typeDef, entity.status) : undefined;
  const related = relatedObjects(space, entity.id, now);
  const phase = typeDef ? (entity.status ? typeDef.flow?.find((stage) => stage.name === entity.status)?.phase : undefined) : undefined;

  return (
    <div className="og-drill-body">
      <div className="og-drill-head">
        <span className="ou-type-tag">{typeDef?.name ?? entity.type}</span>
        <strong>{entity.title}</strong>
        {entity.status && <span className={`badge badge-${phase ?? "neutral"}`}>{entity.status}</span>}
        {attention ? (
          <span className={`badge ${attention.tone === "danger" ? "badge-danger" : "badge-caution"}`}>
            Needs attention · {attention.badgeText}
          </span>
        ) : (
          <span className="badge badge-neutral">{phase === "done" ? "Done" : phase === "dropped" ? "Dropped" : phase ? "On track" : "No lifecycle"}</span>
        )}
      </div>

      {typeDef?.flow && typeDef.flow.length > 0 && (
        <div className="og-moves">
          <span className="og-moves-label">Lifecycle</span>
          {typeDef.flow.map((stage) => {
            const current = entity.status === stage.name;
            const legal = moves.includes(stage.name);
            return (
              <button
                key={stage.name}
                type="button"
                disabled={current}
                className={`btn-xs ${current || stage.name === forward ? "btn-primary" : legal ? "btn-secondary" : "og-illegal"}`}
                aria-label={
                  current
                    ? `${entity.title} is ${stage.name}`
                    : legal
                      ? `Move ${entity.title} to ${stage.name}`
                      : `Illegal jump: move ${entity.title} to ${stage.name}`
                }
                onClick={() => {
                  if (!current) onTransition(entity.id, stage.name);
                }}
              >
                {stage.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="og-rel-row">
        {related.length === 0 && <p className="muted-sm">No links yet. Derive a record or connect a relation.</p>}
        {related.map((item) => {
          return (
            <button
              key={`${item.direction}:${item.label}:${item.entityId}`}
              type="button"
              className={`og-rel ${item.attention.needsAttention ? "is-attention" : ""}`}
              disabled={item.missing}
              onClick={() => {
                if (!item.missing) onSelectEntity(item.entityId);
              }}
            >
              <span className="og-rel-label">
                {item.direction === "out" ? item.label : `← ${item.label}`}
              </span>
              {item.title}
              {item.attention.needsAttention && <span className="og-attn">Needs attention</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const EdgeDrill: React.FC<{
  edge: GraphEdge;
  from?: GraphNode;
  to?: GraphNode;
  onSelectEntity: (entityId: string) => void;
}> = ({ edge, from, to, onSelectEntity }) => {
  return (
    <div className="og-drill-body">
      <div className="og-drill-head">
        <span className="ou-type-tag">{edge.kind === "provenance" ? "Provenance" : "Relation"}</span>
        <strong>{edge.label}</strong>
      </div>
      <p className="muted-sm">
        {edge.kind === "provenance"
          ? "Immutable origin. Deleting the source cleans the relation, not this provenance id."
          : "Stored on the source record. The other side is a backlink computed at read time."}
      </p>
      <div className="og-rel-row">
        {from?.entityId && (
          <button type="button" className="og-rel" onClick={() => onSelectEntity(from.entityId!)}>
            <span className="og-rel-label">From · {from.typeName}</span>
            {from.label}
          </button>
        )}
        {to?.entityId && (
          <button type="button" className="og-rel" onClick={() => onSelectEntity(to.entityId!)}>
            <span className="og-rel-label">To · {to.typeName}</span>
            {to.label}
          </button>
        )}
      </div>
    </div>
  );
};
