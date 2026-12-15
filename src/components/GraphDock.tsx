import React, { useState } from "react";
import { ChevronDown, Network } from "lucide-react";
import type { Space } from "../kernel";
import { buildOntologyGraph } from "../kernel";
import { OntologyGraphView } from "../openui/OntologyGraphView";

interface GraphDockProps {
  space: Space | undefined;
  focusTypeKey: string | null;
  selectedEntityId: string | null;
  suspended: boolean;
  onFocusType: (typeKey: string | null) => void;
  onSelectEntity: (entityId: string) => void;
  onTransition: (spaceId: string, entityId: string, toStatus: string) => void;
}

export const GraphDock: React.FC<GraphDockProps> = ({
  space,
  focusTypeKey,
  selectedEntityId,
  suspended,
  onFocusType,
  onSelectEntity,
  onTransition,
}) => {
  const [open, setOpen] = useState(true);
  const summary = space ? buildOntologyGraph(space, { focusTypeKey }) : null;
  const showGraph = open && !suspended && Boolean(space);

  return (
    <section className={`graph-dock ${showGraph ? "is-open" : ""}`} aria-label="Ontology graph">
      <div className="graph-dock-bar">
        <button
          type="button"
          className="graph-dock-toggle"
          aria-expanded={showGraph}
          onClick={() => setOpen((value) => !value)}
        >
          <Network size={15} className="icon-accent" />
          <span className="graph-dock-title">Ontology graph</span>
          {summary && (
            <span className="graph-dock-stats">
              {summary.recordCount} records
              <span className="graph-dock-dot">·</span>
              {summary.linkCount} links
              {summary.needsAttention > 0 && (
                <span className="due-dot danger">{summary.needsAttention} need attention</span>
              )}
            </span>
          )}
          <ChevronDown size={14} className={`graph-dock-chevron ${open ? "is-open" : ""}`} />
        </button>
        {suspended && (
          <span className="graph-dock-note">Graph is in the workbench below</span>
        )}
      </div>
      {showGraph && space && (
        <OntologyGraphView
          space={space}
          focusTypeKey={focusTypeKey}
          selectedEntityId={selectedEntityId}
          onFocusType={onFocusType}
          onSelectEntity={onSelectEntity}
          onTransition={(entityId, toStatus) => onTransition(space.id, entityId, toStatus)}
        />
      )}
    </section>
  );
};
