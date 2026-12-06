import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Keyboard,
  KeyboardEvent,
  Platform,
  Alert,
  Share,
  Dimensions,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import i18n from '../../src/i18n';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import {
  AssistantLanguage,
  AssistantStage,
  assistantService,
} from '../../src/services/assistantService';
import { firebaseDbService } from '../../src/services/firebase';
import { useAuthStore } from '../../src/store/authStore';
import { ChatMessage, ChatSession } from '../../src/types';
import { formatDate } from '../../src/utils/formatters';
import { useTheme } from '../../src/hooks/useTheme';
import { AppTheme } from '../../src/theme';

const createMessageId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const CHAT_LANG_OPTIONS: {
  code: AssistantLanguage;
  label: string;
  badge?: string;
}[] = [
    { code: 'mr', label: 'मराठी', badge: 'Primary' },
    { code: 'hi', label: 'हिंदी' },
    { code: 'en', label: 'English' },
  ];

function getWelcomeGreeting(lang: AssistantLanguage): string {
  if (lang === 'mr') {
    return (
      'नमस्कार शेतकरी बंधू! मी तुमचा **किसान AI — ॲग्रिव्हिजन AI+ (Agrivision AI+)** सल्लागार आहे.\n' +
      '• पीक रोग, कीड नियंत्रण, सेंद्रिय व रासायनिक औषधांचे अचूक प्रमाण विचारा.\n' +
      '• वरून मराठी, हिंदी किंवा English भाषा कधीही बदलू शकता.'
    );
  }
  if (lang === 'hi') {
    return (
      'नमस्ते किसान साथी! मैं आपका **किसान AI — एग्रिविज़न AI+ (Agrivision AI+)** कृषि सलाहकार हूँ।\n' +
      '• फसल रोग, कीट नियंत्रण, जैविक उपाय और खाद/दवा की सही मात्रा पूछें।\n' +
      '• ऊपर से कभी भी मराठी, हिंदी या English चुन सकते हैं।'
    );
  }
  return (
    'Hello Farmer! I am your **Kisan AI — Agrivision AI+** advisor.\n' +
    '• Ask about crop diseases, pest IPM, NPK fertilizer ratios, or exact safe dosages.\n' +
    '• Switch between Marathi (Primary), Hindi, and English anytime above.'
  );
}

const buildWelcomeMessage = (lang: AssistantLanguage): ChatMessage => ({
  id: 'welcome-01',
  sender: 'assistant',
  text: getWelcomeGreeting(lang),
  language: lang,
  timestamp: new Date().toISOString(),
});

function getTopicQuestions(lang: AssistantLanguage): string[] {
  if (lang === 'mr') {
    return [
      'माझ्या पिकावर बुरशीजन्य करपा रोग आला आहे, उपाय सांगा',
      'पिकांच्या चांगल्या वाढीसाठी संतुलित NPK खत प्रमाण सांगा',
      'फुलकिडे व रसशोषक किडींवर सेंद्रिय आणि रासायनिक उपाय काय?',
      'पीक विमा (PMFBY) व नमो शेतकरी योजनेची माहिती द्या',
    ];
  }
  if (lang === 'hi') {
    return [
      'मेरी फसल में फफूंद जनित झुलसा रोग लगा है, उपचार बताएं',
      'फसल की अच्छी बढ़वार के लिए संतुलित NPK खाद मात्रा बताएं',
      'थ्रिप्स और रस चूसक कीटों के लिए जैविक व रासायनिक उपाय क्या हैं?',
      'पीएम फसल बीमा (PMFBY) और पीएम-किसान योजना की जानकारी दें',
    ];
  }
  return [
    'Suggest effective treatment for fungal leaf blight on my crop',
    'Recommended NPK fertilizer schedule for healthy vegetative growth',
    'How to control sucking pests and thrips using organic IPM?',
    'Explain PMFBY crop insurance claim steps and PM-KISAN benefits',
  ];
}

/** Renders headings, numbered lists, clean bullet points, and inline **bold** spans. */
const FormattedChatText: React.FC<{
  text: string;
  color: string;
  boldColor: string;
  accentColor: string;
  dividerColor: string;
}> = ({ text, color, boldColor, accentColor, dividerColor }) => {
  const lines = text.split('\n');

  const renderInlineBold = (lineText: string) => {
    const parts = lineText.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <Text key={pIdx} style={[styles.boldMessagePart, { color: boldColor }]}>
            {part.slice(2, -2)}
          </Text>
        );
      }
      return <React.Fragment key={pIdx}>{part.replace(/\*\*/g, '')}</React.Fragment>;
    });
  };

  return (
    <View style={styles.formattedWrap}>
      {lines.map((rawLine, lineIdx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <View key={lineIdx} style={styles.paragraphSpacer} />;
        }

        if (/^[-_*]{3,}$/.test(trimmed)) {
          return (
            <View
              key={lineIdx}
              style={[styles.markdownDivider, { backgroundColor: dividerColor }]}
            />
          );
        }

        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          return (
            <Text
              key={lineIdx}
              selectable
              style={[
                styles.markdownHeading,
                lineIdx === 0 && styles.markdownHeadingFirst,
                { color: accentColor },
              ]}
            >
              {headingMatch[1].replace(/\*\*/g, '')}
            </Text>
          );
        }

        const numMatch = trimmed.match(/^(\d+[.)])\s+(.+)$/);
        if (numMatch) {
          return (
            <View key={lineIdx} style={styles.listRow}>
              <Text style={[styles.listMarker, { color: accentColor }]}>
                {numMatch[1]}
              </Text>
              <Text selectable style={[styles.listItemText, { color }]}>
                {renderInlineBold(numMatch[2])}
              </Text>
            </View>
          );
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <View key={lineIdx} style={styles.listRow}>
              <Text style={[styles.bulletMarker, { color: accentColor }]}>•</Text>
              <Text selectable style={[styles.listItemText, { color }]}>
                {renderInlineBold(bulletMatch[1])}
              </Text>
            </View>
          );
        }

        return (
          <Text key={lineIdx} selectable style={[styles.messageText, { color }]}>
            {renderInlineBold(trimmed)}
          </Text>
        );
      })}
    </View>
  );
};

const TypingDot: React.FC<{ delayMs: number; color: string }> = ({ delayMs, color }) => {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    translateY.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 280 }),
          withTiming(0, { duration: 280 })
        ),
        -1,
        false
      )
    );
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 280 }),
          withTiming(0.45, { duration: 280 })
        ),
        -1,
        false
      )
    );
  }, [delayMs, translateY, opacity]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.typingDot, { backgroundColor: color }, dotStyle]} />
  );
};

const ShimmerBar: React.FC<{
  widthPct: `${number}%`;
  delayMs: number;
  color: string;
}> = ({ widthPct, delayMs, color }) => {
  const shimmer = useSharedValue(0.32);

  useEffect(() => {
    shimmer.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(0.88, { duration: 680, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.28, { duration: 680, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );
  }, [delayMs, shimmer]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: shimmer.value,
  }));

  return (
    <Animated.View
      style={[
        styles.skeletonBar,
        { width: widthPct, backgroundColor: color },
        animStyle,
      ]}
    />
  );
};

/** Animated Nemotron RAG thinking indicator with halo pulse & skeleton drafting lines. */
const TypingIndicatorBubble: React.FC<{
  label: string;
  theme: AppTheme;
}> = ({ label, theme }) => {
  const bubbleBg = theme.isDark ? theme.colors.surface : '#FFFFFF';
  const borderCol = theme.isDark ? '#244A34' : '#CEE2D5';
  const dotCol = theme.isDark ? '#4ADE80' : '#14532D';
  const skeletonCol = theme.isDark ? '#1D3B2A' : '#DDF0E3';

  const haloScale = useSharedValue(1);
  const haloOpacity = useSharedValue(0.6);

  useEffect(() => {
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.45, { duration: 950, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 180 })
      ),
      -1,
      false
    );
    haloOpacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 950, easing: Easing.out(Easing.quad) }),
        withTiming(0.6, { duration: 180 })
      ),
      -1,
      false
    );
  }, [haloOpacity, haloScale]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.value,
    transform: [{ scale: haloScale.value }],
  }));

  return (
    <View
      style={[
        styles.bubble,
        styles.assistantBubble,
        styles.thinkingBubbleMinWidth,
        { backgroundColor: bubbleBg, borderColor: borderCol },
      ]}
    >
      <View style={styles.assistantHeaderRow}>
        <View style={styles.assistantRow}>
          <View style={styles.avatarHaloWrap}>
            <Animated.View
              style={[styles.avatarHaloRing, { borderColor: dotCol }, haloStyle]}
            />
            <View
              style={[
                styles.botAvatarMini,
                { backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC' },
              ]}
            >
              <Ionicons name="sparkles" size={12} color={dotCol} />
            </View>
          </View>
          <Text style={[styles.assistantTag, { color: dotCol }]}>Kisan AI</Text>
          <View
            style={[
              styles.ragBadge,
              { backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC' },
            ]}
          >
            <Text style={[styles.ragBadgeText, { color: dotCol }]}>Nemotron RAG</Text>
          </View>
        </View>
      </View>

      <View style={styles.typingRow}>
        <View style={styles.dotsRow}>
          <TypingDot color={dotCol} delayMs={0} />
          <TypingDot color={dotCol} delayMs={140} />
          <TypingDot color={dotCol} delayMs={280} />
        </View>
        <Text
          numberOfLines={2}
          style={[styles.typingText, { color: theme.colors.textSecondary }]}
        >
          {label}
        </Text>
      </View>

      <View style={styles.skeletonStack}>
        <ShimmerBar widthPct="94%" delayMs={0} color={skeletonCol} />
        <ShimmerBar widthPct="78%" delayMs={160} color={skeletonCol} />
        <ShimmerBar widthPct="56%" delayMs={320} color={skeletonCol} />
      </View>
    </View>
  );
};

export default function AssistantScreen() {
  const { t } = useTranslation(['assistant', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const flatListRef = useRef<React.ComponentRef<typeof FlatList<ChatMessage>>>(null);
  const outerContainerRef = useRef<React.ComponentRef<typeof View>>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const closedOuterHeightRef = useRef(0);
  const closedOuterWidthRef = useRef(0);
  const keyboardOpenRef = useRef(false);
  const inputFocusedRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const measureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSessionIdRef = useRef<string>('');
  const chatLangRef = useRef<AssistantLanguage>('mr');
  const abortControllerRef = useRef<AbortController | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const translationCacheRef = useRef<
    Record<string, Partial<Record<AssistantLanguage, string>>>
  >({});

  // Native WindowInsets IME tracker (works reliably when Android edgeToEdgeEnabled=true)
  const animatedKeyboard = useAnimatedKeyboard({
    isStatusBarTranslucentAndroid: true,
    isNavigationBarTranslucentAndroid: true,
  });
  const closedHeightSV = useSharedValue(0);
  const currentHeightSV = useSharedValue(0);

  // Marathi is primary default response language for Kisan AI
  const [chatLang, setChatLang] = useState<AssistantLanguage>('mr');
  const [activeSessionId, setActiveSessionId] = useState<string>(() =>
    createMessageId('session')
  );
  const [sessionCreatedAt, setSessionCreatedAt] = useState<string>(() =>
    new Date().toISOString()
  );
  const [savedSessions, setSavedSessions] = useState<ChatSession[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const [input, setInput] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);
  const [thinkingStage, setThinkingStage] = useState<AssistantStage>('rag');
  const [showQuickDrawer, setShowQuickDrawer] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [fallbackKbHeight, setFallbackKbHeight] = useState(0);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildWelcomeMessage('mr')]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    chatLangRef.current = chatLang;
  }, [chatLang]);

  const chatT = useMemo(() => i18n.getFixedT(chatLang, 'assistant'), [chatLang]);

  const suggestedQuestions = useMemo(
    () => [chatT('q1'), chatT('q2'), chatT('q3'), chatT('q4')],
    [chatT]
  );

  const drawerPrompts = useMemo(() => {
    const topicQs = getTopicQuestions(chatLang);
    return [...topicQs, ...suggestedQuestions];
  }, [chatLang, suggestedQuestions]);

  const followUpPrompts = useMemo(
    () => [chatT('followUp1'), chatT('followUp2'), chatT('followUp3')],
    [chatT]
  );

  const thinkingLabel = useMemo(() => {
    if (thinkingStage === 'rag') return chatT('stageRag');
    if (thinkingStage === 'drafting') return chatT('stageDrafting');
    return chatT('stageThinking');
  }, [chatT, thinkingStage]);

  const scrollToLatest = useCallback((delayMs = 80) => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, delayMs);
  }, []);

  const refreshSavedSessions = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const sessions = await firebaseDbService.getChatSessions(30);
      setSavedSessions(sessions);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    assistantService.resetConversation();
    let mounted = true;
    firebaseDbService.getChatSessions(30).then((sessions) => {
      if (mounted) {
        setSavedSessions(sessions);
      }
    });
    return () => {
      mounted = false;
      abortControllerRef.current?.abort();
      translateAbortRef.current?.abort();
    };
  }, []);

  const computeFallbackKeyboardHeight = useCallback(
    (kbHeight: number, kbScreenY: number): number => {
      if (Platform.OS !== 'android' || kbHeight <= 0) {
        return 0;
      }
      const screenH = Dimensions.get('screen').height;
      const winH = Dimensions.get('window').height;
      const isFullHeightWindow = winH >= screenH - 160;

      if (isFullHeightWindow) {
        // ReactRootView subtracts systemBars().bottom from ime().bottom; on gesture/IME nav bars
        // insets.bottom at rest (~16-24dp) is smaller than the open IME bar (~56-64dp).
        const imeBarCompensation = Math.max(insets.bottom, 64);
        const fromScreenY =
          kbScreenY > 80 && kbScreenY < screenH ? screenH - kbScreenY : 0;
        return Math.max(kbHeight + imeBarCompensation, fromScreenY);
      }

      return kbHeight;
    },
    [insets.bottom]
  );

  const androidKeyboardSpacerStyle = useAnimatedStyle(() => {
    if (Platform.OS !== 'android') {
      return {};
    }
    const rawImeHeight = Math.max(animatedKeyboard.height.value, fallbackKbHeight);
    if (rawImeHeight <= 4) {
      return { paddingBottom: 0 };
    }
    const osShrunk =
      closedHeightSV.value > 0 && currentHeightSV.value > 0
        ? Math.max(0, closedHeightSV.value - currentHeightSV.value)
        : 0;
    const needed = Math.max(0, rawImeHeight - osShrunk);
    return {
      paddingBottom: needed > 4 ? needed + 12 : 0,
    };
  });

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onKeyboardShow = (event: KeyboardEvent) => {
      const kbHeight = event.endCoordinates?.height ?? 0;
      const kbScreenY = event.endCoordinates?.screenY ?? 0;
      if (kbHeight <= 20) return;

      keyboardOpenRef.current = true;
      setIsKeyboardVisible(true);
      setFallbackKbHeight(computeFallbackKeyboardHeight(kbHeight, kbScreenY));

      if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);

      measureTimerRef.current = setTimeout(() => {
        setFallbackKbHeight(computeFallbackKeyboardHeight(kbHeight, kbScreenY));
        scrollToLatest(50);
      }, 50);

      settleTimerRef.current = setTimeout(() => {
        setFallbackKbHeight(computeFallbackKeyboardHeight(kbHeight, kbScreenY));
        scrollToLatest(40);
      }, 220);
    };

    const onKeyboardHide = () => {
      keyboardOpenRef.current = false;
      inputFocusedRef.current = false;
      if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      setIsKeyboardVisible(false);
      setFallbackKbHeight(0);
      inputRef.current?.blur();
    };

    const showSub = Keyboard.addListener(showEvent, onKeyboardShow);
    const hideSub = Keyboard.addListener(hideEvent, onKeyboardHide);

    return () => {
      showSub.remove();
      hideSub.remove();
      if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    };
  }, [computeFallbackKeyboardHeight, scrollToLatest]);

  useEffect(() => {
    scrollToLatest(90);
  }, [messages.length, loading, scrollToLatest]);

  const persistSessionToFirebase = useCallback(
    async (
      sessionId: string,
      createdAt: string,
      conversation: ChatMessage[],
      lang: AssistantLanguage
    ) => {
      const realMessages = conversation.filter((m) => m.id !== 'welcome-01');
      const firstUserMsg = realMessages.find((m) => m.sender === 'user');
      if (!firstUserMsg) return;

      const rawTitle = firstUserMsg.text.replace(/\s+/g, ' ').trim();
      const title = rawTitle.length > 52 ? `${rawTitle.slice(0, 52)}...` : rawTitle;
      const lastNonError =
        [...realMessages].reverse().find((m) => m.status !== 'error') ||
        realMessages[realMessages.length - 1];
      const preview = (lastNonError?.text || '')
        .replace(/\*\*/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 96);

      const sessionPayload: ChatSession = {
        id: sessionId,
        title,
        language: lang,
        preview,
        messages: realMessages,
        createdAt,
        updatedAt: new Date().toISOString(),
      };

      setSavedSessions((prev) => [
        sessionPayload,
        ...prev.filter((s) => s.id !== sessionId),
      ]);

      await firebaseDbService.saveChatSession(sessionPayload);
    },
    []
  );

  const handleSelectChatLang = (nextLang: AssistantLanguage) => {
    if (nextLang === chatLang) return;

    chatLangRef.current = nextLang;
    setChatLang(nextLang);

    translateAbortRef.current?.abort();
    translateAbortRef.current = null;
    setTranslatingMsgId(null);

    const updatedWelcome = messages.map((m) =>
      m.id === 'welcome-01'
        ? { ...m, text: getWelcomeGreeting(nextLang), language: nextLang }
        : m
    );
    setMessages(updatedWelcome);

    // If an AI reply is currently streaming/generating, switch immediately into nextLang
    if (loading) {
      const lastUserIdx = [...updatedWelcome].reverse().findIndex((m) => m.sender === 'user');
      if (lastUserIdx >= 0) {
        const actualIdx = updatedWelcome.length - 1 - lastUserIdx;
        const lastPrompt = updatedWelcome[actualIdx].text;
        const trimmedHistory = updatedWelcome.slice(0, actualIdx + 1);
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        void handleSend(lastPrompt, trimmedHistory, nextLang, true);
      }
      return;
    }

    // Dynamically update the latest visible assistant reply into the newly selected language
    const latestAssistant = [...updatedWelcome]
      .reverse()
      .find(
        (m) =>
          m.sender === 'assistant' &&
          m.id !== 'welcome-01' &&
          m.status !== 'error' &&
          Boolean(m.text?.trim())
      );

    if (!latestAssistant) return;

    const currentMsgLang: AssistantLanguage =
      latestAssistant.language === 'hi' || latestAssistant.language === 'en'
        ? latestAssistant.language
        : 'mr';

    const existingCache = translationCacheRef.current[latestAssistant.id] || {};
    translationCacheRef.current[latestAssistant.id] = {
      ...existingCache,
      [currentMsgLang]: existingCache[currentMsgLang] || latestAssistant.text,
    };

    const cachedText = translationCacheRef.current[latestAssistant.id]?.[nextLang];
    if (cachedText) {
      const swapped = updatedWelcome.map((m) =>
        m.id === latestAssistant.id ? { ...m, text: cachedText, language: nextLang } : m
      );
      setMessages(swapped);
      void persistSessionToFirebase(activeSessionId, sessionCreatedAt, swapped, nextLang);
      return;
    }

    if (currentMsgLang === nextLang) return;

    const sourceForTranslation =
      translationCacheRef.current[latestAssistant.id]?.[currentMsgLang] ||
      latestAssistant.text;
    const targetSessionId = activeSessionId;
    const targetCreatedAt = sessionCreatedAt;
    const controller = new AbortController();
    translateAbortRef.current = controller;
    setTranslatingMsgId(latestAssistant.id);

    assistantService
      .translateMessage(sourceForTranslation, nextLang, controller.signal)
      .then((translated) => {
        if (!translated || controller.signal.aborted) return;
        translationCacheRef.current[latestAssistant.id] = {
          ...(translationCacheRef.current[latestAssistant.id] || {}),
          [nextLang]: translated,
        };
        if (
          activeSessionIdRef.current === targetSessionId &&
          chatLangRef.current === nextLang
        ) {
          setMessages((prev) => {
            const nextList = prev.map((m) =>
              m.id === latestAssistant.id
                ? { ...m, text: translated, language: nextLang }
                : m
            );
            void persistSessionToFirebase(
              targetSessionId,
              targetCreatedAt,
              nextList,
              nextLang
            );
            return nextList;
          });
        }
      })
      .catch(() => {
        // Non-fatal: keep existing bubble text if translation request is aborted or offline
      })
      .finally(() => {
        if (translateAbortRef.current === controller) {
          translateAbortRef.current = null;
          setTranslatingMsgId(null);
        }
      });
  };

  const handleStopGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
  };

  const handleStartNewChat = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    translateAbortRef.current?.abort();
    translateAbortRef.current = null;
    setTranslatingMsgId(null);
    assistantService.resetConversation();
    const freshId = createMessageId('session');
    const freshTime = new Date().toISOString();
    activeSessionIdRef.current = freshId;
    setLoading(false);
    setActiveSessionId(freshId);
    setSessionCreatedAt(freshTime);
    setMessages([buildWelcomeMessage(chatLang)]);
    setInput('');
    setShowQuickDrawer(false);
    setShowHistoryModal(false);
  };

  const handleOpenSession = (session: ChatSession) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    translateAbortRef.current?.abort();
    translateAbortRef.current = null;
    setTranslatingMsgId(null);
    assistantService.resetConversation();
    const sessionLang: AssistantLanguage =
      session.language === 'hi' || session.language === 'en' ? session.language : 'mr';
    activeSessionIdRef.current = session.id;
    chatLangRef.current = sessionLang;
    setLoading(false);
    setChatLang(sessionLang);
    setActiveSessionId(session.id);
    setSessionCreatedAt(session.createdAt || new Date().toISOString());
    const cleanMsgs = session.messages.filter((m) => m.id !== 'welcome-01');
    setMessages([buildWelcomeMessage(sessionLang), ...cleanMsgs]);
    setShowQuickDrawer(false);
    setShowHistoryModal(false);
    scrollToLatest(120);
  };

  const handleDeleteSession = (session: ChatSession) => {
    Alert.alert(chatT('previousChats'), chatT('deleteChatConfirm'), [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: t('common:delete'),
        style: 'destructive',
        onPress: () => {
          setSavedSessions((prev) => prev.filter((item) => item.id !== session.id));
          void firebaseDbService.deleteChatSession(session.id);
          if (session.id === activeSessionId) {
            handleStartNewChat();
          }
        },
      },
    ]);
  };

  const handleShareMessage = async (text: string) => {
    try {
      await Share.share({
        message: `${text}\n\n— Agrivision AI+ Kisan Mitra`,
      });
    } catch {
      // Ignore share cancellation
    }
  };

  const handleSend = async (
    textToSend?: string,
    overrideHistory?: ChatMessage[],
    explicitLangOverride?: AssistantLanguage,
    forceStart = false
  ) => {
    const query = (textToSend ?? input).trim();
    if (!query || (loading && !forceStart)) return;

    const targetSessionId = activeSessionId;
    const targetCreatedAt = sessionCreatedAt;
    const targetLang = explicitLangOverride ?? chatLangRef.current;

    let nextHistory: ChatMessage[];
    if (overrideHistory) {
      nextHistory = overrideHistory;
      setMessages(nextHistory);
    } else {
      const userMsg: ChatMessage = {
        id: createMessageId('user'),
        sender: 'user',
        text: query,
        language: targetLang,
        timestamp: new Date().toISOString(),
      };
      nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setInput('');
    }

    setShowQuickDrawer(false);
    setThinkingStage('rag');
    setLoading(true);
    isNearBottomRef.current = true;
    scrollToLatest(40);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    void persistSessionToFirebase(targetSessionId, targetCreatedAt, nextHistory, targetLang);

    try {
      const response = await assistantService.sendMessage(
        query,
        targetLang,
        nextHistory.slice(0, -1),
        {
          village: user?.village,
          district: user?.district,
          state: user?.state,
          primaryCrops: user?.primaryCrops,
        },
        {
          signal: controller.signal,
          onStageChange: (stage) => setThinkingStage(stage),
        }
      );

      if (!response.text?.trim()) {
        throw new Error('Empty advisor reply');
      }

      const updatedHistory = [...nextHistory, response];
      if (activeSessionIdRef.current === targetSessionId) {
        setMessages(updatedHistory);
      }
      void persistSessionToFirebase(targetSessionId, targetCreatedAt, updatedHistory, targetLang);
    } catch (e: any) {
      if (controller.signal.aborted || e?.name === 'AbortError') {
        return;
      }

      const fallbackError =
        targetLang === 'mr'
          ? 'सल्लागार सर्व्हरशी संपर्क होऊ शकला नाही. कृपया इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.'
          : targetLang === 'hi'
            ? 'सलाहकार सर्वर से संपर्क नहीं हो पाया। कृपया इंटरनेट जांचें और पुनः प्रयास करें।'
            : 'Could not reach advisor server. Please check internet and try again.';

      const errReply: ChatMessage = {
        id: createMessageId('err'),
        sender: 'assistant',
        text: e?.response?.data?.detail || e?.message || fallbackError,
        timestamp: new Date().toISOString(),
        status: 'error',
      };
      if (activeSessionIdRef.current === targetSessionId) {
        setMessages((prev) => [...prev, errReply]);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setLoading(false);
    }
  };

  const handleRegenerateLast = () => {
    if (loading) return;
    const lastUserIdx = [...messages]
      .reverse()
      .findIndex((m) => m.sender === 'user');
    if (lastUserIdx < 0) return;

    const actualIdx = messages.length - 1 - lastUserIdx;
    const lastUserPrompt = messages[actualIdx].text;
    const trimmedHistory = messages.slice(0, actualIdx + 1);
    void handleSend(lastUserPrompt, trimmedHistory);
  };

  const languageLabel =
    chatLang === 'mr' ? 'मराठी' : chatLang === 'hi' ? 'हिंदी' : 'English';

  const screenBg = theme.isDark ? theme.colors.background : '#F7F9F7';
  const cardSurface = theme.isDark ? theme.colors.surface : '#FFFFFF';
  const subtleBorder = theme.isDark ? theme.colors.border : '#DCE6DF';
  const accentGreen = theme.isDark ? theme.colors.primary : '#14532D';
  const hasFollowUps =
    !loading &&
    !showQuickDrawer &&
    messages.length > 1 &&
    messages[messages.length - 1]?.sender === 'assistant';

  return (
    <SafeArea style={{ ...styles.safeArea, backgroundColor: screenBg }}>
      <Header
        showBack
        rightElement={
          <View style={styles.headerActionsRow}>
            <TouchableOpacity
              accessibilityLabel={chatT('previousChats')}
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              style={[
                styles.headerActionBtn,
                {
                  backgroundColor: theme.isDark ? theme.colors.surfaceElevated : '#F7F9F7',
                  borderColor: subtleBorder,
                },
              ]}
              onPress={() => {
                void refreshSavedSessions();
                setShowHistoryModal(true);
              }}
            >
              <Ionicons name="time-outline" size={16} color={accentGreen} />
              {savedSessions.length > 0 && (
                <View style={[styles.historyCountBadge, { backgroundColor: accentGreen }]}>
                  <Text style={styles.historyCountText}>
                    {savedSessions.length > 9 ? '9+' : savedSessions.length}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityLabel={chatT('newChat')}
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              style={[
                styles.headerActionBtn,
                {
                  backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC',
                  borderColor: accentGreen,
                },
              ]}
              onPress={handleStartNewChat}
            >
              <Ionicons name="create-outline" size={16} color={accentGreen} />
            </TouchableOpacity>
          </View>
        }
        subtitle={chatT('languageIndicator', { lang: languageLabel })}
        title={chatT('title')}
        onBack={() => router.back()}
      />

      {/* Multilingual Response Selector Bar (Primary: Marathi | Hindi | English) */}
      <View
        style={[
          styles.langStrip,
          {
            backgroundColor: cardSurface,
            borderBottomColor: subtleBorder,
          },
        ]}
      >
        <View style={styles.langStripLeft}>
          <Ionicons name="language-outline" size={15} color={accentGreen} />
          <Text style={[styles.langStripLabel, { color: theme.colors.textSecondary }]}>
            {chatLang === 'mr' ? 'उत्तर:' : chatLang === 'hi' ? 'जवाब:' : 'Reply:'}
          </Text>
        </View>

        <View style={styles.langPillsRow}>
          {CHAT_LANG_OPTIONS.map((opt) => {
            const active = chatLang === opt.code;
            return (
              <TouchableOpacity
                key={opt.code}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                activeOpacity={0.8}
                style={[
                  styles.langPill,
                  {
                    backgroundColor: active
                      ? accentGreen
                      : theme.isDark
                        ? theme.colors.surfaceElevated
                        : '#E8F3EC',
                    borderColor: active ? accentGreen : subtleBorder,
                  },
                ]}
                onPress={() => handleSelectChatLang(opt.code)}
              >
                <Text
                  style={[
                    styles.langPillText,
                    { color: active ? '#FFFFFF' : theme.colors.textPrimary },
                  ]}
                >
                  {opt.label}
                </Text>
                {opt.badge && (
                  <View
                    style={[
                      styles.primaryMiniTag,
                      {
                        backgroundColor: active
                          ? 'rgba(255,255,255,0.2)'
                          : theme.isDark
                            ? '#0B2918'
                            : '#FFFFFF',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.primaryMiniTagText,
                        { color: active ? '#FFFFFF' : accentGreen },
                      ]}
                    >
                      ★
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View
        ref={outerContainerRef}
        collapsable={false}
        style={styles.keyboardContainer}
        onLayout={(e) => {
          const { height, width } = e.nativeEvent.layout;
          currentHeightSV.value = height;

          const orientationChanged = Math.abs(width - closedOuterWidthRef.current) > 20;
          if (
            !keyboardOpenRef.current &&
            !inputFocusedRef.current &&
            animatedKeyboard.height.value <= 2 &&
            (closedOuterHeightRef.current === 0 ||
              orientationChanged ||
              height >= closedOuterHeightRef.current - 2)
          ) {
            closedOuterHeightRef.current = height;
            closedOuterWidthRef.current = width;
            closedHeightSV.value = height;
          }
        }}
      >
        <KeyboardAvoidingView
          behavior="padding"
          enabled={Platform.OS === 'ios'}
          style={styles.keyboardContainer}
        >
          <Animated.View
            collapsable={false}
            style={[styles.keyboardContainer, androidKeyboardSpacerStyle]}
          >
            <FlatList
              ref={flatListRef}
              style={styles.chatList}
              contentContainerStyle={styles.messagesList}
              data={messages}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item) => item.id}
              scrollEventThrottle={60}
              onScroll={(e) => {
                const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
                const distanceFromBottom =
                  contentSize.height - (contentOffset.y + layoutMeasurement.height);
                const nearBottom = distanceFromBottom <= 120;
                isNearBottomRef.current = nearBottom;
                setShowScrollBottom(
                  !nearBottom && contentSize.height > layoutMeasurement.height + 100
                );
              }}
              onContentSizeChange={() => {
                if (loading || isNearBottomRef.current) {
                  scrollToLatest(30);
                }
              }}
              ListFooterComponent={
                loading ? (
                  <TypingIndicatorBubble label={thinkingLabel} theme={theme} />
                ) : undefined
              }
              ListHeaderComponent={
                <View style={styles.headerBlock}>
                  <View
                    style={[
                      styles.botHeroCard,
                      {
                        backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC',
                        borderColor: theme.isDark ? '#244A34' : '#CEE2D5',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.botHeroIcon,
                        { backgroundColor: theme.isDark ? '#14532D' : '#FFFFFF' },
                      ]}
                    >
                      <Ionicons
                        color={theme.isDark ? '#4ADE80' : '#14532D'}
                        name="leaf"
                        size={22}
                      />
                    </View>
                    <View style={styles.botHeroTextCol}>
                      <Text style={[styles.botHeroTitle, { color: theme.colors.textPrimary }]}>
                        {chatT('title')} • Krishi Mitra RAG
                      </Text>
                      <Text style={[styles.botHeroSub, { color: theme.colors.textSecondary }]}>
                        {chatT('subtitle')}
                      </Text>
                    </View>
                  </View>

                  {savedSessions.length > 0 && messages.length <= 1 && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={[
                        styles.prevChatBanner,
                        {
                          backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC',
                          borderColor: theme.isDark ? '#244A34' : '#BFE0CA',
                        },
                      ]}
                      onPress={() => {
                        void refreshSavedSessions();
                        setShowHistoryModal(true);
                      }}
                    >
                      <View style={[styles.prevChatBannerIcon, { backgroundColor: accentGreen }]}>
                        <Ionicons name="time-outline" size={16} color="#FFFFFF" />
                      </View>
                      <View style={styles.prevChatBannerBody}>
                        <Text
                          style={[
                            styles.prevChatBannerTitle,
                            { color: theme.colors.textPrimary },
                          ]}
                        >
                          {chatT('previousChats')} ({savedSessions.length})
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.prevChatBannerSub,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {savedSessions[0]?.title}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={accentGreen} />
                    </TouchableOpacity>
                  )}

                  <View style={styles.suggestedContainer}>
                    <Text
                      style={[styles.suggestedHeader, { color: theme.colors.textSecondary }]}
                    >
                      {chatT('suggestedHeader')}
                    </Text>
                    <View style={styles.suggestedWrap}>
                      {suggestedQuestions.map((q, idx) => (
                        <TouchableOpacity
                          key={idx}
                          activeOpacity={0.8}
                          style={[
                            styles.suggestedChip,
                            {
                              backgroundColor: cardSurface,
                              borderColor: subtleBorder,
                            },
                          ]}
                          onPress={() => void handleSend(q)}
                        >
                          <Ionicons name="sparkles-outline" size={14} color={accentGreen} />
                          <Text
                            numberOfLines={2}
                            style={[styles.suggestedChipText, { color: theme.colors.textPrimary }]}
                          >
                            {q}
                          </Text>
                          <Ionicons
                            color={theme.colors.textMuted}
                            name="arrow-forward"
                            size={13}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
              }
              renderItem={({ item, index }) => {
                const isUser = item.sender === 'user';
                const isError = item.status === 'error';
                const isLatestAssistant =
                  !isUser && index === messages.length - 1 && item.id !== 'welcome-01';

                if (!item.text?.trim()) {
                  return null;
                }

                return (
                  <View
                    style={[
                      styles.bubble,
                      isUser ? styles.userBubble : styles.assistantBubble,
                      {
                        backgroundColor: isUser
                          ? accentGreen
                          : isError
                            ? theme.colors.dangerLight
                            : cardSurface,
                        borderColor: isUser
                          ? accentGreen
                          : isError
                            ? theme.colors.danger
                            : subtleBorder,
                      },
                    ]}
                  >
                    {!isUser && (
                      <View style={styles.assistantHeaderRow}>
                        <View style={styles.assistantRow}>
                          <View
                            style={[
                              styles.botAvatarMini,
                              { backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC' },
                            ]}
                          >
                            <Ionicons
                              name={isError ? 'alert-circle' : 'sparkles'}
                              size={12}
                              color={isError ? theme.colors.danger : accentGreen}
                            />
                          </View>
                          <Text
                            style={[
                              styles.assistantTag,
                              { color: isError ? theme.colors.danger : accentGreen },
                            ]}
                          >
                            Kisan AI
                          </Text>
                          {item.sourceTag && !isError && (
                            <View
                              style={[
                                styles.ragBadge,
                                { backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC' },
                              ]}
                            >
                              <Ionicons name="shield-checkmark" size={10} color={accentGreen} />
                              <Text
                                numberOfLines={1}
                                style={[styles.ragBadgeText, { color: accentGreen }]}
                              >
                                ICAR / RAG
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.bubbleHeaderActions}>
                          {isLatestAssistant && !loading && (
                            <TouchableOpacity
                              accessibilityLabel={chatT('regenerate')}
                              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                              style={styles.bubbleIconBtn}
                              onPress={handleRegenerateLast}
                            >
                              <Ionicons
                                color={accentGreen}
                                name="refresh-outline"
                                size={15}
                              />
                            </TouchableOpacity>
                          )}

                          {item.id !== 'welcome-01' && !isError && (
                            <TouchableOpacity
                              accessibilityLabel={chatT('shareAdvice')}
                              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                              style={styles.bubbleIconBtn}
                              onPress={() => void handleShareMessage(item.text)}
                            >
                              <Ionicons
                                color={theme.colors.textMuted}
                                name="share-social-outline"
                                size={15}
                              />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    )}

                    {translatingMsgId === item.id && (
                      <View
                        style={[
                          styles.translatingBanner,
                          { backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC' },
                        ]}
                      >
                        <Ionicons name="sync-outline" size={12} color={accentGreen} />
                        <Text style={[styles.translatingBannerText, { color: accentGreen }]}>
                          {chatT('translatingReply')}
                        </Text>
                      </View>
                    )}

                    <FormattedChatText
                      accentColor={isUser ? '#FFFFFF' : accentGreen}
                      boldColor={isUser ? '#FFFFFF' : theme.colors.textPrimary}
                      color={
                        isUser
                          ? '#FFFFFF'
                          : isError
                            ? theme.colors.danger
                            : theme.colors.textPrimary
                      }
                      dividerColor={subtleBorder}
                      text={item.text}
                    />

                    <Text
                      style={[
                        styles.timeText,
                        { color: isUser ? 'rgba(255,255,255,0.72)' : theme.colors.textMuted },
                      ]}
                    >
                      {formatDate(item.timestamp, 'hh:mm a')}
                    </Text>
                  </View>
                );
              }}
            />

            {/* Floating Scroll-to-Bottom Button */}
            {showScrollBottom && (
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.scrollBottomFab,
                  {
                    backgroundColor: cardSurface,
                    borderColor: subtleBorder,
                    bottom: showQuickDrawer || hasFollowUps ? 120 : 76,
                  },
                ]}
                onPress={() => {
                  isNearBottomRef.current = true;
                  scrollToLatest(10);
                }}
              >
                <Ionicons name="arrow-down" size={16} color={accentGreen} />
              </TouchableOpacity>
            )}

            {/* Contextual Follow-up Chips after latest assistant reply */}
            {hasFollowUps && (
              <View
                style={[
                  styles.followUpStrip,
                  {
                    backgroundColor: screenBg,
                    borderTopColor: subtleBorder,
                  },
                ]}
              >
                <FlatList
                  horizontal
                  data={followUpPrompts}
                  keyboardShouldPersistTaps="handled"
                  keyExtractor={(_, idx) => `fu-${idx}`}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickDrawerList}
                  renderItem={({ item: q }) => (
                    <TouchableOpacity
                      style={[
                        styles.followUpPill,
                        {
                          backgroundColor: cardSurface,
                          borderColor: subtleBorder,
                        },
                      ]}
                      onPress={() => void handleSend(q)}
                    >
                      <Ionicons name="return-down-forward" size={12} color={accentGreen} />
                      <Text
                        numberOfLines={1}
                        style={[styles.quickDrawerText, { color: theme.colors.textPrimary }]}
                      >
                        {q}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              </View>
            )}

            {/* Quick Prompts Bar when toggled from Composer */}
            {showQuickDrawer && (
              <View
                style={[
                  styles.quickDrawer,
                  {
                    backgroundColor: cardSurface,
                    borderTopColor: subtleBorder,
                  },
                ]}
              >
                <FlatList
                  horizontal
                  data={drawerPrompts}
                  keyboardShouldPersistTaps="handled"
                  keyExtractor={(_, i) => `qd-${i}`}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickDrawerList}
                  renderItem={({ item: q }) => (
                    <TouchableOpacity
                      style={[
                        styles.quickDrawerPill,
                        {
                          backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC',
                          borderColor: theme.isDark ? '#244A34' : '#CEE2D5',
                        },
                      ]}
                      onPress={() => void handleSend(q)}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.quickDrawerText, { color: theme.colors.textPrimary }]}
                      >
                        {q}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              </View>
            )}

            {/* Input Composer Bar */}
            <View
              collapsable={false}
              style={[
                styles.inputBar,
                {
                  backgroundColor: cardSurface,
                  borderTopColor: subtleBorder,
                  paddingBottom: isKeyboardVisible
                    ? 10
                    : Math.max(insets.bottom + 8, 12),
                },
              ]}
            >
              <TouchableOpacity
                accessibilityLabel="Toggle suggested prompts"
                accessibilityRole="button"
                style={[
                  styles.quickToggleBtn,
                  {
                    backgroundColor: showQuickDrawer
                      ? accentGreen
                      : theme.isDark
                        ? '#0F2217'
                        : '#E8F3EC',
                    borderColor: subtleBorder,
                  },
                ]}
                onPress={() => setShowQuickDrawer((v) => !v)}
              >
                <Ionicons
                  color={showQuickDrawer ? '#FFFFFF' : accentGreen}
                  name="bulb-outline"
                  size={20}
                />
              </TouchableOpacity>

              <TextInput
                ref={inputRef}
                multiline
                maxLength={1000}
                placeholder={chatT('inputPlaceholder')}
                placeholderTextColor={theme.colors.textMuted}
                returnKeyType="default"
                style={[
                  styles.input,
                  {
                    color: theme.colors.textPrimary,
                    backgroundColor: theme.isDark ? theme.colors.background : '#F7F9F7',
                    borderColor: inputFocused ? accentGreen : subtleBorder,
                  },
                ]}
                value={input}
                onBlur={() => {
                  inputFocusedRef.current = false;
                  setInputFocused(false);
                }}
                onChangeText={setInput}
                onFocus={() => {
                  inputFocusedRef.current = true;
                  setInputFocused(true);
                  scrollToLatest(120);
                }}
              />

              <TouchableOpacity
                accessibilityLabel={loading ? chatT('stopGenerating') : 'Send message'}
                accessibilityRole="button"
                disabled={!loading && !input.trim()}
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor: loading
                      ? theme.colors.danger
                      : input.trim()
                        ? accentGreen
                        : subtleBorder,
                  },
                ]}
                onPress={() => (loading ? handleStopGeneration() : void handleSend())}
              >
                <Ionicons
                  name={loading ? 'stop' : 'arrow-up'}
                  size={loading ? 16 : 20}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>

      {/* Firebase Previous Chats Drawer Modal */}
      <Modal
        transparent
        animationType="slide"
        visible={showHistoryModal}
        onRequestClose={() => setShowHistoryModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modalBackdrop}
            onPress={() => setShowHistoryModal(false)}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: screenBg,
                borderColor: subtleBorder,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={[styles.modalHandle, { backgroundColor: subtleBorder }]} />

            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={[styles.modalTitle, { color: theme.colors.textPrimary }]}>
                  {chatT('previousChats')}
                </Text>
                <Text style={[styles.modalSubtitle, { color: theme.colors.textSecondary }]}>
                  {chatT('previousChatsSub')}
                </Text>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                style={[
                  styles.modalCloseBtn,
                  { backgroundColor: cardSurface, borderColor: subtleBorder },
                ]}
                onPress={() => setShowHistoryModal(false)}
              >
                <Ionicons name="close" size={18} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.86}
              style={[styles.modalNewChatBtn, { backgroundColor: accentGreen }]}
              onPress={handleStartNewChat}
            >
              <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.modalNewChatBtnText}>{chatT('newChat')}</Text>
            </TouchableOpacity>

            <FlatList
              data={savedSessions}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sessionsListContent}
              ListEmptyComponent={
                <View
                  style={[
                    styles.emptySessionsBox,
                    { backgroundColor: cardSurface, borderColor: subtleBorder },
                  ]}
                >
                  <Ionicons
                    name="chatbubbles-outline"
                    size={28}
                    color={theme.colors.textMuted}
                  />
                  <Text
                    style={[styles.emptySessionsText, { color: theme.colors.textSecondary }]}
                  >
                    {loadingHistory ? '...' : chatT('noPreviousChats')}
                  </Text>
                </View>
              }
              renderItem={({ item: session }) => {
                const isActive = session.id === activeSessionId;
                const sessionLangLabel =
                  session.language === 'hi'
                    ? 'हिंदी'
                    : session.language === 'en'
                      ? 'English'
                      : 'मराठी';
                const realMsgCount = session.messages.filter(
                  (m) => m.id !== 'welcome-01'
                ).length;

                return (
                  <View
                    style={[
                      styles.sessionCard,
                      {
                        backgroundColor: isActive
                          ? theme.isDark
                            ? '#0B2918'
                            : '#E8F3EC'
                          : cardSurface,
                        borderColor: isActive ? accentGreen : subtleBorder,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.82}
                      style={styles.sessionCardBody}
                      onPress={() => handleOpenSession(session)}
                    >
                      <View style={styles.sessionTopRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.sessionTitle, { color: theme.colors.textPrimary }]}
                        >
                          {session.title}
                        </Text>
                        <View
                          style={[
                            styles.sessionLangBadge,
                            {
                              backgroundColor: theme.isDark ? '#14261C' : '#F2F6F3',
                              borderColor: subtleBorder,
                            },
                          ]}
                        >
                          <Text style={[styles.sessionLangText, { color: accentGreen }]}>
                            {sessionLangLabel}
                          </Text>
                        </View>
                      </View>

                      {!!session.preview && (
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.sessionPreview,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {session.preview}
                        </Text>
                      )}

                      <View style={styles.sessionMetaRow}>
                        <Text
                          style={[styles.sessionMetaText, { color: theme.colors.textMuted }]}
                        >
                          {chatT('messagesCount', { count: realMsgCount })}
                        </Text>
                        <Text
                          style={[styles.sessionMetaText, { color: theme.colors.textMuted }]}
                        >
                          •
                        </Text>
                        <Text
                          style={[styles.sessionMetaText, { color: theme.colors.textMuted }]}
                        >
                          {formatDate(session.updatedAt, 'dd MMM, hh:mm a')}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      accessibilityRole="button"
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.sessionDeleteBtn}
                      onPress={() => handleDeleteSession(session)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={17}
                        color={theme.colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  historyCountBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyCountText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  langStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  langStripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  langStripLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  langPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryMiniTag: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 999,
  },
  primaryMiniTagText: {
    fontSize: 9,
    fontWeight: '800',
  },
  chatList: {
    flex: 1,
    minHeight: 0,
  },
  messagesList: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
  },
  headerBlock: {
    marginBottom: 8,
  },
  botHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  botHeroIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  botHeroTextCol: {
    flex: 1,
  },
  botHeroTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  botHeroSub: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16.5,
  },
  prevChatBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  prevChatBannerIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevChatBannerBody: {
    flex: 1,
  },
  prevChatBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  prevChatBannerSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  suggestedContainer: {
    marginBottom: 10,
  },
  suggestedHeader: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  suggestedWrap: {
    gap: 7,
  },
  suggestedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  suggestedChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
    lineHeight: 17,
  },
  bubble: {
    maxWidth: '86%',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 18,
    marginVertical: 4,
    borderWidth: 1,
  },
  userBubble: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },
  assistantHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  avatarHaloWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarHaloRing: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  botAvatarMini: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assistantTag: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  ragBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  ragBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  translatingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 6,
  },
  translatingBannerText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bubbleHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bubbleIconBtn: {
    padding: 2,
  },
  formattedWrap: {
    gap: 5,
  },
  paragraphSpacer: {
    height: 4,
  },
  markdownDivider: {
    height: 1,
    marginVertical: 4,
  },
  markdownHeading: {
    fontSize: 14.5,
    fontWeight: '800',
    marginTop: 5,
    marginBottom: 1,
    lineHeight: 20,
  },
  markdownHeadingFirst: {
    marginTop: 0,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  listMarker: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 21,
    minWidth: 16,
  },
  bulletMarker: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
    width: 11,
  },
  listItemText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 21,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 21,
  },
  boldMessagePart: {
    fontWeight: '800',
  },
  timeText: {
    fontSize: 10,
    marginTop: 6,
    alignSelf: 'flex-end',
  },
  thinkingBubbleMinWidth: {
    minWidth: '76%',
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  typingDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  typingText: {
    flex: 1,
    fontSize: 12.5,
    fontStyle: 'italic',
  },
  skeletonStack: {
    marginTop: 10,
    gap: 7,
  },
  skeletonBar: {
    height: 9,
    borderRadius: 5,
  },
  scrollBottomFab: {
    position: 'absolute',
    right: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  followUpStrip: {
    borderTopWidth: 1,
    paddingVertical: 7,
    flexShrink: 0,
  },
  followUpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 235,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickDrawer: {
    borderTopWidth: 1,
    paddingVertical: 8,
    flexShrink: 0,
  },
  quickDrawerList: {
    paddingHorizontal: 12,
    gap: 8,
  },
  quickDrawerPill: {
    maxWidth: 240,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickDrawerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
    flexShrink: 0,
  },
  quickToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14.5,
    lineHeight: 20,
    borderWidth: 1.2,
    minHeight: 42,
    maxHeight: 112,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 1,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalSheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  modalHeaderText: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalNewChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 14,
    marginBottom: 12,
  },
  modalNewChatBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  sessionsListContent: {
    gap: 10,
    paddingBottom: 12,
  },
  emptySessionsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    gap: 8,
  },
  emptySessionsText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1,
    paddingLeft: 13,
    paddingRight: 8,
    paddingVertical: 11,
    gap: 8,
  },
  sessionCardBody: {
    flex: 1,
    gap: 4,
  },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sessionTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
  },
  sessionLangBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  sessionLangText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  sessionPreview: {
    fontSize: 12,
    lineHeight: 17,
  },
  sessionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  sessionMetaText: {
    fontSize: 11,
  },
  sessionDeleteBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
