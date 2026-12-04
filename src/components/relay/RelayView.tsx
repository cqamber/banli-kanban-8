import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpRight,
  Coins,
  Flame,
  GitBranch,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { BUILTIN_AGENTS } from '../../data/templates';
import {
  advanceRelayExecution,
  buildContextPacket,
  consumeBudget,
  createRelayExecution,
  guardPingPong,
} from '../../engine/protocol';
import {
  useActiveBoard,
  useCompatibleViewCards,
} from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import type {
  AIRunState,
  BudgetLedger,
  ContextPacket,
  DelegationAttempt,
  RelayExecution,
} from '../../types/kanban';
import { AgentBadge, HumanBadge, StatePill } from '../common/StatePill';

interface RelayViewProps {
  initialSourceCardId: string | null;
  onOpenCard: (cardId: string) => void;
}

const STAGE_STEP_INDEX: Record<RelayExecution['stage'], number> = {
  idle: 0,
  decomposed: 1,
  planned: 2,
  created: 3,
  reviewed: 4,
  aggregated: 5,
  ready_for_review: 5,
};

const STAGE_DESCRIPTIONS: Record<RelayExecution['stage'], string> = {
  idle: '等待发起多 AI 协作：点击「单步推进」或「自动演示全链路」由 Coordinator 显性化拆解母卡。',
  decomposed: '步骤 1 · Coordinator 拆解与路由：已生成 Planner / Creator / Reviewer 三张互斥写入子卡。',
  planned: '步骤 2 · Planner 规划完成：已产出版本化执行计划并注入不可变 ContextPacket。',
  created: '步骤 3 · Creator 产出 v1/v2 交付物：已进入待审校并移交 Reviewer 只读核验。',
  reviewed: '步骤 4 · Reviewer 只读审校通过：无越权字段写入，准备由 Coordinator 汇总至母卡。',
  aggregated: '步骤 5 · 母卡汇总完成：等待人工验收。',
  ready_for_review: '步骤 5 · 汇总回传并触发人类检查点：母卡进入「待验收」（严禁 AI 自主移入已完成）。',
};

type SelectedNodeKey = 'owner' | 'coordinator' | 'planner' | 'creator' | 'reviewer' | 'aggregate';

export function RelayView({ initialSourceCardId, onOpenCard }: RelayViewProps) {
  const activeBoard = useActiveBoard();
  const listsMap = useKanbanStore((state) => state.lists);
  const standardCards = useCompatibleViewCards();
  const pushToast = useKanbanStore((state) => state.pushToast);

  const defaultCardId = useMemo(() => {
    if (initialSourceCardId && standardCards.some((c) => c.id === initialSourceCardId)) {
      return initialSourceCardId;
    }
    return (
      standardCards.find((c) => c.id === 'card_ai_parent_seed')?.id ??
      standardCards[0]?.id ??
      ''
    );
  }, [initialSourceCardId, standardCards]);

  const [sourceCardId, setSourceCardId] = useState<string>(defaultCardId);
  const sourceCard = useMemo(
    () => standardCards.find((c) => c.id === sourceCardId) ?? standardCards[0],
    [sourceCardId, standardCards],
  );

  const [relay, setRelay] = useState<RelayExecution | null>(() =>
    sourceCard ? createRelayExecution(sourceCard) : null,
  );
  const [selectedNode, setSelectedNode] = useState<SelectedNodeKey>('coordinator');
  const [circuitAlert, setCircuitAlert] = useState<{
    code: string;
    message: string;
    type: 'ping_pong' | 'budget';
  } | null>(null);
  const [bounces, setBounces] = useState<number>(0);
  const [autoRunning, setAutoRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (sourceCard) {
      setRelay(createRelayExecution(sourceCard));
      setCircuitAlert(null);
      setBounces(0);
      setAutoRunning(false);
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [sourceCard?.id]);

  const listIds = useMemo(() => {
    const ids = activeBoard?.listIds ?? [];
    const inProgress =
      ids.find((id) => listsMap[id]?.kind === 'standard') ?? ids[0] ?? 'list_running_seed';
    const review =
      ids.find((id) => listsMap[id]?.kind === 'review') ?? inProgress;
    return { plannerListId: inProgress, creatorListId: inProgress, reviewerListId: review };
  }, [activeBoard?.listIds, listsMap]);

  if (!activeBoard || !sourceCard || !relay) {
    return (
      <div className="flex h-full items-center justify-center text-[13px] text-[#8E8E9A]">
        当前看板暂无可供演示的母卡，请先创建一张卡片。
      </div>
    );
  }

  const stepIndex = STAGE_STEP_INDEX[relay.stage];
  const spentCredits = relay.traceSteps.reduce((sum, step) => sum + step.credits, 0);
  const maxCredits = activeBoard.aiConfig.maxCardCredits || 800;

  const plannerCard = relay.subcards.find((c) => c.executorId === BUILTIN_AGENTS.Planner.id);
  const creatorCard = relay.subcards.find((c) => c.executorId === BUILTIN_AGENTS.Creator.id);
  const reviewerCard = relay.subcards.find((c) => c.executorId === BUILTIN_AGENTS.Reviewer.id);

  const handleStepForward = () => {
    if (circuitAlert) {
      pushToast({
        tone: 'error',
        title: `熔断器已触发（${circuitAlert.code}）`,
        detail: '请先点击「重置」解除冻结后再继续推进链路。',
      });
      return;
    }
    if (relay.stage === 'ready_for_review') return;
    const next = advanceRelayExecution({
      relay,
      agents: BUILTIN_AGENTS,
      ...listIds,
    });
    setRelay(next);
    if (next.stage === 'decomposed') setSelectedNode('coordinator');
    else if (next.stage === 'planned') setSelectedNode('planner');
    else if (next.stage === 'created') setSelectedNode('creator');
    else if (next.stage === 'reviewed') setSelectedNode('reviewer');
    else if (next.stage === 'ready_for_review') setSelectedNode('aggregate');
  };

  const handleAutoDemo = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setCircuitAlert(null);
    setBounces(0);
    let current = createRelayExecution(sourceCard);
    setRelay(current);
    setAutoRunning(true);

    timerRef.current = window.setInterval(() => {
      if (current.stage === 'ready_for_review') {
        if (timerRef.current) window.clearInterval(timerRef.current);
        setAutoRunning(false);
        pushToast({
          tone: 'success',
          title: '多 AI 全链路接力演示完成',
          detail: '母卡已汇总进入「待验收」，严格遵守无 AI 完成态契约。',
        });
        return;
      }
      current = advanceRelayExecution({
        relay: current,
        agents: BUILTIN_AGENTS,
        ...listIds,
      });
      setRelay(current);
      if (current.stage === 'decomposed') setSelectedNode('coordinator');
      else if (current.stage === 'planned') setSelectedNode('planner');
      else if (current.stage === 'created') setSelectedNode('creator');
      else if (current.stage === 'reviewed') setSelectedNode('reviewer');
      else if (current.stage === 'ready_for_review') setSelectedNode('aggregate');
    }, 520);
  };

  const handleSimulatePingPong = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setAutoRunning(false);
    const earlier: DelegationAttempt[] = [
      {
        id: 'deg_1',
        traceId: relay.traceId,
        fromAgentId: BUILTIN_AGENTS.Creator.id,
        toAgentId: BUILTIN_AGENTS.Reviewer.id,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'deg_2',
        traceId: relay.traceId,
        fromAgentId: BUILTIN_AGENTS.Reviewer.id,
        toAgentId: BUILTIN_AGENTS.Creator.id,
        createdAt: new Date().toISOString(),
      },
    ];
    const result = guardPingPong({
      card: relay.resultCard,
      attempts: earlier,
      fromAgentId: BUILTIN_AGENTS.Creator.id,
      toAgentId: BUILTIN_AGENTS.Reviewer.id,
      traceId: relay.traceId,
      maxBounces: 2,
    });
    if (!result.ok && result.error) {
      setBounces(3);
      setCircuitAlert({
        code: result.error.code,
        message: result.error.message,
        type: 'ping_pong',
      });
      setRelay((prev) =>
        prev
          ? {
              ...prev,
              resultCard: { ...prev.resultCard, aiState: 'blocked' },
            }
          : prev,
      );
      pushToast({
        tone: 'error',
        title: `乒乓防失控熔断：${result.error.code}`,
        detail: result.error.message,
      });
    }
  };

  const handleSimulateBudgetBreaker = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setAutoRunning(false);
    const ledgers: BudgetLedger[] = [
      {
        id: 'ledger_card_demo',
        scope: 'card',
        scopeId: relay.resultCard.id,
        creditsLimit: maxCredits,
        creditsSpent: maxCredits - 5,
        runCount: 3,
        maxRuns: 4,
      },
    ];
    const result = consumeBudget({
      card: relay.resultCard,
      ledgers,
      runId: relay.resultCard.activeRunId ?? 'run_demo',
      addCredits: 40,
      addRun: true,
    });
    if (!result.ok && result.error) {
      setCircuitAlert({
        code: result.error.code,
        message: result.error.message,
        type: 'budget',
      });
      setRelay((prev) =>
        prev
          ? {
              ...prev,
              resultCard: { ...prev.resultCard, aiState: 'blocked' },
            }
          : prev,
      );
      pushToast({
        tone: 'error',
        title: `预算硬熔断：${result.error.code}`,
        detail: result.error.message,
      });
    }
  };

  const handleReset = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setAutoRunning(false);
    setCircuitAlert(null);
    setBounces(0);
    setRelay(createRelayExecution(sourceCard));
    setSelectedNode('coordinator');
  };

  const inspectedPacket: { title: string; leaseEpoch: number; packet: ContextPacket } = (() => {
    if (selectedNode === 'planner' && plannerCard?.contextPacket) {
      return {
        title: '需求拆解师 (Planner) · 执行子卡',
        leaseEpoch: plannerCard.leaseEpoch,
        packet: plannerCard.contextPacket,
      };
    }
    if (selectedNode === 'creator' && creatorCard?.contextPacket) {
      return {
        title: '内容协作者 (Creator) · 交付子卡',
        leaseEpoch: creatorCard.leaseEpoch,
        packet: creatorCard.contextPacket,
      };
    }
    if (selectedNode === 'reviewer' && reviewerCard?.contextPacket) {
      return {
        title: '质量审校官 (Reviewer) · 只读审校子卡',
        leaseEpoch: reviewerCard.leaseEpoch,
        packet: reviewerCard.contextPacket,
      };
    }
    if (selectedNode === 'owner') {
      return {
        title: '人类负责人发起母卡合同',
        leaseEpoch: sourceCard.leaseEpoch,
        packet: buildContextPacket(
          sourceCard,
          sourceCard.taskContract.objective,
          BUILTIN_AGENTS.Coordinator,
        ),
      };
    }
    return {
      title:
        selectedNode === 'aggregate'
          ? '母卡汇总与人类检查点闸口'
          : '项目协调官 (Coordinator) · 任务拆解与路由',
      leaseEpoch: relay.resultCard.leaseEpoch,
      packet: buildContextPacket(
        relay.resultCard,
        relay.resultCard.taskContract.objective,
        BUILTIN_AGENTS.Coordinator,
      ),
    };
  })();

  const nodeState = (target: SelectedNodeKey): AIRunState => {
    if (circuitAlert && (target === 'creator' || target === 'reviewer' || target === 'aggregate')) {
      return 'blocked';
    }
    if (target === 'owner') return 'ready_for_review';
    if (target === 'coordinator') {
      return stepIndex >= 1 ? 'ready_for_review' : 'running';
    }
    if (target === 'planner') {
      return plannerCard?.aiState ?? (stepIndex >= 2 ? 'ready_for_review' : 'idle');
    }
    if (target === 'creator') {
      return creatorCard?.aiState ?? (stepIndex >= 3 ? 'waiting_approval' : 'idle');
    }
    if (target === 'reviewer') {
      return reviewerCard?.aiState ?? (stepIndex >= 4 ? 'ready_for_review' : 'idle');
    }
    return stepIndex >= 5 ? 'ready_for_review' : 'idle';
  };

  return (
    <div className="h-full flex-1 overflow-y-auto px-6 py-5" data-testid="relay-view">
      <div className="mx-auto max-w-[1320px] space-y-4">
        {/* Top Control & Telemetry Card */}
        <div className="card-v2 rounded-[14px] bg-white px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#18181B]">
                  <GitBranch size={16} strokeWidth={1.5} className="text-[#5B5BD6]" />
                  多 AI 拆解与接力链路
                </span>
                <select
                  aria-label="选择母卡"
                  value={sourceCard.id}
                  onChange={(e) => setSourceCardId(e.target.value)}
                  className="max-w-[280px] rounded-[7px] bg-[#F4F5F7] px-2.5 py-1 text-[12.5px] font-medium text-[#18181B] focus:outline-none"
                >
                  {standardCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      母卡：{c.title}
                    </option>
                  ))}
                </select>
                <span className="rounded-full bg-[rgba(91,91,214,0.08)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#5B5BD6]">
                  {relay.traceId.slice(0, 16)}
                </span>
              </div>

              <p className="mt-1.5 text-[12.5px] text-[#52525B]" data-testid="relay-stage-desc">
                {circuitAlert
                  ? `熔断拦截（${circuitAlert.code}）：${circuitAlert.message}`
                  : STAGE_DESCRIPTIONS[relay.stage]}
              </p>

              {/* Telemetry pills */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11.5px]">
                <span className="rounded-[7px] bg-[#F4F5F7] px-2.5 py-1 text-[#52525B]">
                  委派深度 <strong className="text-[#18181B]">{stepIndex >= 1 ? 2 : 0} / 3</strong>
                </span>
                <span className="rounded-[7px] bg-[#F4F5F7] px-2.5 py-1 text-[#52525B]">
                  已生成子卡 <strong className="text-[#18181B]">{relay.subcards.length} / 3</strong>
                </span>
                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#F4F5F7] px-2.5 py-1 text-[#52525B]">
                  <Coins size={12} strokeWidth={1.5} className="text-[#8E8E9A]" />
                  累计成本{' '}
                  <strong className={circuitAlert?.type === 'budget' ? 'text-[#BE123C]' : 'text-[#18181B]'}>
                    {circuitAlert?.type === 'budget' ? maxCredits + 35 : spentCredits} / {maxCredits} cr
                  </strong>
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 ${
                    circuitAlert?.type === 'ping_pong'
                      ? 'bg-[rgba(225,29,72,0.09)] text-[#BE123C]'
                      : 'bg-[#F4F5F7] text-[#52525B]'
                  }`}
                >
                  乒乓检测{' '}
                  <strong className={circuitAlert?.type === 'ping_pong' ? 'text-[#BE123C]' : 'text-[#047857]'}>
                    {bounces} 反弹 · {circuitAlert?.type === 'ping_pong' ? '已熔断' : '正常'}
                  </strong>
                </span>
              </div>
            </div>

            {/* Interactive Relay Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="relay-auto-btn"
                disabled={autoRunning}
                onClick={handleAutoDemo}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#5B5BD6] px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#4C4CC4] disabled:opacity-60"
              >
                <Play size={13} strokeWidth={1.5} />
                {autoRunning ? '演示中...' : '自动演示全链路'}
              </button>
              <button
                type="button"
                data-testid="relay-step-btn"
                onClick={handleStepForward}
                disabled={relay.stage === 'ready_for_review' || autoRunning}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-black/[0.045] px-3 py-1.5 text-[12px] font-medium text-[#18181B] transition hover:bg-black/[0.085] disabled:opacity-45"
              >
                <SkipForward size={13} strokeWidth={1.5} />
                单步推进 ({stepIndex}/5)
              </button>
              <button
                type="button"
                data-testid="relay-pingpong-btn"
                onClick={handleSimulatePingPong}
                className="inline-flex items-center gap-1 rounded-[8px] bg-[rgba(225,29,72,0.08)] px-2.5 py-1.5 text-[12px] font-medium text-[#BE123C] transition hover:bg-[rgba(225,29,72,0.14)]"
              >
                <ShieldAlert size={13} strokeWidth={1.5} />
                乒乓熔断
              </button>
              <button
                type="button"
                data-testid="relay-budget-btn"
                onClick={handleSimulateBudgetBreaker}
                className="inline-flex items-center gap-1 rounded-[8px] bg-[rgba(217,119,6,0.1)] px-2.5 py-1.5 text-[12px] font-medium text-[#B45309] transition hover:bg-[rgba(217,119,6,0.16)]"
              >
                <Flame size={13} strokeWidth={1.5} />
                预算熔断
              </button>
              <button
                type="button"
                data-testid="relay-reset-btn"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium text-[#52525B] transition hover:bg-black/[0.05] hover:text-[#18181B]"
              >
                <RotateCcw size={13} strokeWidth={1.5} />
                重置
              </button>
            </div>
          </div>
        </div>

        {/* Circuit Breaker Alert Banner */}
        {circuitAlert ? (
          <div
            data-testid="relay-circuit-banner"
            className="relative overflow-hidden rounded-[12px] bg-[#FEF2F4] px-4 py-3 text-[12.5px] text-[#9F1239]"
          >
            <span className="absolute top-0 bottom-0 left-0 w-[2.5px] bg-[#E11D48]" />
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle size={14} strokeWidth={1.5} />
              防失控熔断已生效：{circuitAlert.code}
            </div>
            <p className="mt-1 text-[12px] text-[#BE123C]">
              {circuitAlert.message} 母卡状态已自动置为「受阻 (blocked)」，必须由人类介入排查或重置后方可恢复。
            </p>
          </div>
        ) : null}

        {/* Main 2-column DAG Canvas + ContextPacket Inspector */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
          {/* Left: Hairline-connected 4-Stage DAG */}
          <div className="card-v2 rounded-[14px] bg-white p-5">
            {/* STAGE 0 */}
            <div className="mb-1.5 font-mono text-[10.5px] tracking-wide text-[#8E8E9A] uppercase">
              STAGE 0 · 人类发起任务合同 (depth = 0)
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode('owner')}
              className={`w-full rounded-[11px] bg-[#F8F9FB] p-3.5 text-left transition ${
                selectedNode === 'owner'
                  ? 'ring-1.5 ring-[#5B5BD6]/60 bg-white'
                  : 'hover:bg-[#F3F4F8]'
              }`}
              style={{ boxShadow: 'var(--ring-card)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <HumanBadge memberId={sourceCard.ownerId} />
                <StatePill state={nodeState('owner')} compact />
              </div>
              <div className="mt-1.5 text-[13.5px] font-semibold text-[#18181B]">
                发起母卡合同：{sourceCard.title}
              </div>
              <div className="mt-1 text-[11.5px] text-[#8E8E9A]">
                TaskContract · 白名单 {sourceCard.taskContract.writableFields.length} 字段 · 预算上限 {maxCredits} Credits
              </div>
            </button>

            {/* Hairline Connector 0 -> 1 */}
            <div className="my-2.5 flex flex-col items-center">
              <span className="h-3 w-px bg-black/[0.12]" />
              <span className="rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-[11px] text-[#71717A]">
                指派触发 · 单写锁 lease_epoch={relay.resultCard.leaseEpoch}
              </span>
              <ArrowDown size={13} strokeWidth={1.5} className="text-[#A1A1AA]" />
            </div>

            {/* STAGE 1 */}
            <div className="mb-1.5 font-mono text-[10.5px] tracking-wide text-[#8E8E9A] uppercase">
              STAGE 1 · 主协调智能体显性化拆解 (depth = 1)
            </div>
            <button
              type="button"
              data-testid="relay-node-coordinator"
              onClick={() => setSelectedNode('coordinator')}
              className={`w-full rounded-[11px] bg-white p-3.5 text-left transition ${
                selectedNode === 'coordinator'
                  ? 'ring-1.5 ring-[#5B5BD6]/60'
                  : 'hover:bg-[#FAFAFC]'
              }`}
              style={{ boxShadow: 'var(--ring-card)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <AgentBadge role="Coordinator" />
                <StatePill state={nodeState('coordinator')} compact />
              </div>
              <div className="mt-1.5 text-[13.5px] font-semibold text-[#18181B]">
                项目协调官 · 任务拆解与互斥写权限路由
              </div>
              <div className="mt-1 font-mono text-[11.5px] text-[#8E8E9A]">
                Coordinator · depth=1/3 · lease_epoch={relay.resultCard.leaseEpoch}
              </div>
            </button>

            {/* Hairline Connector 1 -> 2 */}
            <div className="my-2.5 flex flex-col items-center">
              <span className="h-3 w-px bg-black/[0.12]" />
              <span className="rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-[11px] text-[#71717A]">
                分发不可变 ContextPacket · 写入范围互斥
              </span>
              <ArrowDown size={13} strokeWidth={1.5} className="text-[#A1A1AA]" />
            </div>

            {/* STAGE 2: Specialist Parallel + Reviewer Read-only */}
            <div className="mb-1.5 font-mono text-[10.5px] tracking-wide text-[#8E8E9A] uppercase">
              STAGE 2 · Specialist 并行推进与 Reviewer 只读审校 (depth = 2)
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {(
                [
                  {
                    key: 'planner' as const,
                    role: 'Planner' as const,
                    title: '结构化计划与拆解',
                    sub: plannerCard
                      ? `产物数 ${plannerCard.artifactVersions.length} · epoch=${plannerCard.leaseEpoch}`
                      : '等待 Coordinator 拆解',
                  },
                  {
                    key: 'creator' as const,
                    role: 'Creator' as const,
                    title: '版本化交付起草 (v1/v2)',
                    sub: creatorCard
                      ? `产物数 ${creatorCard.artifactVersions.length} · epoch=${creatorCard.leaseEpoch}`
                      : '等待 Planner 输入',
                  },
                  {
                    key: 'reviewer' as const,
                    role: 'Reviewer' as const,
                    title: '只读质量审校与核验',
                    sub: reviewerCard
                      ? String(reviewerCard.fields.reviewConclusion ?? '只读审校就绪')
                      : '只读权限 · 不改原产物',
                  },
                ]
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  data-testid={`relay-node-${item.key}`}
                  onClick={() => setSelectedNode(item.key)}
                  className={`rounded-[11px] bg-white p-3 text-left transition ${
                    selectedNode === item.key
                      ? 'ring-1.5 ring-[#5B5BD6]/60'
                      : 'hover:bg-[#FAFAFC]'
                  }`}
                  style={{ boxShadow: 'var(--ring-card)' }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <AgentBadge role={item.role} compact />
                    <StatePill state={nodeState(item.key)} compact />
                  </div>
                  <div className="mt-2 text-[12.5px] font-semibold text-[#18181B]">
                    {item.title}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[11px] text-[#8E8E9A]">
                    {item.sub}
                  </div>
                </button>
              ))}
            </div>

            {/* Hairline Connector 2 -> 3 */}
            <div className="my-2.5 flex flex-col items-center">
              <span className="h-3 w-px bg-black/[0.12]" />
              <span className="rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-[11px] text-[#71717A]">
                产物引用聚合 ArtifactRef · 终局交由人类验收
              </span>
              <ArrowDown size={13} strokeWidth={1.5} className="text-[#A1A1AA]" />
            </div>

            {/* STAGE 3 */}
            <div className="mb-1.5 font-mono text-[10.5px] tracking-wide text-[#8E8E9A] uppercase">
              STAGE 3 · 母卡汇总与人类检查点闸口 (Human-in-the-loop)
            </div>
            <button
              type="button"
              data-testid="relay-node-aggregate"
              onClick={() => setSelectedNode('aggregate')}
              className={`w-full rounded-[11px] bg-white p-3.5 text-left transition ${
                selectedNode === 'aggregate'
                  ? 'ring-1.5 ring-[#5B5BD6]/60'
                  : 'hover:bg-[#FAFAFC]'
              }`}
              style={{ boxShadow: 'var(--ring-card)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AgentBadge role="Coordinator" />
                  <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(109,40,217,0.08)] px-2 py-0.5 text-[10.5px] font-medium text-[#6D28D9]">
                    <ShieldCheck size={11} strokeWidth={1.5} />
                    严禁 AI 自主完成
                  </span>
                </div>
                <StatePill state={nodeState('aggregate')} compact />
              </div>
              <div className="mt-1.5 text-[13.5px] font-semibold text-[#18181B]">
                汇总至母卡产物区，等待人类验收移入「已完成」
              </div>
              <div className="mt-1 text-[11.5px] text-[#8E8E9A]">
                已产出版本化产物 {relay.artifacts.length} 份 · 审计轨迹 {relay.traceSteps.length} 条
              </div>
            </button>
          </div>

          {/* Right: ContextPacket & Audit Stream Inspector */}
          <aside className="space-y-4">
            <div className="card-v2 rounded-[14px] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#18181B]">
                  <Sparkles size={14} strokeWidth={1.5} className="text-[#5B5BD6]" />
                  ContextPacket 检视
                </span>
                <button
                  type="button"
                  onClick={() => onOpenCard(sourceCard.id)}
                  className="inline-flex items-center gap-1 rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] font-medium text-[#52525B] hover:bg-black/[0.08] hover:text-[#18181B]"
                >
                  打开母卡
                  <ArrowUpRight size={11.5} strokeWidth={1.5} />
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between text-[11.5px]">
                <span className="text-[#52525B]">
                  选中节点：<strong className="text-[#18181B]">{inspectedPacket.title}</strong>
                </span>
                <span className="font-mono text-[11px] text-[#8E8E9A]">
                  epoch={inspectedPacket.leaseEpoch}
                </span>
              </div>

              <pre
                data-testid="context-packet-json"
                className="mt-3 max-h-[300px] overflow-auto rounded-[10px] bg-[#16181D] p-3.5 font-mono text-[11px] leading-[1.55] text-[#E4E4E7]"
              >
                {JSON.stringify(
                  {
                    packet_id: inspectedPacket.packet.id,
                    trace_id: relay.traceId,
                    lease_epoch: inspectedPacket.leaseEpoch,
                    objective: inspectedPacket.packet.objective,
                    permissions: inspectedPacket.packet.permissions,
                    budget: inspectedPacket.packet.budget,
                    inputs: inspectedPacket.packet.inputs,
                    loop_guard: circuitAlert
                      ? `TRIPPED (${circuitAlert.code})`
                      : `OK (${bounces} bounces)`,
                  },
                  null,
                  2,
                )}
              </pre>

              <div className="mt-3 rounded-[9px] bg-[#F7F8FA] p-3 text-[11.5px] leading-relaxed text-[#52525B]">
                <div className="font-semibold text-[#18181B]">防失控契约提示</div>
                <ul className="mt-1 space-y-1">
                  <li>· 交接遵循 OFFER → VALIDATE → COMMIT，确认接收再切所有权。</li>
                  <li>· 引用 ArtifactRef 替代全量聊天拷贝，压缩上下文噪音。</li>
                  <li>· Reviewer 为只读审校角色，不可覆写原产物与母卡目标。</li>
                </ul>
              </div>
            </div>

            {/* Real-time Audit Stream */}
            <div className="card-v2 rounded-[14px] bg-white p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#18181B]">
                  审计事件流（{relay.traceSteps.length}）
                </span>
                <span className="font-mono text-[10.5px] text-[#8E8E9A]">
                  stage: {relay.stage}
                </span>
              </div>
              {relay.traceSteps.length === 0 ? (
                <div className="rounded-[9px] bg-[#F7F8FA] py-4 text-center text-[11.5px] text-[#8E8E9A]">
                  点击「单步推进」或「自动演示」开始记录审计流。
                </div>
              ) : (
                <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                  {relay.traceSteps.map((step) => (
                    <div
                      key={step.id}
                      className="rounded-[8px] bg-[#F7F8FA] px-3 py-2 text-[11.5px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[#5B5BD6]">
                          {step.action}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#8E8E9A]">
                          +{step.credits}cr
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#52525B]">{step.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
