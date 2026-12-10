import React from 'react';
import { useRouter } from 'next/router';
import { Avatar } from '../Avatar';
import { characterAvatarUrl, type CharacterAvatarSource } from '../../lib/avatar';

interface ChatHeaderProps {
  session: { persona: { name: string }; character: CharacterAvatarSource & { name: string } };
  isBurgerMenuOpen: boolean;
  setIsBurgerMenuOpen: (v: boolean | ((prev: boolean) => boolean)) => void;
  devMode: boolean;
  notesContent: string;
  headerRef: React.Ref<HTMLElement>;
  onOpenNotes: () => void;
  onOpenSummary: () => void;
  onOpenLorebooks: () => void;
  onDownloadLog: () => void;
  onDownloadRequest: () => void;
  onDownloadResponse: () => void;
  /** Truncation is only active once the history stopped fitting in the context window. */
  truncationActive?: boolean;
  onOpenTruncationInfo?: () => void;
  /** Site-wide model; the picker is hidden when there are no options. */
  currentModel: string;
  modelOptions: string[];
  onSelectModel: (model: string) => void;
}

export function ChatHeader({
  session, isBurgerMenuOpen, setIsBurgerMenuOpen, devMode,
  headerRef, onOpenNotes, onOpenSummary, onOpenLorebooks,
  onDownloadLog, onDownloadRequest, onDownloadResponse,
  truncationActive, onOpenTruncationInfo,
  currentModel, modelOptions, onSelectModel,
}: ChatHeaderProps) {
  const router = useRouter();

  return (
    <>
      {isBurgerMenuOpen && (
        <div className="burger-menu-backdrop" onClick={() => setIsBurgerMenuOpen(false)} aria-hidden="true" />
      )}
      <header className="chat-header" ref={headerRef}>
        <div className="chat-header-compact">
          <button
            className="btn btn-secondary burger-menu-btn"
            onClick={() => setIsBurgerMenuOpen(prev => !prev)}
            aria-label="Toggle nav menu"
          >
            {isBurgerMenuOpen ? '✖️' : '☰'}
          </button>

          <div className="chat-title-section">
            <h1 className="chat-title mb-2">
              <span className="persona-name">{session.persona.name}</span>
              <span className="title-separator">&amp;</span>
              <span className="character-name">{session.character.name}</span>
            </h1>
          </div>

          <Avatar
            name={session.character.name}
            src={characterAvatarUrl(session.character)}
            size="32px"
            className="chat-header-avatar"
            label={session.character.name}
          />
        </div>

        {isBurgerMenuOpen && (
          <div className="burger-menu-content">
            <div className="burger-menu-section">
              <div className="burger-menu-label">Navigation</div>
              <div className="burger-menu-buttons">
                <button className="btn btn-secondary btn-menu-item" onClick={() => { router.push('/chat'); setIsBurgerMenuOpen(false); }}>
                  💬 Chats
                </button>
                <button className="btn btn-secondary btn-menu-item" onClick={() => { router.push('/'); setIsBurgerMenuOpen(false); }}>
                  🏠 Home
                </button>
              </div>
            </div>

            <div className="burger-menu-section">
              <div className="burger-menu-label">Actions</div>
              <div className="burger-menu-buttons">
                <button className="btn btn-secondary btn-menu-item" onClick={() => { onOpenNotes(); setIsBurgerMenuOpen(false); }}>
                  📝 Notes
                </button>
                <button className="btn btn-secondary btn-menu-item" onClick={() => { onOpenSummary(); setIsBurgerMenuOpen(false); }}>
                  📄 Summary
                </button>
                <button className="btn btn-secondary btn-menu-item" onClick={() => { onOpenLorebooks(); setIsBurgerMenuOpen(false); }}>
                  📖 Lorebooks
                </button>
                {modelOptions.length > 0 && (
                  <div className="burger-menu-select" title="Model used for all chats">
                    <span className="burger-menu-select__icon" aria-hidden="true">🤖</span>
                    <select
                      className="burger-menu-select__input"
                      aria-label="Model"
                      value={currentModel}
                      onChange={(e) => onSelectModel(e.target.value)}
                    >
                      {modelOptions.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {truncationActive && onOpenTruncationInfo && (
              <div className="burger-menu-section">
                <div className="burger-menu-label">Warnings</div>
                <div className="burger-menu-buttons">
                  <button
                    className="btn btn-menu-item btn-warning-item"
                    onClick={() => { onOpenTruncationInfo(); setIsBurgerMenuOpen(false); }}
                  >
                    ⚠️ Truncation enabled
                  </button>
                </div>
              </div>
            )}

            {devMode && (
              <div className="burger-menu-section">
                <div className="burger-menu-label">Debug</div>
                <div className="burger-menu-buttons">
                  <button className="btn btn-secondary btn-small btn-menu-item" onClick={() => { onDownloadLog(); setIsBurgerMenuOpen(false); }}>
                    📁 Log
                  </button>
                  <button className="btn btn-secondary btn-small btn-menu-item" onClick={() => { onDownloadRequest(); setIsBurgerMenuOpen(false); }}>
                    🔧 Request
                  </button>
                  <button className="btn btn-secondary btn-small btn-menu-item" onClick={() => { onDownloadResponse(); setIsBurgerMenuOpen(false); }}>
                    🧾 Response
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </header>
    </>
  );
}
