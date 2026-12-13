const DEFAULT_API_BASE =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_API_BASE_URL
    : '';

export function resolveApiBase(rawInput = DEFAULT_API_BASE) {
  const raw = (rawInput || '').trim();
  if (!raw) return '/api';

  const trimmed = raw.replace(/\/+$/, '');
  if (trimmed === '/api' || trimmed.endsWith('/api')) {
    return trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')
      ? trimmed
      : `https://${trimmed}`;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return `${trimmed}/api`;
  }

  return `https://${trimmed}/api`;
}

const API_BASE = resolveApiBase();

async function parseJsonResponse(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload?.error?.message ||
      payload?.detail ||
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error('Unexpected response format from server.');
  }

  return payload;
}

export async function fetchHealth() {
  const response = await fetch(`${API_BASE}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseJsonResponse(response);
}

export async function queryAssistant({ prompt, mode, language, context = null }) {
  const response = await fetch(`${API_BASE}/assistant/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ prompt, mode, language, context }),
  });
  return parseJsonResponse(response);
}

export async function uploadVisionImage({ file, mode, language, question = '' }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);
  formData.append('language', language);
  if (question) {
    formData.append('question', question);
  }

  const response = await fetch(`${API_BASE}/vision/upload`, {
    method: 'POST',
    body: formData,
  });
  return parseJsonResponse(response);
}

export async function analyzeSafety({ message, language }) {
  const response = await fetch(`${API_BASE}/safety/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ message, language }),
  });
  return parseJsonResponse(response);
}

export async function analyzeSafetyImage({ file, language }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', language);

  const response = await fetch(`${API_BASE}/safety/analyze-image`, {
    method: 'POST',
    body: formData,
  });
  return parseJsonResponse(response);
}

export async function synthesizeSpeech({ text, language, pace = 1.0, signal }) {
  const response = await fetch(`${API_BASE}/assistant/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({ text, language, pace }),
    signal,
  });

  if (!response.ok) {
    let message = `TTS request failed with status ${response.status}`;
    try {
      const payload = await response.json();
      message = payload?.error?.message || payload?.detail || message;
    } catch {
      // Non-JSON error response
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error('TTS endpoint returned HTML instead of audio.');
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error('TTS endpoint returned empty audio.');
  }
  return blob;
}
