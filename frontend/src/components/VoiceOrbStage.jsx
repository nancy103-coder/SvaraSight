import { MicIcon, SpeakerIcon, CameraIcon } from './Icons';

export function VoiceOrbStage({
  activeMode,
  voiceState,
  handsFree,
  interimTranscript,
  voiceError,
  speechRate,
  speechSupported,
  asrLocaleSupported,
  ttsVoiceAvailable,
  ttsStatus,
  language,
  promptText,
  onPromptChange,
  onToggleHandsFree,
  onSingleListen,
  onStopListening,
  onStopSpeaking,
  docStatus,
  onPauseReading,
  onResumeReading,
  onRepeatLast,
  onSlower,
  onFaster,
  onNewConversation,
  onHelp,
  onSubmitPrompt,
  onOpenCamera,
  latestAssistantMessage,
  canRepeat,
  hasMessages,
  copy,
}) {
  const isListening = voiceState === 'listening';
  const isSpeaking = voiceState === 'speaking';
  const isProcessing = voiceState === 'processing';

  const statusMap = {
    idle: copy.statusIdle,
    listening: copy.statusListening,
    processing: copy.statusProcessing,
    speaking: copy.statusSpeaking,
    paused: copy.statusPaused,
    error: copy.statusError,
  };

  return (
    <section
      className={`voice-stage state-${voiceState}`}
      aria-label={copy.tagline}
    >
      <div className="voice-stage-top">
        <div className={`status-banner ${voiceState}`} role="status" aria-live="assertive">
          <span className="status-pulse" aria-hidden="true" />
          <span>{statusMap[voiceState] || copy.statusIdle}</span>
        </div>

        <div className="stage-meta-right">
          <span className="mode-pill" aria-live="polite">
            <strong>{activeMode.title}</strong> · {speechRate.toFixed(2)}x
          </span>
          <button
            type="button"
            className={`handsfree-pill ${handsFree ? 'active' : ''}`}
            aria-pressed={handsFree}
            onClick={onToggleHandsFree}
            disabled={!speechSupported && !handsFree}
          >
            <span className="handsfree-dot" aria-hidden="true" />
            <span>{handsFree ? copy.handsFreeOn : copy.handsFreeOff}</span>
          </button>
        </div>
      </div>

      {/* Central Luminous Acoustic Orb */}
      <div className="orb-centerpiece">
        <div className="mic-orb-wrap">
          <div className={`orb-glow ${voiceState}`} aria-hidden="true" />
          <div className={`orb-ring ring-outer ${voiceState}`} aria-hidden="true" />
          <div className={`orb-ring ring-inner ${voiceState}`} aria-hidden="true" />
          <button
            type="button"
            className={`mic-orb-button ${voiceState}`}
            aria-pressed={isListening}
            aria-label={
              isListening
                ? copy.micStop
                : isSpeaking
                  ? `${copy.stopAudio} & ${copy.micStart}`
                  : copy.micStart
            }
            onClick={isListening ? onStopListening : onSingleListen}
            disabled={isProcessing}
          >
            <MicIcon size={44} />
            <span className="mic-orb-label">
              {isListening ? copy.micStop : copy.micStart}
            </span>
          </button>
        </div>

        <p className="privacy-disclosure">{copy.handsFreePrivacyNote}</p>
      </div>

      {interimTranscript && (
        <div className="interim-transcript" aria-live="polite">
          &ldquo;{interimTranscript}&rdquo;
        </div>
      )}

      {voiceError && (
        <div className="error-box error-with-action" role="alert">
          <span>{voiceError}</span>
          {speechSupported && (
            <button
              type="button"
              className="btn-inline-speak"
              onClick={onSingleListen}
            >
              {copy.retryMic}
            </button>
          )}
        </div>
      )}

      {/* Language support warnings — shown when browser can't handle the selected locale */}
      {asrLocaleSupported === false && (
        <div className="voice-lang-warning" role="note" aria-live="polite">
          <span className="voice-lang-warning-icon" aria-hidden="true">⚠</span>
          <span>
            {language === 'hi'
              ? 'यह ब्राउज़र हिंदी वाक् पहचान का समर्थन नहीं करता। कृपया टाइप करें या Chrome उपयोग करें।'
              : 'This browser does not support speech recognition for the selected language. Please type below or use Chrome/Edge.'}
          </span>
        </div>
      )}

      {ttsStatus === 'fallback' && (
        <div className="voice-lang-warning" role="note" aria-live="polite">
          <span className="voice-lang-warning-icon" aria-hidden="true">⚠</span>
          <span>
            {language === 'hi'
              ? 'प्राकृतिक Sarvam आवाज़ उपलब्ध नहीं है — ब्राउज़र की डिफ़ॉल्ट आवाज़ उपयोग हो रही है।'
              : 'Natural Sarvam voice is unavailable — using browser fallback voice.'}
          </span>
        </div>
      )}

      {ttsVoiceAvailable === false && (
        <div className="voice-lang-warning" role="note" aria-live="polite">
          <span className="voice-lang-warning-icon" aria-hidden="true">⚠</span>
          <span>
            {language === 'hi'
              ? 'हिंदी TTS आवाज़ इस ब्राउज़र में उपलब्ध नहीं है। ध्वनि प्रतिक्रिया डिफ़ॉल्ट आवाज़ में बोल सकती है।'
              : 'No voice is available for the selected language in this browser. Audio responses may use the system default voice.'}
          </span>
        </div>
      )}

      {/* Latest Assistant Spoken Response Spotlight */}
      {latestAssistantMessage && (
        <div className="latest-spotlight" aria-live="polite">
          <div className="spotlight-header">
            <span className="spotlight-label">
              {latestAssistantMessage.headline || copy.latestReply}
            </span>
            {latestAssistantMessage.source && (
              <span className={`source-badge source-${latestAssistantMessage.source}`}>
                {latestAssistantMessage.source}
              </span>
            )}
          </div>
          <p className="spotlight-text">{latestAssistantMessage.text}</p>
          {latestAssistantMessage.disclaimer && (
            <p className="turn-disclaimer" role="note">
              {latestAssistantMessage.disclaimer}
            </p>
          )}
        </div>
      )}

      {/* Onboarding Quick Suggested Actions (shown until conversation begins) */}
      {!hasMessages && copy.suggestedPrompts?.length > 0 && (
        <div className="suggested-strip" aria-label={copy.suggestedLabel}>
          <span className="suggested-label">{copy.suggestedLabel}</span>
          <div className="suggested-chips">
            {copy.suggestedPrompts.map((item) => (
              <button
                key={item}
                type="button"
                className="suggested-chip-btn"
                onClick={() => onSubmitPrompt(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Essential Voice & Session Controls */}
      <div className="quick-actions-row" role="group" aria-label="Voice and session controls">
        <button
          type="button"
          className="btn-secondary btn-stop-prominent"
          onClick={onStopSpeaking}
          disabled={!isSpeaking}
        >
          <SpeakerIcon />
          <span>{copy.stopAudio}</span>
        </button>

        {docStatus === 'reading' && (
          <button
            type="button"
            className="btn-primary btn-stop-prominent"
            onClick={onPauseReading}
          >
            <span>{copy.pauseReading}</span>
          </button>
        )}

        {docStatus === 'paused' && (
          <button
            type="button"
            className="btn-primary btn-stop-prominent"
            onClick={onResumeReading}
          >
            <span>{copy.resumeReading}</span>
          </button>
        )}

        <button
          type="button"
          className="btn-secondary"
          onClick={onRepeatLast}
          disabled={!canRepeat}
        >
          <span>{copy.repeatLast}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={onSlower}
          aria-label={copy.slower}
        >
          <span>{copy.slower}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={onFaster}
          aria-label={copy.faster}
        >
          <span>{copy.faster}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={onOpenCamera}
        >
          <CameraIcon />
          <span>{copy.camera}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={onHelp}
        >
          <span>{copy.help}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={onNewConversation}
        >
          <span>{copy.newChat}</span>
        </button>
      </div>

      {/* Accessible Keyboard / Text Fallback */}
      <form
        className="prompt-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmitPrompt(promptText);
        }}
      >
        <label htmlFor="assistant-prompt-input" className="sr-only">
          {copy.inputPlaceholder}
        </label>
        <div className="prompt-input-row">
          <input
            id="assistant-prompt-input"
            type="text"
            className="prompt-input"
            value={promptText}
            onChange={(event) => onPromptChange(event.target.value)}
            placeholder={copy.inputPlaceholder}
            disabled={isProcessing}
          />
          <button
            type="submit"
            className="btn-primary"
            disabled={isProcessing || !promptText.trim()}
          >
            {copy.sendPrompt}
          </button>
        </div>
        <p className="shortcut-hint">{copy.shortcutHint}</p>
      </form>
    </section>
  );
}
