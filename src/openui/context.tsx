import React, { createContext, useContext } from "react";
import type { Base, SchemaProposal, ViewKind } from "../kernel";

export interface KernelActionFeedback {
  id: number;
  tone: "success" | "error" | "info";
  message: string;
}

export interface OntologyContextValue {
  base: Base;
  activeSpaceId: string;
  selectedEntityId: string | null;
  activeView: ViewKind;
  appliedProposals: Record<string, boolean>;
  setActiveSpaceId: (spaceId: string) => void;
  selectEntity: (entityId: string | null) => void;
  setActiveView: (view: ViewKind) => void;
  transition: (spaceId: string, entityId: string, toStatus: string) => boolean;
  updateField: (spaceId: string, entityId: string, fieldKey: string, value: unknown) => boolean;
  updateTitle: (spaceId: string, entityId: string, title: string) => boolean;
  createRecord: (
    spaceId: string,
    typeKey: string,
    title: string,
    values?: Record<string, unknown>
  ) => string | null;
  derive: (
    spaceId: string,
    sourceEntityId: string,
    targetTypeKey: string,
    title?: string
  ) => string | null;
  removeEntity: (spaceId: string, entityId: string) => boolean;
  applyProposal: (proposal: SchemaProposal) => boolean;
  runPrompt: (prompt: string) => void;
}

const OntologyContext = createContext<OntologyContextValue | null>(null);

export const OntologyProvider: React.FC<{
  value: OntologyContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => {
  return <OntologyContext.Provider value={value}>{children}</OntologyContext.Provider>;
};

export function useOntology(): OntologyContextValue {
  const ctx = useContext(OntologyContext);
  if (!ctx) {
    throw new Error("useOntology must be used within <OntologyProvider>");
  }
  return ctx;
}
