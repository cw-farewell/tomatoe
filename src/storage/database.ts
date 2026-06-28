import * as SQLite from 'expo-sqlite';
import { Category, DEFAULT_CATEGORIES, TimeLog, TimerMode, Todo, TodoStatus } from '../types';
import { createId } from '../utils/time';

type TodoRow = {
  id: string;
  title: string;
  description: string | null;
  dateKey: string;
  status: TodoStatus;
  createdAt: string;
  completedAt: string | null;
  timerMode: TimerMode;
  countdownMinutes: number | null;
  categoryId: string | null;
};

type CategoryRow = {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
};

type TimeLogRow = {
  id: string;
  todoId: string;
  startTime: string;
  endTime: string;
  duration: number;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

const getDatabase = () => {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('tomatoe.db');
  }

  return databasePromise;
};

const mapTodo = (row: TodoRow): Todo => ({
  id: row.id,
  title: row.title,
  description: row.description ?? undefined,
  dateKey: row.dateKey,
  status: row.status,
  createdAt: row.createdAt,
  completedAt: row.completedAt ?? undefined,
  timerMode: row.timerMode ?? 'stopwatch',
  countdownMinutes: row.countdownMinutes ?? undefined,
  categoryId: row.categoryId ?? undefined,
});

const mapCategory = (row: CategoryRow): Category => ({
  id: row.id,
  name: row.name,
  color: row.color,
  sortOrder: row.sortOrder,
});

const mapTimeLog = (row: TimeLogRow): TimeLog => ({
  id: row.id,
  todoId: row.todoId,
  startTime: row.startTime,
  endTime: row.endTime,
  duration: row.duration,
});

export const initializeDatabase = async () => {
  const db = await getDatabase();

  // 分步骤执行，避免 OPFS Access Handle 冲突
  // 第 1 步：建表
  await db.runAsync('PRAGMA foreign_keys = ON');
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      dateKey TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
      createdAt TEXT NOT NULL,
      completedAt TEXT,
      timerMode TEXT NOT NULL DEFAULT 'stopwatch',
      countdownMinutes REAL,
      categoryId TEXT
    )
  `);
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS time_logs (
      id TEXT PRIMARY KEY NOT NULL,
      todoId TEXT NOT NULL,
      startTime TEXT NOT NULL,
      endTime TEXT NOT NULL,
      duration REAL NOT NULL
    )
  `);
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      sortOrder INTEGER NOT NULL
    )
  `);

  // 第 2 步：迁移旧表（逐个执行，每次 await 释放句柄）
  const colInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(todos)');
  const colNames = colInfo.map((c) => c.name);

  if (!colNames.includes('timerMode')) {
    await db.runAsync(`ALTER TABLE todos ADD COLUMN timerMode TEXT NOT NULL DEFAULT 'stopwatch'`);
  }
  if (!colNames.includes('countdownMinutes')) {
    await db.runAsync(`ALTER TABLE todos ADD COLUMN countdownMinutes REAL`);
  }
  if (!colNames.includes('dateKey')) {
    await db.runAsync(`ALTER TABLE todos ADD COLUMN dateKey TEXT NOT NULL DEFAULT ''`);
  }
  if (!colNames.includes('categoryId')) {
    await db.runAsync(`ALTER TABLE todos ADD COLUMN categoryId TEXT`);
  }

  // 第 3 步：回填 dateKey
  await db.runAsync(`
    UPDATE todos SET dateKey =
      substr(createdAt, 1, 4) || '-' ||
      substr(createdAt, 6, 2) || '-' ||
      substr(createdAt, 9, 2)
    WHERE dateKey = '' AND createdAt != ''
  `);

  // 第 4 步：种子预设分类
  const categoryCount = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM categories',
  );
  if (categoryCount != null && categoryCount.cnt === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT INTO categories (id, name, color, sortOrder) VALUES (?, ?, ?, ?)',
        createId(),
        cat.name,
        cat.color,
        cat.sortOrder,
      );
    }
  }
};

export const loadTodos = async () => {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TodoRow>(
    'SELECT id, title, description, dateKey, status, createdAt, completedAt, timerMode, countdownMinutes, categoryId FROM todos ORDER BY createdAt DESC',
  );

  return rows.map(mapTodo);
};

export const loadTimeLogs = async () => {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TimeLogRow>(
    'SELECT id, todoId, startTime, endTime, duration FROM time_logs ORDER BY startTime DESC',
  );

  return rows.map(mapTimeLog);
};

export const insertTodo = async (todo: Todo) => {
  const db = await getDatabase();

  await db.runAsync(
    'INSERT INTO todos (id, title, description, dateKey, status, createdAt, completedAt, timerMode, countdownMinutes, categoryId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    todo.id,
    todo.title,
    todo.description ?? null,
    todo.dateKey,
    todo.status,
    todo.createdAt,
    todo.completedAt ?? null,
    todo.timerMode,
    todo.countdownMinutes ?? null,
    todo.categoryId ?? null,
  );
};

export const updateTodo = async (todo: Todo) => {
  const db = await getDatabase();

  await db.runAsync(
    'UPDATE todos SET title = ?, description = ?, dateKey = ?, status = ?, completedAt = ?, timerMode = ?, countdownMinutes = ?, categoryId = ? WHERE id = ?',
    todo.title,
    todo.description ?? null,
    todo.dateKey,
    todo.status,
    todo.completedAt ?? null,
    todo.timerMode,
    todo.countdownMinutes ?? null,
    todo.categoryId ?? null,
    todo.id,
  );
};

export const deleteTodoWithLogs = async (todoId: string) => {
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM time_logs WHERE todoId = ?', todoId);
    await db.runAsync('DELETE FROM todos WHERE id = ?', todoId);
  });
};

export const loadCategories = async () => {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CategoryRow>(
    'SELECT id, name, color, sortOrder FROM categories ORDER BY sortOrder ASC',
  );
  return rows.map(mapCategory);
};

export const insertCategory = async (name: string, color: string) => {
  const db = await getDatabase();
  const maxSort = await db.getFirstAsync<{ mx: number }>(
    'SELECT COALESCE(MAX(sortOrder), -1) AS mx FROM categories',
  );
  const sortOrder = (maxSort?.mx ?? -1) + 1;
  const id = createId();
  await db.runAsync(
    'INSERT INTO categories (id, name, color, sortOrder) VALUES (?, ?, ?, ?)',
    id,
    name.trim(),
    color,
    sortOrder,
  );
  return { id, name: name.trim(), color, sortOrder };
};

export const deleteCategory = async (categoryId: string) => {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE todos SET categoryId = NULL WHERE categoryId = ?', categoryId);
    await db.runAsync('DELETE FROM categories WHERE id = ?', categoryId);
  });
};

export const insertTimeLog = async (timeLog: TimeLog) => {
  const db = await getDatabase();

  await db.runAsync(
    'INSERT INTO time_logs (id, todoId, startTime, endTime, duration) VALUES (?, ?, ?, ?, ?)',
    timeLog.id,
    timeLog.todoId,
    timeLog.startTime,
    timeLog.endTime,
    timeLog.duration,
  );
};
