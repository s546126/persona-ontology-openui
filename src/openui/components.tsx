import React, { useMemo, useState } from "react";
import { defineComponent, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { z } from "zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  GitBranch,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Rss,
  Search,
  Sparkles,
  Table2,
  Trash2,
  TrendingUp,
  XCircle,
} from "lucide-react";
import {
  VIEW_KINDS,
  allowedMoves,
  allDueConcerns,
  nextStage,
  openWorld,
  phaseOfStatus,
  prevStage,
  queryEntities,
  type Entity,
  type Phase,
  type Prop,
  type SchemaProposal,
  type Space,
  type TypeDef,
  type ViewKind,
} from "../kernel";
import { useOntology } from "./context";

function phaseBadgeClass(phase: Phase | undefined): string {
  switch (phase) {
    case "todo":
      return "badge badge-todo";
    case "doing":
      return "badge badge-doing";
    case "done":
      return "badge badge-done";
    case "dropped":
      return "badge badge-dropped";
    default:
      return "badge badge-neutral";
  }
}

function resolveSpace(spaces: Space[], requestedId: string | undefined, fallbackId: string): Space | undefined {
  if (requestedId) {
    const exact = spaces.find(
      (s) => s.id === requestedId || s.name.toLowerCase() === requestedId.toLowerCase()
    );
    if (exact) return exact;
  }
  return spaces.find((s) => s.id === fallbackId) ?? spaces[0];
}

function resolveType(space: Space | undefined, typeKey: string | undefined): TypeDef | undefined {
  if (!space) return undefined;
  if (typeKey) {
    const exact = space.types.find(
      (t) => t.key === typeKey || t.name.toLowerCase() === typeKey.toLowerCase()
    );
    if (exact) return exact;
  }
  return space.types[0];
}

// ─── 1. Workbench (Root Container) ───────────────────────────────────────────

export const WorkbenchComponent = defineComponent({
  name: "Workbench",
  description:
    "Root interactive ontology workbench container. Composes OntologyOverview, LifecycleBoard, EntityTable, EntityInspector, SchemaProposalCard, DeriveWorkflowCard, and ProgressChart.",
  props: z.object({
    title: z.string().describe("Workbench headline"),
    subtitle: z.string().optional().describe("Short context subtitle"),
    children: z.array(z.any()).optional().describe("Child OpenUI ontology components"),
  }),
  component: ({ props, renderNode }) => {
    const isStreaming = useIsStreaming();
    return (
      <div className="ou-workbench">
        <div className="ou-workbench-header">
          <div>
            <div className="ou-workbench-title-row">
              <h2>{props.title || "Ontology Workbench"}</h2>
              {isStreaming && (
                <span className="ou-stream-pill">
                  <span className="pulse-dot" />
                  Streaming OpenUI Lang
                </span>
              )}
            </div>
            {props.subtitle && <p className="ou-workbench-sub">{props.subtitle}</p>}
          </div>
        </div>
        <div className="ou-workbench-body">
          {Array.isArray(props.children) && props.children.length > 0 ? (
            props.children.map((child, idx) => (
              <React.Fragment key={idx}>{renderNode(child)}</React.Fragment>
            ))
          ) : props.children ? (
            renderNode(props.children)
          ) : isStreaming ? (
            <div className="state-panel" role="status">
              <span className="pulse-dot" />
              <strong>Streaming the workbench</strong>
              <p>OpenUI Lang is arriving token by token. Sections appear as soon as they parse.</p>
            </div>
          ) : (
            <div className="state-panel">
              <strong>This workbench is empty</strong>
              <p>Ask for a board, a radar, or a schema change and a view will stream in here.</p>
            </div>
          )}
        </div>
      </div>
    );
  },
});

// ─── 2. OntologyOverview (Metrics + 7-Day Due-Soon Radar) ────────────────────

export const OntologyOverviewComponent = defineComponent({
  name: "OntologyOverview",
  description:
    "Displays high-level ontology KPIs (spaces, types, entities, completion rate) and the 7-day Due-Soon Radar with one-click advance and inspect actions.",
  props: z.object({
    spaceId: z.string().optional().describe("Target space id or 'all' for cross-space radar"),
    showRadar: z.boolean().optional().describe("Whether to display the 7-day Due-Soon Radar"),
    headline: z.string().optional().describe("Optional section heading"),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const trigger = useTriggerAction();
    const isAll = props.spaceId === "all";
    const space = isAll ? undefined : resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);

    const concerns = useMemo(() => {
      if (isAll || !space) return allDueConcerns(onto.base);
      return openWorld(space).dueConcerns();
    }, [onto.base, isAll, space]);

    const stats = useMemo(() => {
      const spacesToCount = isAll || !space ? onto.base.spaces : [space];
      let totalEntities = 0;
      let totalTypes = 0;
      let lifecycleOpen = 0;
      let lifecycleDone = 0;
      let totalLinks = 0;

      for (const sp of spacesToCount) {
        totalTypes += sp.types.length;
        totalEntities += sp.entities.length;
        const w = openWorld(sp);
        for (const e of sp.entities) {
          totalLinks += w.outgoingLinks(e.id).length;
          const t = w.typeOf(e);
          if (!t?.flow?.length) continue;
          const ph = phaseOfStatus(t, e.status);
          if (ph === "done") lifecycleDone++;
          else if (ph === "todo" || ph === "doing") lifecycleOpen++;
        }
      }
      const denom = lifecycleOpen + lifecycleDone;
      const completionPct = denom > 0 ? Math.round((lifecycleDone / denom) * 100) : 0;
      return { totalEntities, totalTypes, lifecycleOpen, lifecycleDone, completionPct, totalLinks };
    }, [onto.base, isAll, space]);

    const overdueCount = concerns.filter((c) => c.overdue).length;
    const showRadar = props.showRadar !== false;

    return (
      <section className="ou-card">
        <div className="ou-card-header">
          <div className="ou-card-title-group">
            <Layers size={16} className="icon-accent" />
            <h3>{props.headline || (isAll ? "Global Ontology Overview" : `${space?.name ?? "Space"} Overview`)}</h3>
          </div>
          <span className="ou-meta-chip">
            {isAll ? `${onto.base.spaces.length} Spaces` : `${stats.totalTypes} Types`}
          </span>
        </div>

        <div className="ou-kpi-grid">
          <div className="ou-kpi">
            <span className="ou-kpi-label">Records</span>
            <strong className="ou-kpi-value">{stats.totalEntities}</strong>
          </div>
          <div className="ou-kpi">
            <span className="ou-kpi-label">Active / Open</span>
            <strong className="ou-kpi-value">{stats.lifecycleOpen}</strong>
          </div>
          <div className="ou-kpi">
            <span className="ou-kpi-label">Completion</span>
            <strong className="ou-kpi-value">{stats.completionPct}%</strong>
          </div>
          <div className="ou-kpi">
            <span className="ou-kpi-label">Graph Links</span>
            <strong className="ou-kpi-value">{stats.totalLinks}</strong>
          </div>
          <div className={`ou-kpi ${overdueCount > 0 ? "ou-kpi-danger" : concerns.length > 0 ? "ou-kpi-caution" : ""}`}>
            <span className="ou-kpi-label">Due ≤ 7 Days</span>
            <strong className="ou-kpi-value">{concerns.length}</strong>
          </div>
        </div>

        {showRadar && (
          <div className="ou-radar-box">
            <div className="ou-radar-header">
              <span className="ou-radar-title">
                <Clock size={14} />
                Needs Attention · 7-Day Due-Soon Radar
              </span>
              <span className="ou-radar-sub">
                {overdueCount > 0
                  ? `${overdueCount} overdue · ${concerns.length - overdueCount} due within 7 days`
                  : concerns.length > 0
                    ? `${concerns.length} due within 7 days`
                    : "All clear — no open records due within 7 days"}
              </span>
            </div>

            {concerns.length > 0 && (
              <div className="ou-radar-list">
                {concerns.slice(0, 6).map((cn) => {
                  const nxt = nextStage(cn.type, cn.entity.status);
                  return (
                    <div key={cn.entity.id} className="ou-radar-row">
                      <button
                        type="button"
                        className="ou-radar-main"
                        onClick={() => {
                          onto.setActiveSpaceId(cn.spaceId);
                          onto.selectEntity(cn.entity.id);
                          trigger("Inspect record", undefined, {
                            type: "InspectEntity",
                            params: { spaceId: cn.spaceId, entityId: cn.entity.id },
                          });
                        }}
                      >
                        <span className={`badge ${cn.tone === "danger" ? "badge-danger" : "badge-caution"}`}>
                          {cn.badgeText}
                        </span>
                        <span className="ou-radar-entity">{cn.entity.title}</span>
                        <span className="ou-radar-meta">
                          {isAll ? `${cn.spaceName} · ` : ""}
                          {cn.type.name} · {cn.entity.status} · {cn.prop.name} {cn.date}
                        </span>
                      </button>
                      {nxt && (
                        <button
                          type="button"
                          className="btn-xs btn-primary"
                          title={`Advance one step to ${nxt}`}
                          onClick={() => {
                            onto.transition(cn.spaceId, cn.entity.id, nxt);
                            trigger(`Advance to ${nxt}`, undefined, {
                              type: "TransitionEntity",
                              params: { spaceId: cn.spaceId, entityId: cn.entity.id, toStatus: nxt },
                            });
                          }}
                        >
                          → {nxt}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    );
  },
});

// ─── View Switcher Helper (board / table / list / progress / feed) ───────────

const ViewSwitcher: React.FC<{
  current: ViewKind;
  onChange: (v: ViewKind) => void;
}> = ({ current, onChange }) => {
  const icons: Record<ViewKind, React.ReactNode> = {
    board: <LayoutGrid size={13} />,
    table: <Table2 size={13} />,
    list: <List size={13} />,
    progress: <TrendingUp size={13} />,
    feed: <Rss size={13} />,
  };
  return (
    <div className="ou-view-switcher" role="tablist" aria-label="View mode">
      {VIEW_KINDS.map((vk) => (
        <button
          key={vk}
          type="button"
          role="tab"
          aria-selected={current === vk}
          className={`ou-view-tab ${current === vk ? "active" : ""}`}
          onClick={() => onChange(vk)}
        >
          {icons[vk]}
          <span>{vk}</span>
        </button>
      ))}
    </div>
  );
};

// ─── 3. LifecycleBoard (Kanban with single-step transitions + 5-view switch) ─

export const LifecycleBoardComponent = defineComponent({
  name: "LifecycleBoard",
  description:
    "Interactive lifecycle board grouped by ordered stages (todo -> doing -> done / dropped). Supports one-click legal single-step transitions, quick add, and 5-mode view switching.",
  props: z.object({
    spaceId: z.string().optional().describe("Space ID"),
    typeKey: z.string().describe("Type key (e.g. 'task', 'goal', 'feature', 'book')"),
    title: z.string().optional().describe("Optional custom heading"),
    initialView: z.enum(["board", "table", "list", "progress", "feed"]).optional(),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const trigger = useTriggerAction();
    const [view, setView] = useState<ViewKind>(props.initialView ?? "board");
    const [newTitle, setNewTitle] = useState("");
    const [adding, setAdding] = useState(false);

    const space = resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);
    const typeDef = resolveType(space, props.typeKey);

    if (!space || !typeDef) {
      return (
        <section className="ou-card">
          <div className="state-panel" role="status">
            <AlertTriangle size={16} />
            <strong>No type matches “{props.typeKey}”</strong>
            <p>Pick a type from the space, or stream a schema proposal that adds it.</p>
          </div>
        </section>
      );
    }

    const world = openWorld(space);
    const entities = queryEntities(space, { typeKey: typeDef.key });
    const stages = typeDef.flow ?? [];

    const handleQuickAdd = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTitle.trim()) return;
      const createdId = onto.createRecord(space.id, typeDef.key, newTitle.trim());
      if (createdId) {
        setNewTitle("");
        setAdding(false);
        onto.selectEntity(createdId);
      }
    };

    const handleTransition = (entity: Entity, target: string) => {
      onto.transition(space.id, entity.id, target);
      trigger(`Move ${entity.title} to ${target}`, undefined, {
        type: "TransitionEntity",
        params: { spaceId: space.id, entityId: entity.id, toStatus: target },
      });
    };

    return (
      <section className="ou-card">
        <div className="ou-card-header wrap">
          <div className="ou-card-title-group">
            <LayoutGrid size={16} className="icon-accent" />
            <h3>{props.title || `${typeDef.name} · Lifecycle Workspace`}</h3>
            <span className="ou-meta-chip">{entities.length} records</span>
          </div>
          <div className="ou-header-actions">
            <ViewSwitcher
              current={view}
              onChange={(v) => {
                setView(v);
                onto.setActiveView(v);
              }}
            />
            <button
              type="button"
              className="btn-xs btn-secondary"
              onClick={() => setAdding((v) => !v)}
            >
              <Plus size={13} /> New {typeDef.name}
            </button>
          </div>
        </div>

        {adding && (
          <form className="ou-quick-add" onSubmit={handleQuickAdd}>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={`New ${typeDef.name} title...`}
              autoFocus
            />
            <button type="submit" className="btn-sm btn-primary">
              Add
            </button>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </form>
        )}

        {view === "board" && stages.length > 0 && (
          <div className="ou-board-grid">
            {stages.map((stage) => {
              const colItems = entities.filter((e) => e.status === stage.name);
              return (
                <div key={stage.name} className={`ou-board-col phase-${stage.phase}`}>
                  <div className="ou-board-col-head">
                    <span className={phaseBadgeClass(stage.phase)}>{stage.name}</span>
                    <span className="ou-col-count">{colItems.length}</span>
                  </div>
                  <div className="ou-board-col-body">
                    {colItems.length === 0 ? (
                      <div className="ou-empty-slot">Empty</div>
                    ) : (
                      colItems.map((entity) => {
                        const prev = prevStage(typeDef, entity.status);
                        const nxt = nextStage(typeDef, entity.status);
                        const moves = allowedMoves(typeDef, entity.status);
                        const dropStage = stages.find((s) => s.phase === "dropped");
                        const restoreStage = stage.phase === "dropped" ? stages.find((s) => s.phase !== "dropped") : undefined;
                        const pills = (typeDef.card?.pills ?? typeDef.props.slice(0, 3).map((p) => p.key)).slice(0, 3);
                        const backlinkCount = world.backlinks(entity.id).length;

                        return (
                          <div
                            key={entity.id}
                            className={`ou-entity-card ${onto.selectedEntityId === entity.id ? "selected" : ""}`}
                          >
                            <button
                              type="button"
                              className="ou-entity-card-title"
                              onClick={() => onto.selectEntity(entity.id)}
                            >
                              <span>{entity.title}</span>
                              <ChevronRight size={14} className="muted-icon" />
                            </button>

                            <div className="ou-pill-row">
                              {pills.map((pk) => {
                                const txt = world.text(entity, pk);
                                if (!txt || txt === "—") return null;
                                return (
                                  <span key={pk} className="ou-pill">
                                    {txt}
                                  </span>
                                );
                              })}
                              {entity.origin && (
                                <span className="ou-pill ou-pill-provenance" title="Derived provenance">
                                  <GitBranch size={11} /> derived
                                </span>
                              )}
                              {backlinkCount > 0 && (
                                <span className="ou-pill ou-pill-link">{backlinkCount} backlinks</span>
                              )}
                            </div>

                            <div className="ou-card-actions">
                              {prev && (
                                <button
                                  type="button"
                                  className="btn-xs btn-ghost"
                                  title={`Step back to ${prev}`}
                                  onClick={() => handleTransition(entity, prev)}
                                >
                                  <ArrowLeft size={12} /> {prev}
                                </button>
                              )}
                              {nxt && (
                                <button
                                  type="button"
                                  className="btn-xs btn-primary"
                                  title={`Advance one step to ${nxt}`}
                                  onClick={() => handleTransition(entity, nxt)}
                                >
                                  {nxt} <ArrowRight size={12} />
                                </button>
                              )}
                              {stage.phase !== "dropped" && dropStage && moves.includes(dropStage.name) && (
                                <button
                                  type="button"
                                  className="btn-xs btn-ghost danger-text"
                                  title={`Move to ${dropStage.name}`}
                                  onClick={() => handleTransition(entity, dropStage.name)}
                                >
                                  <XCircle size={12} />
                                </button>
                              )}
                              {restoreStage && (
                                <button
                                  type="button"
                                  className="btn-xs btn-secondary"
                                  onClick={() => handleTransition(entity, restoreStage.name)}
                                >
                                  <RotateCcw size={12} /> Restore
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {view === "table" && (
          <InlineEntityTable space={space} typeDef={typeDef} entities={entities} />
        )}

        {view === "list" && (
          <div className="ou-list-view">
            {entities.map((e) => (
              <button
                key={e.id}
                type="button"
                className={`ou-list-row ${onto.selectedEntityId === e.id ? "selected" : ""}`}
                onClick={() => onto.selectEntity(e.id)}
              >
                <div className="ou-list-row-left">
                  <span className="ou-list-title">{e.title}</span>
                  {typeDef.card?.lead && world.text(e, typeDef.card.lead) !== "—" && (
                    <span className="ou-list-sub">{world.text(e, typeDef.card.lead)}</span>
                  )}
                </div>
                <div className="ou-list-row-right">
                  {e.status && (
                    <span className={phaseBadgeClass(phaseOfStatus(typeDef, e.status))}>
                      {e.status}
                    </span>
                  )}
                  <ChevronRight size={14} className="muted-icon" />
                </div>
              </button>
            ))}
          </div>
        )}

        {view === "progress" && (
          <div className="ou-progress-list">
            {entities.map((e) => {
              const pct = Math.round((world.progress(e) ?? 0) * 100);
              return (
                <div key={e.id} className="ou-progress-item" onClick={() => onto.selectEntity(e.id)}>
                  <div className="ou-progress-head">
                    <span className="ou-progress-title">{e.title}</span>
                    <span className="ou-progress-meta">
                      {e.status && (
                        <span className={phaseBadgeClass(phaseOfStatus(typeDef, e.status))}>
                          {e.status}
                        </span>
                      )}
                      <strong>{pct}%</strong>
                    </span>
                  </div>
                  <div className="ou-progress-track">
                    <div className="ou-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {view === "feed" && (
          <div className="ou-feed-list">
            {[...entities]
              .sort((a, b) => b.updated.localeCompare(a.updated))
              .map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="ou-feed-row"
                  onClick={() => onto.selectEntity(e.id)}
                >
                  <span className="ou-feed-date">{e.updated.slice(0, 10)}</span>
                  <span className="ou-feed-title">{e.title}</span>
                  {e.status && (
                    <span className={phaseBadgeClass(phaseOfStatus(typeDef, e.status))}>
                      {e.status}
                    </span>
                  )}
                </button>
              ))}
          </div>
        )}
      </section>
    );
  },
});

// Shared table renderer used by both LifecycleBoard(table view) and EntityTableComponent
const InlineEntityTable: React.FC<{
  space: Space;
  typeDef: TypeDef;
  entities: Entity[];
  initialSearch?: string;
}> = ({ space, typeDef, entities, initialSearch = "" }) => {
  const onto = useOntology();
  const world = openWorld(space);
  const [search, setSearch] = useState(initialSearch);
  const [sortBy, setSortBy] = useState<string>("title");
  const [sortDesc, setSortDesc] = useState(false);

  const visibleProps = typeDef.props.slice(0, 7);

  const rows = useMemo(() => {
    return queryEntities(space, {
      typeKey: typeDef.key,
      search,
      sort: [{ by: sortBy, desc: sortDesc }],
    });
  }, [space, typeDef.key, search, sortBy, sortDesc, entities]);

  const numericProps = visibleProps.filter((p) => p.kind === "number" || p.kind === "rollup");

  const toggleSort = (key: string) => {
    if (sortBy === key) setSortDesc((d) => !d);
    else {
      setSortBy(key);
      setSortDesc(false);
    }
  };

  return (
    <div className="ou-table-wrap">
      <div className="ou-table-toolbar">
        <div className="ou-search-box">
          <Search size={13} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Filter ${typeDef.name}s...`}
          />
        </div>
        <span className="ou-meta-chip">{rows.length} rows</span>
      </div>

      <div className="ou-table-scroll">
        <table className="ou-table">
          <thead>
            <tr>
              <th
                tabIndex={0}
                onClick={() => toggleSort("title")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleSort("title");
                  }
                }}
                className="sortable"
              >
                Title {sortBy === "title" ? (sortDesc ? "↓" : "↑") : ""}
              </th>
              {typeDef.flow && typeDef.flow.length > 0 && (
                <th
                  tabIndex={0}
                  onClick={() => toggleSort("status")}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleSort("status");
                    }
                  }}
                  className="sortable"
                >
                  Status {sortBy === "status" ? (sortDesc ? "↓" : "↑") : ""}
                </th>
              )}
              {visibleProps.map((p) => (
                <th
                  key={p.key}
                  tabIndex={0}
                  onClick={() => toggleSort(p.key)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleSort(p.key);
                    }
                  }}
                  className="sortable"
                >
                  <span>{p.name}</span>
                  {p.kind === "rollup" && <span className="rollup-tag">∑</span>}
                  {sortBy === p.key ? (sortDesc ? " ↓" : " ↑") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr
                key={e.id}
                tabIndex={0}
                aria-label={`Inspect ${e.title}`}
                className={onto.selectedEntityId === e.id ? "selected" : ""}
                onClick={() => onto.selectEntity(e.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onto.selectEntity(e.id);
                  }
                }}
              >
                <td className="ou-td-title">{e.title}</td>
                {typeDef.flow && typeDef.flow.length > 0 && (
                  <td>
                    <span className={phaseBadgeClass(phaseOfStatus(typeDef, e.status))}>
                      {e.status}
                    </span>
                  </td>
                )}
                {visibleProps.map((p) => (
                  <td key={p.key} className={p.kind === "rollup" ? "ou-td-rollup" : ""}>
                    {world.text(e, p.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {numericProps.length > 0 && rows.length > 0 && (
            <tfoot>
              <tr>
                <td>Summary ({rows.length})</td>
                {typeDef.flow && typeDef.flow.length > 0 && <td />}
                {visibleProps.map((p) => {
                  if (p.kind === "number") {
                    const sum = world.aggregate(rows, "sum", p.key);
                    const avg = world.aggregate(rows, "avg", p.key);
                    return (
                      <td key={p.key} className="ou-td-summary">
                        {sum !== undefined
                          ? `Σ ${Number.isInteger(sum) ? sum : sum.toFixed(1)}${p.unit ? ` ${p.unit}` : ""}`
                          : "—"}
                        {avg !== undefined && (
                          <span className="muted-sm"> (avg {avg.toFixed(1)})</span>
                        )}
                      </td>
                    );
                  }
                  if (p.kind === "rollup") {
                    if (p.op === "percent_done") {
                      const vals = rows
                        .map((r) => world.value(r, p.key))
                        .filter((v): v is number => typeof v === "number");
                      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : undefined;
                      return (
                        <td key={p.key} className="ou-td-summary">
                          {avg !== undefined ? `Avg ${Math.round(avg * 100)}%` : "—"}
                        </td>
                      );
                    }
                    const vals = rows
                      .map((r) => world.value(r, p.key))
                      .filter((v): v is number => typeof v === "number");
                    const sum = vals.length ? vals.reduce((a, b) => a + b, 0) : undefined;
                    return (
                      <td key={p.key} className="ou-td-summary">
                        {sum !== undefined
                          ? `Σ ${Number.isInteger(sum) ? sum : sum.toFixed(1)}${p.unit ? ` ${p.unit}` : ""}`
                          : "—"}
                      </td>
                    );
                  }
                  return <td key={p.key} />;
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};

// ─── 4. EntityTable (Filterable, sortable table with live Rollup totals) ─────

export const EntityTableComponent = defineComponent({
  name: "EntityTable",
  description:
    "Filterable and sortable entity table displaying all declared properties and live computed Rollup summaries.",
  props: z.object({
    spaceId: z.string().optional().describe("Space ID"),
    typeKey: z.string().describe("Type key to display"),
    title: z.string().optional().describe("Optional table heading"),
    filterQuery: z.string().optional().describe("Optional initial filter string"),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const space = resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);
    const typeDef = resolveType(space, props.typeKey);

    if (!space || !typeDef) {
      return (
        <section className="ou-card">
          <p className="muted">Type "{props.typeKey}" not found.</p>
        </section>
      );
    }

    const entities = queryEntities(space, { typeKey: typeDef.key });

    return (
      <section className="ou-card">
        <div className="ou-card-header">
          <div className="ou-card-title-group">
            <Table2 size={16} className="icon-accent" />
            <h3>{props.title || `${typeDef.name} Table`}</h3>
          </div>
          <span className="ou-meta-chip">{space.name}</span>
        </div>
        <InlineEntityTable
          space={space}
          typeDef={typeDef}
          entities={entities}
          initialSearch={props.filterQuery}
        />
      </section>
    );
  },
});

// ─── 5. EntityInspector (Inline editing + Bidirectional Backlinks + Provenance) ─

export const EntityInspectorComponent = defineComponent({
  name: "EntityInspector",
  description:
    "Interactive inspector for a single entity: edits all 8 property kinds, enforces single-step lifecycle transitions, navigates bidirectional backlinks, and visualizes Derive provenance.",
  props: z.object({
    spaceId: z.string().optional().describe("Space ID"),
    entityId: z.string().optional().describe("Entity ID to inspect (defaults to currently selected entity)"),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const trigger = useTriggerAction();
    const space = resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);
    if (!space) return null;

    const world = openWorld(space);
    const entity =
      (props.entityId ? world.entity(props.entityId) : undefined) ??
      (onto.selectedEntityId ? world.entity(onto.selectedEntityId) : undefined) ??
      space.entities[0];

    if (!entity) {
      return (
        <section className="ou-card">
          <div className="state-panel">
            <GitBranch size={16} />
            <strong>Nothing selected</strong>
            <p>Choose a record from the graph, board, or radar to inspect its phase, links, and provenance.</p>
          </div>
        </section>
      );
    }

    const typeDef = world.typeOf(entity);
    if (!typeDef) return null;

    const moves = allowedMoves(typeDef, entity.status);
    const backlinks = world.backlinks(entity.id);
    const origin = world.originEntity(entity);
    const derivedChildren = world.derivedChildren(entity.id);
    const otherTypes = space.types.filter((t) => t.key !== typeDef.key);

    const renderPropEditor = (p: Prop) => {
      const val = world.value(entity, p.key);

      if (p.kind === "rollup") {
        return (
          <div className="ou-prop-readonly">
            <span className="ou-rollup-val">{world.text(entity, p.key)}</span>
            <span className="ou-rollup-formula">
              {p.op}({p.via}
              {p.of ? `.${p.of}` : ""})
            </span>
          </div>
        );
      }

      if (p.kind === "boolean") {
        return (
          <label className="ou-switch">
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => onto.updateField(space.id, entity.id, p.key, e.target.checked)}
            />
            <span>{val ? "Yes" : "No"}</span>
          </label>
        );
      }

      if (p.kind === "enum") {
        return (
          <select
            className="ou-input"
            value={typeof val === "string" ? val : ""}
            onChange={(e) => onto.updateField(space.id, entity.id, p.key, e.target.value || null)}
          >
            <option value="">— Unset —</option>
            {(p.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );
      }

      if (p.kind === "relation") {
        const candidates = space.entities.filter((c) => c.type === p.target && c.id !== entity.id);
        const currentIds = Array.isArray(val) ? (val as string[]) : [];

        return (
          <div className="ou-rel-editor">
            <div className="ou-rel-chips">
              {currentIds.map((tid) => (
                <span key={tid} className="ou-rel-chip">
                  <button
                    type="button"
                    className="ou-link-btn"
                    onClick={() => onto.selectEntity(tid)}
                  >
                    {world.titleOf(tid)}
                  </button>
                  <button
                    type="button"
                    className="ou-chip-x"
                    aria-label="Unlink"
                    onClick={() => {
                      const next = currentIds.filter((x) => x !== tid);
                      onto.updateField(space.id, entity.id, p.key, next.length ? next : null);
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <select
              className="ou-input"
              value=""
              onChange={(e) => {
                const chosen = e.target.value;
                if (!chosen) return;
                const next = p.many ? Array.from(new Set([...currentIds, chosen])) : [chosen];
                onto.updateField(space.id, entity.id, p.key, next);
              }}
            >
              <option value="">+ Link {p.target}...</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        );
      }

      if (p.kind === "date") {
        return (
          <input
            type="date"
            className="ou-input"
            value={typeof val === "string" ? val : ""}
            onChange={(e) => onto.updateField(space.id, entity.id, p.key, e.target.value || null)}
          />
        );
      }

      if (p.kind === "number") {
        return (
          <div className="ou-num-wrap">
            <input
              type="number"
              className="ou-input"
              defaultValue={typeof val === "number" ? val : ""}
              key={`${entity.id}:${p.key}:${val}`}
              onBlur={(e) => {
                const v = e.target.value.trim();
                onto.updateField(space.id, entity.id, p.key, v === "" ? null : Number(v));
              }}
            />
            {p.unit && <span className="ou-unit">{p.unit}</span>}
          </div>
        );
      }

      if (p.kind === "url") {
        return (
          <div className="ou-url-wrap">
            <input
              type="url"
              className="ou-input"
              defaultValue={typeof val === "string" ? val : ""}
              key={`${entity.id}:${p.key}:${val}`}
              placeholder="https://..."
              onBlur={(e) => {
                const v = e.target.value.trim();
                onto.updateField(space.id, entity.id, p.key, v === "" ? null : v);
              }}
            />
            {typeof val === "string" && (
              <a href={val} target="_blank" rel="noreferrer" className="btn-xs btn-ghost">
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        );
      }

      return (
        <input
          type="text"
          className="ou-input"
          defaultValue={typeof val === "string" ? val : ""}
          key={`${entity.id}:${p.key}:${val}`}
          onBlur={(e) => onto.updateField(space.id, entity.id, p.key, e.target.value || null)}
        />
      );
    };

    return (
      <section className="ou-card ou-inspector">
        <div className="ou-card-header wrap">
          <div className="ou-card-title-group">
            <span className="ou-type-tag">{typeDef.name}</span>
            <input
              className="ou-title-input"
              defaultValue={entity.title}
              key={`${entity.id}:title:${entity.title}`}
              onBlur={(e) => {
                if (e.target.value.trim() && e.target.value.trim() !== entity.title) {
                  onto.updateTitle(space.id, entity.id, e.target.value.trim());
                }
              }}
            />
          </div>
          <button
            type="button"
            className="btn-xs btn-ghost danger-text"
            title="Delete record (cleans up all relation references)"
            onClick={() => {
              onto.removeEntity(space.id, entity.id);
              trigger("Delete entity", undefined, {
                type: "DeleteEntity",
                params: { spaceId: space.id, entityId: entity.id },
              });
            }}
          >
            <Trash2 size={13} /> Delete
          </button>
        </div>

        {/* Lifecycle transition bar (demonstrates single-step guardrail!) */}
        {typeDef.flow && typeDef.flow.length > 0 && (
          <div className="ou-flow-bar">
            <span className="ou-flow-label">Lifecycle:</span>
            <div className="ou-flow-stages">
              {typeDef.flow.map((st) => {
                const isCurrent = entity.status === st.name;
                const isLegal = moves.includes(st.name);
                return (
                  <button
                    key={st.name}
                    type="button"
                    className={`ou-stage-btn ${isCurrent ? "current" : isLegal ? "legal" : "illegal"}`}
                    title={
                      isCurrent
                        ? "Current stage"
                        : isLegal
                          ? `Valid transition → ${st.name}`
                          : `Illegal jump from ${entity.status} (click to verify kernel guardrail)`
                    }
                    onClick={() => {
                      if (!isCurrent) {
                        onto.transition(space.id, entity.id, st.name);
                      }
                    }}
                  >
                    {st.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Properties Grid */}
        <div className="ou-props-grid">
          {typeDef.props.map((p) => (
            <div key={p.key} className="ou-prop-row">
              <div className="ou-prop-label">
                <span>{p.name}</span>
                <span className="ou-kind-tag">{p.kind}</span>
              </div>
              <div className="ou-prop-control">{renderPropEditor(p)}</div>
            </div>
          ))}
        </div>

        {/* Provenance & Bidirectional Backlinks */}
        <div className="ou-graph-section">
          <div className="ou-graph-col">
            <h4>
              <GitBranch size={13} /> Derive Provenance
            </h4>
            {origin ? (
              <div className="ou-prov-row">
                <span className="muted-sm">Derived from:</span>
                {origin.entity ? (
                  <button
                    type="button"
                    className="ou-link-btn"
                    onClick={() => onto.selectEntity(origin.entity!.id)}
                  >
                    {origin.entity.title}
                  </button>
                ) : (
                  <span className="muted-sm">(Deleted origin {origin.id})</span>
                )}
              </div>
            ) : (
              <p className="muted-sm">Root record (not derived).</p>
            )}

            {derivedChildren.length > 0 && (
              <div className="ou-prov-children">
                <span className="muted-sm">Derived into:</span>
                <div className="ou-rel-chips">
                  {derivedChildren.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      className="ou-rel-chip ou-link-btn"
                      onClick={() => onto.selectEntity(child.id)}
                    >
                      {child.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {otherTypes.length > 0 && (
              <div className="ou-derive-quick">
                <span className="muted-sm">Derive new:</span>
                {otherTypes.slice(0, 3).map((ot) => (
                  <button
                    key={ot.key}
                    type="button"
                    className="btn-xs btn-secondary"
                    onClick={() => {
                      const newId = onto.derive(space.id, entity.id, ot.key);
                      if (newId) {
                        onto.selectEntity(newId);
                        trigger(`Derive ${ot.name}`, undefined, {
                          type: "DeriveEntity",
                          params: { spaceId: space.id, sourceEntityId: entity.id, targetTypeKey: ot.key },
                        });
                      }
                    }}
                  >
                    + {ot.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ou-graph-col">
            <h4>Bidirectional Backlinks ({backlinks.filter((l) => !l.isProvenance).length})</h4>
            {backlinks.filter((l) => !l.isProvenance).length === 0 ? (
              <p className="muted-sm">No incoming relation backlinks yet.</p>
            ) : (
              <div className="ou-backlinks-list">
                {backlinks
                  .filter((l) => !l.isProvenance)
                  .map((l, idx) => (
                    <button
                      key={`${l.from}-${l.prop}-${idx}`}
                      type="button"
                      className="ou-backlink-row"
                      onClick={() => onto.selectEntity(l.from)}
                    >
                      <span className="ou-pill">{l.label}</span>
                      <span>{world.titleOf(l.from)}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  },
});

// ─── 6. SchemaProposalCard (Structured Diff + One-Click Apply) ───────────────

export const SchemaProposalCardComponent = defineComponent({
  name: "SchemaProposalCard",
  description:
    "Displays an AI-proposed schema change (new Space, new Type, or new Properties/Rollups) as a structured diff card with a one-click Apply button that mutates the live ontology kernel.",
  props: z.object({
    proposalId: z.string().describe("Unique proposal identifier"),
    title: z.string().describe("Proposal headline"),
    summary: z.string().describe("Explanation of what this schema change enables"),
    action: z.enum(["create_space", "add_type", "add_props"]),
    proposalJson: z.string().describe("JSON-serialized SchemaProposal payload"),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const trigger = useTriggerAction();
    const applied = Boolean(onto.appliedProposals[props.proposalId]);

    const parsed = useMemo<SchemaProposal | null>(() => {
      try {
        return JSON.parse(props.proposalJson) as SchemaProposal;
      } catch {
        return null;
      }
    }, [props.proposalJson]);

    const handleApply = () => {
      if (!parsed || applied) return;
      const ok = onto.applyProposal({ ...parsed, id: props.proposalId });
      if (ok) {
        trigger(`Apply schema ${props.title}`, undefined, {
          type: "ApplySchemaProposal",
          params: { proposalId: props.proposalId },
        });
      }
    };

    return (
      <section className={`ou-card ou-proposal-card ${applied ? "applied" : ""}`}>
        <div className="ou-card-header wrap">
          <div className="ou-card-title-group">
            <Sparkles size={16} className="icon-accent" />
            <h3>{props.title}</h3>
            <span className="ou-meta-chip">Schema Diff · {props.action}</span>
          </div>
          <button
            type="button"
            className={`btn-sm ${applied ? "btn-success" : "btn-primary"}`}
            disabled={applied || !parsed}
            onClick={handleApply}
          >
            {applied ? (
              <>
                <CheckCircle2 size={14} /> Applied to Kernel
              </>
            ) : (
              "Apply Schema Change"
            )}
          </button>
        </div>

        <p className="ou-proposal-summary">{props.summary}</p>

        {parsed && (
          <div className="ou-diff-box">
            {parsed.spaceName && (
              <div className="ou-diff-line add">
                + Space <strong>{parsed.spaceName}</strong>
                {parsed.spaceAbout ? ` — ${parsed.spaceAbout}` : ""}
              </div>
            )}
            {parsed.types?.map((t) => (
              <div key={t.key} className="ou-diff-block">
                <div className="ou-diff-line add">
                  + Type <strong>{t.name}</strong> (<code>{t.key}</code>)
                  {t.flow?.length ? ` · Flow: ${t.flow.map((s) => s.name).join(" → ")}` : ""}
                </div>
                <div className="ou-diff-props">
                  {t.props.map((p) => (
                    <span key={p.key} className="ou-pill">
                      +{p.key}: {p.kind}
                      {p.kind === "rollup" ? ` (${p.op} via ${p.via})` : ""}
                      {p.kind === "relation" ? ` → ${p.target}` : ""}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {parsed.propsToAdd?.map((p) => (
              <div key={p.key} className="ou-diff-line add">
                + Property <strong>{p.name}</strong> (<code>{p.key}</code> : <code>{p.kind}</code>) on{" "}
                <code>{parsed.targetTypeKey}</code>
                {p.kind === "rollup" ? ` — ${p.op}(${p.via}${p.of ? `.${p.of}` : ""})` : ""}
              </div>
            ))}
            {parsed.sampleEntities && parsed.sampleEntities.length > 0 && (
              <div className="ou-diff-line info">
                + Seeds {parsed.sampleEntities.length} initial records
              </div>
            )}
          </div>
        )}
      </section>
    );
  },
});

// ─── 7. DeriveWorkflowCard (One-Click Derive with Provenance Preview) ────────

export const DeriveWorkflowCardComponent = defineComponent({
  name: "DeriveWorkflowCard",
  description:
    "Interactive card for deriving a new entity of a target type from an existing source entity while preserving immutable provenance and carrying compatible properties.",
  props: z.object({
    spaceId: z.string().optional(),
    sourceEntityId: z.string().describe("Source entity ID"),
    targetTypeKey: z.string().describe("Target type key to derive into"),
    suggestedTitle: z.string().optional().describe("Suggested title for the derived entity"),
    rationale: z.string().optional().describe("Why this derivation makes sense"),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const trigger = useTriggerAction();
    const space = resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);
    const [customTitle, setCustomTitle] = useState(props.suggestedTitle ?? "");
    const [derivedId, setDerivedId] = useState<string | null>(null);

    if (!space) return null;
    const world = openWorld(space);
    const source = world.entity(props.sourceEntityId);
    const targetType = world.typeByKey(props.targetTypeKey);

    if (!source || !targetType) {
      return (
        <section className="ou-card">
          <p className="muted">Source entity or target type is no longer present.</p>
        </section>
      );
    }

    const srcType = world.typeOf(source);
    const sharedProps = targetType.props
      .filter((p) => p.kind !== "rollup" && srcType?.props.some((sp) => sp.key === p.key) && source.values[p.key] !== undefined)
      .map((p) => p.name);

    const handleDerive = () => {
      const id = onto.derive(
        space.id,
        source.id,
        targetType.key,
        customTitle.trim() || `${source.title} — Action`
      );
      if (id) {
        setDerivedId(id);
        onto.selectEntity(id);
        trigger(`Derive ${targetType.name}`, undefined, {
          type: "DeriveEntity",
          params: { spaceId: space.id, sourceEntityId: source.id, targetTypeKey: targetType.key },
        });
      }
    };

    return (
      <section className="ou-card ou-derive-card">
        <div className="ou-card-header wrap">
          <div className="ou-card-title-group">
            <GitBranch size={16} className="icon-accent" />
            <h3>
              Derive {targetType.name} from {srcType?.name}
            </h3>
          </div>
          <span className="ou-meta-chip">Immutable Provenance</span>
        </div>

        {props.rationale && <p className="ou-proposal-summary">{props.rationale}</p>}

        <div className="ou-derive-flow">
          <div className="ou-derive-node">
            <span className="ou-type-tag">{srcType?.name}</span>
            <strong>{source.title}</strong>
          </div>
          <ArrowRight size={16} className="icon-accent" />
          <div className="ou-derive-node target">
            <span className="ou-type-tag">{targetType.name}</span>
            <input
              type="text"
              className="ou-input"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={`${source.title} — Next Step`}
            />
          </div>
        </div>

        <div className="ou-derive-footer">
          <span className="muted-sm">
            Carries over: {sharedProps.length ? sharedProps.join(", ") : "Relation link + immutable origin"}
          </span>
          <div className="ou-header-actions">
            {derivedId && (
              <button
                type="button"
                className="btn-sm btn-secondary"
                onClick={() => onto.selectEntity(derivedId)}
              >
                Inspect Derived
              </button>
            )}
            <button type="button" className="btn-sm btn-primary" onClick={handleDerive}>
              <GitBranch size={13} /> Derive {targetType.name}
            </button>
          </div>
        </div>
      </section>
    );
  },
});

// ─── 8. ProgressChart (Visual Rollup & Lifecycle Progress) ───────────────────

export const ProgressChartComponent = defineComponent({
  name: "ProgressChart",
  description:
    "Visualizes completion progress bars and lifecycle phase distribution for a given Type, dynamically driven by Rollups or lifecycle stage position.",
  props: z.object({
    spaceId: z.string().optional(),
    typeKey: z.string().describe("Type key to visualize progress for"),
    title: z.string().optional(),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const space = resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);
    const typeDef = resolveType(space, props.typeKey);

    if (!space || !typeDef) return null;
    const world = openWorld(space);
    const entities = queryEntities(space, { typeKey: typeDef.key });

    const phaseCounts: Record<Phase, number> = { todo: 0, doing: 0, done: 0, dropped: 0 };
    for (const e of entities) {
      const ph = phaseOfStatus(typeDef, e.status);
      if (ph) phaseCounts[ph]++;
    }

    return (
      <section className="ou-card">
        <div className="ou-card-header wrap">
          <div className="ou-card-title-group">
            <TrendingUp size={16} className="icon-accent" />
            <h3>{props.title || `${typeDef.name} Progress & Rollups`}</h3>
          </div>
          <div className="ou-phase-pills">
            <span className="badge badge-todo">Todo {phaseCounts.todo}</span>
            <span className="badge badge-doing">Doing {phaseCounts.doing}</span>
            <span className="badge badge-done">Done {phaseCounts.done}</span>
            {phaseCounts.dropped > 0 && (
              <span className="badge badge-dropped">Dropped {phaseCounts.dropped}</span>
            )}
          </div>
        </div>

        <div className="ou-progress-list">
          {entities.map((e) => {
            const pct = Math.round((world.progress(e) ?? 0) * 100);
            const rollupProps = typeDef.props.filter((p) => p.kind === "rollup");
            return (
              <button
                key={e.id}
                type="button"
                className={`ou-progress-item ${onto.selectedEntityId === e.id ? "selected" : ""}`}
                onClick={() => onto.selectEntity(e.id)}
              >
                <div className="ou-progress-head">
                  <span className="ou-progress-title">{e.title}</span>
                  <div className="ou-progress-meta">
                    {rollupProps.map((rp) => (
                      <span key={rp.key} className="ou-pill">
                        {rp.name}: {world.text(e, rp.key)}
                      </span>
                    ))}
                    <strong>{pct}%</strong>
                  </div>
                </div>
                <div className="ou-progress-track">
                  <div className="ou-progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
          {entities.length === 0 && (
            <div className="ou-empty-inline">
              <AlertTriangle size={14} /> No {typeDef.name} records yet.
            </div>
          )}
        </div>
      </section>
    );
  },
});
