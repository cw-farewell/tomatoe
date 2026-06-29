import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { Alert } from 'react-native';
import { loadCategories, loadTimeLogs, loadTodos, insertCategory, insertTimeLog, insertTodo } from '../storage/database';
import { Category, TimeLog, Todo } from '../types';

export type BackupData = {
  version: number;
  exportAt: string;
  todos: Todo[];
  timeLogs: TimeLog[];
  categories: Category[];
};

export async function exportData(): Promise<void> {
  try {
    const todos = await loadTodos();
    const timeLogs = await loadTimeLogs();
    const categories = await loadCategories();

    const data: BackupData = {
      version: 1,
      exportAt: new Date().toISOString(),
      todos,
      timeLogs,
      categories,
    };

    const json = JSON.stringify(data, null, 2);
    const fileName = `tomatoe-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const fileUri = `${FileSystem.documentDirectory}${fileName}`;

    await FileSystem.writeAsStringAsync(fileUri, json, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: '保存备份文件',
    });
  } catch (error) {
    Alert.alert('导出失败', error instanceof Error ? error.message : '未知错误');
    throw error;
  }
}

export async function importData(): Promise<{ imported: number; skipped: number }> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/json',
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets?.[0]) {
      return { imported: 0, skipped: 0 };
    }

    const fileUri = result.assets[0].uri;
    const json = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    const data = JSON.parse(json) as BackupData;

    if (!data.version || !Array.isArray(data.todos)) {
      throw new Error('无效的备份文件格式');
    }

    // 获取现有数据，避免重复导入
    const existingTodos = await loadTodos();
    const existingTimeLogs = await loadTimeLogs();
    const existingCategories = await loadCategories();

    const existingTodoIds = new Set(existingTodos.map((t) => t.id));
    const existingTimeLogIds = new Set(existingTimeLogs.map((l) => l.id));
    const existingCategoryIds = new Set(existingCategories.map((c) => c.id));

    let imported = 0;
    let skipped = 0;

    // 导入分类（按 sortOrder 顺序）
    const newCategories = data.categories.filter((c) => !existingCategoryIds.has(c.id));
    for (const cat of newCategories) {
      await insertCategory(cat.name, cat.color);
      imported++;
    }
    skipped += data.categories.length - newCategories.length;

    // 导入待办
    const newTodos = data.todos.filter((t) => !existingTodoIds.has(t.id));
    for (const todo of newTodos) {
      await insertTodo(todo);
      imported++;
    }
    skipped += data.todos.length - newTodos.length;

    // 导入时间记录
    const newTimeLogs = data.timeLogs.filter((l) => !existingTimeLogIds.has(l.id));
    for (const log of newTimeLogs) {
      await insertTimeLog(log);
      imported++;
    }
    skipped += data.timeLogs.length - newTimeLogs.length;

    return { imported, skipped };
  } catch (error) {
    Alert.alert('导入失败', error instanceof Error ? error.message : '未知错误');
    throw error;
  }
}
