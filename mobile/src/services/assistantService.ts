import { apiClient, ensureBackendAwake } from './api';
import { ChatMessage } from '../types';

let activeConversationId: string | null = null;

export const assistantService = {
  resetConversation: () => {
    activeConversationId = null;
  },

  sendMessage: async (prompt: string, language: string): Promise<ChatMessage> => {
    await ensureBackendAwake(25000);
    const normalizedLang = ['en', 'mr', 'hi'].includes(language) ? language : 'en';

    const res = await apiClient.post<any>(
      '/assistant/chat',
      {
        content: prompt,
        language: normalizedLang,
        conversation_id: activeConversationId,
      },
      { timeout: 30000 }
    );

    const d = res.data;
    if (d?.id) {
      activeConversationId = String(d.id);
    }

    if (Array.isArray(d?.messages) && d.messages.length > 0) {
      const assistantMsgs = d.messages.filter((m: any) => m.role === 'assistant');
      const last = assistantMsgs[assistantMsgs.length - 1] || d.messages[d.messages.length - 1];
      return {
        id: String(last.id || `msg-${Date.now()}`),
        sender: 'assistant',
        text: String(last.content || ''),
        timestamp: String(last.created_at || new Date().toISOString()),
      };
    }

    return {
      id: `msg-${Date.now()}`,
      sender: 'assistant',
      text: String(d?.text || d?.reply || 'Advisory response received.'),
      timestamp: new Date().toISOString(),
    };
  },
};
