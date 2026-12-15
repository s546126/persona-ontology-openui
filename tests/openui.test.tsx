import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { createStreamingParser, Renderer } from "@openuidev/react-lang";
import {
  applySchemaProposal,
  createDefaultBase,
  deriveEntity,
  transitionEntity,
  type Base,
  type SchemaProposal,
} from "../src/kernel";
import { OntologyProvider, ontologyLibrary, type OntologyContextValue } from "../src/openui";
import { GuidedDemoBar } from "../src/components/GuidedDemoBar";
import { DEMO_SCENARIOS } from "../src/streaming";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeContext(
  getBase: () => Base,
  setBase: (b: Base) => void,
  applied: Record<string, boolean> = {}
): OntologyContextValue {
  return {
    get base() {
      return getBase();
    },
    activeSpaceId: "projects",
    selectedEntityId: null,
    activeView: "board",
    appliedProposals: applied,
    setActiveSpaceId: () => {},
    selectEntity: () => {},
    setActiveView: () => {},
    transition: (spaceId, entityId, toStatus) => {
      const res = transitionEntity(getBase(), spaceId, entityId, toStatus);
      setBase(res.base);
      return true;
    },
    updateField: () => true,
    updateTitle: () => true,
    createRecord: () => null,
    derive: (spaceId, sourceEntityId, targetTypeKey, title) => {
      const res = deriveEntity(getBase(), spaceId, sourceEntityId, targetTypeKey, { title });
      setBase(res.base);
      return res.data.entity.id;
    },
    removeEntity: () => true,
    applyProposal: (proposal: SchemaProposal) => {
      const res = applySchemaProposal(getBase(), proposal);
      setBase(res.base);
      applied[proposal.id] = true;
      return true;
    },
    runPrompt: () => {},
  };
}

describe("OpenUI Lang 1.0 Streaming Parser & Interactive Workbench Renderer", () => {
  it("parses all 6 built-in demo scenarios progressively with createStreamingParser and zero validation errors", () => {
    const base = createDefaultBase(new Date("2026-12-14T12:00:00Z"));
    const schema = ontologyLibrary.toJSONSchema();
    expect(schema).toBeTruthy();

    for (const scenario of DEMO_SCENARIOS) {
      const code = scenario.buildOpenUILang(base, "projects");
      const parser = createStreamingParser(schema as never);

      const chunkSize = 40;
      let lastResult = parser.push("");
      for (let i = 0; i < code.length; i += chunkSize) {
        lastResult = parser.push(code.slice(i, i + chunkSize));
      }

      expect(lastResult.root).toBeTruthy();
      expect(lastResult.root?.typeName).toBe("Workbench");
      expect(lastResult.meta.errors).toHaveLength(0);
    }
  });

  it("renders a live OpenUI Workbench and writes back click transitions directly to the Ontology Kernel", async () => {
    let base: Base = createDefaultBase(new Date("2026-12-14T12:00:00Z"));
    const onAction = vi.fn();

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    const code = [
      `root = Workbench("Test Workbench", "Click-to-mutate test", [board])`,
      `board = LifecycleBoard("projects", "task", "Task Board", "board")`,
    ].join("\n");

    const ctx = makeContext(() => base, (b) => { base = b; });

    await act(async () => {
      root.render(
        <OntologyProvider value={ctx}>
          <Renderer response={code} library={ontologyLibrary} onAction={onAction} />
        </OntologyProvider>
      );
    });

    expect(container.textContent).toContain("Test Workbench");
    expect(container.textContent).toContain("Task Board");

    const advanceBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.getAttribute("title")?.includes("Advance one step to Doing")
    );
    expect(advanceBtn).toBeTruthy();

    await act(async () => {
      advanceBtn!.click();
    });

    const doingTasks = base.spaces
      .find((s) => s.id === "projects")!
      .entities.filter((e) => e.type === "task" && e.status === "Doing");
    expect(doingTasks.length).toBeGreaterThanOrEqual(2);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("applies SchemaProposalCard and DeriveWorkflowCard clicks directly into the kernel", async () => {
    let base: Base = createDefaultBase(new Date("2026-12-14T12:00:00Z"));
    const applied: Record<string, boolean> = {};
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    // Scenario 3: Moving House Prep schema diff proposal
    const movingScenario = DEMO_SCENARIOS.find((s) => s.id === "moving-house-space")!;
    const code = movingScenario.buildOpenUILang(base, "projects");
    const ctx = makeContext(() => base, (b) => { base = b; }, applied);

    await act(async () => {
      root.render(
        <OntologyProvider value={ctx}>
          <Renderer response={code} library={ontologyLibrary} />
        </OntologyProvider>
      );
    });

    const applyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Apply Schema Change")
    );
    expect(applyBtn).toBeTruthy();

    await act(async () => {
      applyBtn!.click();
    });

    expect(base.spaces.some((s) => s.id === "moving-prep")).toBe(true);
    const movingSpace = base.spaces.find((s) => s.id === "moving-prep")!;
    expect(movingSpace.types).toHaveLength(3);
    expect(movingSpace.entities.length).toBeGreaterThanOrEqual(5);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders OntologyGraph, drills into a record or link, and applies a legal transition", async () => {
    let base: Base = createDefaultBase(new Date("2026-12-14T12:00:00Z"));
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const code = [
      `root = Workbench("Graph workbench", "Drill down", [graph])`,
      `graph = OntologyGraph("projects", "Projects graph", "goal")`,
    ].join("\n");

    const render = () => {
      const ctx = makeContext(() => base, (next) => {
        base = next;
      });
      root.render(
        <OntologyProvider value={ctx}>
          <Renderer response={code} library={ontologyLibrary} />
        </OntologyProvider>
      );
    };

    await act(async () => {
      render();
    });

    expect(container.textContent).toContain("Projects graph");
    expect(container.textContent).toContain("Needs attention");

    const goalButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label") === "Inspect Launch OpenOntology v1.0"
    );
    expect(goalButton).toBeTruthy();
    await act(async () => {
      goalButton!.click();
    });
    expect(container.textContent).toContain("Lifecycle");
    expect(container.textContent).toContain("Derived from");

    const link = Array.from(container.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label")?.startsWith("Link Derived from:")
    );
    expect(link).toBeTruthy();
    await act(async () => {
      link!.click();
    });
    expect(container.textContent).toContain("Provenance");

    const stage = container.querySelector("[data-graph-stage]") as HTMLElement;
    stage.focus();
    await act(async () => {
      stage.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });

    await act(async () => {
      render();
    });
    const advance = Array.from(container.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label") === "Move Launch OpenOntology v1.0 to Achieved"
    );
    expect(advance).toBeTruthy();
    await act(async () => {
      advance!.click();
    });

    const goal = base.spaces
      .find((space) => space.id === "projects")!
      .entities.find((entity) => entity.title.includes("Launch OpenOntology"));
    expect(goal?.status).toBe("Achieved");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("starts the guided demo from the story switcher", async () => {
    const onPlayAll = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <GuidedDemoBar
          session={null}
          onPlayAll={onPlayAll}
          onPlay={() => {}}
          onPause={() => {}}
          onResume={() => {}}
          onSkip={() => {}}
          onStop={() => {}}
        />
      );
    });

    expect(container.textContent).toContain("Goal → Done");
    expect(container.textContent).toContain("Needs attention");
    expect(container.textContent).toContain("Guardrail → Space");
    const play = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Play guided demo")
    );
    await act(async () => {
      play!.click();
    });
    expect(onPlayAll).toHaveBeenCalledOnce();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
