import React, { useState } from "react";
import type { ParseResult } from "@openuidev/react-lang";
import { Code2, Database, X } from "lucide-react";
import { openWorld, type Space } from "../kernel";

export interface ActionLogEntry {
  id: number;
  time: string;
  type: string;
  summary: string;
}

interface InspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  openuiSource: string;
  isStreaming: boolean;
  tokenCount: number;
  parseResult: ParseResult | null;
  activeSpace: Space | undefined;
  actionLog: ActionLogEntry[];
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  open,
  onClose,
  openuiSource,
  isStreaming,
  tokenCount,
  parseResult,
  activeSpace,
  actionLog,
}) => {
  const [tab, setTab] = useState<"lang" | "kernel">("lang");

  if (!open) return null;

  const world = activeSpace ? openWorld(activeSpace) : null;
  const kernelSnapshot = activeSpace
    ? {
        space: {
          id: activeSpace.id,
          name: activeSpace.name,
          types: activeSpace.types.map((t) => ({
            key: t.key,
            name: t.name,
            flow: t.flow?.map((s) => `${s.name}:${s.phase}`),
            props: t.props.map((p) =>
              p.kind === "rollup"
                ? `${p.key}:rollup(${p.op} via ${p.via}${p.of ? `.${p.of}` : ""})`
                : p.kind === "relation"
                  ? `${p.key}:relation->${p.target}`
                  : `${p.key}:${p.kind}`
            ),
          })),
        },
        entityCount: activeSpace.entities.length,
        dueConcerns: world?.dueConcerns().map((c) => ({
          entity: c.entity.title,
          date: c.date,
          badge: c.badgeText,
        })),
        entities: activeSpace.entities.map((e) => ({
          id: e.id,
          type: e.type,
          title: e.title,
          status: e.status,
          origin: e.origin,
          backlinks: world?.backlinks(e.id).length ?? 0,
        })),
      }
    : null;

  return (
    <aside className="inspector-drawer" aria-label="OpenUI and Kernel Inspector">
      <div className="drawer-header">
        <div className="drawer-tabs">
          <button
            type="button"
            className={`drawer-tab ${tab === "lang" ? "active" : ""}`}
            onClick={() => setTab("lang")}
          >
            <Code2 size={14} /> OpenUI Lang 1.0
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === "kernel" ? "active" : ""}`}
            onClick={() => setTab("kernel")}
          >
            <Database size={14} /> Kernel State
          </button>
        </div>
        <button type="button" className="btn-icon-xs" onClick={onClose} aria-label="Close inspector">
          <X size={15} />
        </button>
      </div>

      {tab === "lang" ? (
        <div className="drawer-body">
          <div className="drawer-meta-bar">
            <span className={`badge ${isStreaming ? "badge-doing" : "badge-done"}`}>
              {isStreaming ? "Streaming..." : "Parsed"}
            </span>
            <span className="muted-sm">{tokenCount} tokens</span>
            {parseResult && (
              <span className="muted-sm">
                {parseResult.meta.errors.length === 0
                  ? "0 parse errors"
                  : `${parseResult.meta.errors.length} warnings`}
              </span>
            )}
          </div>

          <pre className="code-viewer">{openuiSource || "// Waiting for OpenUI Lang stream..."}</pre>

          <div className="action-log-section">
            <div className="drawer-subhead">Live Action Closed-Loop ({actionLog.length})</div>
            {actionLog.length === 0 ? (
              <p className="muted-sm">Click any button in the rendered workbench to observe live kernel write-backs.</p>
            ) : (
              <ul className="action-log-list">
                {actionLog.slice(0, 8).map((a) => (
                  <li key={a.id}>
                    <span className="log-type">{a.type}</span>
                    <span className="log-summary">{a.summary}</span>
                    <span className="log-time">{a.time}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="drawer-body">
          <div className="drawer-meta-bar">
            <span className="badge badge-neutral">LocalStorage Synced</span>
            <span className="muted-sm">Space: {activeSpace?.id}</span>
          </div>
          <pre className="code-viewer">
            {JSON.stringify(kernelSnapshot, null, 2)}
          </pre>
        </div>
      )}
    </aside>
  );
};
