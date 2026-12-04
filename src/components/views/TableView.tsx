import { useMemo } from 'react';
import { ArrowUpRight, FileText, ShieldCheck } from 'lucide-react';
import {
  useActiveBoard,
  useBoardCards,
  useCompatibleViewCards,
} from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import type { AIRunState } from '../../types/kanban';
import { AgentBadge, HumanBadge, StatePill } from '../common/StatePill';

interface TableViewProps {
  stateFilter: AIRunState | 'all';
  searchQuery: string;
  onOpenCard: (cardId: string) => void;
}

export function TableView({
  stateFilter,
  searchQuery,
  onOpenCard,
}: TableViewProps) {
  const activeBoard = useActiveBoard();
  const listsMap = useKanbanStore((state) => state.lists);
  const allCards = useBoardCards();
  // Compatible view selector: automatically excludes ai_subcard
  const standardCards = useCompatibleViewCards();

  const aiEnabled = activeBoard?.aiConfig.enabled ?? true;
  const hiddenSubcardCount = allCards.length - standardCards.length;

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return standardCards.filter((card) => {
      if (aiEnabled && stateFilter !== 'all' && card.aiState !== stateFilter) {
        return false;
      }
      if (query) {
        return `${card.title} ${card.description}`.toLowerCase().includes(query);
      }
      return true;
    });
  }, [aiEnabled, searchQuery, standardCards, stateFilter]);

  if (!activeBoard) return null;

  return (
    <div className="h-full flex-1 overflow-y-auto px-6 py-5" data-testid="table-view">
      <div className="mx-auto max-w-[1280px] space-y-3">
        {/* Compatible View Isolation Notice */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="text-[13px] font-semibold text-[#18181B]">
            业务任务表（共 {filtered.length} 张主任务卡）
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11.5px] text-[#52525B] pill-shadow">
            <ShieldCheck size={13} strokeWidth={1.5} className="text-[#047857]" />
            <span>
              已隔离 {hiddenSubcardCount} 张 AI 子卡，确保业务进度与老看板表格视图零污染
            </span>
          </div>
        </div>

        {/* Clean Hairline Table Surface */}
        <div className="card-v2 overflow-hidden rounded-[14px] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr
                  className="bg-[#FAFAFC] text-[11.5px] font-medium text-[#8E8E9A]"
                  style={{ borderBottom: '1px solid var(--hairline)' }}
                >
                  <th className="px-4 py-3">任务标题</th>
                  <th className="px-4 py-3">所属列表</th>
                  <th className="px-4 py-3">优先级</th>
                  {aiEnabled ? <th className="px-4 py-3">AI 运行态</th> : null}
                  <th className="px-4 py-3">负责人 (Owner)</th>
                  {aiEnabled ? <th className="px-4 py-3">执行者 (Executor)</th> : null}
                  <th className="px-4 py-3">进度</th>
                  <th className="px-4 py-3">目标日期</th>
                  <th className="px-4 py-3 text-right">产物 / 租约</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={aiEnabled ? 9 : 7}
                      className="px-4 py-12 text-center text-[12.5px] text-[#8E8E9A]"
                    >
                      当前筛选条件下无匹配主任务卡片
                    </td>
                  </tr>
                ) : (
                  filtered.map((card) => {
                    const list = listsMap[card.listId];
                    const progress = Number(card.fields.progress ?? 0);
                    const priority = card.fields.priority ? String(card.fields.priority) : '-';
                    const dueDate = card.fields.due_date ? String(card.fields.due_date) : '未排期';
                    return (
                      <tr
                        key={card.id}
                        data-testid={`table-row-${card.id}`}
                        onClick={() => onOpenCard(card.id)}
                        className="group cursor-pointer transition hover:bg-[#F8F9FB]"
                        style={{ borderBottom: '1px solid var(--hairline)' }}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 font-medium text-[#18181B] group-hover:text-[#5B5BD6]">
                            <span>{card.title}</span>
                            <ArrowUpRight
                              size={12.5}
                              strokeWidth={1.5}
                              className="opacity-0 transition group-hover:opacity-100"
                            />
                          </div>
                          {aiEnabled && card.fields.latestSummary ? (
                            <div className="mt-0.5 max-w-[340px] truncate text-[11.5px] text-[#8E8E9A]">
                              {String(card.fields.latestSummary)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-black/[0.045] px-2 py-0.5 text-[11.5px] text-[#3F3F46]">
                            {list?.title ?? '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              priority === 'P0'
                                ? 'bg-[rgba(225,29,72,0.08)] text-[#BE123C]'
                                : priority === 'P1'
                                  ? 'bg-[rgba(217,119,6,0.09)] text-[#B45309]'
                                  : 'bg-black/[0.045] text-[#52525B]'
                            }`}
                          >
                            {priority}
                          </span>
                        </td>
                        {aiEnabled ? (
                          <td className="px-4 py-3">
                            <StatePill state={card.aiState} compact />
                          </td>
                        ) : null}
                        <td className="px-4 py-3">
                          <HumanBadge memberId={card.ownerId} />
                        </td>
                        {aiEnabled ? (
                          <td className="px-4 py-3">
                            {card.executorId ? (
                              <AgentBadge agentId={card.executorId} compact />
                            ) : (
                              <span className="text-[11.5px] text-[#8E8E9A]">人类执行</span>
                            )}
                          </td>
                        ) : null}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-[4px] w-[60px] overflow-hidden rounded-full bg-black/[0.06]">
                              <div
                                className="h-full rounded-full bg-[#5B5BD6]"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11.5px] text-[#52525B]">
                              {progress}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11.5px] text-[#52525B]">
                          {dueDate}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2 text-[11.5px] text-[#8E8E9A]">
                            <span className="inline-flex items-center gap-1">
                              <FileText size={12} strokeWidth={1.5} />
                              {card.artifactVersions.length}
                            </span>
                            {aiEnabled ? (
                              <span className="font-mono text-[11px]">
                                ep={card.leaseEpoch}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
