import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, AppStateStatus, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppContext } from '../state/AppContext';
import { Todo } from '../types';
import { colors, shadows } from '../theme';
import { formatMinutes, formatTimer } from '../utils/time';

type TodoCardProps = {
  todo: Todo;
  totalMinutes: number;
  isRunning: boolean;
  activeStartTime?: string;
  onStart: () => void;
  onPause: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleStatus: () => void;
};

export function TodoCard({
  todo,
  totalMinutes,
  isRunning,
  activeStartTime,
  onStart,
  onPause,
  onEdit,
  onDelete,
  onToggleStatus,
}: TodoCardProps) {
  const { categories } = useAppContext();
  const category = categories.find((c) => c.id === todo.categoryId);
  const [now, setNow] = useState(() => Date.now());

  const isCountdown = todo.timerMode === 'countdown';
  const totalCountdownSeconds = (todo.countdownMinutes ?? 0) * 60;

  useEffect(() => {
    if (!isRunning) {
      return undefined;
    }

    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  // 前后台切换：回到前台时立即刷新 now，续接计时
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active' && isRunning) {
        setNow(Date.now());
      }
    };
    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [isRunning]);

  const runningSeconds = useMemo(() => {
    if (!isRunning || !activeStartTime) {
      return 0;
    }

    return Math.max(0, Math.floor((now - new Date(activeStartTime).getTime()) / 1000));
  }, [activeStartTime, isRunning, now]);

  // 倒计时剩余秒数
  const remainingSeconds = useMemo(() => {
    if (!isCountdown) {
      return 0;
    }

    return Math.max(0, totalCountdownSeconds - runningSeconds);
  }, [isCountdown, totalCountdownSeconds, runningSeconds]);

  // 倒计时到 0 时自动暂停
  const autoPause = useCallback(() => {
    if (isCountdown && isRunning && remainingSeconds <= 0) {
      onPause();
    }
  }, [isCountdown, isRunning, onPause, remainingSeconds]);

  useEffect(() => {
    autoPause();
  }, [autoPause]);

  const isCompleted = todo.status === 'completed';

  return (
    <View style={[styles.card, isRunning && styles.runningCard]}>
      <View style={styles.cardHeader}>
        <View style={styles.titleBlock}>
          <Text numberOfLines={2} style={styles.title}>
            {todo.title}
          </Text>
          {todo.description ? (
            <Text numberOfLines={2} style={styles.description}>
              {todo.description}
            </Text>
          ) : null}
          {category ? (
            <View style={styles.categoryRow}>
              <View style={[styles.categoryDot, { backgroundColor: category.color }]} />
              <Text style={[styles.categoryLabel, { color: category.color }]}>{category.name}</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.statusBadge, isCompleted && styles.completedBadge, isCountdown && styles.countdownBadge]}>
          <Text style={[styles.statusText, isCompleted && styles.completedStatusText, isCountdown && styles.countdownStatusText]}>
            {isCompleted ? '已完成' : isRunning ? '计时中' : isCountdown ? '倒计时' : '进行中'}
          </Text>
        </View>
      </View>

      <View style={styles.metrics}>
        <View>
          <Text style={styles.metricLabel}>累计用时</Text>
          <Text style={styles.metricValue}>{formatMinutes(totalMinutes)}</Text>
        </View>
        <View style={styles.metricRight}>
          <Text style={styles.metricLabel}>
            {isCountdown ? '本次倒计时' : '本次秒表'}
          </Text>
          <Text
            style={[
              styles.metricValue,
              isRunning && !isCountdown && styles.runningText,
              isRunning && isCountdown && styles.countdownText,
            ]}
          >
            {isCountdown ? formatTimer(remainingSeconds) : formatTimer(runningSeconds)}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          disabled={isCompleted}
          onPress={isRunning ? onPause : onStart}
          style={[
            styles.mainButton,
            isRunning && styles.pauseButton,
            isCompleted && styles.disabledButton,
          ]}
        >
          <Text style={styles.mainButtonText}>{isRunning ? '暂停' : '开始'}</Text>
        </Pressable>
        <Pressable onPress={onToggleStatus} style={styles.actionButton}>
          <Text style={styles.actionText}>{isCompleted ? '恢复' : '完成'}</Text>
        </Pressable>
        <Pressable onPress={onEdit} style={styles.actionButton}>
          <Text style={styles.actionText}>编辑</Text>
        </Pressable>
        <Pressable onPress={onDelete} style={styles.dangerButton}>
          <Text style={styles.dangerText}>删除</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...shadows.card,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 16,
  },
  runningCard: {
    borderColor: colors.success,
  },
  cardHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 25,
  },
  description: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  statusBadge: {
    backgroundColor: '#e4f1ef',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  completedBadge: {
    backgroundColor: colors.surfaceMuted,
  },
  countdownBadge: {
    backgroundColor: '#fef3e8',
  },
  statusText: {
    color: colors.success,
    fontSize: 12,
    fontWeight: '900',
  },
  completedStatusText: {
    color: colors.textMuted,
  },
  countdownStatusText: {
    color: '#e0882c',
  },
  metrics: {
    borderColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 14,
  },
  metricRight: {
    alignItems: 'flex-end',
  },
  metricLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  metricValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
    marginTop: 4,
  },
  runningText: {
    color: colors.success,
  },
  countdownText: {
    color: '#e0882c',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
  },
  mainButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 8,
    height: 42,
    justifyContent: 'center',
    minWidth: 86,
    paddingHorizontal: 14,
  },
  pauseButton: {
    backgroundColor: colors.success,
  },
  disabledButton: {
    opacity: 0.44,
  },
  mainButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '900',
  },
  actionButton: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    height: 42,
    justifyContent: 'center',
    minWidth: 70,
    paddingHorizontal: 12,
  },
  actionText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  dangerButton: {
    alignItems: 'center',
    backgroundColor: '#f3d8d3',
    borderRadius: 8,
    height: 42,
    justifyContent: 'center',
    minWidth: 70,
    paddingHorizontal: 12,
  },
  dangerText: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: '900',
  },
  categoryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    marginTop: 6,
  },
  categoryDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  categoryLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
});
