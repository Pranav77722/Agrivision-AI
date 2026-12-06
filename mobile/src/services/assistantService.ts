import { apiClient, ensureBackendAwake } from './api';
import { REAL_KNOWLEDGE_ARTICLES } from './knowledgeService';
import { ChatMessage } from '../types';

export type AssistantLanguage = 'mr' | 'hi' | 'en';
export type AssistantStage = 'rag' | 'thinking' | 'drafting';

export interface AssistantFarmerContext {
  village?: string;
  district?: string;
  state?: string;
  primaryCrops?: string[];
}

export interface AssistantSendOptions {
  signal?: AbortSignal;
  onStageChange?: (stage: AssistantStage) => void;
}

const NVIDIA_API_KEY =
  process.env.EXPO_PUBLIC_NVIDIA_API_KEY ||
  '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';

const NVIDIA_RERANK_URL =
  'https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking';
const NVIDIA_RERANK_MODEL = 'nvidia/nemotron-3.5-rerank-1b';

const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_PRIMARY_CHAT_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const NVIDIA_BACKUP_CHAT_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';

let activeConversationId: string | null = null;

interface RerankResult {
  contextText: string;
  sourceTag?: string;
}

function normalizeLanguage(lang?: string): AssistantLanguage {
  if (lang === 'hi') return 'hi';
  if (lang === 'en') return 'en';
  return 'mr';
}

function stripThinkingTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

function normalizeBrandSpelling(text: string, language: AssistantLanguage): string {
  let out = text.replace(/\bAgrivison\b/gi, 'Agrivision');
  if (language === 'mr') {
    out = out.replace(
      /(?:अॅग्रीव्हिजन|अॅग्रिव्हिजन|अग्रिव्हिजन|अग्रीव्हिजन|एग्रोव्हिजन|अॅग्रोव्हिजन|एग्रीव्हिजन|ॲग्रीव्हिजन|ॲग्रीविजन|ॲग्रोव्हिजन|अॅग्रीविजन|एग्रिविजन)/g,
      'ॲग्रिव्हिजन'
    );
  } else if (language === 'hi') {
    out = out.replace(
      /(?:एग्रीविज़न|अग्रिविज़न|एग्रोविज़न|एग्रीविजन|अग्रिविजन|अग्रिविशन|एग्रीविशन|एग्रोविजन|अॅग्रीव्हिजन|ॲग्रिव्हिजन)/g,
      'एग्रिविज़न'
    );
  }
  return out.trim();
}

function linkAbortSignal(
  controller: AbortController,
  externalSignal?: AbortSignal
): () => void {
  if (!externalSignal) return () => {};
  if (externalSignal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  externalSignal.addEventListener('abort', onAbort, { once: true });
  return () => externalSignal.removeEventListener('abort', onAbort);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('Request cancelled');
    err.name = 'AbortError';
    throw err;
  }
}

function buildSystemPrompt(
  language: AssistantLanguage,
  ragContext: string,
  farmerContext?: AssistantFarmerContext
): string {
  const farmerLine = farmerContext
    ? `\nFarmer Context: Village=${farmerContext.village || 'N/A'}, District=${
        farmerContext.district || 'Maharashtra'
      }, State=${farmerContext.state || 'Maharashtra'}, Crops=${
        farmerContext.primaryCrops?.join(', ') || 'Tomato, Soybean, Wheat'
      }.`
    : '';

  const ragSection = ragContext
    ? `\n\nVerified Agronomic Reference (retrieved via Nemotron-3.5-Rerank-1B):\n${ragContext}`
    : '';

  if (language === 'mr') {
    return (
      `तुम्ही "किसान AI — ॲग्रिव्हिजन AI+ (Agrivision AI+)" आहात — महाराष्ट्र व भारतातील शेतकऱ्यांसाठी अनुभवी व विश्वासू कृषी तज्ज्ञ.\n` +
      `महत्त्वाचे भाषा व सल्ला नियम:\n` +
      `1. **संपूर्ण उत्तर फक्त शुद्ध मराठी भाषेत (Devanagari Marathi)** द्या. आधीच्या चॅटमधील प्रश्नोत्तरे हिंदी किंवा इंग्रजीत असली तरी, किंवा वापरकर्त्याने इतर भाषेत विचारले तरी तुमचे **नवीन उत्तर १००% मराठीतच** असावे.\n` +
      `2. स्वतःची ओळख किंवा प्लॅटफॉर्मचे नाव सांगताना नेहमी तंतोतंत **"ॲग्रिव्हिजन AI+"** (किंवा **"Agrivision AI+"**) असेच लिहा; नाव कधीही बदलू नका किंवा चुकीचे उच्चार लिहू नका.\n` +
      `3. नेहमी शुद्ध, सोप्या मराठी शब्दांत ('पाणी, पानांवर, पद्धत, फवारणी') आणि सुटसुटीत बुलेट पॉईंट्समध्ये उत्तर द्या.\n` +
      `4. सेंद्रिय उपाय (निंबोळी अर्क/नीम तेल, ट्रायकोडर्मा) आणि रासायनिक उपाय असल्यास **अचूक प्रमाण (मिली/लीटर किंवा ग्रॅम/लीटर)** अवश्य लिहा.\n` +
      `5. फवारणी करताना मास्क, हातमोजे वापरण्याची आणि पावसापूर्वी किंवा जोरदार वाऱ्यात फवारणी न करण्याची सुरक्षितता सूचना द्या.` +
      farmerLine +
      ragSection
    );
  }

  if (language === 'hi') {
    return (
      `आप "किसान AI — एग्रिविज़न AI+ (Agrivision AI+)" हैं — भारतीय किसानों के लिए अनुभवी एवं विश्वसनीय कृषि सलाहकार।\n` +
      `महत्वपूर्ण भाषा एवं सलाह नियम:\n` +
      `1. **पूरा उत्तर केवल शुद्ध हिंदी भाषा (Devanagari Hindi)** में दें। भले ही पिछली बातचीत मराठी या अंग्रेजी में हुई हो, या किसान किसी अन्य भाषा में पूछें, आपका **नया उत्तर 100% हिंदी में** होना चाहिए।\n` +
      `2. अपना परिचय या ऐप का नाम लिखते समय हमेशा सटीक **"एग्रिविज़न AI+"** (या **"Agrivision AI+"**) ही लिखें; कभी भी गलत नाम या उच्चारण न लिखें।\n` +
      `3. हमेशा सरल, स्पष्ट हिंदी और बुलेट पॉइंट्स में लिखें ताकि किसान आसानी से समझ सकें।\n` +
      `4. जैविक (नीम तेल, ट्राइकोडर्मा) तथा रासायनिक दवा की **सही मात्रा (ml/लीटर या g/लीटर)** जरूर बताएं।\n` +
      `5. छिड़काव के समय मास्क व दस्ताने पहनने और तेज हवा या बारिश से पहले छिड़काव न करने की सुरक्षा सलाह दें।` +
      farmerLine +
      ragSection
    );
  }

  return (
    `You are 'Kisan AI — Agrivision AI+', a trusted Indian agricultural advisor.\n` +
    `Critical Rules:\n` +
    `1. **Respond 100% in clear English only.** Even if earlier conversation history was in Marathi or Hindi, or the user's message includes non-English text, write your entire response strictly in English.\n` +
    `2. Always refer to the platform as exact **"Agrivision AI+"**.\n` +
    `3. Use concise, practical bullet points with both organic IPM options (Neem oil/NSKE, Trichoderma) and exact safe chemical dosage per liter of water.\n` +
    `4. Always include spray safety guidance (gloves, mask, avoid spraying before rain or in high wind).` +
    farmerLine +
    ragSection
  );
}

function buildLanguageEnforcedUserTurn(
  prompt: string,
  language: AssistantLanguage
): string {
  if (language === 'mr') {
    return `${prompt}\n\n[अत्यावश्यक उत्तर भाषा नियम: आधीच्या चॅटची भाषा कोणतीही असो, या प्रश्नाचे संपूर्ण उत्तर फक्त शुद्ध मराठी भाषेत (Devanagari Marathi) द्या.]`;
  }
  if (language === 'hi') {
    return `${prompt}\n\n[अत्यावश्यक उत्तर भाषा निर्देश: पिछली बातचीत किसी भी भाषा में रही हो, इस प्रश्न का पूरा उत्तर केवल शुद्ध हिंदी भाषा (Devanagari Hindi) में ही दें।]`;
  }
  return `${prompt}\n\n[STRICT OUTPUT LANGUAGE RULE: Regardless of the language used in earlier conversation history or the query, write your entire response strictly in clear English.]`;
}

/** Uses NVIDIA Nemotron-3.5-Rerank-1B to rank ICAR/KVK knowledge passages by query relevance. */
async function rerankKnowledgePassages(
  query: string,
  externalSignal?: AbortSignal
): Promise<RerankResult> {
  if (!NVIDIA_API_KEY || REAL_KNOWLEDGE_ARTICLES.length === 0) {
    return { contextText: '' };
  }
  throwIfAborted(externalSignal);

  const controller = new AbortController();
  const unlink = linkAbortSignal(controller, externalSignal);
  const timeout = setTimeout(() => controller.abort(), 2500);

  try {
    const passages = REAL_KNOWLEDGE_ARTICLES.map((art) => ({
      text: `${art.title}. ${art.summary}\n${art.content.slice(0, 650)}`,
    }));

    const res = await fetch(NVIDIA_RERANK_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${NVIDIA_API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: NVIDIA_RERANK_MODEL,
        query: { text: query },
        passages,
        truncate: 'END',
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { contextText: '' };
    }

    const data = await res.json();
    const rankings: { index: number; logit: number }[] = Array.isArray(data?.rankings)
      ? data.rankings
      : [];

    const top = rankings
      .slice()
      .sort((a, b) => (b.logit ?? -999) - (a.logit ?? -999))
      .slice(0, 2);

    const matchedArticles = top
      .map((r) => REAL_KNOWLEDGE_ARTICLES[r.index])
      .filter(Boolean);

    if (matchedArticles.length === 0) {
      return { contextText: '' };
    }

    const contextText = matchedArticles
      .map(
        (a) =>
          `[${a.sourceAuthority || a.sourceName || 'Agrivision KB'}] ${a.title}\n${a.content.slice(0, 650)}`
      )
      .join('\n\n');

    return {
      contextText,
      sourceTag: matchedArticles[0].sourceAuthority || matchedArticles[0].sourceName || 'Nemotron RAG',
    };
  } catch (err: any) {
    if (externalSignal?.aborted || err?.name === 'AbortError') {
      throwIfAborted(externalSignal);
    }
    return { contextText: '' };
  } finally {
    clearTimeout(timeout);
    unlink();
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  throwIfAborted(externalSignal);
  const controller = new AbortController();
  const unlink = linkAbortSignal(controller, externalSignal);
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
    unlink();
  }
}

async function callNvidiaChatCompletion(
  prompt: string,
  language: AssistantLanguage,
  history: ChatMessage[],
  ragContext: string,
  farmerContext?: AssistantFarmerContext,
  options?: AssistantSendOptions
): Promise<string | null> {
  if (!NVIDIA_API_KEY) return null;

  const systemPrompt = buildSystemPrompt(language, ragContext, farmerContext);
  const recentHistory = history
    .filter((m) => m.id !== 'welcome-01' && m.status !== 'error' && Boolean(m.text?.trim()))
    .slice(-6)
    .map((m) => ({
      role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
      content: m.text.slice(0, 900),
    }));

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...recentHistory,
    { role: 'user' as const, content: buildLanguageEnforcedUserTurn(prompt, language) },
  ];

  const modelsToTry: {
    model: string;
    timeoutMs: number;
    extra?: Record<string, unknown>;
  }[] = [
    {
      model: NVIDIA_PRIMARY_CHAT_MODEL,
      timeoutMs: 11000,
      extra: { chat_template_kwargs: { enable_thinking: false } },
    },
    {
      model: NVIDIA_BACKUP_CHAT_MODEL,
      timeoutMs: 9000,
    },
  ];

  for (const cfg of modelsToTry) {
    throwIfAborted(options?.signal);
    try {
      const resp = await fetchWithTimeout(
        NVIDIA_CHAT_URL,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${NVIDIA_API_KEY}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            model: cfg.model,
            messages,
            temperature: 0.35,
            max_tokens: 900,
            ...(cfg.extra || {}),
          }),
        },
        cfg.timeoutMs,
        options?.signal
      );

      if (!resp.ok) continue;

      const data = await resp.json();
      const rawContent = data?.choices?.[0]?.message?.content;
      if (typeof rawContent === 'string' && rawContent.trim().length > 0) {
        const cleaned = normalizeBrandSpelling(stripThinkingTags(rawContent), language);
        if (cleaned.length > 0) {
          options?.onStageChange?.('drafting');
          return cleaned;
        }
      }
    } catch (err: any) {
      if (options?.signal?.aborted || err?.name === 'AbortError') {
        throwIfAborted(options?.signal);
      }
      // Fall through to backup model or backend endpoint
    }
  }

  return null;
}

export const assistantService = {
  resetConversation: () => {
    activeConversationId = null;
  },

  translateMessage: async (
    text: string,
    targetLanguage: AssistantLanguage,
    signal?: AbortSignal
  ): Promise<string | null> => {
    if (!NVIDIA_API_KEY || !text.trim()) return null;
    throwIfAborted(signal);

    const langSpec =
      targetLanguage === 'mr'
        ? 'pure Devanagari Marathi (मराठी) — keep the brand name strictly as "ॲग्रिव्हिजन AI+" (or "Agrivision AI+")'
        : targetLanguage === 'hi'
          ? 'pure Devanagari Hindi (हिंदी) — keep the brand name strictly as "एग्रिविज़न AI+" (or "Agrivision AI+")'
          : 'clear natural English — keep the brand name strictly as "Agrivision AI+"';

    const translationMessages = [
      {
        role: 'system' as const,
        content:
          `You are a precise agricultural translator for Agrivision AI+.\n` +
          `Translate the given farming advisory accurately into ${langSpec}.\n` +
          `Preserve ALL bullet points, **bold** emphasis, headings, chemical/organic names, NPK ratios, and exact ml/L or g/L dosages.\n` +
          `Return ONLY the translated advisory text with no commentary or notes.`,
      },
      { role: 'user' as const, content: text.slice(0, 2400) },
    ];

    const models: { model: string; timeoutMs: number; extra?: Record<string, unknown> }[] = [
      { model: NVIDIA_BACKUP_CHAT_MODEL, timeoutMs: 8000 },
      {
        model: NVIDIA_PRIMARY_CHAT_MODEL,
        timeoutMs: 10000,
        extra: { chat_template_kwargs: { enable_thinking: false } },
      },
    ];

    for (const cfg of models) {
      throwIfAborted(signal);
      try {
        const resp = await fetchWithTimeout(
          NVIDIA_CHAT_URL,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${NVIDIA_API_KEY}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              model: cfg.model,
              messages: translationMessages,
              temperature: 0.2,
              max_tokens: 900,
              ...(cfg.extra || {}),
            }),
          },
          cfg.timeoutMs,
          signal
        );

        if (!resp.ok) continue;
        const data = await resp.json();
        const rawContent = data?.choices?.[0]?.message?.content;
        if (typeof rawContent === 'string' && rawContent.trim().length > 0) {
          const cleaned = normalizeBrandSpelling(stripThinkingTags(rawContent), targetLanguage);
          if (cleaned.length > 0) return cleaned;
        }
      } catch (err: any) {
        if (signal?.aborted || err?.name === 'AbortError') {
          throwIfAborted(signal);
        }
      }
    }

    return null;
  },

  sendMessage: async (
    prompt: string,
    language: string = 'mr',
    history: ChatMessage[] = [],
    farmerContext?: AssistantFarmerContext,
    options?: AssistantSendOptions
  ): Promise<ChatMessage> => {
    const normalizedLang = normalizeLanguage(language);
    throwIfAborted(options?.signal);

    // 1. Rerank ICAR/KVK knowledge passages using Nemotron-3.5-Rerank-1B + query NVIDIA NIM Chat
    options?.onStageChange?.('rag');
    const rerank = await rerankKnowledgePassages(prompt, options?.signal);

    throwIfAborted(options?.signal);
    options?.onStageChange?.('thinking');
    const nvidiaReply = await callNvidiaChatCompletion(
      prompt,
      normalizedLang,
      history,
      rerank.contextText,
      farmerContext,
      options
    );

    if (nvidiaReply && nvidiaReply.trim().length > 0) {
      return {
        id: `msg-${Date.now()}`,
        sender: 'assistant',
        text: nvidiaReply,
        language: normalizedLang,
        ...(rerank.sourceTag ? { sourceTag: rerank.sourceTag } : {}),
        timestamp: new Date().toISOString(),
        status: 'sent',
      };
    }

    throwIfAborted(options?.signal);

    // 2. Fallback to hosted FastAPI backend
    await ensureBackendAwake(15000);
    throwIfAborted(options?.signal);
    options?.onStageChange?.('drafting');

    const res = await apiClient.post<any>(
      '/assistant/chat',
      {
        content: prompt,
        language: normalizedLang,
        conversation_id: activeConversationId,
      },
      { timeout: 25000, signal: options?.signal }
    );

    const d = res.data;
    if (d?.id) {
      activeConversationId = String(d.id);
    }

    let finalText = '';
    let replyId = `msg-${Date.now()}`;
    let replyTime = new Date().toISOString();

    if (Array.isArray(d?.messages) && d.messages.length > 0) {
      const assistantMsgs = d.messages.filter((m: any) => m.role === 'assistant');
      const last = assistantMsgs[assistantMsgs.length - 1] || d.messages[d.messages.length - 1];
      finalText = String(last?.content || '');
      replyId = String(last?.id || replyId);
      replyTime = String(last?.created_at || replyTime);
    } else {
      finalText = String(d?.text || d?.reply || '');
    }

    const cleanedBackend = normalizeBrandSpelling(stripThinkingTags(finalText), normalizedLang);
    if (!cleanedBackend) {
      throw new Error('Empty response received from advisor');
    }

    return {
      id: replyId,
      sender: 'assistant',
      text: cleanedBackend,
      language: normalizedLang,
      timestamp: replyTime,
      status: 'sent',
    };
  },
};
