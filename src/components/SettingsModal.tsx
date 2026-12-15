import React, { useState } from "react";
import { KeyRound, ShieldCheck, X } from "lucide-react";
import type { BYOKConfig } from "../streaming";

interface SettingsModalProps {
  open: boolean;
  config: BYOKConfig;
  onSave: (cfg: BYOKConfig) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  config,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<BYOKConfig>(config);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Streaming Engine Settings">
      <div className="modal-card">
        <div className="modal-head">
          <div className="ou-card-title-group">
            <KeyRound size={16} className="icon-accent" />
            <h3>Streaming Engine Mode</h3>
          </div>
          <button type="button" className="btn-icon-xs" onClick={onClose} aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="mode-toggle-card">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            />
            <div>
              <strong>Enable BYOK Live LLM Mode</strong>
              <p className="muted-sm">
                Off (default) uses Zero-Config Real Streaming Demo Mode so judges can test immediately without API keys.
              </p>
            </div>
          </label>

          <div className={`byok-fields ${draft.enabled ? "" : "disabled"}`}>
            <label className="field-label">
              <span>OpenUI Cloud / OpenAI-Compatible Endpoint</span>
              <input
                type="url"
                className="ou-input"
                disabled={!draft.enabled}
                value={draft.endpoint}
                onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })}
                placeholder="https://api.openai.com/v1/chat/completions"
              />
            </label>

            <label className="field-label">
              <span>Model Name</span>
              <input
                type="text"
                className="ou-input"
                disabled={!draft.enabled}
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                placeholder="gpt-4o-mini"
              />
            </label>

            <label className="field-label">
              <span>API Key (Session Memory Only)</span>
              <input
                type="password"
                className="ou-input"
                disabled={!draft.enabled}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="sk-..."
                autoComplete="off"
              />
            </label>
          </div>

          <div className="security-note">
            <ShieldCheck size={14} />
            <span>
              Your API key is kept strictly in browser session memory and is never persisted to disk or sent anywhere except your configured endpoint.
            </span>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-sm btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-sm btn-primary">
              Save Mode
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
