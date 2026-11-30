import { useState } from 'react';
import { SpeakerIcon } from './Icons';

const SOURCE_LABELS = {
  en: {
    ai: 'AI',
    'local-ocr': 'Local OCR',
    'local-command': 'Voice Command',
    'local-rule': 'Local Safety',
    'local-fallback': 'Local Mode',
    demo: 'Demo Sample',
    unavailable: 'Unavailable',
  },
  hi: {
    ai: 'AI',
    'local-ocr': 'लोकल OCR',
    'local-command': 'वॉइस कमांड',
    'local-rule': 'लोकल सुरक्षा',
    'local-fallback': 'लोकल मोड',
    demo: 'डेमो नमूना',
    unavailable: 'अनुपलब्ध',
  },
  kn: {
    ai: 'AI',
    'local-ocr': 'ಲೋಕಲ್ OCR',
    'local-command': 'ಧ್ವನಿ ಆಜ್ಞೆ',
    'local-rule': 'ಲೋಕಲ್ ಸುರಕ್ಷತೆ',
    'local-fallback': 'ಲೋಕಲ್ ಮೋಡ್',
    demo: 'ಡೆಮೊ ಮಾದರಿ',
    unavailable: 'ಲಭ್ಯವಿಲ್ಲ',
  },
};

const YOU_LABELS = { en: 'You', hi: 'आप', kn: 'ನೀವು' };

export function ConversationFeed({ messages, onReadAloud, copy, language = 'en' }) {
  const youLabel = YOU_LABELS[language] || YOU_LABELS.en;
  const sourceMap = SOURCE_LABELS[language] || SOURCE_LABELS.en;
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      className="conversation-drawer"
      aria-labelledby="conversation-heading"
    >
      <div className="conversation-drawer-bar">
        <button
          type="button"
          className="drawer-toggle-btn"
          aria-expanded={expanded}
          aria-controls="conversation-history-body"
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span id="conversation-heading" className="panel-title">
            {copy.conversationHeading}
          </span>
          <span className="meta-tag">{copy.turnsCount(messages.length)}</span>
          <span className="drawer-chevron" aria-hidden="true">
            {expanded ? copy.hideHistory : copy.showHistory}
          </span>
        </button>
      </div>

      {expanded && (
        <div id="conversation-history-body" className="conversation-list" aria-live="polite">
          {messages.length === 0 ? (
            <div className="empty-conversation">
              <p>{copy.emptyHistory}</p>
            </div>
          ) : (
            messages.map((msg) => (
              <article
                key={msg.id}
                className={`chat-turn ${msg.role === 'user' ? 'turn-user' : 'turn-assistant'}`}
              >
                <div className="turn-meta">
                  <strong>{msg.role === 'user' ? youLabel : msg.headline || 'SVARASIGHT'}</strong>
                  {msg.source && (
                    <span className={`source-badge source-${msg.source}`}>
                      {sourceMap[msg.source] || msg.source}
                    </span>
                  )}
                </div>

                <p className="turn-text">{msg.text}</p>

                {msg.details?.length > 0 && (
                  <ul className="turn-details">
                    {msg.details.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}

                {msg.disclaimer && (
                  <p className="turn-disclaimer" role="note">
                    {msg.disclaimer}
                  </p>
                )}

                {msg.role === 'assistant' && msg.text && (
                  <button
                    type="button"
                    className="btn-inline-speak"
                    onClick={() => onReadAloud(msg.text)}
                  >
                    <SpeakerIcon />
                    <span>{copy.readAloud}</span>
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </section>
  );
}
