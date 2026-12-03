import { memo, useMemo, useState, useCallback, type CSSProperties, type JSX, type MouseEvent as ReactMouseEvent } from 'react';
import type { TFolder } from 'obsidian';
import type { GCTask } from '../../types';
import type { TaskCardConfig } from '../../components/TaskCard/TaskCardConfig';
import { TaskCardClasses, TimeBadgeClasses } from '../../utils/bem';
import { isVirtualTask, getVirtualMetadata } from '../../tasks/virtualTaskGenerator';
import { getStatusColor, DEFAULT_TASK_STATUSES, getCurrentThemeMode } from '../../tasks/taskStatus';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { toISOStringLocal } from '../../dateUtils/timezone';
import { usePlugin, useApp } from '../pluginContext';
import { DescriptionWithLinks } from './DescriptionWithLinks';
import { TagPillSpan } from './TagPillSpan';
import { ContextMenuTrigger, type ContextMenuSection } from './ContextMenu';
import { useTaskTooltip } from './TooltipProvider';
import { useDragSource } from '../utils/useDragAndDrop';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { isTouchNow } from '../utils/platform';
import { updateTaskCompletion } from '../../tasks/taskUpdater';
import { completeRecurringTask } from '../../tasks/recurringTaskCompleter';
import { openEditTaskModal } from '../modals/TaskFormModal';
import { buildTaskContextMenuSections } from './taskContextMenu';
import { i18n } from '../../i18n/i18n';
import { Logger } from '../../utils/logger';
import { extractFullFolderPath, extractProjectFolderName, getTaskBarColor } from '../../tasks/taskGrouper';
import { useCalendarStore } from '../store/calendarStore';
import { moveTaskToProject } from '../../tasks/taskProjectMover';
import { ProjectSelectorPopover } from './ProjectSelectorDropdown';

export interface ReactTaskCardProps {
	task: GCTask;
	config: TaskCardConfig;
	targetDate?: Date;
	onClick?: (task: GCTask) => void;
	onRefresh?: () => void;
	/** 容器自管触屏长按手势时，禁用卡片内置长按菜单（如时间画布拖动） */
	disableLongPressMenu?: boolean;
}

const PRIORITY_ICONS: Record<string, string> = {
	highest: '🔺',
	high: '⏫',
	medium: '🔼',
	low: '🔽',
	lowest: '⏬',
};

const PRIORITY_CLASSES: Record<string, string> = {
	highest: 'priority-highest',
	high: 'priority-high',
	medium: 'priority-medium',
	low: 'priority-low',
	lowest: 'priority-lowest',
};

function formatDateForDisplay(date: Date, precision?: 'day' | 'time'): string {
	if (precision === 'time') {
		return formatDate(date, 'yyyy-MM-dd HH:mm');
	}
	return formatDate(date, 'yyyy-MM-dd');
}

/**
 * React 任务卡片组件
 * 输出与原 TaskCardComponent 完全一致的 DOM 结构与 BEM 类名
 */
// memo：tasks 数组引用每次刷新都会变化，但未变化的任务卡片
//（props 中 task/config/回调均稳定）应跳过重渲染——
// 调用方需用 useCallback 稳定 onRefresh，否则 memo 无效
export const TaskCard = memo(function TaskCard({ task, config, targetDate, onClick, onRefresh, disableLongPressMenu }: ReactTaskCardProps): JSX.Element {
	const plugin = usePlugin();
	const app = useApp();
	const virtual = isVirtualTask(task);
	const tooltip = useTaskTooltip();
	const barColorMode = useCalendarStore((s) => s.barColorMode);
	const [projectPopoverAnchor, setProjectPopoverAnchor] = useState<DOMRect | null>(null);

	// ===== 类名组装 =====
	const classes = useMemo(() => {
		const list = [TaskCardClasses.block];
		const viewKey = `${config.viewModifier}View` as keyof typeof TaskCardClasses.modifiers;
		const mod = TaskCardClasses.modifiers[viewKey];
		if (mod) list.push(mod);
		if (config.variant === 'timeline') {
			list.push(TaskCardClasses.modifiers.timeline);
			list.push(barColorMode === 'priority'
				? `priority-${(task.priority || 'normal').toLowerCase()}`
				: 'color-mode-project');
		}
		if (config.compact) list.push(TaskCardClasses.modifiers.compact);
		if (virtual) list.push(TaskCardClasses.modifiers.virtual);
		else if (task.repeat) list.push(TaskCardClasses.modifiers.recurring);
		list.push(task.completed ? TaskCardClasses.modifiers.completed : TaskCardClasses.modifiers.pending);
		// 有任务状态（含已完成）时添加 task-with-status，激活 CSS 变量卡片着色
		if (task.status && config.variant !== 'timeline') list.push('task-with-status');
		return list;
	}, [config.viewModifier, config.variant, config.compact, virtual, task.repeat, task.completed, task.status, task.priority, barColorMode]);

	// ===== 状态 / 优先级颜色 =====
	const style = useMemo<CSSProperties | undefined>(() => {
		if (config.variant === 'timeline') {
			const barColors = getTaskBarColor(task, barColorMode, plugin.settings?.projectsFolderPath);
			return {
				'--task-bg-color': barColors.bg,
				'--priority-bar-color': barColors.bg,
				'--task-text-color': barColors.text,
			} as CSSProperties;
		}

		if (!task.status) return undefined;
		const statuses = plugin.settings?.taskStatuses || DEFAULT_TASK_STATUSES;
		const colors = getStatusColor(task.status, statuses, getCurrentThemeMode());
		if (!colors) return undefined;
		return {
			'--task-bg-color': colors.bg,
			'--task-text-color': colors.text,
		} as CSSProperties;
	}, [config.variant, task.completed, task.priority, task.filePath, task.status, barColorMode, plugin.settings]);

	// ===== 富文本描述 =====
	const description = useMemo(() => {
		if (!config.showDescription) return null;
		const gf = (plugin.settings.globalTaskFilter || '').trim();
		const textCls = [TaskCardClasses.elements.text];
		if (config.maxLines) textCls.push(TaskCardClasses.modifiers.textLimited);
		const style: CSSProperties | undefined = config.maxLines
			? ({ ['--max-lines']: String(config.maxLines) } as CSSProperties)
			: undefined;
		return (
			<div className={textCls.join(' ')} style={style}>
				{plugin.settings.showGlobalFilterInTaskText && gf ? `${gf} ` : ''}
				<DescriptionWithLinks text={task.description} app={app} />
			</div>
		);
	}, [config.showDescription, config.maxLines, plugin.settings, task.description, app]);

	// ===== 右键菜单（声明式 sections，复用 contextMenu 命令模块） =====
	const menuSections = useMemo<ContextMenuSection[]>(() => {
		if (virtual) return [];
		return buildTaskContextMenuSections(app, plugin, task, onRefresh);
	}, [virtual, app, plugin, task, onRefresh]);

	// ===== 拖拽（useDragSource 封装） =====
	const dragProps = useDragSource({
		taskId: `${task.filePath}:${task.lineNumber}`,
		enabled: !!config.enableDrag && !virtual,
		onDragStart: () => tooltip.cancel(),
	});

	// ===== 交互事件 =====
	// 点击行为由设置决定（跳转源文件 / 编辑面板）；重复任务虚拟实例一律跳回源任务，
	// 因为编辑面板需要真实行号定位
	const handleClick = () => {
		if (virtual) {
			void (async () => {
				const meta = getVirtualMetadata(task);
				if (meta?.sourceTaskId) {
					const [filePath, lineStr] = meta.sourceTaskId.split(':');
					await openFileInExistingLeaf(app, filePath, parseInt(lineStr));
				}
				onClick?.(task);
			})();
			return;
		}
		if (!config.clickable) return;
		if (plugin.settings.taskCardClickAction === 'editModal') {
			// 与右键菜单「编辑任务」同一入口，保证编辑态一致
			openEditTaskModal(app, task, plugin.settings.enabledTaskFormats || ['tasks'], onRefresh || (() => {}), true);
			onClick?.(task);
			return;
		}
		void (async () => {
			await openFileInExistingLeaf(app, task.filePath, task.lineNumber);
			onClick?.(task);
		})();
	};

	const handleCheckboxChange = (checked: boolean) => {
		void (async () => {
			try {
				if (checked && task.repeat && !virtual) {
					const dateField = plugin.settings.dateFilterField || 'dueDate';
					await completeRecurringTask(app, task, plugin.settings.enabledTaskFormats, dateField);
				} else if (!virtual) {
					await updateTaskCompletion(app, task, checked, plugin.settings.enabledTaskFormats);
				}
				// 写回完成后立即刷新 Repository 缓存并推送最新数据到视图，
				// 跳过文件修改事件的 50+75ms 防抖回流（与拖拽修复同模式）
				await plugin.taskCache.refreshFile(task.filePath);
				const { useCalendarStore } = await import('../store/calendarStore');
				useCalendarStore.getState().notifyTasksUpdated(
					plugin.taskCache.getAllTasks(), task.filePath
				);
				onRefresh?.();
			} catch (error) {
				Logger.error('TaskCard', 'Error updating task:', error);
			}
		})();
	};

	// ===== Pigułka projektu i przenoszenie zadań =====
	const handleFolderClick = useCallback((e: ReactMouseEvent) => {
		e.stopPropagation();
		e.preventDefault();
		if (virtual) return;
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		setProjectPopoverAnchor(rect);
	}, [virtual]);

	const handleProjectSelect = useCallback((targetFolder: TFolder) => {
		void moveTaskToProject(app, plugin, task, targetFolder, onRefresh);
	}, [app, plugin, task, onRefresh]);

	// ===== 子元素 =====
	const metadataBlock = task.metadataFields && task.metadataFields.length > 0 ? (
		<div className={TaskCardClasses.elements.metadata}>
			{task.metadataFields.map((f, idx) => (
				<div key={idx} className={TaskCardClasses.elements.metadataItem}>
					<span className={TaskCardClasses.elements.metadataKey}>{f.key}:</span>
					<span className={TaskCardClasses.elements.metadataValue}>{f.value || i18n.t('common.empty')}</span>
				</div>
			))}
		</div>
	) : null;

	const timeBadges = (() => {
		if (!config.showTimes || !config.timeFields) return null;
		const tc = config.timeFields;
		if (!tc.showCreated && !tc.showStart && !tc.showScheduled && !tc.showDue && !tc.showCancelled && !tc.showCompletion) {
			return null;
		}
		const dp = task.datePrecision || {};
		const isOverdue = !!tc.showOverdueIndicator && !!task.dueDate && task.dueDate < new Date() && !task.completed;
		const badges: Array<{ key: keyof typeof dp; label: string; date?: Date; cls: string; overdue?: boolean; show: boolean }> = [
			{ key: 'createdDate', label: i18n.t('taskCard.created'), date: task.createdDate, cls: TimeBadgeClasses.created, show: !!tc.showCreated },
			{ key: 'startDate', label: i18n.t('taskCard.start'), date: task.startDate, cls: TimeBadgeClasses.start, show: !!tc.showStart },
			{ key: 'scheduledDate', label: i18n.t('taskCard.scheduled'), date: task.scheduledDate, cls: TimeBadgeClasses.scheduled, show: !!tc.showScheduled },
			{ key: 'dueDate', label: i18n.t('taskCard.due'), date: task.dueDate, cls: TimeBadgeClasses.due, overdue: isOverdue, show: !!tc.showDue },
			{ key: 'cancelledDate', label: i18n.t('taskCard.cancelled'), date: task.cancelledDate, cls: TimeBadgeClasses.cancelled, show: !!tc.showCancelled },
			{ key: 'completionDate', label: i18n.t('taskCard.done'), date: task.completionDate, cls: TimeBadgeClasses.completion, show: !!tc.showCompletion },
		];
		return (
			<div className={TaskCardClasses.elements.times}>
				{badges.map((b) => {
					if (!b.show || !b.date) return null;
					return (
						<span key={b.key} className={`${TaskCardClasses.elements.timeBadge} ${b.cls}${b.overdue ? ` ${TimeBadgeClasses.overdue}` : ''}`}>
							{b.label}:{formatDateForDisplay(b.date, dp[b.key])}
						</span>
					);
				})}
			</div>
		);
	})();

	const tags = config.showTags && task.tags && task.tags.length > 0 ? (
		<div className={TaskCardClasses.elements.tags}>
			{task.tags.map((t) => (
				<TagPillSpan key={t} label={t} showHash />
			))}
		</div>
	) : null;

	const priority = config.showPriority && task.priority && PRIORITY_ICONS[task.priority] ? (
		<div className={TaskCardClasses.elements.priority}>
			<span className={`${TaskCardClasses.elements.priorityBadge} ${PRIORITY_CLASSES[task.priority]}`}>
				{PRIORITY_ICONS[task.priority]}
			</span>
		</div>
	) : null;

	const folder = useMemo(() => {
		if (!config.showFolder) return null;
		const folderName = extractProjectFolderName(task.filePath, plugin.settings?.projectsFolderPath);
		const isUnassigned = !folderName || folderName === 'Bez przypisania' || folderName === 'Katalog główny';

		const label = isUnassigned ? '+ Przypisz projekt' : folderName;
		const fullPath = isUnassigned ? 'Brak przypisanego projektu' : extractFullFolderPath(task.filePath);
		const folderCls = [
			TaskCardClasses.elements.folder,
			...(isUnassigned ? [TaskCardClasses.modifiers.folderUnassigned] : []),
		].join(' ');

		return (
			<span
				className={folderCls}
				title={`Folder: ${fullPath} (Kliknij, aby przypisać/zmienić projekt)`}
				onClick={handleFolderClick}
			>
				<span className={TaskCardClasses.elements.folderIcon}>📁</span>
				<span className={TaskCardClasses.elements.folderName}>{label}</span>
			</span>
		);
	}, [config.showFolder, task.filePath, plugin.settings?.projectsFolderPath, handleFolderClick]);

	const fileLocation = config.showFileLocation ? (
		<span className={TaskCardClasses.elements.file}>{`${task.fileName}:${task.lineNumber}`}</span>
	) : null;

	const warning = config.showWarning && task.warning ? (
		<span className={TaskCardClasses.elements.warning} title={task.warning}>
			⚠️
		</span>
	) : null;

	// ===== 组装 =====
	const cardContent = (
		<div
			className={classes.join(' ')}
			style={style}
			draggable={dragProps.draggable}
			data-task-id={dragProps['data-task-id']}
			data-target-date={config.enableDrag && targetDate ? toISOStringLocal(targetDate) : undefined}
			onClick={(e) => {
				// Kliknięcie w checkbox lub pigułkę folderu nie otwiera pliku ani modala
				if ((e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'checkbox') {
					return;
				}
				if ((e.target as HTMLElement).closest(`.${TaskCardClasses.elements.folder}`)) {
					return;
				}
				handleClick();
			}}
			onDragStart={dragProps.onDragStart}
			onDragEnd={dragProps.onDragEnd}
			onMouseEnter={(e) => {
				if (config.enableTooltip && !isTouchNow()) {
					tooltip.show(task, e.currentTarget, config.tooltipFollowMouse ? { x: e.clientX, y: e.clientY } : undefined);
				}
			}}
			onMouseLeave={() => tooltip.hide()}
			onContextMenu={() => tooltip.cancel()}>
			{folder ? <div className="gc-task-card__folder-row">{folder}</div> : null}
			{config.showCheckbox ? (
				<input
					type="checkbox"
					className={TaskCardClasses.elements.checkbox}
					checked={task.completed}
					onChange={(e) => {
						e.stopPropagation();
						if (virtual) {
							void (async () => {
								const meta = getVirtualMetadata(task);
								if (meta?.sourceTaskId) {
									const [filePath, lineStr] = meta.sourceTaskId.split(':');
									await openFileInExistingLeaf(app, filePath, parseInt(lineStr));
								}
							})();
							return;
						}
						handleCheckboxChange(e.target.checked);
					}}
					onClick={(e) => e.stopPropagation()}
				/>
			) : null}
			{description}
			{config.showTicktick ? (
				<>
					{task.ticktick ? <div className={TaskCardClasses.elements.ticktick}>{task.ticktick}</div> : null}
					{metadataBlock}
				</>
			) : null}
			{task.repeat ? <span className={TaskCardClasses.elements.repeatIndicator}>🔁</span> : null}
			{tags}
			{priority}
			{timeBadges}
			{fileLocation}
			{warning}
		</div>
	);

	return (
		<>
			{virtual ? (
				cardContent
			) : (
				<ContextMenuTrigger sections={menuSections} longPressDisabled={disableLongPressMenu}>
					{cardContent}
				</ContextMenuTrigger>
			)}
			<ProjectSelectorPopover
				app={app}
				projectsFolderPath={plugin.settings?.projectsFolderPath}
				currentFolderPath={task.filePath}
				anchorRect={projectPopoverAnchor}
				open={Boolean(projectPopoverAnchor)}
				onClose={() => setProjectPopoverAnchor(null)}
				onSelect={handleProjectSelect}
			/>
		</>
	);
});
