export const createId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const todayDateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const toDurationMinutes = (startTime: string, endTime: string) => {
  const milliseconds = Math.max(0, new Date(endTime).getTime() - new Date(startTime).getTime());
  return Math.round((milliseconds / 60000) * 10) / 10;
};

export const formatTimer = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
      remainingSeconds,
    ).padStart(2, '0')}`;
  }

  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
};

export const formatMinutes = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes.toFixed(1)} 分钟`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = Math.round((minutes - hours * 60) * 10) / 10;

  return rest > 0 ? `${hours} 小时 ${rest.toFixed(1)} 分钟` : `${hours} 小时`;
};

export const formatClock = (iso: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));

export const formatDateTitle = (date: Date, range: 'day' | 'month' | 'year') => {
  if (range === 'day') {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  }

  if (range === 'month') {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: 'long',
    }).format(date);
  }

  return `${date.getFullYear()} 年`;
};

export const moveDate = (date: Date, range: 'day' | 'month' | 'year', amount: number) => {
  const nextDate = new Date(date);

  if (range === 'day') {
    nextDate.setDate(date.getDate() + amount);
  } else if (range === 'month') {
    nextDate.setMonth(date.getMonth() + amount);
  } else {
    nextDate.setFullYear(date.getFullYear() + amount);
  }

  return nextDate;
};

export const getRangeBounds = (date: Date, range: 'day' | 'week' | 'month' | 'year') => {
  const start = new Date(date);
  const end = new Date(date);

  if (range === 'day') {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else if (range === 'week') {
    const day = start.getDay(); // 0=Sun
    const diff = day === 0 ? -6 : 1 - day; // 周一为第一天
    start.setDate(start.getDate() + diff);
    start.setHours(0, 0, 0, 0);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
  } else if (range === 'month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    end.setMonth(date.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);
  } else {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    end.setMonth(11, 31);
    end.setHours(23, 59, 59, 999);
  }

  return { start, end };
};

export const getBucketLabel = (iso: string, range: 'day' | 'month' | 'year') => {
  const date = new Date(iso);

  if (range === 'day') {
    return new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }

  if (range === 'month') {
    return `${date.getDate()} 日`;
  }

  return `${date.getMonth() + 1} 月`;
};
