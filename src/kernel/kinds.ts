// 8 Property Kinds Descriptor & Validator — clean-room TypeScript reimplementation of the public Persona Spaces property-kind concept
// Kinds: text | number | boolean | date | enum | url | relation | rollup

import {
  BUILTIN_FIELDS,
  KERNEL_LIMITS,
  PROP_KINDS,
  ROLLUP_OPS,
  type Prop,
  type PropKind,
  type PropValue,
  type Space,
  type TypeDef,
} from "./types";

const KEY_RE = /^[a-z][a-z0-9_]{0,31}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidKey(key: string): boolean {
  return KEY_RE.test(key);
}

export function isBuiltinField(key: string): boolean {
  return (BUILTIN_FIELDS as readonly string[]).includes(key);
}

export function isValidPropKind(kind: string): kind is PropKind {
  return (PROP_KINDS as readonly string[]).includes(kind);
}

export function isValidCalendarDate(raw: string): boolean {
  if (!DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Validates and normalizes a raw input value for a declared property.
 * Returns `undefined` if input is null/undefined/empty string (unset is always allowed).
 * Throws an Error with an actionable message if invalid.
 */
export function parsePropValue(
  prop: Prop,
  raw: unknown,
  context?: { space?: Space; entityId?: string }
): PropValue | undefined {
  if (raw === null || raw === undefined) return undefined;

  switch (prop.kind) {
    case "rollup":
      throw new Error(
        `Property "${prop.name}" (${prop.key}) is a computed rollup and cannot be stored directly.`
      );

    case "text": {
      const str = typeof raw === "string" ? raw.trim() : String(raw).trim();
      if (str === "") return undefined;
      if (str.length > KERNEL_LIMITS.MAX_TEXT) {
        throw new Error(
          `Text property "${prop.name}" exceeds ${KERNEL_LIMITS.MAX_TEXT} characters.`
        );
      }
      return str;
    }

    case "number": {
      if (raw === "") return undefined;
      const num = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isFinite(num)) {
        throw new Error(`Number property "${prop.name}" requires a finite number (got "${raw}").`);
      }
      return num;
    }

    case "boolean": {
      if (typeof raw === "boolean") return raw;
      if (raw === "true" || raw === "yes" || raw === "1") return true;
      if (raw === "false" || raw === "no" || raw === "0") return false;
      throw new Error(`Boolean property "${prop.name}" must be true or false (got "${raw}").`);
    }

    case "date": {
      const str = typeof raw === "string" ? raw.trim() : "";
      if (str === "") return undefined;
      if (!isValidCalendarDate(str)) {
        throw new Error(
          `Date property "${prop.name}" requires a valid YYYY-MM-DD date (got "${raw}").`
        );
      }
      return str;
    }

    case "enum": {
      const str = typeof raw === "string" ? raw.trim() : "";
      if (str === "") return undefined;
      const opts = prop.options ?? [];
      if (!opts.includes(str)) {
        throw new Error(
          `Enum property "${prop.name}" does not allow "${str}". Allowed options: ${opts.join(", ")}.`
        );
      }
      return str;
    }

    case "url": {
      const str = typeof raw === "string" ? raw.trim() : "";
      if (str === "") return undefined;
      if (!isValidHttpUrl(str)) {
        throw new Error(
          `URL property "${prop.name}" must be a valid http:// or https:// address (got "${raw}").`
        );
      }
      return str;
    }

    case "relation": {
      const arr = Array.isArray(raw)
        ? raw.map((x) => String(x).trim()).filter(Boolean)
        : typeof raw === "string" && raw.trim()
          ? [raw.trim()]
          : [];
      if (arr.length === 0) return undefined;

      // Deduplicate preserving order
      const unique = Array.from(new Set(arr));
      if (!prop.many && unique.length > 1) {
        throw new Error(
          `Single-target relation "${prop.name}" accepts at most 1 record (got ${unique.length}).`
        );
      }
      if (unique.length > KERNEL_LIMITS.MAX_TARGETS) {
        throw new Error(
          `Relation "${prop.name}" exceeds maximum ${KERNEL_LIMITS.MAX_TARGETS} targets.`
        );
      }
      if (context?.entityId && unique.includes(context.entityId)) {
        throw new Error(`Relation "${prop.name}" cannot point to the record itself.`);
      }
      if (context?.space && prop.target) {
        for (const id of unique) {
          const targetEntity = context.space.entities.find((e) => e.id === id);
          if (!targetEntity) {
            throw new Error(
              `Relation "${prop.name}" references unknown entity "${id}".`
            );
          }
          if (targetEntity.type !== prop.target) {
            throw new Error(
              `Relation "${prop.name}" expects type "${prop.target}", but "${id}" is of type "${targetEntity.type}".`
            );
          }
        }
      }
      return unique;
    }
  }
}

/** Validates a property definition within a space schema. */
export function validatePropDef(prop: Prop, ownerType: TypeDef, space: Space): void {
  if (!isValidKey(prop.key)) {
    throw new Error(
      `Property key "${prop.key}" must match ^[a-z][a-z0-9_]{0,31}$.`
    );
  }
  if (isBuiltinField(prop.key)) {
    throw new Error(`Property key "${prop.key}" is reserved by a built-in field.`);
  }
  if (!prop.name || prop.name.length > KERNEL_LIMITS.MAX_NAME) {
    throw new Error(`Property "${prop.key}" name must be 1..${KERNEL_LIMITS.MAX_NAME} chars.`);
  }
  if (!isValidPropKind(prop.kind)) {
    throw new Error(`Unknown property kind "${prop.kind}".`);
  }

  if (prop.kind === "enum") {
    const opts = prop.options ?? [];
    if (opts.length === 0 || opts.length > KERNEL_LIMITS.MAX_OPTIONS) {
      throw new Error(
        `Enum property "${prop.name}" must define 1..${KERNEL_LIMITS.MAX_OPTIONS} options.`
      );
    }
    if (new Set(opts).size !== opts.length) {
      throw new Error(`Enum property "${prop.name}" contains duplicate options.`);
    }
  }

  if (prop.kind === "relation") {
    if (!prop.target) {
      throw new Error(`Relation property "${prop.name}" must specify a target type.`);
    }
    const targetExists = space.types.some((t) => t.key === prop.target);
    if (!targetExists) {
      throw new Error(
        `Relation property "${prop.name}" targets unknown type "${prop.target}".`
      );
    }
  }

  if (prop.kind === "rollup") {
    if (!prop.via || !prop.op) {
      throw new Error(`Rollup property "${prop.name}" requires "via" and "op".`);
    }
    if (!(ROLLUP_OPS as readonly string[]).includes(prop.op)) {
      throw new Error(`Unknown rollup aggregate "${prop.op}" on "${prop.name}".`);
    }
    const needsNumericOf = ["sum", "avg", "min", "max"].includes(prop.op);
    let relatedType: TypeDef | undefined;

    if (prop.via.includes(".")) {
      const [srcTypeKey, relPropKey] = prop.via.split(".");
      const srcType = space.types.find((t) => t.key === srcTypeKey);
      const relProp = srcType?.props.find(
        (p) => p.key === relPropKey && p.kind === "relation" && p.target === ownerType.key
      );
      if (!srcType || !relProp) {
        throw new Error(
          `Rollup "${prop.name}" via "${prop.via}" does not match any backlink relation pointing to "${ownerType.key}".`
        );
      }
      relatedType = srcType;
    } else {
      const ownRel = ownerType.props.find(
        (p) => p.key === prop.via && p.kind === "relation"
      );
      if (!ownRel || !ownRel.target) {
        throw new Error(
          `Rollup "${prop.name}" via "${prop.via}" must reference a relation property on "${ownerType.key}".`
        );
      }
      relatedType = space.types.find((t) => t.key === ownRel.target);
    }

    if (needsNumericOf) {
      if (!prop.of) {
        throw new Error(`Rollup "${prop.name}" (${prop.op}) requires a numeric "of" property.`);
      }
      const targetProp = relatedType?.props.find((p) => p.key === prop.of);
      if (!targetProp || targetProp.kind !== "number") {
        throw new Error(
          `Rollup "${prop.name}" cannot aggregate "${prop.of}": must be a stored number property (rollup-of-rollup is forbidden).`
        );
      }
    }
  }
}

/** Formats any canonical property value (or computed rollup) for display. */
export function formatPropValue(
  prop: Prop,
  value: unknown,
  resolveTitle?: (id: string) => string
): string {
  if (value === null || value === undefined) return "—";

  switch (prop.kind) {
    case "boolean":
      return value ? "Yes" : "No";
    case "number": {
      const n = Number(value);
      const formatted = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
      return prop.unit ? `${formatted} ${prop.unit}` : formatted;
    }
    case "rollup": {
      const n = Number(value);
      if (!Number.isFinite(n)) return "—";
      if (prop.op === "percent_done") {
        return `${Math.round(n * 100)}%`;
      }
      const formatted = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
      return prop.unit ? `${formatted} ${prop.unit}` : formatted;
    }
    case "url": {
      try {
        const u = new URL(String(value));
        return u.host + (u.pathname === "/" ? "" : u.pathname);
      } catch {
        return String(value);
      }
    }
    case "relation": {
      const ids = Array.isArray(value) ? value : [String(value)];
      return ids.map((id) => resolveTitle?.(id) || id).join(", ");
    }
    default:
      return String(value);
  }
}
