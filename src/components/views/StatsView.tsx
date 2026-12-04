import {
  Activity,
  BarChart3,
  CheckCircle2,
  Coins,
  Layers,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  useActiveBoard,
  useBoardCards,
  useBoardMetrics,
  useCompatibleViewCards,
  usePendingApprovals,
} from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import { AI_RUN_STATES } from '../../types/kanban';
import { AI_STATE_META } from '../common/StatePill';

export function StatsView() {
  const activeBoard = useActiveBoard();
  const listsMap = useKanbanStore((state) => state.lists);
  const allCards = useBoardCards();
  const standardCards = useCompatibleViewCards();
  const metrics = useBoardMetrics();
  const pendingApprovals = usePendingApprovals();

  if (!activeBoard) return null;

  const aiEnabled = activeBoard.aiConfig.enabled;
  const subcards = allCards.filter((card) => card.cardKind === 'ai_subcard');
  const totalCredits = allCards.reduce(
    (sum, card) =>
      sum + card.traceSteps.reduce((stepSum, step) => stepSum + step.credits, 0),
    0,
  );
  const totalStoryPoints = standardCards.reduce(
    (sum, card) => sum + Number(card.fields.story_points ?? 0),
    0,
  );
  const doneCards = standardCards.filter(
    (card) => listsMap[card.listId]?.kind === 'done',
  ).length;
  const avgProgress =
    standardCards.length > 0
      ? Math.round(
          standardCards.reduce(
            (sum, card) => sum + Number(card.fields.progress ?? 0),
            0,
          ) / standardCards.length,
        )
      : 0;

  const listBreakdown = activeBoard.listIds
    .map((id) => listsMap[id])
    .filter((list): list is NonNullable<typeof list> => Boolean(list))
    .map((list) => ({
      list,
      count: standardCards.filter((card) => card.listId === list.id).length,
    }));

  const stateBreakdown = AI_RUN_STATES.map((state) => ({
    state,
    meta: AI_STATE_META[state],
    count: standardCards.filter((card) => card.aiState === state).length,
  }));

  return (
    <div className="h-full flex-1 overflow-y-auto px-6 py-5" data-testid="stats-view">
      <div className="mx-auto max-w-[1280px] space-y-4">
        {/* Header & Isolation Guarantee */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#18181B]">
            <BarChart3 size={15} strokeWidth={1.5} className="text-[#5B5BD6]" />
            <span>看板进度与人机协作统计</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11.5px] text-[#52525B] pill-shadow">
            <ShieldCheck size={13} strokeWidth={1.5} className="text-[#047857]" />
            <span>
              严格排除 {subcards.length} 张 ai_subcard，工时（{totalStoryPoints} pts）与进度零虚增
            </span>
          </div>
        </div>

        {/* 4 Clean KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-v2 rounded-[14px] bg-white p-4">
            <div className="flex items-center justify-between text-[12px] text-[#8E8E9A]">
              <span>主任务卡片总数</span>
              <Layers size={15} strokeWidth={1.5} className="text-[#5B5BD6]" />
            </div>
            <div className="mt-2 text-[26px] font-semibold tracking-tight text-[#18181B]">
              {metrics.total}
            </div>
            <div className="mt-1 text-[11.5px] text-[#52525B]">
              平均进度 {avgProgress}% · 总点数 {totalStoryPoints} pts
            </div>
          </div>

          <div className="card-v2 rounded-[14px] bg-white p-4">
            <div className="flex items-center justify-between text-[12px] text-[#8E8E9A]">
              <span>人类已验收完成</span>
              <CheckCircle2 size={15} strokeWidth={1.5} className="text-[#047857]" />
            </div>
            <div className="mt-2 text-[26px] font-semibold tracking-tight text-[#18181B]">
              {doneCards}
            </div>
            <div className="mt-1 text-[11.5px] text-[#52525B]">
              待验收 {metrics.readyForReview} 张 · 终局归人类把关
            </div>
          </div>

          <div className="card-v2 rounded-[14px] bg-white p-4">
            <div className="flex items-center justify-between text-[12px] text-[#8E8E9A]">
              <span>待我拍板 / 受阻</span>
              <ShieldAlert size={15} strokeWidth={1.5} className="text-[#B45309]" />
            </div>
            <div className="mt-2 text-[26px] font-semibold tracking-tight text-[#18181B]">
              {pendingApprovals.length}
              <span className="ml-1.5 text-[14px] font-normal text-[#8E8E9A]">
                / {metrics.blocked} 受阻
              </span>
            </div>
            <div className="mt-1 text-[11.5px] text-[#52525B]">
              AI 执行中 {metrics.running} 张
            </div>
          </div>

          <div className="card-v2 rounded-[14px] bg-white p-4">
            <div className="flex items-center justify-between text-[12px] text-[#8E8E9A]">
              <span>Credits 预算账本</span>
              <Coins size={15} strokeWidth={1.5} className="text-[#5B5BD6]" />
            </div>
            <div className="mt-2 text-[26px] font-semibold tracking-tight text-[#18181B]">
              {totalCredits}
              <span className="ml-1 text-[13px] font-normal text-[#8E8E9A]">
                / {activeBoard.aiConfig.maxBoardCredits}
              </span>
            </div>
            <div className="mt-2 h-[4px] w-full overflow-hidden rounded-full bg-black/[0.06]">
              <div
                className="h-full rounded-full bg-[#5B5BD6]"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(4, Math.round((totalCredits / Math.max(1, activeBoard.aiConfig.maxBoardCredits)) * 100)),
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Two Distribution Charts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* List Distribution */}
          <section className="card-v2 rounded-[14px] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[13.5px] font-semibold text-[#18181B]">
                各业务列表任务分布
              </h3>
              <span className="text-[11.5px] text-[#8E8E9A]">实时同步 Zustand Store</span>
            </div>
            <div className="space-y-3">
              {listBreakdown.map(({ list, count }) => {
                const ratio =
                  metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
                return (
                  <div key={list.id}>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-[#18181B]">{list.title}</span>
                      <span className="font-mono text-[#52525B]">
                        {count} 张 ({ratio}%)
                      </span>
                    </div>
                    <div className="h-[7px] w-full overflow-hidden rounded-full bg-[#F1F2F6]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(count > 0 ? 8 : 0, ratio)}%`,
                          background: list.kind === 'done' ? '#059669' : '#5B5BD6',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 6-State AI Distribution */}
          <section className="card-v2 rounded-[14px] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#18181B]">
                <Activity size={14} strokeWidth={1.5} className="text-[#5B5BD6]" />
                6 态 AI 运行态分布（无 AI 完成态）
              </h3>
              <span className="text-[11.5px] text-[#8E8E9A]">
                {aiEnabled ? 'AI 协作层已开启' : 'AI 协作层已关闭'}
              </span>
            </div>
            <div className="space-y-3">
              {stateBreakdown.map(({ state, meta, count }) => {
                const ratio =
                  metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
                return (
                  <div key={state}>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ background: meta.dot }}
                        />
                        {meta.label}
                        <span className="font-mono text-[10.5px] text-[#A1A1AA]">
                          {state}
                        </span>
                      </span>
                      <span className="font-mono text-[#52525B]">{count} 张</span>
                    </div>
                    <div className="h-[7px] w-full overflow-hidden rounded-full bg-[#F1F2F6]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(count > 0 ? 8 : 0, ratio)}%`,
                          background: meta.dot,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
