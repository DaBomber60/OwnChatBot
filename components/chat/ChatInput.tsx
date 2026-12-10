import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { CHAT_INPUT_MAX_HEIGHT, CHAT_INPUT_MIN_HEIGHT } from '../../lib/chat/layout';

interface ChatInputProps {
  input: string;
  setInput: (v: string) => void;
  loading: boolean;
  isStreaming: boolean;
  generatingVariant: number | null;
  /** Compact layouts hide the composer while a message is being edited. */
  isCompactScreen: boolean;
  editingMessageIndex: number | null;
  showScrollToLatest: boolean;
  onSend: () => void;
  onStop: () => void;
  /** Touch landed on the scroll-to-latest button (fires before the tap completes). */
  onScrollToLatestPress: () => void;
  onScrollToLatest: () => void;
}

export function ChatInput({
  input, setInput, loading, isStreaming, generatingVariant,
  isCompactScreen, editingMessageIndex, showScrollToLatest,
  onSend, onStop, onScrollToLatestPress, onScrollToLatest,
}: ChatInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hidden = isCompactScreen && editingMessageIndex !== null;

  const fitToDraft = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    // Measuring drops the textarea to its natural height for a moment. Hold the composer's height
    // meanwhile: if it shrank, the message list would grow, the browser would clamp a list sitting at
    // the bottom to that shorter scroll range, and it would be left off the bottom once this regrows.
    const composer = containerRef.current;
    if (composer) composer.style.minHeight = `${composer.getBoundingClientRect().height}px`;
    textarea.style.height = 'auto';
    // scrollHeight leaves out the border, which border-box sizing counts in the height
    const border = textarea.offsetHeight - textarea.clientHeight;
    const height = Math.max(CHAT_INPUT_MIN_HEIGHT, Math.min(textarea.scrollHeight + border, CHAT_INPUT_MAX_HEIGHT));
    textarea.style.height = `${height}px`;
    if (composer) {
      composer.style.minHeight = '';
      // The send button follows this up to its full size (.chat-send-button)
      composer.style.setProperty('--chat-input-height', `${height}px`);
    }
  }, []);

  // Covers typing, clearing after a send and restoring the draft of a stopped reply
  useLayoutEffect(fitToDraft, [input, hidden, fitToDraft]);

  // A rotation or unfold rewraps the draft
  useEffect(() => {
    window.addEventListener('resize', fitToDraft);
    return () => window.removeEventListener('resize', fitToDraft);
  }, [fitToDraft]);

  if (hidden) return null;

  // Touch taps jump on touchend, while the list is still held from touchstart, instead of
  // waiting for a click that may or may not follow a tap made mid-fling.
  const handleScrollTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (e.cancelable) e.preventDefault(); // this was the tap; skip the click that would follow
    const touch = e.changedTouches[0];
    const r = e.currentTarget.getBoundingClientRect();
    if (touch && touch.clientX >= r.left && touch.clientX <= r.right && touch.clientY >= r.top && touch.clientY <= r.bottom) {
      onScrollToLatest();
    }
  };

  return (
    <div className="chat-input-container" ref={containerRef}>
      <button
        type="button"
        className={`chat-scroll-btn${!showScrollToLatest ? ' chat-scroll-btn--hidden' : ''}`}
        onTouchStart={onScrollToLatestPress}
        onTouchEnd={handleScrollTouchEnd}
        onClick={onScrollToLatest}
        aria-label="Scroll to latest messages"
        title="Scroll to latest"
        disabled={!showScrollToLatest}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div className="chat-input-row">
        <textarea
          ref={textareaRef}
          className="form-textarea chat-input flex-1"
          rows={1}
          enterKeyHint="send"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your message..."
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); } }}
          disabled={loading}
        />
        {isStreaming || generatingVariant !== null ? (
          <button className="btn btn-danger chat-send-button" onClick={onStop} title="Stop" aria-label="Stop">🟥</button>
        ) : (
          <button
            className="btn btn-primary chat-send-button"
            onClick={onSend}
            disabled={loading || !input.trim()}
            title="Send (Shift+Enter for a new line)"
            aria-label="Send message"
          >
            {loading ? '⏳' : '📤'}
          </button>
        )}
      </div>
    </div>
  );
}
