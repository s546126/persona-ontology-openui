import { useEffect, useRef, useState } from "react";
import type { Base, SchemaProposal } from "../kernel";
import {
  advanceGuidedSession,
  planGuidedStep,
  storyById,
  type GuidedMemory,
  type GuidedSession,
} from "../streaming/guided";
import { movingHouseProposal } from "../streaming/scenarios";

export interface GuidedPlaybackApi {
  base: Base;
  isStreaming: boolean;
  runPrompt: (prompt: string) => void;
  selectEntity: (entityId: string | null) => void;
  setActiveSpaceId: (spaceId: string) => void;
  setGraphFocus: (typeKey: string | null) => void;
  transition: (spaceId: string, entityId: string, toStatus: string) => boolean;
  derive: (spaceId: string, sourceEntityId: string, targetTypeKey: string, title?: string) => string | null;
  applyProposal: (proposal: SchemaProposal) => boolean;
  notify: (tone: "success" | "error" | "info", message: string) => void;
}

const HOLD_MS = 1350;
const AFTER_STREAM_MS = 700;

export function useGuidedPlayback(api: GuidedPlaybackApi) {
  const [session, setSession] = useState<GuidedSession | null>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const appliedKey = useRef("");
  const memoryRef = useRef<GuidedMemory>({});
  const playSeq = useRef(0);

  useEffect(() => {
    if (!session || session.status !== "playing") return;
    const story = storyById(session.storyId);
    const step = story?.steps[session.stepIndex];
    if (!story || !step) {
      setSession(null);
      return;
    }

    const key = `${session.playId}:${session.storyId}:${session.stepIndex}`;
    if (appliedKey.current !== key) {
      appliedKey.current = key;
      try {
        const planned = planGuidedStep(apiRef.current.base, step, memoryRef.current);
        memoryRef.current = planned.memory;
        const effect = planned.effect;
        if (effect.focusTypeKey !== undefined) apiRef.current.setGraphFocus(effect.focusTypeKey);
        if (effect.prompt) apiRef.current.runPrompt(effect.prompt);
        if (effect.select) {
          apiRef.current.setActiveSpaceId(effect.select.spaceId);
          apiRef.current.selectEntity(effect.select.entityId);
        }
        if (effect.derive) {
          const createdId = apiRef.current.derive(
            effect.derive.spaceId,
            effect.derive.sourceEntityId,
            effect.derive.targetType,
            effect.derive.title
          );
          if (createdId) {
            memoryRef.current = { spaceId: effect.derive.spaceId, entityId: createdId };
            apiRef.current.setActiveSpaceId(effect.derive.spaceId);
            apiRef.current.selectEntity(createdId);
          }
        }
        if (effect.transition) {
          const ok = apiRef.current.transition(
            effect.transition.spaceId,
            effect.transition.entityId,
            effect.transition.toStatus
          );
          if (effect.transition.expect === "ok" && !ok) {
            apiRef.current.notify("error", "Guided step could not apply that transition.");
          }
        }
        if (effect.applyMovingSpace) {
          const proposal = movingHouseProposal();
          const exists = apiRef.current.base.spaces.some((space) => space.id === proposal.spaceId);
          if (exists && proposal.spaceId) {
            apiRef.current.setActiveSpaceId(proposal.spaceId);
          } else {
            apiRef.current.applyProposal(proposal);
          }
        }
        setSession((current) =>
          current && current.playId === session.playId
            ? { ...current, phase: effect.prompt ? "wait-stream" : "hold" }
            : current
        );
      } catch (err) {
        apiRef.current.notify("error", err instanceof Error ? err.message : String(err));
        setSession(null);
      }
      return;
    }

    if (session.phase === "wait-stream") {
      if (apiRef.current.isStreaming) return;
      const timer = window.setTimeout(() => {
        document.getElementById("ontology-graph")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        setSession((current) =>
          current && current.phase === "wait-stream" ? { ...current, phase: "hold" } : current
        );
      }, AFTER_STREAM_MS);
      return () => window.clearTimeout(timer);
    }

    if (session.phase === "hold") {
      const timer = window.setTimeout(() => {
        setSession((current) => {
          if (!current || current.status !== "playing" || current.phase !== "hold") return current;
          const advanced = advanceGuidedSession(current);
          if (advanced.resetMemory) memoryRef.current = {};
          return advanced.session;
        });
      }, HOLD_MS);
      return () => window.clearTimeout(timer);
    }
  }, [session, api.isStreaming, api.base]);

  const start = (queue: string[]) => {
    const first = queue[0];
    if (!first || !storyById(first)) return;
    playSeq.current += 1;
    appliedKey.current = "";
    memoryRef.current = {};
    setSession({
      playId: playSeq.current,
      status: "playing",
      queue,
      storyId: first,
      stepIndex: 0,
      phase: "run",
    });
  };

  return {
    session,
    startAll: () => start(["goal-to-done", "needs-attention", "guardrail-to-space"]),
    startStory: (storyId: string) => start([storyId]),
    pause: () => setSession((current) => (current ? { ...current, status: "paused" } : current)),
    resume: () => setSession((current) => (current ? { ...current, status: "playing" } : current)),
    skip: () =>
      setSession((current) => {
        if (!current) return current;
        const advanced = advanceGuidedSession({ ...current, status: "playing" });
        if (advanced.resetMemory) memoryRef.current = {};
        return advanced.session;
      }),
    stop: () => setSession(null),
  };
}
