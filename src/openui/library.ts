import { createLibrary, defineAction } from "@openuidev/react-lang";
import { z } from "zod";
import {
  DeriveWorkflowCardComponent,
  EntityInspectorComponent,
  EntityTableComponent,
  LifecycleBoardComponent,
  OntologyOverviewComponent,
  ProgressChartComponent,
  SchemaProposalCardComponent,
  WorkbenchComponent,
} from "./components";
import { OntologyGraphComponent } from "./graphComponent";

export const TransitionEntityAction = defineAction({
  name: "TransitionEntity",
  description: "Transition an entity one legal step along its lifecycle flow.",
  params: z.object({
    spaceId: z.string(),
    entityId: z.string(),
    toStatus: z.string(),
  }),
});

export const DeriveEntityAction = defineAction({
  name: "DeriveEntity",
  description: "Derive a new entity of another type preserving immutable provenance.",
  params: z.object({
    spaceId: z.string(),
    sourceEntityId: z.string(),
    targetTypeKey: z.string(),
  }),
});

export const ApplySchemaProposalAction = defineAction({
  name: "ApplySchemaProposal",
  description: "Apply a structured AI schema diff proposal to the ontology kernel.",
  params: z.object({
    proposalId: z.string(),
  }),
});

export const InspectEntityAction = defineAction({
  name: "InspectEntity",
  description: "Focus an entity in the interactive EntityInspector.",
  params: z.object({
    spaceId: z.string(),
    entityId: z.string(),
  }),
});

export const DeleteEntityAction = defineAction({
  name: "DeleteEntity",
  description: "Delete an entity and clean up all dangling relation references.",
  params: z.object({
    spaceId: z.string(),
    entityId: z.string(),
  }),
});

export const ontologyLibrary = createLibrary({
  root: "Workbench",
  components: [
    WorkbenchComponent,
    OntologyOverviewComponent,
    LifecycleBoardComponent,
    EntityTableComponent,
    EntityInspectorComponent,
    SchemaProposalCardComponent,
    DeriveWorkflowCardComponent,
    ProgressChartComponent,
    OntologyGraphComponent,
  ],
  actions: [
    TransitionEntityAction,
    DeriveEntityAction,
    ApplySchemaProposalAction,
    InspectEntityAction,
    DeleteEntityAction,
  ],
  componentGroups: [
    {
      name: "Ontology Workbench",
      components: [
        "Workbench",
        "OntologyOverview",
        "LifecycleBoard",
        "EntityTable",
        "EntityInspector",
        "SchemaProposalCard",
        "DeriveWorkflowCard",
        "ProgressChart",
        "OntologyGraph",
      ],
    },
  ],
});

/** Generates the live OpenUI Lang 1.0 system prompt for BYOK LLM mode. */
export function buildOntologySystemPrompt(schemaSummaryJson: string): string {
  const basePrompt = ontologyLibrary.prompt({
    preamble:
      "You are OpenOntology, an AI workbench generator powered by OpenUI Lang 1.0 and Persona's 6-concept Ontology Kernel (Space, Type, Property, Entity, Link, Derive). Never output prose chat bubbles — output ONLY valid OpenUI Lang 1.0 statements rooted at Workbench(...).",
    additionalRules: [
      "Always start with `root = Workbench(title, subtitle, [...])`.",
      "Reference real spaceId, typeKey, and entityId values from the provided live ontology state.",
      "When proposing a new Space, Type, or Property/Rollup, emit a SchemaProposalCard with a valid JSON string in proposalJson.",
      "When helping break down a Goal, Idea, or Note, include a DeriveWorkflowCard alongside a LifecycleBoard or ProgressChart.",
      "When the user wants to explore links, provenance, or what needs attention, include OntologyGraph(spaceId, title, typeKey).",
    ],
  });

  return `${basePrompt}\n\n## Live Ontology Kernel State\n\`\`\`json\n${schemaSummaryJson}\n\`\`\``;
}
