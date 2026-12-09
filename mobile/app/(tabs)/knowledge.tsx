import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
} from 'react-native';
import { ScrollView as HorizontalScrollView } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { Card } from '../../src/components/ui/Card';
import { Input } from '../../src/components/ui/Input';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Modal } from '../../src/components/ui/Modal';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import {
  AnimatedTabPane,
  SlidingUnderline,
  useChipRects,
} from '../../src/components/common/TabTransition';
import { knowledgeService, REAL_KNOWLEDGE_ARTICLES } from '../../src/services/knowledgeService';
import { KnowledgeArticle } from '../../src/types';
import { useTheme } from '../../src/hooks/useTheme';

export default function KnowledgeTabScreen() {
  const { t } = useTranslation(['knowledge', 'common']);
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [categoryDirection, setCategoryDirection] = useState(0);
  const { chipRects, registerChipLayout } = useChipRects();
  const [articles, setArticles] = useState<KnowledgeArticle[]>(REAL_KNOWLEDGE_ARTICLES);
  const [refreshing, setRefreshing] = useState(false);
  const [activeArticle, setActiveArticle] = useState<KnowledgeArticle | null>(null);

  const categories = [
    { id: 'all', label: t('common:viewAll', { defaultValue: 'All Guides' }), icon: 'apps-outline' as const },
    { id: 'diseases', label: t('knowledge:categoryDiseases', { defaultValue: 'Diseases' }), icon: 'leaf-outline' as const },
    { id: 'pests', label: t('knowledge:categoryPests', { defaultValue: 'Pests' }), icon: 'bug-outline' as const },
    { id: 'fertilizers', label: t('knowledge:categoryFertilizers', { defaultValue: 'Fertilizers' }), icon: 'flask-outline' as const },
    { id: 'water', label: 'Irrigation', icon: 'water-outline' as const },
    { id: 'schemes', label: 'Govt Schemes', icon: 'ribbon-outline' as const },
  ];

  const handleSelectCategory = (nextCat: string) => {
    if (nextCat === selectedCategory) return;
    const prevIdx = categories.findIndex((c) => c.id === selectedCategory);
    const nextIdx = categories.findIndex((c) => c.id === nextCat);
    setCategoryDirection(nextIdx >= prevIdx ? 1 : -1);
    setSelectedCategory(nextCat);
  };

  const loadArticles = async () => {
    try {
      const data = await knowledgeService.getArticles(selectedCategory, searchQuery);
      setArticles(data);
    } catch {
      setArticles(REAL_KNOWLEDGE_ARTICLES);
    }
  };

  useEffect(() => {
    let active = true;
    knowledgeService
      .getArticles(selectedCategory, '')
      .then((data) => {
        if (active) setArticles(data);
      })
      .catch(() => {
        if (active) setArticles(REAL_KNOWLEDGE_ARTICLES);
      });
    return () => {
      active = false;
    };
  }, [selectedCategory]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadArticles();
    setRefreshing(false);
  };

  const filteredArticles = useMemo(() => {
    if (!searchQuery.trim()) return articles;
    const q = searchQuery.toLowerCase().trim();
    return articles.filter(
      (art) =>
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.content.toLowerCase().includes(q)
    );
  }, [articles, searchQuery]);

  const toggleBookmark = (id: string) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, isBookmarked: !a.isBookmarked } : a))
    );
  };

  const handleOpenSource = (url?: string) => {
    if (url) {
      Linking.openURL(url).catch((err) => {
        console.warn('Could not open external URL:', err);
      });
    }
  };

  const screenBg = theme.isDark ? theme.colors.background : '#F7F9F7';
  const cardSurface = theme.isDark ? theme.colors.surface : '#FFFFFF';
  const subtleBorder = theme.isDark ? theme.colors.border : '#DCE6DF';
  const headingColor = theme.isDark ? theme.colors.textPrimary : '#18241C';
  const subtextColor = theme.isDark ? theme.colors.textSecondary : '#536759';
  const accentGreen = theme.isDark ? theme.colors.primary : '#14532D';

  return (
    <SafeArea style={{ ...styles.safeArea, backgroundColor: screenBg }}>
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: cardSurface,
            borderBottomColor: subtleBorder,
          },
        ]}
      >
        <View style={styles.headerTextCol}>
          <Text numberOfLines={1} style={[styles.screenTitle, { color: headingColor }]}>
            {t('knowledge:title', { defaultValue: 'Agricultural Knowledge Base' })}
          </Text>
          <Text numberOfLines={2} style={[styles.screenSubtitle, { color: subtextColor }]}>
            Verified research guides from ICAR, KVK & Krishi Vibhag
          </Text>
        </View>
        <ThemeToggle size="sm" />
      </View>

      <Container
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 116, 128),
        }}
        refreshing={refreshing}
        style={{ backgroundColor: screenBg }}
        withTabBarOffset
        onRefresh={onRefresh}
      >
        {/* Search Bar */}
        <Input
          containerStyle={styles.searchInput}
          leftIcon={<Ionicons name="search" size={19} color={subtextColor} />}
          placeholder={t('knowledge:searchPlaceholder', { defaultValue: 'Search pests, diseases, fertilizers...' })}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        {/* Category Horizontal Filter */}
        <HorizontalScrollView
          horizontal
          contentContainerStyle={styles.categoryScroll}
          showsHorizontalScrollIndicator={false}
        >
          <View style={styles.categoryTrackRow}>
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                  activeOpacity={0.8}
                  style={[
                    styles.categoryChip,
                    {
                      backgroundColor: isSelected ? accentGreen : cardSurface,
                      borderColor: isSelected ? accentGreen : subtleBorder,
                    },
                  ]}
                  onLayout={registerChipLayout(cat.id)}
                  onPress={() => handleSelectCategory(cat.id)}
                >
                  <Ionicons
                    name={cat.icon}
                    size={16}
                    color={isSelected ? '#FFFFFF' : accentGreen}
                  />
                  <Text
                    style={[
                      styles.categoryChipText,
                      { color: isSelected ? '#FFFFFF' : headingColor },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <SlidingUnderline
              activeRect={chipRects[selectedCategory]}
              bottomOffset={4}
              color={accentGreen}
              height={3}
            />
          </View>
        </HorizontalScrollView>

        {/* Section Header */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: headingColor }]}>
            {t('knowledge:featuredArticles', { defaultValue: 'Verified Agronomic Guides' })}
          </Text>
          <View
            style={[
              styles.countBadgePill,
              { backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC' },
            ]}
          >
            <Text style={[styles.articleCount, { color: theme.isDark ? '#4ADE80' : '#14532D' }]}>
              {filteredArticles.length} guides
            </Text>
          </View>
        </View>

        <AnimatedTabPane direction={categoryDirection} paneKey={selectedCategory}>
          {filteredArticles.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC',
                  borderColor: theme.isDark ? '#27523A' : '#B7D6C2',
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: theme.isDark ? '#14532D' : '#FFFFFF' },
                ]}
              >
                <Ionicons
                  name="document-text-outline"
                  size={26}
                  color={theme.isDark ? '#4ADE80' : '#14532D'}
                />
              </View>
              <Text style={[styles.emptyText, { color: subtextColor }]}>
                {t('knowledge:noBookmarks', { defaultValue: 'No articles found matching your query.' })}
              </Text>
            </View>
          ) : (
            filteredArticles.map((article) => (
              <TouchableOpacity
                key={article.id}
                activeOpacity={0.88}
                onPress={() => setActiveArticle(article)}
              >
                <Card style={[styles.articleCard, { borderColor: subtleBorder }]}>
                  <View style={styles.articleHeader}>
                    <View style={styles.badgeRow}>
                      <Badge
                        label={article.category.toUpperCase()}
                        variant="info"
                      />
                      {article.sourceAuthority && (
                        <View
                          style={[
                            styles.authorityPill,
                            {
                              backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC',
                              borderColor: theme.isDark ? '#27523A' : '#B7D6C2',
                            },
                          ]}
                        >
                          <Ionicons
                            name="shield-checkmark"
                            size={11}
                            color={theme.isDark ? '#4ADE80' : '#14532D'}
                          />
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.authorityText,
                              { color: theme.isDark ? '#4ADE80' : '#14532D' },
                            ]}
                          >
                            {article.sourceAuthority}
                          </Text>
                        </View>
                      )}
                    </View>

                    <TouchableOpacity
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      onPress={() => toggleBookmark(article.id)}
                    >
                      <Ionicons
                        name={article.isBookmarked ? 'bookmark' : 'bookmark-outline'}
                        size={21}
                        color={article.isBookmarked ? accentGreen : theme.colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.articleTitle, { color: headingColor }]}>
                    {article.title}
                  </Text>
                  <Text
                    numberOfLines={3}
                    style={[styles.articleSummary, { color: subtextColor }]}>
                    {article.summary}
                  </Text>

                  <View style={styles.articleFooter}>
                    <View style={styles.readTimeRow}>
                      <Ionicons name="time-outline" size={14} color={theme.colors.textMuted} />
                      <Text style={[styles.readTimeText, { color: theme.colors.textMuted }]}>
                        {t('knowledge:readTime', { minutes: article.readTimeMinutes, defaultValue: `${article.readTimeMinutes} min read` })}
                      </Text>
                      {article.sourceName && (
                        <Text
                          numberOfLines={1}
                          style={[styles.sourceNameText, { color: theme.colors.textMuted }]}
                        >
                          • {article.sourceName}
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.readLink, { color: accentGreen }]}>
                      Read Guide →
                    </Text>
                  </View>
                </Card>
              </TouchableOpacity>
            ))
          )}
        </AnimatedTabPane>
      </Container>

      {/* Full Article Reader Modal */}
      <Modal
        bodyStyle={styles.readerBodyWrap}
        contentStyle={styles.readerSheet}
        headerLeft={
          <View style={styles.readerHeaderBadgeRow}>
            <Badge label={activeArticle?.category.toUpperCase() || 'GUIDE'} variant="info" />
            {activeArticle?.sourceAuthority && (
              <View
                style={[
                  styles.readerAuthPill,
                  { backgroundColor: theme.isDark ? '#0B2918' : '#DCFCE7' },
                ]}
              >
                <Ionicons
                  name="shield-checkmark"
                  size={12}
                  color={theme.isDark ? '#4ADE80' : '#15803D'}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.readerAuthText,
                    { color: theme.isDark ? '#4ADE80' : '#15803D' },
                  ]}
                >
                  {activeArticle.sourceAuthority}
                </Text>
              </View>
            )}
          </View>
        }
        maxHeightPct="90%"
        maxWidth={640}
        variant="sheet"
        visible={!!activeArticle}
        onClose={() => setActiveArticle(null)}
      >
        <ScrollView
          contentContainerStyle={styles.readerScroll}
          showsVerticalScrollIndicator={true}
        >
          <Text style={[styles.readerTitle, { color: theme.colors.textPrimary }]}>
            {activeArticle?.title}
          </Text>

          {/* Source Card */}
          {activeArticle?.sourceName && (
            <View
              style={[
                styles.sourceCard,
                {
                  backgroundColor: theme.isDark ? '#0F2217' : '#F0FDF4',
                  borderColor: theme.isDark ? '#27523A' : '#BBF7D0',
                },
              ]}
            >
              <View style={styles.sourceCardHeader}>
                <Ionicons name="globe-outline" size={16} color={theme.colors.primary} />
                <Text style={[styles.sourceCardTitle, { color: theme.colors.primary }]}>
                  Official Research Source
                </Text>
              </View>
              <Text style={[styles.sourceCardName, { color: theme.colors.textPrimary }]}>
                {activeArticle.sourceName}
              </Text>
              {activeArticle.sourceUrl && (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.openWebBtn}
                  onPress={() => handleOpenSource(activeArticle.sourceUrl)}
                >
                  <Ionicons
                    name="open-outline"
                    size={14}
                    color={theme.isDark ? '#4ADE80' : '#15803D'}
                  />
                  <Text
                    style={[
                      styles.openWebText,
                      { color: theme.isDark ? '#4ADE80' : '#15803D' },
                    ]}
                  >
                    Open Official Portal ↗
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Body Content */}
          <Text style={[styles.readerBody, { color: theme.colors.textPrimary }]}>
            {activeArticle?.content}
          </Text>

          {/* Official Website Button */}
          {activeArticle?.sourceUrl && (
            <Button
              icon={<Ionicons name="globe" size={18} color="#FFFFFF" />}
              style={styles.officialBtn}
              title="Visit Official Website / Portal ↗"
              onPress={() => handleOpenSource(activeArticle.sourceUrl)}
            />
          )}
        </ScrollView>
      </Modal>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  screenTitle: {
    fontSize: 19.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 16.5,
  },
  containerContent: {
    paddingBottom: 110,
  },
  searchInput: {
    marginTop: 2,
    marginBottom: 8,
  },
  categoryScroll: {
    paddingVertical: 2,
    paddingBottom: 2,
  },
  categoryTrackRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 7,
    position: 'relative',
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  countBadgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  articleCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  articleCard: {
    marginBottom: 12,
    borderRadius: 18,
    padding: 16,
  },
  articleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    flexWrap: 'wrap',
  },
  authorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: '75%',
  },
  authorityText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  articleTitle: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 6,
  },
  articleSummary: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  articleFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(150, 150, 150, 0.12)',
  },
  readTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  readTimeText: {
    fontSize: 11.5,
  },
  sourceNameText: {
    fontSize: 11.5,
    flex: 1,
  },
  readLink: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    fontWeight: '500',
  },

  // Reader Modal Styles
  readerSheet: {
    height: '86%',
  },
  readerBodyWrap: {
    flex: 1,
  },
  readerHeaderBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    flexWrap: 'wrap',
  },
  readerAuthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  readerAuthText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  readerScroll: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  readerTitle: {
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 28,
    marginBottom: 14,
  },
  sourceCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 18,
  },
  sourceCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  sourceCardTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  sourceCardName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  openWebBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  openWebText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803D',
  },
  readerBody: {
    fontSize: 14.5,
    lineHeight: 24,
    marginBottom: 24,
  },
  officialBtn: {
    width: '100%',
    marginBottom: 20,
  },
});
