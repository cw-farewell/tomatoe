import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAppContext } from '../state/AppContext';
import { TimerMode, Todo } from '../types';
import { colors, shadows } from '../theme';

type TodoFormModalProps = {
  visible: boolean;
  todo?: Todo;
  onClose: () => void;
  onSubmit: (input: {
    title: string;
    description?: string;
    timerMode?: TimerMode;
    countdownMinutes?: number;
    categoryId?: string;
  }) => Promise<void>;
};

const CATEGORY_COLORS = ['#c84a3d', '#2f6f68', '#b16b2f', '#5b8c5a', '#7b5ea7', '#6f645b', '#4a7bab', '#ba6d8b'];

export function TodoFormModal({ visible, todo, onClose, onSubmit }: TodoFormModalProps) {
  const { categories, addCategory } = useAppContext();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timerMode, setTimerMode] = useState<TimerMode>('stopwatch');
  const [countdownMinutes, setCountdownMinutes] = useState('');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  useEffect(() => {
    if (visible) {
      setTitle(todo?.title ?? '');
      setDescription(todo?.description ?? '');
      setTimerMode(todo?.timerMode ?? 'stopwatch');
      setCountdownMinutes(
        todo?.countdownMinutes != null ? String(todo.countdownMinutes) : '',
      );
      setCategoryId(todo?.categoryId);
      setShowNewCategory(false);
      setNewCategoryName('');
    }
  }, [todo, visible]);

  const canSubmit = title.trim().length > 0 && !submitting;

  const handleSubmit = async () => {
    if (!canSubmit) {
      return;
    }

    if (timerMode === 'countdown' && !countdownMinutes.trim()) {
      return;
    }

    setSubmitting(true);

    try {
      await onSubmit({
        title,
        description,
        timerMode,
        countdownMinutes:
          timerMode === 'countdown' ? Number(countdownMinutes) : undefined,
        categoryId: categoryId || undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) {
      return;
    }
    const colorIndex = categories.length % CATEGORY_COLORS.length;
    await addCategory(name, CATEGORY_COLORS[colorIndex]);
    setNewCategoryName('');
    setShowNewCategory(false);
  };

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: 'padding', default: undefined })}
        style={styles.overlay}
      >
        <Pressable onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.dialog}>
          <Text style={styles.title}>{todo ? '编辑待办' : '新建待办'}</Text>

          <TextInput
            autoFocus
            onChangeText={setTitle}
            placeholder="标题"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
          <TextInput
            multiline
            onChangeText={setDescription}
            placeholder="描述（可选）"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.textArea]}
            textAlignVertical="top"
            value={description}
          />

          {/* 计时模式选择 */}
          <Text style={styles.sectionLabel}>计时模式</Text>
          <View style={styles.modeRow}>
            <Pressable
              onPress={() => setTimerMode('stopwatch')}
              style={[
                styles.modeButton,
                timerMode === 'stopwatch' && styles.modeButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.modeText,
                  timerMode === 'stopwatch' && styles.modeTextActive,
                ]}
              >
                正计时
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTimerMode('countdown')}
              style={[
                styles.modeButton,
                timerMode === 'countdown' && styles.modeButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.modeText,
                  timerMode === 'countdown' && styles.modeTextActive,
                ]}
              >
                倒计时
              </Text>
            </Pressable>
          </View>

          {/* 倒计时时长输入 */}
          {timerMode === 'countdown' && (
            <View style={styles.countdownRow}>
              <TextInput
                keyboardType="number-pad"
                maxLength={4}
                onChangeText={setCountdownMinutes}
                placeholder="分钟数"
                placeholderTextColor={colors.textMuted}
                style={styles.countdownInput}
                value={countdownMinutes}
              />
              <Text style={styles.countdownUnit}>分钟</Text>
            </View>
          )}

          {/* 分类选择 */}
          <Text style={styles.sectionLabel}>分类</Text>
          <ScrollView
            contentContainerStyle={styles.categoryList}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            <Pressable
              onPress={() => setCategoryId(undefined)}
              style={[
                styles.categoryChip,
                !categoryId && styles.categoryChipActive,
                { borderColor: colors.textMuted },
              ]}
            >
              <Text
                style={[
                  styles.categoryChipText,
                  !categoryId && styles.categoryChipTextActive,
                  { color: colors.textMuted },
                ]}
              >
                全部
              </Text>
            </Pressable>
            {categories.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(active ? undefined : cat.id)}
                  style={[
                    styles.categoryChip,
                    active && styles.categoryChipActive,
                    { borderColor: cat.color },
                  ]}
                >
                  <View style={[styles.categoryDot, { backgroundColor: cat.color }]} />
                  <Text
                    style={[
                      styles.categoryChipText,
                      active && styles.categoryChipTextActive,
                    ]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setShowNewCategory(!showNewCategory)}
              style={[styles.categoryChip, styles.addCategoryChip]}
            >
              <Text style={styles.addCategoryChipText}>+</Text>
            </Pressable>
          </ScrollView>

          {showNewCategory && (
            <View style={styles.newCategoryRow}>
              <TextInput
                autoFocus
                onChangeText={setNewCategoryName}
                placeholder="新分类名称"
                placeholderTextColor={colors.textMuted}
                style={styles.newCategoryInput}
                value={newCategoryName}
              />
              <Pressable
                disabled={!newCategoryName.trim()}
                onPress={handleAddCategory}
                style={[
                  styles.newCategoryButton,
                  !newCategoryName.trim() && styles.disabledButton,
                ]}
              >
                <Text style={styles.newCategoryButtonText}>添加</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.secondaryButton}>
              <Text style={styles.secondaryText}>取消</Text>
            </Pressable>
            <Pressable
              disabled={!canSubmit}
              onPress={handleSubmit}
              style={[styles.primaryButton, !canSubmit && styles.disabledButton]}
            >
              <Text style={styles.primaryText}>{submitting ? '保存中' : '保存'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(34, 27, 22, 0.34)',
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    ...shadows.card,
    backgroundColor: colors.surface,
    borderRadius: 8,
    padding: 18,
    width: '100%',
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 16,
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  textArea: {
    marginTop: 12,
    minHeight: 108,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
    marginTop: 16,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 8,
    height: 44,
    justifyContent: 'center',
    minWidth: 86,
    paddingHorizontal: 16,
  },
  disabledButton: {
    opacity: 0.54,
  },
  primaryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '900',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    height: 44,
    justifyContent: 'center',
    minWidth: 78,
    paddingHorizontal: 16,
  },
  secondaryText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8,
  },
  modeRow: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 6,
    padding: 6,
  },
  modeButton: {
    alignItems: 'center',
    borderRadius: 7,
    flex: 1,
    height: 40,
    justifyContent: 'center',
  },
  modeButtonActive: {
    backgroundColor: colors.surface,
  },
  modeText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '800',
  },
  modeTextActive: {
    color: colors.text,
  },
  countdownRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  countdownInput: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    fontSize: 16,
    height: 48,
    paddingHorizontal: 12,
    textAlign: 'center',
  },
  countdownUnit: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '700',
  },
  categoryList: {
    gap: 8,
    paddingBottom: 4,
  },
  categoryChip: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
  },
  categoryChipActive: {
    backgroundColor: colors.background,
  },
  categoryDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  categoryChipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  categoryChipTextActive: {
    color: colors.text,
    fontWeight: '800',
  },
  addCategoryChip: {
    borderColor: colors.primary,
    borderStyle: 'dashed',
    minWidth: 36,
    justifyContent: 'center',
  },
  addCategoryChipText: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '900',
  },
  newCategoryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  newCategoryInput: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    fontSize: 15,
    height: 42,
    paddingHorizontal: 12,
  },
  newCategoryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 8,
    height: 42,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  newCategoryButtonText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '900',
  },
  disabledButton: {
    opacity: 0.54,
  },
});
