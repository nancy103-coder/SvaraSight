import { useState } from 'react';
import { LANGUAGES } from '../data/modes';
import { BrandIcon } from './Icons';

const TEXT_SIZE_LABELS = {
  normal: 'A',
  large: 'A+',
  xlarge: 'A++',
};

export function SiteHeader({
  language,
  onLanguageChange,
  highContrast,
  onToggleHighContrast,
  textSize,
  onCycleTextSize,
  health,
  copy,
  onScrollToFeatures,
  onScrollToHow,
  onScrollToVoice,
  onHelp,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isOnline = health?.status === 'ok';
  const aiLabel = health?.ai_mode === 'configured' ? copy.aiModeBadge : copy.localModeBadge;

  const handleNavClick = (fn) => {
    setMobileMenuOpen(false);
    fn?.();
  };

  return (
    <header className="top-bar-new" role="banner">
      <div className="nav-inner">
        {/* Logo */}
        <a
          href="#main-voice-workspace"
          className="nav-logo"
          aria-label={`SVARASIGHT — ${copy.tagline}`}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="nav-logo-mark" aria-hidden="true">
            <BrandIcon />
          </div>
          <div>
            <span className="nav-logo-text">SVARASIGHT</span>
            <span className="nav-logo-sub">{copy.tagline}</span>
          </div>
        </a>

        {/* Desktop Nav Links */}
        <nav aria-label={copy.navHome || 'Main navigation'}>
          <ul className="nav-links">
            <li>
              <button
                type="button"
                className="nav-link-btn"
                onClick={onScrollToVoice}
              >
                {copy.navHome}
              </button>
            </li>
            <li>
              <button
                type="button"
                className="nav-link-btn"
                onClick={onScrollToFeatures}
              >
                {copy.navFeatures}
              </button>
            </li>
            <li>
              <button
                type="button"
                className="nav-link-btn"
                onClick={onScrollToHow}
              >
                {copy.navHow}
              </button>
            </li>
            <li>
              <button
                type="button"
                className="nav-link-btn"
                onClick={() => {
                  onScrollToVoice?.();
                  onHelp?.();
                }}
              >
                {copy.help}
              </button>
            </li>
          </ul>
        </nav>

        {/* Right controls */}
        <div className="nav-right">
          {/* Backend status */}
          <div
            className="health-pill"
            role="status"
            aria-live="polite"
            aria-label={`${isOnline ? copy.backendOnline : copy.backendOffline}${isOnline ? `, ${aiLabel}` : ''}`}
          >
            <span
              className={`health-dot ${health === null ? '' : isOnline ? 'online' : 'offline'}`}
              aria-hidden="true"
            />
            <span>
              {isOnline
                ? `${copy.backendOnline} · ${aiLabel}${health?.ocr_available ? ` · ${copy.ocrReadyBadge}` : ''}`
                : copy.backendOffline}
            </span>
          </div>

          {/* Accessibility controls */}
          <div
            className="nav-a11y-group"
            role="group"
            aria-label={`${copy.highContrastLabel} & ${copy.textSizeLabel}`}
          >
            <button
              type="button"
              className="nav-a11y-btn"
              aria-pressed={highContrast}
              aria-label={copy.highContrastLabel}
              onClick={onToggleHighContrast}
              title={copy.highContrastLabel}
            >
              ◑
            </button>
            <button
              type="button"
              className="nav-a11y-btn"
              aria-label={`${copy.textSizeLabel}: ${textSize}`}
              onClick={onCycleTextSize}
              title={copy.textSizeLabel}
            >
              {TEXT_SIZE_LABELS[textSize] || 'A'}
            </button>
          </div>

          {/* Language selector */}
          <div
            className="nav-lang-group"
            role="group"
            aria-label={copy.supportedLanguagesLabel}
          >
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                className="nav-lang-btn"
                aria-pressed={language === lang.code}
                aria-label={`${lang.label} (${lang.nativeLabel})`}
                onClick={() => onLanguageChange(lang.code)}
              >
                {lang.nativeLabel}
              </button>
            ))}
          </div>

          {/* Mobile menu button */}
          <button
            type="button"
            className="nav-mobile-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? copy.navMenuClose : copy.navMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {/* Responsive Mobile/Tablet Navigation & Accessibility Drawer */}
      {mobileMenuOpen && (
        <div id="mobile-nav-drawer" className="mobile-nav-drawer">
          <nav aria-label={copy.navHome || 'Mobile navigation'}>
            <ul className="mobile-nav-links">
              <li>
                <button type="button" className="mobile-nav-btn" onClick={() => handleNavClick(onScrollToVoice)}>
                  {copy.navHome}
                </button>
              </li>
              <li>
                <button type="button" className="mobile-nav-btn" onClick={() => handleNavClick(onScrollToFeatures)}>
                  {copy.navFeatures}
                </button>
              </li>
              <li>
                <button type="button" className="mobile-nav-btn" onClick={() => handleNavClick(onScrollToHow)}>
                  {copy.navHow}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="mobile-nav-btn"
                  onClick={() => {
                    handleNavClick(() => {
                      onScrollToVoice?.();
                      onHelp?.();
                    });
                  }}
                >
                  {copy.help}
                </button>
              </li>
            </ul>
          </nav>

          <div className="mobile-nav-a11y">
            <button
              type="button"
              className="btn-secondary"
              aria-pressed={highContrast}
              onClick={onToggleHighContrast}
            >
              ◑ {copy.highContrastLabel}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onCycleTextSize}
            >
              {TEXT_SIZE_LABELS[textSize] || 'A'} · {copy.textSizeLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
