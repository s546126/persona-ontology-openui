import { useEffect, useState } from "react";
import { defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { z } from "zod";
import { AlertTriangle } from "lucide-react";
import type { Space } from "../kernel";
import { useOntology } from "./context";
import { OntologyGraphView } from "./OntologyGraphView";

function resolveSpace(spaces: Space[], requestedId: string | undefined, fallbackId: string): Space | undefined {
  if (requestedId) {
    const exact = spaces.find(
      (space) => space.id === requestedId || space.name.toLowerCase() === requestedId.toLowerCase()
    );
    if (exact) return exact;
  }
  return spaces.find((space) => space.id === fallbackId) ?? spaces[0];
}

export const OntologyGraphComponent = defineComponent({
  name: "OntologyGraph",
  description:
    "Interactive graph of types, records, relations, and derive provenance. Click any object or link to inspect derived phase and needs-attention status, then apply a legal lifecycle transition.",
  props: z.object({
    spaceId: z.string().describe("Space id"),
    title: z.string().optional().describe("Heading"),
    typeKey: z.string().optional().describe("Optional type key to focus, together with linked records"),
  }),
  component: ({ props }) => {
    const onto = useOntology();
    const trigger = useTriggerAction();
    const [focus, setFocus] = useState<string | null>(props.typeKey?.trim() || null);

    useEffect(() => {
      setFocus(props.typeKey?.trim() || null);
    }, [props.typeKey, props.spaceId]);

    const space = resolveSpace(onto.base.spaces, props.spaceId, onto.activeSpaceId);
    if (!space) {
      return (
        <section className="ou-card" id="ontology-graph" data-graph-root="openui">
          <div className="state-panel" role="status">
            <AlertTriangle size={16} />
            <strong>Waiting for this space</strong>
            <p>
              The graph for {props.spaceId || "the requested space"} appears when that space exists in the kernel.
              Apply the schema proposal to materialize it.
            </p>
          </div>
        </section>
      );
    }

    return (
      <OntologyGraphView
        space={space}
        title={props.title}
        focusTypeKey={focus}
        selectedEntityId={onto.selectedEntityId}
        anchored
        onFocusType={setFocus}
        onSelectEntity={(entityId) => {
          onto.setActiveSpaceId(space.id);
          onto.selectEntity(entityId);
          trigger("Inspect record", undefined, {
            type: "InspectEntity",
            params: { spaceId: space.id, entityId },
          });
        }}
        onTransition={(entityId, toStatus) => {
          const ok = onto.transition(space.id, entityId, toStatus);
          if (ok) {
            trigger(`Move to ${toStatus}`, undefined, {
              type: "TransitionEntity",
              params: { spaceId: space.id, entityId, toStatus },
            });
          }
        }}
      />
    );
  },
});
