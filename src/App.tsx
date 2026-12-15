import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Renderer, type ParseResult } from "@openuidev/react-lang";
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Menu,
  Moon,
  Send,
  Settings,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import {
  applySchemaProposal,
  createEntity,
  deleteEntity,
  deriveEntity,
  instantiateTemplate,
  loadBase,
  resetBase,
  saveBase,
  transitionEntity,
  updateEntity,
  type Base,
  type SchemaProposal,
  type TemplateMeta,
  type ViewKind,
} from "./kernel";
import {
  OntologyProvider,
  ontologyLibrary,
  type KernelActionFeedback,
  type OntologyContextValue,
} from "./openui";
import {
  DEMO_SCENARIOS,
  loadBYOKConfig,
  saveBYOKConfig,
  startOpenUIStream,
  type BYOKConfig,
} from "./streaming";
import { Sidebar } from "./components/Sidebar";
import { InspectorDrawer, type ActionLogEntry } from "./components/InspectorDrawer";
import { SettingsModal } from "./components/SettingsModal";
import { GraphDock } from "./components/GraphDock";
import { GuidedDemoBar } from "./components/GuidedDemoBar";
import { useGuidedPlayback } from "./components/useGuidedPlayback";

export function App() {
  const [base, setBase] = useState<Base>(() => loadBase());
  const [activeSpaceId, setActiveSpaceId] = useState<string>(() => loadBase().spaces[0]?.id ?? "projects");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewKind>("board");
  const [appliedProposals, setAppliedProposals] = useState<Record<string, boolean>>({});

  // Streaming OpenUI Lang 1.0 state
  const [promptInput, setPromptInput] = useState("");
  const [openuiSource, setOpenuiSource] = useState<string>("");
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [tokenCount, setTokenCount] = useState<number>(0);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  // UI chrome state
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
    return window.matchMedia("(min-width: 861px)").matches;
  });
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [byok, setByok] = useState<BYOKConfig>(() => loadBYOKConfig());
  const [toast, setToast] = useState<KernelActionFeedback | null>(null);
  const [actionLog, setActionLog] = useState<ActionLogEntry[]>([]);
  const [graphFocus, setGraphFocus] = useState<string | null>(null);
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    saveBase(base);
  }, [base]);

  const notify = useCallback((tone: KernelActionFeedback["tone"], message: string) => {
    setToast({ id: Date.now(), tone, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const appendLog = useCallback((type: string, summary: string) => {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    setActionLog((prev) => [{ id: Date.now() + Math.random(), time, type, summary }, ...prev].slice(0, 30));
  }, []);

  const runPrompt = useCallback(
    (prompt: string, overrideBase?: Base, overrideSpaceId?: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;

      streamAbortRef.current?.abort();
      setIsStreaming(true);
      setOpenuiSource("");
      setTokenCount(0);

      const snapshotBase = overrideBase ?? base;
      const snapshotSpace = overrideSpaceId ?? activeSpaceId;

      streamAbortRef.current = startOpenUIStream({
        prompt: trimmed,
        base: snapshotBase,
        activeSpaceId: snapshotSpace,
        byok,
        onSuggestSpaceSwitch: (sid) => setActiveSpaceId(sid),
        callbacks: {
          onToken: (acc, count) => {
            setOpenuiSource(acc);
            setTokenCount(count);
          },
          onComplete: (full, count) => {
            setOpenuiSource(full);
            setTokenCount(count);
            setIsStreaming(false);
          },
          onError: (err) => {
            setIsStreaming(false);
            notify("error", err.message);
          },
        },
      });
    },
    [base, activeSpaceId, byok, notify]
  );

  // Boot with an immediate live-streamed workbench so judges see OpenUI Lang working right away
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    runPrompt(DEMO_SCENARIOS[1].prompt);
  }, [runPrompt]);

  // ─── Kernel Write-Back Handlers (Closed Loop) ──────────────────────────────

  const handleTransition = useCallback(
    (spaceId: string, entityId: string, toStatus: string): boolean => {
      try {
        const res = transitionEntity(base, spaceId, entityId, toStatus);
        setBase(res.base);
        notify("success", res.message);
        appendLog("TransitionEntity", res.message);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        notify("error", msg);
        appendLog("GuardrailBlocked", msg);
        return false;
      }
    },
    [base, notify, appendLog]
  );

  const handleUpdateField = useCallback(
    (spaceId: string, entityId: string, fieldKey: string, value: unknown): boolean => {
      try {
        const res = updateEntity(base, spaceId, entityId, { values: { [fieldKey]: value } });
        setBase(res.base);
        notify("success", `Updated ${fieldKey} on "${res.data.title}".`);
        appendLog("UpdateProperty", `${res.data.title}.${fieldKey} = ${JSON.stringify(value)}`);
        return true;
      } catch (err) {
        notify("error", err instanceof Error ? err.message : String(err));
        return false;
      }
    },
    [base, notify, appendLog]
  );

  const handleUpdateTitle = useCallback(
    (spaceId: string, entityId: string, title: string): boolean => {
      try {
        const res = updateEntity(base, spaceId, entityId, { title });
        setBase(res.base);
        notify("success", `Renamed record to "${res.data.title}".`);
        appendLog("RenameEntity", res.data.title);
        return true;
      } catch (err) {
        notify("error", err instanceof Error ? err.message : String(err));
        return false;
      }
    },
    [base, notify, appendLog]
  );

  const handleCreateRecord = useCallback(
    (
      spaceId: string,
      typeKey: string,
      title: string,
      values?: Record<string, unknown>
    ): string | null => {
      try {
        const res = createEntity(base, spaceId, { type: typeKey, title, values });
        setBase(res.base);
        notify("success", res.message);
        appendLog("CreateEntity", res.message);
        return res.data.id;
      } catch (err) {
        notify("error", err instanceof Error ? err.message : String(err));
        return null;
      }
    },
    [base, notify, appendLog]
  );

  const handleDerive = useCallback(
    (
      spaceId: string,
      sourceEntityId: string,
      targetTypeKey: string,
      title?: string
    ): string | null => {
      try {
        const res = deriveEntity(base, spaceId, sourceEntityId, targetTypeKey, { title });
        setBase(res.base);
        notify("success", res.message);
        appendLog("DeriveEntity", res.message);
        return res.data.entity.id;
      } catch (err) {
        notify("error", err instanceof Error ? err.message : String(err));
        return null;
      }
    },
    [base, notify, appendLog]
  );

  const handleRemoveEntity = useCallback(
    (spaceId: string, entityId: string): boolean => {
      try {
        const res = deleteEntity(base, spaceId, entityId);
        setBase(res.base);
        if (selectedEntityId === entityId) setSelectedEntityId(null);
        notify("info", res.message);
        appendLog("DeleteEntity", res.message);
        return true;
      } catch (err) {
        notify("error", err instanceof Error ? err.message : String(err));
        return false;
      }
    },
    [base, selectedEntityId, notify, appendLog]
  );

  const handleApplyProposal = useCallback(
    (proposal: SchemaProposal): boolean => {
      try {
        const res = applySchemaProposal(base, proposal);
        setBase(res.base);
        setAppliedProposals((prev) => ({ ...prev, [proposal.id]: true }));
        if (res.data.spaceId) setActiveSpaceId(res.data.spaceId);
        notify("success", res.message);
        appendLog("ApplySchemaProposal", res.message);
        return true;
      } catch (err) {
        notify("error", err instanceof Error ? err.message : String(err));
        return false;
      }
    },
    [base, notify, appendLog]
  );

  const closeMobileNav = () => {
    if (window.matchMedia("(max-width: 860px)").matches) setMobileNav(false);
  };

  const handleSelectSpace = (spaceId: string) => {
    setActiveSpaceId(spaceId);
    setSelectedEntityId(null);
    setGraphFocus(null);
    closeMobileNav();
    const sp = base.spaces.find((s) => s.id === spaceId);
    if (sp) {
      runPrompt(`Open ${sp.name} workspace`, base, spaceId);
    }
  };

  const handleSelectType = (spaceId: string, typeKey: string, typeName: string) => {
    setActiveSpaceId(spaceId);
    setGraphFocus(typeKey);
    closeMobileNav();
    const sp = base.spaces.find((s) => s.id === spaceId);
    const code = [
      `root = Workbench(`,
      `  ${JSON.stringify(`${sp?.name ?? "Space"} · ${typeName}`)},`,
      `  ${JSON.stringify(`Interactive ${typeName} workspace with live rollups, backlinks, and lifecycle guardrails.`)},`,
      `  [graph, board, table, inspector]`,
      `)`,
      `graph = OntologyGraph(${JSON.stringify(spaceId)}, ${JSON.stringify(`${typeName} graph`)}, ${JSON.stringify(typeKey)})`,
      `board = LifecycleBoard(${JSON.stringify(spaceId)}, ${JSON.stringify(typeKey)}, ${JSON.stringify(`${typeName} Board`)}, "board")`,
      `table = EntityTable(${JSON.stringify(spaceId)}, ${JSON.stringify(typeKey)}, ${JSON.stringify(`${typeName} Table`)})`,
      `inspector = EntityInspector(${JSON.stringify(spaceId)})`,
    ].join("\n");

    streamAbortRef.current?.abort();
    setIsStreaming(false);
    setOpenuiSource(code);
    setTokenCount(code.split(/\s+/).length);
  };

  const handleCreateFromTemplate = (key: TemplateMeta["key"]) => {
    const res = instantiateTemplate(base, key);
    setBase(res.base);
    setActiveSpaceId(res.space.id);
    notify("success", `Created "${res.space.name}" from template.`);
    appendLog("InstantiateTemplate", res.space.name);
    runPrompt(`Open ${res.space.name} workspace`, res.base, res.space.id);
  };

  const handleReset = () => {
    const fresh = resetBase();
    setBase(fresh);
    setAppliedProposals({});
    setSelectedEntityId(null);
    const firstId = fresh.spaces[0]?.id ?? "projects";
    setActiveSpaceId(firstId);
    notify("info", "Reset ontology kernel to factory demo state.");
    runPrompt(DEMO_SCENARIOS[1].prompt, fresh, firstId);
  };

  const contextValue = useMemo<OntologyContextValue>(
    () => ({
      base,
      activeSpaceId,
      selectedEntityId,
      activeView,
      appliedProposals,
      setActiveSpaceId,
      selectEntity: setSelectedEntityId,
      setActiveView,
      transition: handleTransition,
      updateField: handleUpdateField,
      updateTitle: handleUpdateTitle,
      createRecord: handleCreateRecord,
      derive: handleDerive,
      removeEntity: handleRemoveEntity,
      applyProposal: handleApplyProposal,
      runPrompt: (p) => runPrompt(p),
    }),
    [
      base,
      activeSpaceId,
      selectedEntityId,
      activeView,
      appliedProposals,
      handleTransition,
      handleUpdateField,
      handleUpdateTitle,
      handleCreateRecord,
      handleDerive,
      handleRemoveEntity,
      handleApplyProposal,
      runPrompt,
    ]
  );

  const guided = useGuidedPlayback({
    base,
    isStreaming,
    runPrompt: (prompt) => runPrompt(prompt),
    selectEntity: setSelectedEntityId,
    setActiveSpaceId,
    setGraphFocus,
    transition: handleTransition,
    derive: handleDerive,
    applyProposal: handleApplyProposal,
    notify,
  });

  const guidedRef = useRef(guided);
  guidedRef.current = guided;
  const chromeRef = useRef({ settingsOpen, mobileNav, drawerOpen });
  chromeRef.current = { settingsOpen, mobileNav, drawerOpen };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
      );
      const player = guidedRef.current;
      const chrome = chromeRef.current;
      if (event.key === "Escape") {
        if (chrome.settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (chrome.mobileNav) {
          setMobileNav(false);
          return;
        }
        if (player.session) {
          player.stop();
          return;
        }
        if (chrome.drawerOpen) setDrawerOpen(false);
        return;
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.key === "g" || event.key === "G") && !player.session) {
        event.preventDefault();
        player.startAll();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activeSpace = base.spaces.find((s) => s.id === activeSpaceId) ?? base.spaces[0];
  const programDrawsGraph = openuiSource.includes("OntologyGraph(");

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;
    runPrompt(promptInput);
    setPromptInput("");
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#openui-canvas">
        Skip to workbench
      </a>
      {mobileNav && (
        <button type="button" className="nav-backdrop" aria-label="Close spaces" onClick={() => setMobileNav(false)} />
      )}
      <Sidebar
        base={base}
        activeSpaceId={activeSpaceId}
        mobileOpen={mobileNav}
        onSelectSpace={handleSelectSpace}
        onSelectType={handleSelectType}
        onCreateFromTemplate={handleCreateFromTemplate}
        onReset={handleReset}
      />

      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="btn-icon nav-toggle"
            aria-label={mobileNav ? "Close spaces" : "Open spaces"}
            aria-expanded={mobileNav}
            aria-controls="space-nav"
            onClick={() => setMobileNav((open) => !open)}
          >
            {mobileNav ? <X size={16} /> : <Menu size={16} />}
          </button>
          <form className="command-bar" onSubmit={handlePromptSubmit}>
            <Sparkles size={16} className="icon-accent" />
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Describe a workbench, schema change, derive flow, or due-soon check..."
              aria-label="Ontology workbench prompt"
            />
            <button type="submit" className="btn-sm btn-primary" disabled={isStreaming}>
              <Send size={13} /> Stream UI
            </button>
          </form>

          <div className="topbar-controls">
            <button
              type="button"
              className={`mode-pill ${byok.enabled ? "byok" : "demo"}`}
              onClick={() => setSettingsOpen(true)}
              title="Configure Demo vs BYOK LLM streaming mode"
            >
              <Settings size={13} />
              <span>{byok.enabled ? `BYOK · ${byok.model}` : "Demo Stream"}</span>
            </button>

            <button
              type="button"
              className="btn-icon"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-label="Toggle color theme"
              title="Toggle light / dark theme"
            >
              {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            <button
              type="button"
              className={`btn-sm ${drawerOpen ? "btn-secondary" : "btn-ghost"}`}
              onClick={() => setDrawerOpen((v) => !v)}
            >
              <Code2 size={14} /> Inspector
            </button>
          </div>
        </header>

        <div className="demo-row">
          <GuidedDemoBar
            session={guided.session}
            onPlayAll={guided.startAll}
            onPlay={guided.startStory}
            onPause={guided.pause}
            onResume={guided.resume}
            onSkip={guided.skip}
            onStop={guided.stop}
          />
          <div className="scenario-strip" aria-label="Quick streaming scenarios">
            {DEMO_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className="scenario-chip"
                onClick={() => runPrompt(sc.prompt)}
              >
                <span className="scenario-badge">{sc.badge}</span>
                <span>{sc.label}</span>
              </button>
            ))}
          </div>
        </div>

        <GraphDock
          space={activeSpace}
          focusTypeKey={graphFocus}
          selectedEntityId={selectedEntityId}
          suspended={programDrawsGraph}
          onFocusType={setGraphFocus}
          onSelectEntity={setSelectedEntityId}
          onTransition={handleTransition}
        />

        {toast && (
          <div className={`toast-banner toast-${toast.tone}`} role="status">
            {toast.tone === "error" ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
            <span>{toast.message}</span>
          </div>
        )}

        <div className="app-workspace-row">
          <main className="openui-canvas" id="openui-canvas" aria-busy={isStreaming}>
            {!openuiSource && (
              <div className="state-panel" role="status">
                <span className="pulse-dot" />
                <strong>Composing a workbench</strong>
                <p>OpenUI Lang is streaming from the ontology. The graph above is already live.</p>
              </div>
            )}
            <OntologyProvider value={contextValue}>
              <Renderer
                response={openuiSource}
                library={ontologyLibrary}
                isStreaming={isStreaming}
                onParseResult={setParseResult}
                onAction={(event) => {
                  appendLog(`OpenUI:${event.type}`, JSON.stringify(event.params ?? {}));
                }}
              />
            </OntologyProvider>
          </main>

          <InspectorDrawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            openuiSource={openuiSource}
            isStreaming={isStreaming}
            tokenCount={tokenCount}
            parseResult={parseResult}
            activeSpace={activeSpace}
            actionLog={actionLog}
          />
        </div>
      </div>

      <SettingsModal
        open={settingsOpen}
        config={byok}
        onSave={(next) => {
          setByok(next);
          saveBYOKConfig(next);
          notify("info", next.enabled ? `Switched to BYOK mode (${next.model}).` : "Switched to Zero-Config Demo Stream.");
        }}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
