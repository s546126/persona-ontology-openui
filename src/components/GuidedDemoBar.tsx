import React from "react";
import { Pause, Play, SkipForward, Square } from "lucide-react";
import { GUIDED_STORIES, storyById, type GuidedSession } from "../streaming/guided";

interface GuidedDemoBarProps {
  session: GuidedSession | null;
  onPlayAll: () => void;
  onPlay: (storyId: string) => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onStop: () => void;
}

export const GuidedDemoBar: React.FC<GuidedDemoBarProps> = ({
  session,
  onPlayAll,
  onPlay,
  onPause,
  onResume,
  onSkip,
  onStop,
}) => {
  const story = session ? storyById(session.storyId) : undefined;
  const step = story?.steps[session?.stepIndex ?? 0];
  const storyPos = session ? session.queue.indexOf(session.storyId) + 1 : 0;

  return (
    <div className="guided-wrap">
      {!session && (
        <div className="guided-bar">
          <button type="button" className="btn-sm btn-primary guided-play" onClick={onPlayAll}>
            <Play size={13} />
            Play guided demo
          </button>
          <div className="guided-stories" role="list" aria-label="Guided stories">
            {GUIDED_STORIES.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className="scenario-chip"
                title={item.summary}
                onClick={() => onPlay(item.id)}
              >
                <span className="scenario-badge">{index + 1}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {session && story && step && (
        <div className="guided-player" role="region" aria-label="Guided demo" aria-live="polite">
          <button
            type="button"
            className="btn-icon"
            onClick={session.status === "playing" ? onPause : onResume}
            aria-label={session.status === "playing" ? "Pause guided demo" : "Resume guided demo"}
          >
            {session.status === "playing" ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <div className="guided-copy">
            <div className="guided-kicker">
              Story {storyPos} of {session.queue.length} · {story.title} · Step {session.stepIndex + 1} of {story.steps.length}
              {session.status === "paused" ? " · Paused" : ""}
            </div>
            <strong>{step.caption}</strong>
            <p>{step.detail}</p>
          </div>
          <div className="guided-actions">
            <button type="button" className="btn-xs btn-secondary" onClick={onSkip}>
              <SkipForward size={12} /> Skip
            </button>
            <button type="button" className="btn-xs btn-ghost" onClick={onStop}>
              <Square size={11} /> Stop
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
