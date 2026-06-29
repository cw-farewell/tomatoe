import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, DimensionValue, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppContext } from '../state/AppContext';
import { colors, shadows } from '../theme';
import { Category, StatsRange, Todo } from '../types';
import {
  formatClock,
  formatMinutes,
  getBucketLabel,
  getRangeBounds,
  todayDateKey,
} from '../utils/time';
import { exportData, importData } from '../utils/backup';

type ChartItem = {
  label: string;
  minutes: number;
  count?: number;
};

const ranges: { label: string; value: StatsRange }[] = [
  { label: '日', value: 'day' },
  { label: '周', value: 'week' },
  { label: '月', value: 'month' },
  { label: '年', value: 'year' },
];

// 计算连续完成天数 streak
function computeStreak(todos: Todo[]): number {
  const completedDateKeys = new Set(
    todos
      .filter((t) => t.status === 'completed' && t.completedAt)
      .map((t) => t.completedAt!.slice(0, 10)), // YYYY-MM-DD
  );

  if (completedDateKeys.size === 0) {
    return 0;
  }

  let streak = 0;
  const d = new Date();

  // 如果今天没有完成，从昨天开始算
  const today = todayDateKey();
  if (!completedDateKeys.has(today)) {
    d.setDate(d.getDate() - 1);
  }

  while (true) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!completedDateKeys.has(key)) {
      break;
    }
    streak++;
    d.setDate(d.getDate() - 1);
  }

  return streak;
}

// 获取某天的 completed 数量（用于日视图柱状图）
function getCompletedByDate(todos: Todo[], dateKey: string): number {
  return todos.filter((t) => t.dateKey === dateKey && t.status === 'completed').length;
}

// 获取本周的日期范围（周一到周日）
function getWeekBounds(date: Date): { start: Date; end: Date } {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day; // 周一为第一天
  d.setDate(d.getDate() + diff);
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const end = new Date(d);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function StatsScreen() {
  const { timeLogs, todos, categories } = useAppContext();
  const [range, setRange] = useState<StatsRange>('week');
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const todoTitleById = useMemo(() => {
    const map = new Map<string, string>();
    todos.forEach((todo) => map.set(todo.id, todo.title));
    return map;
  }, [todos]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const streak = useMemo(() => computeStreak(todos), [todos]);

  // 总专注时长（所有时间）
  const totalAllMinutes = useMemo(
    () => timeLogs.reduce((sum, log) => sum + log.duration, 0),
    [timeLogs],
  );

  // 本周专注时长
  const weekMinutes = useMemo(() => {
    const { start, end } = getWeekBounds(new Date());
    return timeLogs
      .filter((log) => {
        const t = new Date(log.startTime).getTime();
        return t >= start.getTime() && t <= end.getTime();
      })
      .reduce((sum, log) => sum + log.duration, 0);
  }, [timeLogs]);

  // 本月专注时长
  const monthMinutes = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    return timeLogs
      .filter((log) => {
        const t = new Date(log.startTime).getTime();
        return t >= start.getTime() && t <= end.getTime();
      })
      .reduce((sum, log) => sum + log.duration, 0);
  }, [timeLogs]);

  const stats = useMemo(() => {
    let start: Date, end: Date;
    if (range === 'week') {
      ({ start, end } = getWeekBounds(selectedDate));
    } else {
      ({ start, end } = getRangeBounds(selectedDate, range));
    }

    const startMs = start.getTime();
    const endMs = end.getTime();
    const scopedLogs = timeLogs
      .filter((timeLog) => {
        const logStart = new Date(timeLog.startTime).getTime();
        return logStart >= startMs && logStart <= endMs;
      })
      .sort((left, right) => right.startTime.localeCompare(left.startTime));

    // 按时段聚合（用于柱状图）
    const bucketMap = new Map<string, number>();
    // 按分类聚合专注时长
    const categoryMap = new Map<string, number>();

    scopedLogs.forEach((timeLog) => {
      const bucketLabel = getBucketLabel(timeLog.startTime, range === 'week' ? 'day' : range);
      bucketMap.set(bucketLabel, (bucketMap.get(bucketLabel) ?? 0) + timeLog.duration);

      const todo = todos.find((t) => t.id === timeLog.todoId);
      const catId = todo?.categoryId;
      if (catId) {
        categoryMap.set(catId, (categoryMap.get(catId) ?? 0) + timeLog.duration);
      }
    });

    const totalMinutes = scopedLogs.reduce((sum, timeLog) => sum + timeLog.duration, 0);
    const buckets: ChartItem[] = Array.from(bucketMap, ([label, minutes]) => ({
      label,
      minutes,
    }));

    // 按分类统计
    const byCategory: ChartItem[] = Array.from(categoryMap, ([catId, minutes]) => ({
      label: categoryById.get(catId)?.name ?? '未分类',
      minutes,
    })).sort((left, right) => right.minutes - left.minutes);

    // 按待办聚合
    const todoMap = new Map<string, number>();
    scopedLogs.forEach((timeLog) => {
      const todoTitle = todoTitleById.get(timeLog.todoId) ?? '已删除待办';
      todoMap.set(todoTitle, (todoMap.get(todoTitle) ?? 0) + timeLog.duration);
    });
    const byTodo: ChartItem[] = Array.from(todoMap, ([label, minutes]) => ({
      label,
      minutes,
    })).sort((left, right) => right.minutes - left.minutes);

    // completed 数量（按天/按周）
    const completedByDay = new Map<string, number>();
    if (range === 'week') {
      // 本周每天 completed 数量
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const label = ['一','二','三','四','五','六','日'][i];
        completedByDay.set(label, getCompletedByDate(todos, key));
      }
    }

    const completedItems: ChartItem[] = Array.from(completedByDay, ([label, count]) => ({
      label,
      minutes: 0,
      count,
    }));

    return {
      buckets,
      byCategory,
      byTodo,
      completedItems,
      scopedLogs,
      totalMinutes,
    };
  }, [range, selectedDate, timeLogs, todos, categoryById]);

  // ----- 日历相关状态与逻辑 -----
  const [calendarDisplay, setCalendarDisplay] = useState(() => new Date());
  const [calendarExpanded, setCalendarExpanded] = useState(false);

  const MONTHS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const WEEKDAYS = ['一','二','三','四','五','六','日'];

  const selectedDateLabel = useMemo(() => {
    if (range === 'day') return `${selectedDate.getFullYear()}年${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日`;
    if (range === 'week') {
      const { start, end } = getWeekBounds(selectedDate);
      return `${start.getMonth() + 1}/${start.getDate()} - ${end.getMonth() + 1}/${end.getDate()}`;
    }
    if (range === 'month') return `${selectedDate.getFullYear()}年${selectedDate.getMonth() + 1}月`;
    return `${selectedDate.getFullYear()}年`;
  }, [selectedDate, range]);

  // 日模式：生成当月日历格（含前置空白）
  const calendarDays = useMemo(() => {
    if (range !== 'day') return [] as (number | null)[];
    const y = calendarDisplay.getFullYear();
    const m = calendarDisplay.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const firstDay = new Date(y, m, 1).getDay(); // 0=Sun
    const offset = firstDay === 0 ? 6 : firstDay - 1; // 转为周一=0
    const cells: (number | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let i = 1; i <= daysInMonth; i++) cells.push(i);
    return cells;
  }, [calendarDisplay, range]);

  // 日模式：当月有哪些日期存在 timeLog
  const logDays = useMemo(() => {
    if (range !== 'day') return new Set<number>();
    const set = new Set<number>();
    const y = calendarDisplay.getFullYear();
    const m = calendarDisplay.getMonth();
    timeLogs.forEach((log) => {
      const d = new Date(log.startTime);
      if (d.getFullYear() === y && d.getMonth() === m) set.add(d.getDate());
    });
    return set;
  }, [calendarDisplay, range, timeLogs]);

  // 年模式：生成 12 个年份
  const yearGrid = useMemo(() => {
    if (range !== 'year') return [] as number[];
    const center = calendarDisplay.getFullYear();
    const years: number[] = [];
    for (let y = center - 5; y <= center + 6; y++) years.push(y);
    return years;
  }, [calendarDisplay, range]);

  const moveCalendar = (amount: number) => {
    setCalendarDisplay((cur) => {
      const next = new Date(cur);
      if (range === 'day' || range === 'month') next.setMonth(cur.getMonth() + amount);
      else if (range === 'week') next.setDate(cur.getDate() + amount * 7);
      else next.setFullYear(cur.getFullYear() + amount * 12);
      return next;
    });
  };

  const calendarTitle = useMemo(() => {
    if (range === 'day') return `${calendarDisplay.getFullYear()}年${calendarDisplay.getMonth() + 1}月`;
    if (range === 'week') {
      const { start } = getWeekBounds(calendarDisplay);
      return `${start.getFullYear()}年 ${start.getMonth() + 1}月`;
    }
    if (range === 'month') return `${calendarDisplay.getFullYear()}年`;
    return `${yearGrid[0]} - ${yearGrid[yearGrid.length - 1]}`;
  }, [range, calendarDisplay, yearGrid]);

  const isSelectedDay = (day: number) =>
    calendarDisplay.getFullYear() === selectedDate.getFullYear() &&
    calendarDisplay.getMonth() === selectedDate.getMonth() &&
    day === selectedDate.getDate();

  const isTodayDay = (day: number) => {
    const t = new Date();
    return calendarDisplay.getFullYear() === t.getFullYear() &&
      calendarDisplay.getMonth() === t.getMonth() &&
      day === t.getDate();
  };

  const switchRange = (nextRange: StatsRange) => {
    setRange(nextRange);
    setSelectedDate(new Date());
    setCalendarDisplay(new Date());
  };

  const handleExport = useCallback(async () => {
    try {
      await exportData();
    } catch {
      // error already handled in exportData
    }
  }, []);

  const handleImport = useCallback(async () => {
    try {
      const result = await importData();
      Alert.alert('导入成功', `成功导入 ${result.imported} 条数据，跳过 ${result.skipped} 条重复数据。`, [
        { text: '确定' },
      ]);
    } catch {
      // error already handled in importData
    }
  }, []);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>统计</Text>
          <Text style={styles.subtitle}>从时间记录里回看专注分布</Text>
        </View>
        <View style={styles.backupRow}>
          <Pressable onPress={handleExport} style={styles.backupBtn}>
            <Text style={styles.backupBtnText}>导出</Text>
          </Pressable>
          <Pressable onPress={handleImport} style={[styles.backupBtn, styles.backupBtnSecondary]}>
            <Text style={[styles.backupBtnText, styles.backupBtnTextSecondary]}>导入</Text>
          </Pressable>
        </View>
      </View>

      {/* 总览卡片 */}
      <View style={styles.overviewRow}>
        <View style={[styles.overviewCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.overviewLabel}>连续完成</Text>
          <View style={styles.overviewValueRow}>
            <Text style={styles.overviewValue}>{streak}</Text>
            <Text style={styles.overviewUnit}>天</Text>
          </View>
        </View>
        <View style={[styles.overviewCard, { backgroundColor: colors.success }]}>
          <Text style={styles.overviewLabel}>总专注时长</Text>
          <Text style={styles.overviewValueSm}>{formatMinutes(totalAllMinutes)}</Text>
        </View>
      </View>

      <View style={styles.segmented}>
        {ranges.map((item) => (
          <Pressable
            key={item.value}
            onPress={() => switchRange(item.value)}
            style={[styles.segmentButton, range === item.value && styles.segmentButtonActive]}
          >
            <Text style={[styles.segmentText, range === item.value && styles.segmentTextActive]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* 日历选择器 */}
      {range !== 'year' && (
        <View style={styles.calendar}>
          <Pressable
            style={styles.calendarToggle}
            onPress={() => setCalendarExpanded(!calendarExpanded)}
          >
            <Text style={styles.calendarToggleText}>
              {calendarExpanded ? '▲' : '▼'} {selectedDateLabel}
            </Text>
          </Pressable>

          {calendarExpanded && (
            <>
              <View style={styles.calendarHeader}>
                <Pressable onPress={() => moveCalendar(-1)} style={styles.calendarBtn}>
                  <Text style={styles.calendarBtnText}>←</Text>
                </Pressable>
                <Text style={styles.calendarTitle}>{calendarTitle}</Text>
                <Pressable onPress={() => moveCalendar(1)} style={styles.calendarBtn}>
                  <Text style={styles.calendarBtnText}>→</Text>
                </Pressable>
              </View>

              {range === 'day' && (
                <>
                  <View style={styles.weekdayRow}>
                    {WEEKDAYS.map((d) => (
                      <View key={d} style={styles.weekdayCell}>
                        <Text style={styles.weekdayText}>{d}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.dayGrid}>
                    {calendarDays.map((day, i) => (
                      <Pressable
                        key={i}
                        style={[
                          styles.dayCell,
                          day === null && styles.dayCellHidden,
                          day !== null && isSelectedDay(day) && styles.dayCellActive,
                          day !== null && isTodayDay(day) && !isSelectedDay(day) && styles.dayCellToday,
                        ]}
                        onPress={() => {
                          if (day !== null) {
                            const cd = calendarDisplay;
                            setSelectedDate(new Date(cd.getFullYear(), cd.getMonth(), day));
                          }
                        }}
                      >
                        {day !== null && (
                          <>
                            <Text
                              style={[
                                styles.dayText,
                                isSelectedDay(day) && styles.dayTextActive,
                                isTodayDay(day) && !isSelectedDay(day) && styles.dayTextToday,
                              ]}
                            >
                              {day}
                            </Text>
                            {logDays.has(day) && (
                              <View style={[styles.dayDot, isSelectedDay(day) && styles.dayDotActive]} />
                            )}
                          </>
                        )}
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              {range === 'month' && (
                <View style={styles.monthGrid}>
                  {MONTHS.map((name, i) => {
                    const active = calendarDisplay.getFullYear() === selectedDate.getFullYear() && i === selectedDate.getMonth();
                    return (
                      <Pressable
                        key={name}
                        style={[styles.monthCell, active && styles.monthCellActive]}
                        onPress={() => setSelectedDate(new Date(calendarDisplay.getFullYear(), i, 1))}
                      >
                        <Text style={[styles.monthText, active && styles.monthTextActive]}>{name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </View>
      )}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 当前范围总专注 */}
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>
            {range === 'week' ? '本周' : range === 'day' ? '当日' : range === 'month' ? '当月' : '当年'}总专注
          </Text>
          <Text style={styles.totalValue}>{formatMinutes(stats.totalMinutes)}</Text>
          <View style={styles.totalSubRow}>
            <Text style={styles.totalSub}>本周：{formatMinutes(weekMinutes)}</Text>
            <Text style={styles.totalSub}>本月：{formatMinutes(monthMinutes)}</Text>
          </View>
        </View>

        {/* 本周 completed 数量柱状图（周视图） */}
        {range === 'week' && stats.completedItems.length > 0 && (
          <StatsBlock title="每日完成数量">
            <CountBarList items={stats.completedItems} />
          </StatsBlock>
        )}

        {/* 按时段专注柱状图 */}
        {stats.buckets.length > 0 && (
          <StatsBlock title={range === 'week' ? '每日专注时长' : range === 'month' ? '按天聚合' : '按月聚合'}>
            <BarList items={stats.buckets} totalMinutes={stats.totalMinutes} />
          </StatsBlock>
        )}

        {/* 按分类统计 */}
        {stats.byCategory.length > 0 && (
          <StatsBlock title="按分类统计">
            <BarList items={stats.byCategory} showPercent totalMinutes={stats.totalMinutes} />
          </StatsBlock>
        )}

        {/* 按待办统计 */}
        <StatsBlock title="按待办分类">
          <BarList items={stats.byTodo} showPercent totalMinutes={stats.totalMinutes} />
        </StatsBlock>

        <StatsBlock title="时间线">
          {stats.scopedLogs.length === 0 ? (
            <Text style={styles.emptyText}>这个时间范围还没有记录。</Text>
          ) : (
            stats.scopedLogs.map((timeLog) => (
              <View key={timeLog.id} style={styles.timelineItem}>
                <View style={styles.timelineDot} />
                <View style={styles.timelineBody}>
                  <Text style={styles.timelineTitle}>
                    {todoTitleById.get(timeLog.todoId) ?? '已删除待办'}
                  </Text>
                  <Text style={styles.timelineMeta}>
                    {formatClock(timeLog.startTime)} - {formatClock(timeLog.endTime)}
                  </Text>
                </View>
                <Text style={styles.timelineDuration}>{formatMinutes(timeLog.duration)}</Text>
              </View>
            ))
          )}
        </StatsBlock>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatsBlock({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <View style={styles.block}>
      <Text style={styles.blockTitle}>{title}</Text>
      {children}
    </View>
  );
}

// completed 数量柱状图（纯数量，不用分钟）
function CountBarList({ items }: { items: ChartItem[] }) {
  const maxCount = Math.max(...items.map((i) => i.count ?? 0), 1);

  if (items.length === 0) {
    return <Text style={styles.emptyText}>暂无可展示的数据。</Text>;
  }

  return (
    <View style={styles.countBarList}>
      {items.map((item) => {
        const height = `${Math.max((item.count ?? 0) / maxCount * 100, 4)}%` as DimensionValue;
        return (
          <View key={item.label} style={styles.countBarItem}>
            <Text style={[styles.countBarValue, { marginBottom: 2 }]}>{item.count}</Text>
            <View style={styles.countBarTrack}>
              <View style={[styles.countBarFill, { height }]} />
            </View>
            <Text style={styles.countBarLabel}>{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function BarList({
  items,
  showPercent = false,
  totalMinutes,
}: {
  items: ChartItem[];
  showPercent?: boolean;
  totalMinutes: number;
}) {
  if (items.length === 0) {
    return <Text style={styles.emptyText}>暂无可展示的数据。</Text>;
  }

  return (
    <View style={styles.barList}>
      {items.map((item) => {
        const percent = totalMinutes > 0 ? item.minutes / totalMinutes : 0;
        const width = `${Math.max(percent * 100, 4)}%` as DimensionValue;

        return (
          <View key={item.label} style={styles.barItem}>
            <View style={styles.barHeader}>
              <Text numberOfLines={1} style={styles.barLabel}>
                {item.label}
              </Text>
              <Text style={styles.barValue}>
                {formatMinutes(item.minutes)}
                {showPercent ? ` · ${Math.round(percent * 100)}%` : ''}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  title: {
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
  // 导出导入按钮
  backupRow: {
    flexDirection: 'row',
    gap: 8,
  },
  backupBtn: {
    backgroundColor: colors.primary,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  backupBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  backupBtnSecondary: {
    backgroundColor: 'transparent',
    borderColor: colors.primary,
    borderWidth: 1,
  },
  backupBtnTextSecondary: {
    color: colors.primary,
  },
  // 总览卡片
  overviewRow: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 16,
  },
  overviewCard: {
    borderRadius: 12,
    flex: 1,
    padding: 16,
  },
  overviewLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontWeight: '800',
  },
  overviewValueRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 4,
    marginTop: 8,
  },
  overviewValue: {
    color: colors.white,
    fontSize: 36,
    fontWeight: '900',
  },
  overviewUnit: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 16,
    fontWeight: '800',
  },
  overviewValueSm: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 6,
  },
  segmented: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 6,
    marginHorizontal: 20,
    marginTop: 18,
    padding: 6,
  },
  segmentButton: {
    alignItems: 'center',
    borderRadius: 7,
    flex: 1,
    height: 40,
    justifyContent: 'center',
  },
  segmentButtonActive: {
    backgroundColor: colors.surface,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '800',
  },
  segmentTextActive: {
    color: colors.text,
  },
  // 日历相关
  calendar: {
    ...shadows.card,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 20,
    marginTop: 14,
    overflow: 'hidden',
  },
  calendarToggle: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    padding: 12,
  },
  calendarToggleText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  calendarHeader: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
  },
  calendarBtn: {
    alignItems: 'center',
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  calendarBtnText: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '900',
  },
  calendarTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  weekdayCell: {
    alignItems: 'center',
    flex: 1,
    height: 28,
    justifyContent: 'center',
  },
  weekdayText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 6,
    paddingBottom: 10,
  },
  dayCell: {
    alignItems: 'center',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    marginBottom: 2,
    width: '14.28%',
  },
  dayCellHidden: {},
  dayCellActive: {
    backgroundColor: colors.primary,
  },
  dayCellToday: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  dayText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  dayTextActive: {
    color: colors.white,
  },
  dayTextToday: {
    color: colors.primary,
  },
  dayDot: {
    backgroundColor: colors.success,
    borderRadius: 2,
    height: 4,
    marginTop: 1,
    width: 4,
  },
  dayDotActive: {
    backgroundColor: colors.white,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 8,
    paddingBottom: 12,
  },
  monthCell: {
    alignItems: 'center',
    borderRadius: 8,
    height: 42,
    justifyContent: 'center',
    margin: '1.5%',
    width: '30%',
  },
  monthCellActive: {
    backgroundColor: colors.primary,
  },
  monthText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  monthTextActive: {
    color: colors.white,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 8,
    paddingBottom: 12,
  },
  yearCell: {
    alignItems: 'center',
    borderRadius: 8,
    height: 42,
    justifyContent: 'center',
    margin: '1.5%',
    width: '30%',
  },
  yearCellActive: {
    backgroundColor: colors.primary,
  },
  yearText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  yearTextActive: {
    color: colors.white,
  },
  content: {
    gap: 14,
    padding: 20,
    paddingBottom: 36,
  },
  totalCard: {
    ...shadows.card,
    backgroundColor: colors.primary,
    borderRadius: 8,
    padding: 18,
  },
  totalLabel: {
    color: '#ffe9df',
    fontSize: 14,
    fontWeight: '800',
  },
  totalValue: {
    color: colors.white,
    fontSize: 30,
    fontWeight: '900',
    marginTop: 6,
  },
  totalSubRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 10,
  },
  totalSub: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontWeight: '700',
  },
  block: {
    ...shadows.card,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 16,
  },
  blockTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '900',
    marginBottom: 14,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  barList: {
    gap: 14,
  },
  barItem: {
    gap: 8,
  },
  barHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  barLabel: {
    color: colors.text,
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
  },
  barValue: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '800',
  },
  barTrack: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    height: 10,
    overflow: 'hidden',
  },
  barFill: {
    backgroundColor: colors.success,
    borderRadius: 8,
    height: '100%',
  },
  timelineItem: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
  },
  timelineDot: {
    backgroundColor: colors.success,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  timelineBody: {
    flex: 1,
  },
  timelineTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  timelineMeta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  timelineDuration: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
  // completed 数量柱状图
  countBarList: {
    flexDirection: 'row',
    gap: 6,
    height: 160,
    paddingTop: 8,
  },
  countBarItem: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'flex-end',
  },
  countBarTrack: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 6,
    flex: 1,
    overflow: 'hidden',
    width: 28,
  },
  countBarFill: {
    backgroundColor: colors.success,
    borderRadius: 6,
    bottom: 0,
    position: 'absolute',
    width: '100%',
  },
  countBarLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 6,
  },
  countBarValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 2,
  },
});
