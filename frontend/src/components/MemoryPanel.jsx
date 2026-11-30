import { useState } from 'react';

const MEMORY_COPY = {
  en: {
    title: 'Personal Memory (This Device Only)',
    note: 'Saved ONLY when you explicitly ask, and stored locally in this browser. Never store passwords, PINs, or sensitive financial data.',
    placeholder: 'e.g., I kept my house keys near the shoe rack',
    saveBtn: 'Save Memory',
    empty: 'No saved memories yet. Say "I kept my keys on the desk" to save one.',
    read: 'Read',
    edit: 'Edit',
    del: 'Delete',
    save: 'Save',
    cancel: 'Cancel',
  },
  hi: {
    title: 'पर्सनल मेमोरी (केवल इस डिवाइस पर)',
    note: 'केवल आपके कहने पर और इसी ब्राउज़र में स्थानीय रूप से सहेजा जाता है। पासवर्ड, PIN या वित्तीय जानकारी कभी न सहेजें।',
    placeholder: 'जैसे: मैंने घर की चाबी जूता रैक के पास रखी है',
    saveBtn: 'याद रखें',
    empty: 'अभी कोई मेमोरी नहीं है। "याद रखो मेरी चाबी मेज़ पर है" बोलें।',
    read: 'सुनें',
    edit: 'बदलें',
    del: 'हटाएं',
    save: 'सहेजें',
    cancel: 'रद्द',
  },
  kn: {
    title: 'ವೈಯಕ್ತಿಕ ಸ್ಮರಣೆ (ಈ ಸಾಧನದಲ್ಲಿ ಮಾತ್ರ)',
    note: 'ನೀವು ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿದಾಗ ಮಾತ್ರ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗುತ್ತದೆ. ಪಾಸ್‌ವರ್ಡ್ ಅಥವಾ PIN ಉಳಿಸಬೇಡಿ.',
    placeholder: 'ಉದಾ: ನಾನು ಮನೆಯ ಕೀಲಿಯನ್ನು ಶೂ ರ‍್ಯಾಕ್ ಬಳಿ ಇಟ್ಟಿದ್ದೇನೆ',
    saveBtn: 'ಉಳಿಸಿ',
    empty: 'ಯಾವುದೇ ಸ್ಮರಣೆಗಳಿಲ್ಲ. "ನೆನಪಿಡು ನನ್ನ ಕೀಲಿ ಮೇಜಿನ ಮೇಲಿದೆ" ಎಂದು ಹೇಳಿ.',
    read: 'ಕೇಳಿ',
    edit: 'ತಿದ್ದು',
    del: 'ಅಳಿಸು',
    save: 'ಉಳಿಸು',
    cancel: 'ರದ್ದು',
  },
};

export function MemoryPanel({ memory, language = 'en', onSpeak }) {
  const [newNote, setNewNote] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');

  const t = MEMORY_COPY[language] || MEMORY_COPY.en;

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    const saved = memory.saveMemory(newNote);
    setNewNote('');
    onSpeak?.(saved.text);
  };

  return (
    <div className="tool-panel" aria-labelledby="memory-panel-heading">
      <h3 id="memory-panel-heading" className="tool-title">
        {t.title}
      </h3>
      <p className="tool-note">{t.note}</p>

      <form onSubmit={handleAdd} className="prompt-input-row">
        <label htmlFor="memory-input" className="sr-only">
          {t.placeholder}
        </label>
        <input
          id="memory-input"
          type="text"
          className="prompt-input"
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          placeholder={t.placeholder}
        />
        <button type="submit" className="btn-primary" disabled={!newNote.trim()}>
          {t.saveBtn}
        </button>
      </form>

      {memory.memories.length === 0 ? (
        <p className="tool-note">{t.empty}</p>
      ) : (
        <ul className="memory-list">
          {memory.memories.map((item) => (
            <li key={item.id} className="memory-item">
              {editingId === item.id ? (
                <div className="prompt-input-row" style={{ width: '100%' }}>
                  <input
                    type="text"
                    className="prompt-input"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      memory.updateMemory(item.id, editText);
                      setEditingId(null);
                      onSpeak?.(editText);
                    }}
                  >
                    {t.save}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setEditingId(null)}
                  >
                    {t.cancel}
                  </button>
                </div>
              ) : (
                <>
                  <span>{item.text}</span>
                  <div className="memory-actions">
                    <button
                      type="button"
                      className="btn-inline-speak"
                      onClick={() => onSpeak?.(item.text)}
                    >
                      {t.read}
                    </button>
                    <button
                      type="button"
                      className="btn-inline-speak"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditText(item.text);
                      }}
                    >
                      {t.edit}
                    </button>
                    <button
                      type="button"
                      className="btn-inline-speak"
                      onClick={() => {
                        memory.deleteMemory(item.id);
                      }}
                    >
                      {t.del}
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
