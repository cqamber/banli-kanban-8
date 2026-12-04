import {
  BarChart3,
  Bell,
  ChevronDown,
  GanttChart,
  GitBranch,
  Kanban,
  SlidersHorizontal,
  Sparkles,
  Table2,
} from 'lucide-react';
import { loadBYOKConfig } from '../../engine/llmAdapter';
import {
  useActiveBoard,
  usePendingApprovals,
} from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import type { BoardView } from '../../types/kanban';
import { BrandMark } from '../common/BrandMark';

interface TopNavProps {
  activeView: BoardView;
  onChangeView: (view: BoardView) => void;
  onOpenApprovals: () => void;
  onOpenIntentModal: () => void;
  onOpenBYOKModal: () => void;
  byokVersion: number;
}

const VIEW_TABS: Array<{ id: BoardView; label: string; icon: typeof Kanban }> = [
  { id: 'kanban', label: '看板', icon: Kanban },
  { id: 'relay', label: 'AI 协作链路', icon: GitBranch },
  { id: 'table', label: '表格', icon: Table2 },
  { id: 'gantt', label: '甘特', icon: GanttChart },
  { id: 'stats', label: '统计', icon: BarChart3 },
];

export function TopNav({
  activeView,
  onChangeView,
  onOpenApprovals,
  onOpenIntentModal,
  onOpenBYOKModal,
  byokVersion,
}: TopNavProps) {
  const boards = useKanbanStore((state) => state.boards);
  const activeBoard = useActiveBoard();
  const setActiveBoard = useKanbanStore((state) => state.setActiveBoard);
  const pendingApprovals = usePendingApprovals();

  void byokVersion;
  const byokConfig = loadBYOKConfig();
  const byokActive = Boolean(byokConfig.apiKey.trim());
  const aiEnabled = activeBoard?.aiConfig.enabled ?? true;
  const boardList = Object.values(boards);

  return (
    <header
      className="z-20 flex h-[54px] shrink-0 items-center justify-between gap-3 bg-white/92 px-5 backdrop-blur-md"
      style={{ borderBottom: '1px solid var(--hairline)' }}
    >
      {/* Left: Brand & Board Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <BrandMark />
          <span className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#18181B]">
            板栗看板
          </span>
          {aiEnabled ? (
            <span
              className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold tracking-[0.01em]"
              style={{ background: 'var(--ai-soft)', color: 'var(--ai-accent)' }}
            >
              8.0 AI
            </span>
          ) : (
            <span className="rounded-full bg-black/[0.045] px-2 py-0.5 text-[10.5px] font-medium text-[#8E8E9A]">
              经典模式
            </span>
          )}
        </div>

        <span className="select-none px-0.5 text-[15px] font-light text-[#D4D4D8]">/</span>

        <div className="relative inline-flex min-w-0 items-center">
          <select
            aria-label="切换看板"
            data-testid="board-switcher"
            value={activeBoard?.id ?? ''}
            onChange={(event) => setActiveBoard(event.target.value)}
            className="max-w-[220px] cursor-pointer appearance-none truncate rounded-[7px] bg-transparent py-1 pr-7 pl-2.5 text-[13.5px] font-semibold tracking-[-0.01em] text-[#18181B] transition hover:bg-black/[0.04] focus:bg-black/[0.04] focus:outline-none"
          >
            {boardList.map((board) => (
              <option key={board.id} value={board.id}>
                {board.title}
              </option>
            ))}
          </select>
          <ChevronDown
            size={13}
            strokeWidth={1.5}
            className="pointer-events-none absolute right-2 text-[#8E8E9A]"
          />
        </div>
      </div>

      {/* Center: 5 View Switcher */}
      <nav
        aria-label="视图切换"
        className="flex items-center gap-0.5 rounded-[9px] bg-black/[0.045] p-[3px]"
      >
        {VIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`view-tab-${tab.id}`}
              onClick={() => onChangeView(tab.id)}
              className={`flex items-center gap-1.5 rounded-[6.5px] px-2.5 py-[5px] text-[12.5px] transition whitespace-nowrap ${
                active
                  ? 'pill-shadow bg-white font-semibold text-[#18181B]'
                  : 'font-medium text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <Icon size={14} strokeWidth={1.5} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Approvals, BYOK Settings, Intent-to-Board */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          data-testid="open-byok-btn"
          onClick={onOpenBYOKModal}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-black/[0.042] px-2.5 py-[6px] text-[12px] font-medium text-[#52525B] transition hover:bg-black/[0.08] hover:text-[#18181B]"
          title="配置 OpenAI 兼容模型 (BYOK)"
        >
          <SlidersHorizontal size={13.5} strokeWidth={1.5} />
          <span className="hidden xl:inline">AI 模型</span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              byokActive ? 'bg-[#047857]' : 'bg-[#5B5BD6]'
            }`}
          />
        </button>

        {aiEnabled ? (
          <button
            type="button"
            data-testid="open-approvals-btn"
            onClick={onOpenApprovals}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-black/[0.042] px-3 py-[6px] text-[12.5px] font-medium text-[#18181B] transition hover:bg-black/[0.08]"
          >
            <Bell size={14} strokeWidth={1.5} className="text-[#52525B]" />
            <span>待我拍板</span>
            {pendingApprovals.length > 0 ? (
              <span
                data-testid="pending-approval-badge"
                className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E11D48] px-1.5 text-[11px] font-semibold text-white"
              >
                {pendingApprovals.length}
              </span>
            ) : (
              <span className="rounded-full bg-black/[0.06] px-1.5 py-0.2 text-[10.5px] text-[#8E8E9A]">
                0
              </span>
            )}
          </button>
        ) : null}

        <button
          type="button"
          data-testid="open-intent-btn"
          onClick={onOpenIntentModal}
          className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-[6px] text-[12.5px] font-medium text-white transition hover:-translate-y-[0.5px]"
          style={{
            background: 'var(--ai-accent)',
            boxShadow:
              '0 1px 2px rgba(91, 91, 214, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
          }}
        >
          <Sparkles size={14} strokeWidth={1.5} />
          <span>意图建板</span>
        </button>
      </div>
    </header>
  );
}
