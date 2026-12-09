import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import { Container } from '../../src/components/layout/Container';
import { Input } from '../../src/components/ui/Input';
import { DiagnosisCard } from '../../src/components/diagnosis/DiagnosisCard';
import { EmptyState } from '../../src/components/common/EmptyState';
import {
  AnimatedTabPane,
  SlidingUnderline,
  useChipRects,
} from '../../src/components/common/TabTransition';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useTheme } from '../../src/hooks/useTheme';
import { DiagnosisRecord } from '../../src/types';

const FILTER_ORDER: ('all' | 'infected' | 'resolved')[] = ['all', 'infected', 'resolved'];

export default function ArchiveScreen() {
  const { t } = useTranslation(['archive', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const history = useDiagnosisStore((s) => s.history);
  const deletingId = useDiagnosisStore((s) => s.deletingId);
  const removeDiagnosis = useDiagnosisStore((s) => s.removeDiagnosis);
  const syncFromFirebase = useDiagnosisStore((s) => s.syncFromFirebase);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'infected' | 'resolved'>('all');
  const [filterDirection, setFilterDirection] = useState(0);
  const { chipRects, registerChipLayout } = useChipRects();
  const [refreshing, setRefreshing] = useState(false);

  const handleSelectFilter = (nextFilter: 'all' | 'infected' | 'resolved') => {
    if (nextFilter === filter) return;
    const prevIdx = FILTER_ORDER.indexOf(filter);
    const nextIdx = FILTER_ORDER.indexOf(nextFilter);
    setFilterDirection(nextIdx >= prevIdx ? 1 : -1);
    setFilter(nextFilter);
  };

  useEffect(() => {
    syncFromFirebase();
  }, [syncFromFirebase]);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncFromFirebase();
    setRefreshing(false);
  };

  const confirmDelete = (item: DiagnosisRecord) => {
    Alert.alert(
      'Delete Scan Permanently',
      `Remove "${item.diseaseName}" from local history, Firebase Firestore, and Cloudinary storage?`,
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeDiagnosis(item.id, item);
            } catch {
              Alert.alert(t('common:error'), 'Failed to delete diagnosis completely.');
            }
          },
        },
      ]
    );
  };

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      const matchesQuery =
        query.trim() === '' ||
        item.diseaseName.toLowerCase().includes(query.toLowerCase()) ||
        item.crop.toLowerCase().includes(query.toLowerCase());

      const matchesFilter =
        filter === 'all' ||
        (filter === 'infected' && !item.isHealthy) ||
        (filter === 'resolved' && item.isHealthy);

      return matchesQuery && matchesFilter;
    });
  }, [history, query, filter]);

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        showBack
        subtitle={`${history.length} scan${history.length === 1 ? '' : 's'} synced with Firebase`}
        title={t('archive:title')}
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace('/(tabs)' as any)
        }
      />

      <Container
        contentContainerStyle={styles.containerContent}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        <Input
          containerStyle={styles.searchInput}
          leftIcon={<Ionicons name="search" size={20} color={theme.colors.textSecondary} />}
          placeholder={t('archive:searchArchive')}
          value={query}
          onChangeText={setQuery}
        />

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === 'all' }}
            style={[
              styles.chip,
              {
                backgroundColor: filter === 'all' ? theme.colors.primary : theme.colors.surface,
                borderColor: filter === 'all' ? theme.colors.primary : theme.colors.border,
              },
            ]}
            onLayout={registerChipLayout('all')}
            onPress={() => handleSelectFilter('all')}
          >
            <Text
              style={[
                styles.chipText,
                { color: filter === 'all' ? '#FFFFFF' : theme.colors.textPrimary },
              ]}
            >
              {t('archive:filterAll')} ({history.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === 'infected' }}
            style={[
              styles.chip,
              {
                backgroundColor: filter === 'infected' ? theme.colors.primary : theme.colors.surface,
                borderColor: filter === 'infected' ? theme.colors.primary : theme.colors.border,
              },
            ]}
            onLayout={registerChipLayout('infected')}
            onPress={() => handleSelectFilter('infected')}
          >
            <Text
              style={[
                styles.chipText,
                { color: filter === 'infected' ? '#FFFFFF' : theme.colors.textPrimary },
              ]}
            >
              {t('archive:filterActive')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === 'resolved' }}
            style={[
              styles.chip,
              {
                backgroundColor: filter === 'resolved' ? theme.colors.primary : theme.colors.surface,
                borderColor: filter === 'resolved' ? theme.colors.primary : theme.colors.border,
              },
            ]}
            onLayout={registerChipLayout('resolved')}
            onPress={() => handleSelectFilter('resolved')}
          >
            <Text
              style={[
                styles.chipText,
                { color: filter === 'resolved' ? '#FFFFFF' : theme.colors.textPrimary },
              ]}
            >
              {t('archive:filterResolved')}
            </Text>
          </TouchableOpacity>

          <SlidingUnderline
            activeRect={chipRects[filter]}
            bottomOffset={4}
            color={theme.colors.primary}
            height={3}
          />
        </View>

        <AnimatedTabPane direction={filterDirection} paneKey={filter}>
          {filteredHistory.length === 0 ? (
            <EmptyState
              actionTitle="Scan Leaf"
              description={t('archive:emptyArchiveDesc')}
              icon="archive-outline"
              title={t('archive:emptyArchiveTitle')}
              onAction={() => router.push('/(tabs)/diagnose' as any)}
            />
          ) : (
            filteredHistory.map((item) => (
              <DiagnosisCard
                key={item.id}
                deleting={deletingId === item.id}
                item={item}
                onDelete={() => confirmDelete(item)}
                onPress={() => router.push(`/diagnosis/${item.id}` as any)}
              />
            ))
          )}
        </AnimatedTabPane>
      </Container>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  containerContent: {
    paddingBottom: 40,
  },
  searchInput: {
    marginTop: 8,
    marginBottom: 8,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 7,
    marginBottom: 10,
    position: 'relative',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.2,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
