import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as KeepAwake from 'expo-keep-awake';
import {
  deleteCategory,
  deleteTodoWithLogs,
  initializeDatabase,
  insertCategory,
  insertTimeLog,
  insertTodo,
  loadCategories,
  loadTimeLogs,
  loadTodos,
  updateTodo,
} from '../storage/database';
import { ActiveTimer, Category, TimeLog, Todo } from '../types';
import { createId, todayDateKey, toDurationMinutes } from '../utils/time';

type AppStateValue = {
  todos: Todo[];
  timeLogs: TimeLog[];
  categories: Category[];
  filterCategoryId?: string;
  activeTimer?: ActiveTimer;
  loading: boolean;
  error?: string;
};

type AppAction =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_SUCCESS'; todos: Todo[]; timeLogs: TimeLog[]; categories: Category[] }
  | { type: 'LOAD_ERROR'; error: string }
  | { type: 'ADD_TODO'; todo: Todo }
  | { type: 'UPDATE_TODO'; todo: Todo }
  | { type: 'DELETE_TODO'; todoId: string }
  | { type: 'ADD_CATEGORY'; category: Category }
  | { type: 'DELETE_CATEGORY'; categoryId: string }
  | { type: 'SET_FILTER'; categoryId?: string }
  | { type: 'START_TIMER'; activeTimer: ActiveTimer }
  | { type: 'STOP_TIMER'; timeLog?: TimeLog }
  | { type: 'SET_ERROR'; error?: string };

type TodoInput = {
  title: string;
  description?: string;
  timerMode?: 'stopwatch' | 'countdown';
  countdownMinutes?: number;
  categoryId?: string;
};

type AppContextValue = AppStateValue & {
  addTodo: (input: TodoInput) => Promise<void>;
  editTodo: (todoId: string, input: TodoInput) => Promise<void>;
  deleteTodo: (todoId: string) => Promise<void>;
  toggleTodoStatus: (todoId: string) => Promise<void>;
  startTimer: (todoId: string) => Promise<void>;
  pauseTimer: () => Promise<void>;
  getTodoTotalMinutes: (todoId: string) => number;
  addCategory: (name: string, color: string) => Promise<void>;
  removeCategory: (categoryId: string) => Promise<void>;
  setFilterCategory: (categoryId?: string) => void;
};

const initialState: AppStateValue = {
  todos: [],
  timeLogs: [],
  categories: [],
  loading: true,
};

const AppContext = createContext<AppContextValue | undefined>(undefined);

const reducer = (state: AppStateValue, action: AppAction): AppStateValue => {
  switch (action.type) {
    case 'LOAD_START':
      return { ...state, loading: true, error: undefined };
    case 'LOAD_SUCCESS':
      return {
        ...state,
        todos: action.todos,
        timeLogs: action.timeLogs,
        categories: action.categories,
        loading: false,
        error: undefined,
      };
    case 'LOAD_ERROR':
      return { ...state, loading: false, error: action.error };
    case 'ADD_TODO':
      return { ...state, todos: [action.todo, ...state.todos] };
    case 'UPDATE_TODO':
      return {
        ...state,
        todos: state.todos
          .map((todo) => (todo.id === action.todo.id ? action.todo : todo))
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
        activeTimer:
          action.todo.status === 'completed' && state.activeTimer?.todoId === action.todo.id
            ? undefined
            : state.activeTimer,
      };
    case 'DELETE_TODO':
      return {
        ...state,
        todos: state.todos.filter((todo) => todo.id !== action.todoId),
        timeLogs: state.timeLogs.filter((timeLog) => timeLog.todoId !== action.todoId),
        activeTimer: state.activeTimer?.todoId === action.todoId ? undefined : state.activeTimer,
      };
    case 'ADD_CATEGORY':
      return {
        ...state,
        categories: [...state.categories, action.category].sort((a, b) => a.sortOrder - b.sortOrder),
      };
    case 'DELETE_CATEGORY':
      return {
        ...state,
        categories: state.categories.filter((c) => c.id !== action.categoryId),
        todos: state.todos.map((t) =>
          t.categoryId === action.categoryId ? { ...t, categoryId: undefined } : t,
        ),
        filterCategoryId:
          state.filterCategoryId === action.categoryId ? undefined : state.filterCategoryId,
      };
    case 'SET_FILTER':
      return { ...state, filterCategoryId: action.categoryId };
    case 'START_TIMER':
      return { ...state, activeTimer: action.activeTimer };
    case 'STOP_TIMER':
      return {
        ...state,
        activeTimer: undefined,
        timeLogs: action.timeLog ? [action.timeLog, ...state.timeLogs] : state.timeLogs,
      };
    case 'SET_ERROR':
      return { ...state, error: action.error };
    default:
      return state;
  }
};

export function AppProvider({ children }: PropsWithChildren) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const activeTimerRef = useRef<ActiveTimer | undefined>(state.activeTimer);
  const todosRef = useRef<Todo[]>(state.todos);

  useEffect(() => {
    activeTimerRef.current = state.activeTimer;
  }, [state.activeTimer]);

  useEffect(() => {
    todosRef.current = state.todos;
  }, [state.todos]);

  useEffect(() => {
    const bootstrap = async () => {
      dispatch({ type: 'LOAD_START' });

      try {
        await initializeDatabase();
        // 串行读取，避免 OPFS Access Handle 冲突
        const todos = await loadTodos();
        const timeLogs = await loadTimeLogs();
        const categories = await loadCategories();
        dispatch({ type: 'LOAD_SUCCESS', todos, timeLogs, categories });
      } catch (error) {
        dispatch({
          type: 'LOAD_ERROR',
          error: error instanceof Error ? error.message : '初始化数据库失败',
        });
      }
    };

    void bootstrap();
  }, []);

  const stopActiveTimer = useCallback(async (endTime = new Date().toISOString()) => {
    const activeTimer = activeTimerRef.current;

    if (!activeTimer) {
      dispatch({ type: 'STOP_TIMER' });
      try { KeepAwake.deactivate(); } catch { /* noop */ }
      return;
    }

    const duration = toDurationMinutes(activeTimer.startTime, endTime);

    if (duration <= 0) {
      dispatch({ type: 'STOP_TIMER' });
      try { KeepAwake.deactivate(); } catch { /* noop */ }
      return;
    }

    const timeLog: TimeLog = {
      id: createId(),
      todoId: activeTimer.todoId,
      startTime: activeTimer.startTime,
      endTime,
      duration,
    };

    await insertTimeLog(timeLog);
    dispatch({ type: 'STOP_TIMER', timeLog });
    try { KeepAwake.deactivate(); } catch { /* noop */ }
  }, []);

  // 监听前后台切换：进入后台时记录时间，回到前台时通过 setNow 续接计时
  const backgroundEnterRef = useRef<number | null>(null);
  useEffect(() => {
    const handleStateChange = (nextState: AppStateStatus) => {
      if (nextState !== 'active' && activeTimerRef.current) {
        // 进入后台：记录当前时间，不断停止计时器
        backgroundEnterRef.current = Date.now();
      }
      // 回到前台的逻辑由 TodoCard 中的 AppState 监听处理
    };

    const subscription = AppState.addEventListener('change', handleStateChange);
    return () => subscription.remove();
  }, []);

  const addTodo = useCallback(async (input: TodoInput) => {
    const title = input.title.trim();

    if (!title) {
      return;
    }

    const description = input.description?.trim();
    const timerMode = input.timerMode ?? 'stopwatch';
    const countdownMinutes = timerMode === 'countdown' ? input.countdownMinutes : undefined;

    const todo: Todo = {
      id: createId(),
      title,
      description: description || undefined,
      dateKey: todayDateKey(),
      status: 'active',
      createdAt: new Date().toISOString(),
      timerMode,
      countdownMinutes,
      categoryId: input.categoryId || undefined,
    };

    await insertTodo(todo);
    dispatch({ type: 'ADD_TODO', todo });
  }, []);

  const editTodo = useCallback(async (todoId: string, input: TodoInput) => {
    const currentTodo = todosRef.current.find((todo) => todo.id === todoId);
    const title = input.title.trim();

    if (!currentTodo || !title) {
      return;
    }

    const description = input.description?.trim();
    const timerMode = input.timerMode ?? currentTodo.timerMode;
    const countdownMinutes = timerMode === 'countdown' ? input.countdownMinutes : undefined;

    const todo: Todo = {
      ...currentTodo,
      title,
      description: description || undefined,
      timerMode,
      countdownMinutes,
      categoryId: input.categoryId !== undefined ? input.categoryId : currentTodo.categoryId,
    };

    await updateTodo(todo);
    dispatch({ type: 'UPDATE_TODO', todo });
  }, []);

  const deleteTodo = useCallback(
    async (todoId: string) => {
      if (activeTimerRef.current?.todoId === todoId) {
        await stopActiveTimer();
      }

      await deleteTodoWithLogs(todoId);
      dispatch({ type: 'DELETE_TODO', todoId });
    },
    [stopActiveTimer],
  );

  const toggleTodoStatus = useCallback(
    async (todoId: string) => {
      const currentTodo = todosRef.current.find((todo) => todo.id === todoId);

      if (!currentTodo) {
        return;
      }

      if (activeTimerRef.current?.todoId === todoId) {
        await stopActiveTimer();
      }

      const nextStatus = currentTodo.status === 'active' ? 'completed' : 'active';
      const todo: Todo = {
        ...currentTodo,
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? new Date().toISOString() : undefined,
      };

      await updateTodo(todo);
      dispatch({ type: 'UPDATE_TODO', todo });
    },
    [stopActiveTimer],
  );

  const startTimer = useCallback(
    async (todoId: string) => {
      const todo = todosRef.current.find((item) => item.id === todoId);

      if (!todo || todo.status === 'completed') {
        return;
      }

      if (activeTimerRef.current?.todoId === todoId) {
        return;
      }

      if (activeTimerRef.current) {
        await stopActiveTimer();
      }

      // 计时时保持屏幕常亮
      try { KeepAwake.activate(); } catch { /* noop */ }

      dispatch({
        type: 'START_TIMER',
        activeTimer: {
          todoId,
          startTime: new Date().toISOString(),
        },
      });
    },
    [stopActiveTimer],
  );

  const pauseTimer = useCallback(async () => {
    await stopActiveTimer();
  }, [stopActiveTimer]);

  const addCategory = useCallback(async (name: string, color: string) => {
    if (!name.trim()) {
      return;
    }
    const category = await insertCategory(name.trim(), color);
    dispatch({ type: 'ADD_CATEGORY', category });
  }, []);

  const removeCategory = useCallback(async (categoryId: string) => {
    await deleteCategory(categoryId);
    dispatch({ type: 'DELETE_CATEGORY', categoryId });
  }, []);

  const setFilterCategory = useCallback((categoryId?: string) => {
    dispatch({ type: 'SET_FILTER', categoryId });
  }, []);

  const totalsByTodo = useMemo(() => {
    const totals = new Map<string, number>();

    state.timeLogs.forEach((timeLog) => {
      totals.set(timeLog.todoId, (totals.get(timeLog.todoId) ?? 0) + timeLog.duration);
    });

    return totals;
  }, [state.timeLogs]);

  const getTodoTotalMinutes = useCallback(
    (todoId: string) => totalsByTodo.get(todoId) ?? 0,
    [totalsByTodo],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      ...state,
      addTodo,
      editTodo,
      deleteTodo,
      toggleTodoStatus,
      startTimer,
      pauseTimer,
      getTodoTotalMinutes,
      addCategory,
      removeCategory,
      setFilterCategory,
    }),
    [
      state,
      addTodo,
      editTodo,
      deleteTodo,
      toggleTodoStatus,
      startTimer,
      pauseTimer,
      getTodoTotalMinutes,
      addCategory,
      removeCategory,
      setFilterCategory,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useAppContext = () => {
  const value = useContext(AppContext);

  if (!value) {
    throw new Error('useAppContext must be used within AppProvider');
  }

  return value;
};
