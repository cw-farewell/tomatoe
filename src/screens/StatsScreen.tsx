import { useMemo, useState } from 'react';
import { DimensionValue, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppContext } from '../state/AppContext';
import { colors, shadows } from '../theme';
import { StatsRange } from '../types';
import {
  formatClock,
  formatMinutes,
  getBucketLabel,
  getRangeBounds,
} from '../utils/time';

type ChartItem = {
  label: string;
  minutes: number;
};

const ranges: { label: string; value: StatsRange }[] = [
  { label: '日', value: 'day' },
  { label: '月', value: 'month' },
  { label: '年', value: 'year' },
];

export function StatsScreen() {
  const { timeLogs, todos } = useAppContext();
  const [range, setRange] = useState<StatsRange>('day');
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const todoTitleById = useMemo(() => {
    const map = new Map<string, string>();
    todos.forEach((todo) => map.set(todo.id, todo.title));
    return map;
  }, [todos]);

  const stats = useMemo(() => {
    const { start, end } = getRangeBounds(selectedDate, range);
    const startMs = start.getTime();
    const endMs = end.getTime();
    const scopedLogs = timeLogs
      .filter((timeLog) => {
        const logStart = new Date(timeLog.startTime).getTime();
        return logStart >= startMs && logStart <= endMs;
      })
      .sort((left, right) => right.startTime.localeCompare(left.startTime));

    const bucketMap = new Map<string, number>();
    const todoMap = new Map<string, number>();

    scopedLogs.forEach((timeLog) => {
      const bucketLabel = getBucketLabel(timeLog.startTime, range);
      bucketMap.set(bucketLabel, (bucketMap.get(bucketLabel) ?? 0) + timeLog.duration);

      const todoTitle = todoTitleById.get(timeLog.todoId) ?? '已删除待办';
      todoMap.set(todoTitle, (todoMap.get(todoTitle) ?? 0) + timeLog.duration);
    });

    const totalMinutes = scopedLogs.reduce((sum, timeLog) => sum + timeLog.duration, 0);
    const buckets: ChartItem[] = Array.from(bucketMap, ([label, minutes]) => ({
      label,
      minutes,
    }));
    const byTodo: ChartItem[] = Array.from(todoMap, ([label, minutes]) => ({
      label,
      minutes,
    })).sort((left, right) => right.minutes - left.minutes);

    return {
      byTodo,
      buckets,
      scopedLogs,
      totalMinutes,
    };
  }, [range, selectedDate, timeLogs, todoTitleById]);

  // ----- 日历相关状态与逻辑 -----
  const [calendarDisplay, setCalendarDisplay] = useState(() => new Date());
  const [calendarExpanded, setCalendarExpanded] = useState(false);

  const MONTHS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const WEEKDAYS = ['一','二','三','四','五','六','日'];

  const selectedDateLabel = useMemo(() => {
    if (range === 'day') return `${selectedDate.getFullYear()}年${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日`;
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
      else next.setFullYear(cur.getFullYear() + amount * 12);
      return next;
    });
  };

  const calendarTitle = useMemo(() => {
    if (range === 'day') return `${calendarDisplay.getFullYear()}年${calendarDisplay.getMonth() + 1}月`;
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

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>统计</Text>
        <Text style={styles.subtitle}>从时间记录里回看专注分布</Text>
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

            {range === 'year' && (
              <View style={styles.yearGrid}>
                {yearGrid.map((year) => {
                  const active = year === selectedDate.getFullYear();
                  return (
                    <Pressable
                      key={year}
                      style={[styles.yearCell, active && styles.yearCellActive]}
                      onPress={() => setSelectedDate(new Date(year, 0, 1))}
                    >
                      <Text style={[styles.yearText, active && styles.yearTextActive]}>{year}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>本范围总专注</Text>
          <Text style={styles.totalValue}>{formatMinutes(stats.totalMinutes)}</Text>
        </View>

        <StatsBlock title={range === 'day' ? '按时段聚合' : range === 'month' ? '按天聚合' : '按月聚合'}>
          <BarList items={stats.buckets} totalMinutes={stats.totalMinutes} />
        </StatsBlock>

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
});
