// Chats are kept on this device. `onMessage` writes each reply; when it can't,
// its message is shown instead, so the chat never waits forever.
export function makeAgents(key, onMessage) {
  const listeners = new Map();
  const load = () => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; } };
  const save = (all) => { try { localStorage.setItem(key, JSON.stringify(all)); } catch { /* storage is full or off */ } };
  const put = (conv) => {
    const all = load();
    all[conv.id] = conv;
    save(all);
    listeners.get(conv.id)?.forEach((cb) => cb(conv));
    return conv;
  };
  return {
    async createConversation({ agent_name, metadata }) {
      const now = new Date().toISOString();
      return put({ id: crypto.randomUUID(), agent_name, metadata: metadata || {}, messages: [], created_date: now, updated_date: now });
    },
    async getConversation(id) { return load()[id] || null; },
    async listConversations({ agent_name } = {}) {
      return Object.values(load()).filter((c) => !agent_name || c.agent_name === agent_name)
        .sort((a, b) => (a.updated_date < b.updated_date ? 1 : -1));
    },
    async deleteConversation(id) { const all = load(); delete all[id]; save(all); return { success: true }; },
    subscribeToConversation(id, cb) {
      if (!listeners.has(id)) listeners.set(id, new Set());
      listeners.get(id).add(cb);
      const now = load()[id];
      if (now) cb(now);
      return () => listeners.get(id)?.delete(cb);
    },
    async addMessage(conv, message) {
      const add = (m) => {
        const cur = load()[conv.id] || conv;
        const now = new Date().toISOString();
        return put({ ...cur, updated_date: now, messages: [...(cur.messages || []), { id: crypto.randomUUID(), created_date: now, ...m }] });
      };
      const cur = add(message);
      if (message.role === 'user') {
        const answer = await onMessage(cur).catch((e) => e.message);
        add({ role: 'assistant', ...(typeof answer === 'string' ? { content: answer } : answer) });
      }
      return load()[conv.id];
    },
  };
}
