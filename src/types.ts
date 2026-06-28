export type TodoStatus = 'active' | 'completed';
export type TimerMode = 'stopwatch' | 'countdown';

export interface Category {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
}

export interface Todo {
  id: string;
  title: string;
  description?: string;
  dateKey: string;
  status: TodoStatus;
  createdAt: string;
  completedAt?: string;
  timerMode: TimerMode;
  countdownMinutes?: number;
  categoryId?: string;
}

// 预设分类
export const DEFAULT_CATEGORIES: Omit<Category, 'id'>[] = [
  { name: '工作', color: '#c84a3d', sortOrder: 0 },
  { name: '学习', color: '#2f6f68', sortOrder: 1 },
  { name: '生活', color: '#b16b2f', sortOrder: 2 },
  { name: '运动', color: '#5b8c5a', sortOrder: 3 },
  { name: '个人', color: '#7b5ea7', sortOrder: 4 },
  { name: '其他', color: '#6f645b', sortOrder: 5 },
];

export interface TimeLog {
  id: string;
  todoId: string;
  startTime: string;
  endTime: string;
  duration: number;
}

export type ActiveTimer = {
  todoId: string;
  startTime: string;
};

export type StatsRange = 'day' | 'week' | 'month' | 'year';
