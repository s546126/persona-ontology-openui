// Persona Schema-Driven 6-Concept Ontology Kernel — Core Types
// Clean-room TypeScript reimplementation of the public Persona Spaces ontology concepts:
// Space · Type · Property (8 kinds) · Entity · Link (unidirectional storage, bidirectional backlinks) · Derive (immutable provenance)

export const KERNEL_LIMITS = {
  MAX_SPACES: 50,
  MAX_TYPES: 7,
  MAX_PROPS: 24,
  MAX_STAGES: 8,
  MAX_OPTIONS: 50,
  MAX_VIEWS: 5,
  MAX_PILLS: 4,
  MAX_ENTITIES: 5000,
  MAX_TARGETS: 100,
  MAX_TITLE: 200,
  MAX_TEXT: 2000,
  MAX_NAME: 40,
  MAX_SHORT: 12,
  MAX_ABOUT: 200,
  DUE_SOON_DAYS: 7,
} as const;

export const BUILTIN_FIELDS = [
  "title",
  "status",
  "phase",
  "type",
  "origin",
  "created",
  "updated",
] as const;

export type BuiltinField = (typeof BUILTIN_FIELDS)[number];

export type Phase = "todo" | "doing" | "done" | "dropped";

export const VIEW_KINDS = ["list", "board", "table", "progress", "feed"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

export const PROP_KINDS = [
  "text",
  "number",
  "boolean",
  "date",
  "enum",
  "url",
  "relation",
  "rollup",
] as const;
export type PropKind = (typeof PROP_KINDS)[number];

export const ROLLUP_OPS = ["count", "sum", "avg", "min", "max", "percent_done"] as const;
export type RollupOp = (typeof ROLLUP_OPS)[number];

export interface Stage {
  name: string;
  phase: Phase;
}

export interface Prop {
  key: string;
  name: string;
  kind: PropKind;
  /** Optional unit suffix for number / rollup (e.g. "hrs", "pages", "$") */
  unit?: string;
  /** Enum options (1..50 distinct labels) */
  options?: string[];
  /** Relation target type key in the same space */
  target?: string;
  /** Relation cardinality: single vs many */
  many?: boolean;
  /** Backlink label shown on target entity */
  back?: string;
  /** Rollup source: "prop" (own relation) or "type.prop" (backlinks) */
  via?: string;
  /** Rollup aggregate operator */
  op?: RollupOp;
  /** Rollup numeric property key on related type (for sum/avg/min/max) */
  of?: string;
}

export interface Ratio {
  of: string;
  over?: string;
}

export interface CardSpec {
  lead?: string;
  pills?: string[];
  progress?: Ratio;
}

export interface Cond {
  field: string;
  op: "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains" | "has";
  value?: unknown;
}

export interface Order {
  by: string;
  desc?: boolean;
}

export interface Agg {
  op: RollupOp;
  of?: string;
}

export interface Lens {
  where?: Cond[];
  sort?: Order[];
  group?: string;
  agg?: Agg[];
}

export interface ViewSpec extends Lens {
  name: string;
  kind: ViewKind;
}

export interface TypeDef {
  key: string;
  name: string;
  icon?: string;
  flow?: Stage[];
  props: Prop[];
  card?: CardSpec;
  views?: ViewSpec[];
}

export type PropValue = string | number | boolean | string[];

export interface Entity {
  id: string;
  type: string;
  title: string;
  status?: string;
  values: Record<string, PropValue>;
  /** Immutable provenance: ID of the entity this record was derived from */
  origin?: string;
  created: string; // ISO-8601
  updated: string; // ISO-8601
}

export interface Space {
  id: string;
  name: string;
  icon?: string;
  about?: string;
  types: TypeDef[];
  entities: Entity[];
}

export interface Base {
  format: 1;
  seq: number;
  spaces: Space[];
}

/** Derived, never stored: represents an outgoing link or incoming backlink */
export interface Link {
  from: string;
  prop: string;
  to: string;
  /** Human-readable backlink label from relation prop.back or "Derived from / 由它新建" */
  label: string;
  /** True when link represents immutable Derive provenance */
  isProvenance?: boolean;
}

/** 7-day Due-Soon Radar item (computed purely from schema + date props + open phases) */
export interface DueConcern {
  spaceId: string;
  spaceName: string;
  entity: Entity;
  type: TypeDef;
  prop: Prop;
  date: string; // YYYY-MM-DD
  daysLeft: number; // negative = overdue, 0 = today, 1..7 = due soon
  overdue: boolean;
  badgeText: string;
  tone: "danger" | "caution";
}

/** Structured AI Schema Proposal applied atomically to the kernel */
export interface SchemaProposal {
  id: string;
  title: string;
  summary: string;
  action: "create_space" | "add_type" | "add_props";
  spaceId?: string;
  spaceName?: string;
  spaceIcon?: string;
  spaceAbout?: string;
  types?: TypeDef[];
  targetTypeKey?: string;
  propsToAdd?: Prop[];
  sampleEntities?: Array<{
    type: string;
    title: string;
    status?: string;
    values?: Record<string, PropValue>;
  }>;
}

export interface KernelMutationResult<T = unknown> {
  base: Base;
  data: T;
  message: string;
}
