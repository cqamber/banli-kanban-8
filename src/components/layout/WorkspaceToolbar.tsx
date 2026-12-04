import { Search, X } from 'lucide-react';
import { useActiveBoard, useBoardCards } from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import { AI_RUN_STATES, type AIRunState } from '../../types/kanban';
import { AI_STATE_META } from '../common/StatePill';

interface WorkspaceToolbarProps {
  stateFilter: AIRunState | 'all';
  onChangeStateFilter: (filter: AIRunState | 'all') => void;
  searchQuery: string;
  onChangeSearchQuery: (value: string) => void;
}

export function WorkspaceToolbar({
  stateFilter,
  onChangeStateFilter,
  searchQuery,
  onChangeSearchQuery,
}: WorkspaceToolbarProps) {
  const activeBoard = useActiveBoard();
  const allBoardCards = useBoardCards();
  const setAIEnabled = useKanbanStore((state) => state.setAIEnabled);
  const setShowAiSubcards = useKanbanStore((state) => state.setShowAiSubcards);

  if (!activeBoard) return null;

  const aiEnabled = activeBoard.aiConfig.enabled;
  const showAiSubcards = activeBoard.aiConfig.showAiSubcards;
  const subcardCount = allBoardCards.filter((card) => card.cardKind === 'ai_subcard').length;

  return (
    <div
      className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-white/75 px-5 py-2 backdrop-blur-sm"
      style={{ borderBottom: '1px solid var(--hairline)' }}
    >
      {/* Left: 6-state filter chips (only when AI layer enabled) + search */}
      <div className="flex flex-wrap items-center gap-2">
        {aiEnabled ? (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="AI 运行态筛选">
            <span className="mr-1 text-[11.5px] font-medium text-[#8E8E9A]">运行态</span>
            <button
              type="button"
              onClick={() => onChangeStateFilter('all')}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition ${
                stateFilter === 'all'
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#52525B] hover:bg-black/[0.05]'
              }`}
            >
              全部
            </button>
            {AI_RUN_STATES.map((state) => {
              const meta = AI_STATE_META[state];
              const active = stateFilter === state;
              return (
                <button
                  key={state}
                  type="button"
                  onClick={() => onChangeStateFilter(active ? 'all' : state)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition ${
                    active ? 'pill-shadow' : 'hover:bg-black/[0.04]'
                  }`}
                  style={{
                    background: active ? meta.bg : 'transparent',
                    color: active ? meta.fg : '#52525B',
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: meta.dot }}
                  />
                  {meta.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-[12px] text-[#8E8E9A]">
            已关闭 8.0 AI 协作层 · 当前为纯净经典看板视图（AI 子卡与运行态已自动隐藏）
          </span>
        )}

        <div className="relative ml-1 flex items-center">
          <Search
            size={13}
            strokeWidth={1.5}
            className="pointer-events-none absolute left-2.5 text-[#8E8E9A]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => onChangeSearchQuery(event.target.value)}
            placeholder="搜索卡片标题或摘要..."
            className="h-[28px] w-[180px] rounded-full bg-black/[0.04] pr-7 pl-7 text-[12px] text-[#18181B] placeholder:text-[#A1A1AA] focus:w-[220px] focus:bg-white focus:outline-none focus:ring-1 focus:ring-black/10 transition-all"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onChangeSearchQuery('')}
              className="absolute right-2 text-[#8E8E9A] hover:text-[#18181B]"
              aria-label="清空搜索"
            >
              <X size={12} strokeWidth={1.5} />
            </button>
          ) : null}
        </div>
      </div>

      {/* Right: AI Subcard Toggle & 8.0 AI Layer Toggle */}
      <div className="flex items-center gap-4">
        {aiEnabled ? (
          <label className="inline-flex cursor-pointer items-center gap-2 select-none text-[12px] text-[#52525B]">
            <button
              type="button"
              role="switch"
              aria-checked={showAiSubcards}
              data-testid="toggle-ai-subcards"
              onClick={() => setShowAiSubcards(!showAiSubcards)}
              className={`relative inline-flex h-[18px] w-[32px] items-center rounded-full transition-colors ${
                showAiSubcards ? 'bg-[#5B5BD6]' : 'bg-black/[0.15]'
              }`}
            >
              <span
                className={`inline-block h-[14px] w-[14px] rounded-full bg-white shadow-xs transition-transform ${
                  showAiSubcards ? 'translate-x-[16px]' : 'translate-x-[2px]'
                }`}
              />
            </button>
            <span>展开 AI 子卡 ({subcardCount})</span>
          </label>
        ) : null}

        <label className="inline-flex cursor-pointer items-center gap-2 select-none text-[12px] font-medium text-[#18181B]">
          <button
            type="button"
            role="switch"
            aria-checked={aiEnabled}
            data-testid="toggle-ai-layer"
            onClick={() => setAIEnabled(!aiEnabled)}
            className={`relative inline-flex h-[18px] w-[32px] items-center rounded-full transition-colors ${
              aiEnabled ? 'bg-[#5B5BD6]' : 'bg-black/[0.18]'
            }`}
          >
            <span
              className={`inline-block h-[14px] w-[14px] rounded-full bg-white shadow-xs transition-transform ${
                aiEnabled ? 'translate-x-[16px]' : 'translate-x-[2px]'
              }`}
            />
          </button>
          <span>8.0 AI 协作层</span>
        </label>
      </div>
    </div>
  );
}
