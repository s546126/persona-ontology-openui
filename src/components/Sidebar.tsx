import React, { useState } from "react";
import {
  BookOpen,
  Layers,
  Package,
  Plus,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import {
  BUILTIN_TEMPLATES,
  openWorld,
  type Base,
  type TemplateMeta,
} from "../kernel";

interface SidebarProps {
  base: Base;
  activeSpaceId: string;
  mobileOpen?: boolean;
  onSelectSpace: (spaceId: string) => void;
  onSelectType: (spaceId: string, typeKey: string, typeName: string) => void;
  onCreateFromTemplate: (key: TemplateMeta["key"]) => void;
  onReset: () => void;
}

function spaceIcon(icon?: string) {
  switch (icon) {
    case "target":
      return <Target size={15} />;
    case "book-open":
      return <BookOpen size={15} />;
    case "package":
      return <Package size={15} />;
    case "rocket":
      return <Rocket size={15} />;
    default:
      return <Sparkles size={15} />;
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  base,
  activeSpaceId,
  mobileOpen = false,
  onSelectSpace,
  onSelectType,
  onCreateFromTemplate,
  onReset,
}) => {
  const [showTemplates, setShowTemplates] = useState(false);
  const activeSpace = base.spaces.find((s) => s.id === activeSpaceId) ?? base.spaces[0];

  return (
    <aside id="space-nav" className={`app-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
      <div className="sidebar-brand">
        <div className="brand-mark">
          <Layers size={18} />
        </div>
        <div>
          <div className="brand-name">OpenOntology</div>
          <div className="brand-sub">Persona Spaces · OpenUI 1.0</div>
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-section-head">
          <span>Spaces ({base.spaces.length})</span>
          <button
            type="button"
            className="btn-icon-xs"
            title="New space from template"
            onClick={() => setShowTemplates((v) => !v)}
          >
            <Plus size={14} />
          </button>
        </div>

        {showTemplates && (
          <div className="template-popover">
            <div className="template-popover-title">New Space from Template</div>
            {BUILTIN_TEMPLATES.map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                className="template-item"
                onClick={() => {
                  onCreateFromTemplate(tpl.key);
                  setShowTemplates(false);
                }}
              >
                <div className="template-item-head">
                  {spaceIcon(tpl.icon)}
                  <strong>{tpl.name}</strong>
                </div>
                <span className="template-item-types">{tpl.typeNames.join(" · ")}</span>
              </button>
            ))}
          </div>
        )}

        <nav className="space-list">
          {base.spaces.map((sp) => {
            const concerns = openWorld(sp).dueConcerns();
            const isActive = sp.id === activeSpace?.id;
            return (
              <button
                key={sp.id}
                type="button"
                className={`space-nav-item ${isActive ? "active" : ""}`}
                onClick={() => onSelectSpace(sp.id)}
              >
                <span className="space-nav-left">
                  {spaceIcon(sp.icon)}
                  <span className="space-nav-name">{sp.name}</span>
                </span>
                <span className="space-nav-right">
                  {concerns.length > 0 && (
                    <span
                      className={`due-dot ${concerns.some((c) => c.overdue) ? "danger" : "caution"}`}
                      title={`${concerns.length} record(s) due within 7 days`}
                    >
                      {concerns.length}
                    </span>
                  )}
                  <span className="count-chip">{sp.entities.length}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {activeSpace && (
        <div className="sidebar-section">
          <div className="sidebar-section-head">
            <span>Types in {activeSpace.name}</span>
          </div>
          <div className="type-list">
            {activeSpace.types.map((t) => {
              const count = activeSpace.entities.filter((e) => e.type === t.key).length;
              return (
                <button
                  key={t.key}
                  type="button"
                  className="type-nav-item"
                  onClick={() => onSelectType(activeSpace.id, t.key, t.name)}
                >
                  <span>{t.name}</span>
                  <span className="count-chip">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="sidebar-footer">
        <div className="concept-pills">
          <span>Space</span>
          <span>Type</span>
          <span>Prop(8)</span>
          <span>Entity</span>
          <span>Backlink</span>
          <span>Derive</span>
        </div>
        <button type="button" className="btn-reset" onClick={onReset}>
          <RotateCcw size={13} /> Reset Demo Kernel
        </button>
      </div>
    </aside>
  );
};
