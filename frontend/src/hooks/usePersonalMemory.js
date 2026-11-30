import { useCallback, useState } from 'react';

const MEMORY_STORAGE_KEY = 'svarasight_personal_memories_v1';

function loadMemories() {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function usePersonalMemory() {
  const [memories, setMemories] = useState(loadMemories);

  const persist = useCallback((next) => {
    setMemories(next);
    try {
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const saveMemory = useCallback(
    (text) => {
      const cleaned = (text || '').trim();
      const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: cleaned,
        createdAt: new Date().toISOString(),
      };
      persist([item, ...memories]);
      return item;
    },
    [memories, persist]
  );

  const updateMemory = useCallback(
    (id, newText) => {
      const cleaned = (newText || '').trim();
      if (!cleaned) return;
      persist(
        memories.map((item) =>
          item.id === id ? { ...item, text: cleaned, updatedAt: new Date().toISOString() } : item
        )
      );
    },
    [memories, persist]
  );

  const deleteMemory = useCallback(
    (id) => {
      persist(memories.filter((item) => item.id !== id));
    },
    [memories, persist]
  );

  const findMemories = useCallback(
    (query) => {
      const tokens = (query || '')
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 1);
      if (tokens.length === 0) return memories;
      return memories.filter((item) => {
        const lower = item.text.toLowerCase();
        return tokens.some((tok) => lower.includes(tok));
      });
    },
    [memories]
  );

  return {
    memories,
    saveMemory,
    updateMemory,
    deleteMemory,
    findMemories,
  };
}
