import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TodoCard } from '../components/TodoCard';
import { TodoFormModal } from '../components/TodoFormModal';
import { useAppContext } from '../state/AppContext';
import { colors } from '../theme';
import { Todo } from '../types';
import { formatMinutes, todayDateKey } from '../utils/time';

export function TodoScreen() {
  const {
    activeTimer,
    addTodo,
    categories,
    deleteTodo,
    dispatch,
    editTodo,
    error,
    filterCategoryId,
    getTodoTotalMinutes,
    loading,
    pauseTimer,
    setFilterCategory,
    startTimer,
    timeLogs,
    todos,
    toggleTodoStatus,
  } = useAppContext();
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | undefined>();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // 重新加载数据
      const { loadTodos, loadTimeLogs, loadCategories } = await import('../storage/database');
      const todos = await loadTodos();
      const timeLogs = await loadTimeLogs();
      const categories = await loadCategories();
      // 通过 dispatch 更新状态
      dispatch({ type: 'LOAD_SUCCESS', todos, timeLogs, categories });
    } catch (error) {
      console.error('刷新失败', error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const todayDate = todayDateKey();
  const todayTodos = todos.filter((todo) => {
    if (todo.dateKey !== todayDate) {
      return false;
    }
    if (filterCategoryId && todo.categoryId !== filterCategoryId) {
      return false;
    }
    return true;
  });
  const totalMinutes = timeLogs.reduce((sum, timeLog) => sum + timeLog.duration, 0);
  const totalToday = todos.filter((t) => t.dateKey === todayDate).length;
  const completedCount = todayTodos.filter((todo) => todo.status === 'completed').length;

  const openCreateModal = () => {
    setEditingTodo(undefined);
    setModalVisible(true);
  };

  const openEditModal = (todo: Todo) => {
    setEditingTodo(todo);
    setModalVisible(true);
  };

  const confirmDelete = (todo: Todo) => {
    Alert.alert('删除待办', `确定删除“${todo.title}”吗？该待办的所有时间记录也会被清除。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void deleteTodo(todo.id);
        },
      },
    ]);
  };

  const handleSubmit = async (input: {
    title: string;
    description?: string;
    timerMode?: 'stopwatch' | 'countdown';
    countdownMinutes?: number;
    categoryId?: string;
  }) => {
    if (editingTodo) {
      await editTodo(editingTodo.id, input);
    } else {
      await addTodo(input);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerScreen}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.loadingText}>正在加载数据</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.appName}>计时代办</Text>
          <Text style={styles.subtitle}>一次只推进一个任务</Text>
        </View>
        <Pressable onPress={openCreateModal} style={styles.addButton}>
          <Text style={styles.addButtonText}>新建</Text>
        </Pressable>
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{totalToday}</Text>
          <Text style={styles.summaryLabel}>待办总数</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{completedCount}</Text>
          <Text style={styles.summaryLabel}>已完成</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{formatMinutes(totalMinutes)}</Text>
          <Text style={styles.summaryLabel}>累计专注</Text>
        </View>
      </View>

      {/* 分类筛选栏 */}
      <ScrollView
        contentContainerStyle={styles.filterList}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        <Pressable
          onPress={() => setFilterCategory(undefined)}
          style={[
            styles.filterChip,
            !filterCategoryId && styles.filterChipActive,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              !filterCategoryId && styles.filterChipTextActive,
            ]}
          >
            全部
          </Text>
        </Pressable>
        {categories.map((cat) => {
          const active = filterCategoryId === cat.id;
          return (
            <Pressable
              key={cat.id}
              onPress={() => setFilterCategory(active ? undefined : cat.id)}
              style={[
                styles.filterChip,
                active && styles.filterChipActive,
                active && { borderColor: cat.color },
              ]}
            >
              <View style={[styles.filterDot, { backgroundColor: cat.color }]} />
              <Text
                style={[
                  styles.filterChipText,
                  active && styles.filterChipTextActive,
                ]}
              >
                {cat.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <ScrollView 
        contentContainerStyle={styles.list} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {todayTodos.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>还没有待办</Text>
            <Text style={styles.emptyText}>新建一个任务，然后从卡片上开始计时。</Text>
          </View>
        ) : (
          todayTodos.map((todo) => (
            <TodoCard
              activeStartTime={activeTimer?.todoId === todo.id ? activeTimer.startTime : undefined}
              isRunning={activeTimer?.todoId === todo.id}
              key={todo.id}
              onDelete={() => confirmDelete(todo)}
              onEdit={() => openEditModal(todo)}
              onPause={() => {
                void pauseTimer();
              }}
              onStart={() => {
                void startTimer(todo.id);
              }}
              onToggleStatus={() => {
                void toggleTodoStatus(todo.id);
              }}
              todo={todo}
              totalMinutes={getTodoTotalMinutes(todo.id)}
            />
          ))
        )}
      </ScrollView>

      <TodoFormModal
        onClose={() => setModalVisible(false)}
        onSubmit={handleSubmit}
        todo={editingTodo}
        visible={modalVisible}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  centerScreen: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: 'center',
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  appName: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '900',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 8,
    height: 44,
    justifyContent: 'center',
    minWidth: 78,
    paddingHorizontal: 14,
  },
  addButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '900',
  },
  summary: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 18,
    padding: 14,
  },
  summaryItem: {
    flex: 1,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  errorText: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: '800',
    marginHorizontal: 20,
    marginTop: 12,
  },
  filterList: {
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 20,
  },
  filterChip: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 5,
    height: 36,
    paddingHorizontal: 14,
  },
  filterChipActive: {
    backgroundColor: colors.background,
  },
  filterDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  filterChipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: colors.text,
    fontWeight: '800',
  },
  list: {
    gap: 12,
    padding: 20,
    paddingBottom: 36,
  },
  emptyBox: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 24,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    textAlign: 'center',
  },
});
