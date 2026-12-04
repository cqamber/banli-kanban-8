import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  FileText,
  GitBranch,
  Hand,
  Lock,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { BUILTIN_AGENTS } from '../../data/templates';
import { useActiveBoard, useBoardCards } from '../../store/hooks';
import {
  HUMAN_MEMBERS,
  useKanbanStore,
} from '../../store/useKanbanStore';
import type { List } from '../../types/kanban';
import {
  AgentBadge,
  ApprovalTypeLabel,
  StatePill,
} from '../common/StatePill';
import { ArtifactPanel } from './ArtifactPanel';
import { CollaborationComments } from './CollaborationComments';
import { TracePanel } from './TracePanel';

interface CardDetailDrawerProps {
  cardId: string | null;
  onClose: () => void;
  onOpenCard: (cardId: string) => void;
  onOpenRelay: (cardId: string) => void;
}

type DrawerTab = 'overview' | 'artifacts' | 'trace' | 'subcards' | 'comments';

export function CardDetailDrawer({
  cardId,
  onClose,
  onOpenCard,
  onOpenRelay,
}: CardDetailDrawerProps) {
  const card = useKanbanStore((state) => (cardId ? state.cards[cardId] : undefined));
  const activeBoard = useActiveBoard();
  const listsMap = useKanbanStore((state) => state.lists);
  const allBoardCards = useBoardCards();
  const approvals = useKanbanStore((state) => state.approvals);
  const commentsMap = useKanbanStore((state) => state.comments);
  const takeoverSnapshots = useKanbanStore((state) => state.takeoverSnapshots);

  const moveCard = useKanbanStore((state) => state.moveCard);
  const assignOwner = useKanbanStore((state) => state.assignOwner);
  const assignExecutor = useKanbanStore((state) => state.assignExecutor);
  const humanEditField = useKanbanStore((state) => state.humanEditField);
  const resolveApproval = useKanbanStore((state) => state.resolveApproval);
  const takeoverCard = useKanbanStore((state) => state.takeoverCard);
  const simulateStaleAIWrite = useKanbanStore((state) => state.simulateStaleAIWrite);
  const pushToast = useKanbanStore((state) => state.pushToast);

  const [tab, setTab] = useState<DrawerTab>('overview');
  const [progressInput, setProgressInput] = useState<string>('');
  const [summaryInput, setSummaryInput] = useState<string>('');
  const [riskInput, setRiskInput] = useState<string>('低');
  const [dueDateInput, setDueDateInput] = useState<string>('');
  const [rejectApprovalId, setRejectApprovalId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  useEffect(() => {
    if (!card) return;
    setProgressInput(String(card.fields.progress ?? 0));
    setSummaryInput(String(card.fields.latestSummary ?? ''));
    setRiskInput(String(card.fields.risk ?? '低'));
    setDueDateInput(String(card.fields.due_date ?? ''));
    setTab('overview');
  }, [card?.id]);

  // Esc key to close
  useEffect(() => {
    if (!cardId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cardId, onClose]);

  const boardLists = useMemo<List[]>(() => {
    if (!activeBoard) return [];
    return activeBoard.listIds
      .map((id) => listsMap[id])
      .filter((item): item is List => Boolean(item));
  }, [activeBoard, listsMap]);

  if (!cardId || !card || !activeBoard) return null;

  const currentList = listsMap[card.listId];
  const isInDoneList = currentList?.kind === 'done';
  const subcards = allBoardCards.filter(
    (item) => item.cardKind === 'ai_subcard' && item.parentCardId === card.id,
  );
  const cardApprovals = Object.values(approvals).filter(
    (item) => item.cardId === card.id && item.status === 'pending',
  );
  const cardComments = commentsMap[card.id] ?? [];
  const snapshot = takeoverSnapshots[card.id];
  const shortCode = card.id
    .replace(/^card_/, '')
    .replace(/_seed$/, '')
    .slice(0, 8)
    .toUpperCase();

  const handleSaveWritableField = (field: string, value: unknown, label: string) => {
    const prevEpoch = card.leaseEpoch;
    humanEditField(card.id, field, value);
    pushToast({
      tone: 'warning',
      title: `人类编辑「${label}」· leaseEpoch ${prevEpoch} → ${prevEpoch + 1}`,
      detail: '单写锁租约已递增并回收 AI 写入权，旧 Run 回写将被安全拒绝。',
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/15 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={card.title}
      data-testid="card-detail-drawer"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="panel-float flex h-full w-full max-w-[660px] flex-col bg-white"
      >
        {/* Top Metadata Header */}
        <div
          className="flex shrink-0 items-start justify-between gap-3 px-6 pt-5 pb-4"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11.5px] font-medium text-[#8E8E9A]">
                {shortCode}
              </span>
              {card.fields.priority ? (
                <span className="rounded bg-[rgba(225,29,72,0.08)] px-1.5 py-0.5 text-[11px] font-semibold text-[#BE123C]">
                  {String(card.fields.priority)}
                </span>
              ) : null}
              <select
                aria-label="切换业务列表"
                value={card.listId}
                onChange={(e) => {
                  moveCard(card.id, e.target.value);
                  pushToast({
                    tone: 'info',
                    title: `已切换列表至「${listsMap[e.target.value]?.title}」`,
                    detail: `leaseEpoch 已更新至 ${card.leaseEpoch + 1}`,
                  });
                }}
                className="rounded-md bg-black/[0.045] px-2 py-0.5 text-[11.5px] font-medium text-[#3F3F46] focus:outline-none"
              >
                {boardLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.title}
                  </option>
                ))}
              </select>
              <span
                data-testid="drawer-lease-epoch"
                className="rounded bg-[#F4F5F7] px-2 py-0.5 font-mono text-[11px] text-[#71717A]"
              >
                lease_epoch={card.leaseEpoch}
              </span>
              {card.humanTakeover ? (
                <span className="rounded-full bg-[rgba(225,29,72,0.08)] px-2 py-0.5 text-[10.5px] font-medium text-[#BE123C]">
                  人类已接管
                </span>
              ) : null}
            </div>

            <h2 className="text-[18px] leading-snug font-semibold tracking-[-0.02em] text-[#18181B]">
              {card.title}
            </h2>
          </div>

          <button
            type="button"
            data-testid="close-drawer-btn"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#8E8E9A] transition hover:bg-black/[0.05] hover:text-[#18181B]"
            aria-label="关闭抽屉 (Esc)"
          >
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>

        {/* AI State & Takeover Control Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-[#FAFAFC] px-6 py-2.5" style={{ borderBottom: '1px solid var(--hairline)' }}>
          <div className="flex items-center gap-2.5">
            <span className="text-[12px] text-[#8E8E9A]">运行态</span>
            <StatePill state={card.aiState} />
            {card.activeRunId ? (
              <span className="font-mono text-[11px] text-[#8E8E9A]">
                run:{card.activeRunId.slice(-6)}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void simulateStaleAIWrite(card.id)}
              className="rounded-[7px] bg-black/[0.045] px-2.5 py-1 text-[11.5px] font-medium text-[#52525B] transition hover:bg-black/[0.08]"
              title="模拟过期的 AI 回写，验证 Fencing Token 护栏"
            >
              验证旧租约拒写
            </button>
            <button
              type="button"
              data-testid="drawer-takeover-btn"
              onClick={() => takeoverCard(card.id)}
              className="inline-flex items-center gap-1 rounded-[7px] bg-[rgba(225,29,72,0.09)] px-2.5 py-1 text-[11.5px] font-medium text-[#BE123C] transition hover:bg-[rgba(225,29,72,0.15)]"
            >
              <Hand size={12.5} strokeWidth={1.5} />
              我来接管
            </button>
          </div>
        </div>

        {/* Owner / Executor / Approver 3-column selectors */}
        <div
          className="grid shrink-0 grid-cols-3 gap-2.5 px-6 py-3"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <label className="rounded-[9px] bg-[#F7F8FA] px-2.5 py-2">
            <span className="block text-[10.5px] text-[#8E8E9A]">Owner · 结果负责人（限人类）</span>
            <select
              value={card.ownerId}
              onChange={(e) => assignOwner(card.id, e.target.value)}
              className="mt-1 w-full bg-transparent text-[12px] font-medium text-[#18181B] focus:outline-none"
            >
              {HUMAN_MEMBERS.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}（{member.role}）
                </option>
              ))}
            </select>
          </label>

          <label className="rounded-[9px] bg-[#F7F8FA] px-2.5 py-2">
            <span className="block text-[10.5px] text-[#8E8E9A]">Executor · 当前执行者</span>
            <select
              value={card.executorId ?? ''}
              onChange={(e) => assignExecutor(card.id, e.target.value || null)}
              className="mt-1 w-full bg-transparent text-[12px] font-medium text-[#18181B] focus:outline-none"
            >
              <option value="">人类自主执行</option>
              {Object.values(BUILTIN_AGENTS).map((agent) => (
                <option key={agent.id} value={agent.id}>
                  AI · {agent.name} ({agent.role})
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-[9px] bg-[#F7F8FA] px-2.5 py-2">
            <span className="block text-[10.5px] text-[#8E8E9A]">Approver · 检查点审批人</span>
            <div className="mt-1 text-[12px] font-medium text-[#18181B]">
              {HUMAN_MEMBERS.find((m) => m.id === card.ownerId)?.name ?? '林清'}（产品负责人）
            </div>
          </div>
        </div>

        {/* Drawer Tabs */}
        <div
          className="flex shrink-0 items-center gap-5 px-6"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          {(
            [
              { id: 'overview', label: '概览与合同' },
              { id: 'artifacts', label: `产物区 (${card.artifactVersions.length})` },
              { id: 'trace', label: `执行轨迹 (${card.traceSteps.length})` },
              { id: 'subcards', label: `AI 子卡 (${subcards.length})` },
              { id: 'comments', label: `评论区 (${cardComments.length})` },
            ] as Array<{ id: DrawerTab; label: string }>
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`drawer-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`relative py-2.5 text-[12.5px] font-medium transition ${
                  active ? 'text-[#18181B]' : 'text-[#8E8E9A] hover:text-[#52525B]'
                }`}
              >
                {item.label}
                {active ? (
                  <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#18181B]" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {tab === 'overview' ? (
            <>
              {/* Inline High-Risk Approval Gate Cards */}
              {cardApprovals.map((approval) => (
                <div
                  key={approval.id}
                  className="relative overflow-hidden rounded-[12px] bg-[#FFFBF2] p-4"
                  style={{ boxShadow: '0 0 0 1px rgba(217, 119, 6, 0.18)' }}
                >
                  <span
                    className="absolute top-0 bottom-0 left-0 w-[2.5px] bg-[#D97706]"
                    aria-hidden="true"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ApprovalTypeLabel type={approval.type} />
                      <span className="text-[11px] font-medium text-[#92400E]">
                        L3 · 高风险人工检查点
                      </span>
                    </div>
                    <span className="rounded-full bg-[rgba(217,119,6,0.12)] px-2 py-0.5 text-[10.5px] font-semibold text-[#B45309]">
                      待拍板
                    </span>
                  </div>

                  <p className="mt-2 text-[13px] font-semibold text-[#18181B]">
                    {approval.reason}
                  </p>
                  <div className="mt-2 rounded-[8px] bg-white/80 px-3 py-2 font-mono text-[11px] text-[#52525B]">
                    <div>sha256: {approval.payloadDigest.slice(0, 28)}...</div>
                    <div className="mt-1 truncate">
                      action: {JSON.stringify(approval.proposedAction)}
                    </div>
                  </div>

                  {rejectApprovalId === approval.id ? (
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="填写驳回修改意见..."
                        className="flex-1 rounded-[7px] bg-white px-2.5 py-1.5 text-[12px] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void resolveApproval(
                            approval.id,
                            'reject',
                            'human_owner',
                            rejectNote.trim() || '请按验收标准修订后重提',
                          );
                          setRejectApprovalId(null);
                          setRejectNote('');
                        }}
                        className="rounded-[7px] bg-[#B45309] px-3 py-1.5 text-[12px] font-medium text-white"
                      >
                        提交驳回
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void resolveApproval(approval.id, 'approve', 'human_owner')
                        }
                        className="inline-flex items-center gap-1 rounded-[7px] bg-[#047857] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#065F46]"
                      >
                        <Check size={13} strokeWidth={1.7} />
                        一键批准
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectApprovalId(approval.id)}
                        className="inline-flex items-center gap-1 rounded-[7px] bg-white px-3 py-1.5 text-[12px] font-medium text-[#92400E] pill-shadow hover:bg-[#FEF3C7]"
                      >
                        <RotateCcw size={12.5} strokeWidth={1.5} />
                        驳回重试
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void resolveApproval(approval.id, 'takeover', 'human_owner')
                        }
                        className="inline-flex items-center gap-1 rounded-[7px] bg-[rgba(225,29,72,0.09)] px-3 py-1.5 text-[12px] font-medium text-[#BE123C] hover:bg-[rgba(225,29,72,0.15)]"
                      >
                        <Hand size={12.5} strokeWidth={1.5} />
                        接管并生成快照
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* Human Takeover Snapshot Panel */}
              {snapshot ? (
                <div
                  data-testid="takeover-snapshot-card"
                  className="rounded-[12px] bg-[#FEF2F4] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#9F1239]">
                      <ShieldAlert size={14} strokeWidth={1.5} />
                      人工接管交接快照（TakeoverSnapshot）
                    </span>
                    <span className="font-mono text-[11px] text-[#BE123C]">
                      frozen_epoch={snapshot.frozenLeaseEpoch}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px] text-[#3F3F46]">
                    <div className="rounded-[8px] bg-white/80 px-2.5 py-1.5">
                      <span className="text-[#8E8E9A]">原 Run ID：</span>
                      <span className="font-mono">{snapshot.previousRunId ?? 'none'}</span>
                    </div>
                    <div className="rounded-[8px] bg-white/80 px-2.5 py-1.5">
                      <span className="text-[#8E8E9A]">已消耗 Credits：</span>
                      <span className="font-mono">{snapshot.spentCredits}</span>
                    </div>
                  </div>
                  <p className="mt-2 text-[12px] text-[#52525B]">
                    <span className="font-medium text-[#18181B]">建议下一步：</span>
                    {snapshot.nextStep}
                  </p>
                </div>
              ) : null}

              {/* Task Contract Section */}
              <section className="rounded-[12px] bg-[#F7F8FA] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#18181B]">
                    <FileText size={14} strokeWidth={1.5} className="text-[#52525B]" />
                    任务合同描述（TaskContract）
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] text-[#71717A]">
                    <Lock size={10.5} strokeWidth={1.5} />
                    修改目标需审批
                  </span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#3F3F46]">
                  {card.description || card.taskContract.objective}
                </p>

                <div className="mt-3">
                  <div className="text-[11.5px] font-semibold text-[#18181B]">
                    可验证验收标准
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {card.taskContract.doneCriteria.map((criterion, idx) => (
                      <li
                        key={idx}
                        className="flex items-center gap-2 text-[12px] text-[#52525B]"
                      >
                        <CheckCircle2 size={12.5} strokeWidth={1.5} className="text-[#047857]" />
                        {criterion}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Writable Fields Whitelist & Live Human Editing */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#18181B]">
                    <Sparkles size={14} strokeWidth={1.5} className="text-[#5B5BD6]" />
                    自定义字段 · AI 可写白名单
                  </span>
                  <span className="text-[11px] text-[#8E8E9A]">
                    人类编辑 AI 可写字段将实时递增 leaseEpoch
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Human-locked Due Date */}
                  <div className="rounded-[10px] bg-[#F7F8FA] p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-[#8E8E9A]">目标日期</span>
                      <span className="inline-flex items-center gap-1 rounded bg-black/[0.05] px-1.5 py-0.5 text-[10px] text-[#71717A]">
                        <Lock size={9.5} strokeWidth={1.5} />
                        人类锁定
                      </span>
                    </div>
                    <input
                      type="date"
                      value={dueDateInput}
                      onChange={(e) => {
                        setDueDateInput(e.target.value);
                        handleSaveWritableField('fields.due_date', e.target.value, '目标日期');
                      }}
                      className="w-full rounded-[7px] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#18181B] focus:outline-none"
                    />
                  </div>

                  {/* AI-writable Progress */}
                  <div className="rounded-[10px] bg-[#F7F8FA] p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-[#8E8E9A]">完成进度 (%)</span>
                      <span className="inline-flex items-center gap-1 rounded bg-[rgba(91,91,214,0.09)] px-1.5 py-0.5 text-[10px] font-medium text-[#5B5BD6]">
                        <Sparkles size={9.5} strokeWidth={1.5} />
                        AI 可写
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        data-testid="edit-progress-input"
                        value={progressInput}
                        onChange={(e) => setProgressInput(e.target.value)}
                        className="w-full rounded-[7px] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#18181B] focus:outline-none"
                      />
                      <button
                        type="button"
                        data-testid="save-progress-btn"
                        onClick={() =>
                          handleSaveWritableField(
                            'fields.progress',
                            Math.max(0, Math.min(100, Number(progressInput) || 0)),
                            '完成进度',
                          )
                        }
                        className="shrink-0 rounded-[7px] bg-[#1F2329] px-2.5 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#323741]"
                      >
                        保存
                      </button>
                    </div>
                  </div>

                  {/* AI-writable Risk */}
                  <div className="rounded-[10px] bg-[#F7F8FA] p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-[#8E8E9A]">风险等级</span>
                      <span className="inline-flex items-center gap-1 rounded bg-[rgba(91,91,214,0.09)] px-1.5 py-0.5 text-[10px] font-medium text-[#5B5BD6]">
                        <Sparkles size={9.5} strokeWidth={1.5} />
                        AI 可写
                      </span>
                    </div>
                    <select
                      value={riskInput}
                      onChange={(e) => {
                        setRiskInput(e.target.value);
                        handleSaveWritableField('fields.risk', e.target.value, '风险等级');
                      }}
                      className="w-full rounded-[7px] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#18181B] focus:outline-none"
                    >
                      <option value="低">低</option>
                      <option value="中">中</option>
                      <option value="高">高</option>
                    </select>
                  </div>

                  {/* AI-writable Latest Summary */}
                  <div className="rounded-[10px] bg-[#F7F8FA] p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-[#8E8E9A]">最新进展摘要</span>
                      <span className="inline-flex items-center gap-1 rounded bg-[rgba(91,91,214,0.09)] px-1.5 py-0.5 text-[10px] font-medium text-[#5B5BD6]">
                        <Sparkles size={9.5} strokeWidth={1.5} />
                        AI 可写
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={summaryInput}
                        onChange={(e) => setSummaryInput(e.target.value)}
                        placeholder="更新一行摘要..."
                        className="w-full rounded-[7px] bg-white px-2.5 py-1.5 text-[12px] text-[#18181B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveWritableField(
                            'fields.latestSummary',
                            summaryInput,
                            '最新进展摘要',
                          )
                        }
                        className="shrink-0 rounded-[7px] bg-[#1F2329] px-2.5 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#323741]"
                      >
                        保存
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Default-collapsed Trace preview inside Overview too */}
              <TracePanel steps={card.traceSteps} />
            </>
          ) : null}

          {tab === 'artifacts' ? (
            <ArtifactPanel card={card} isInDoneList={isInDoneList} />
          ) : null}

          {tab === 'trace' ? <TracePanel steps={card.traceSteps} /> : null}

          {tab === 'subcards' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#18181B]">
                  已拆解的 AI 协作子卡（{subcards.length}）
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRelay(card.id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-[rgba(91,91,214,0.09)] px-3 py-1.5 text-[12px] font-medium text-[#5B5BD6] hover:bg-[rgba(91,91,214,0.15)]"
                >
                  <GitBranch size={13} strokeWidth={1.5} />
                  打开 DAG 接力链路视图
                </button>
              </div>
              {subcards.length === 0 ? (
                <div className="rounded-[12px] bg-[#F7F7F9] py-8 text-center text-[12px] text-[#8E8E9A]">
                  当前卡片尚未拆解 AI 子卡。可前往「AI 协作链路」视图运行 Coordinator 拆解演示。
                </div>
              ) : (
                subcards.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onOpenCard(sub.id)}
                    className="card-v2 flex w-full items-center justify-between rounded-[11px] bg-white p-3.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#18181B]">
                        {sub.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <AgentBadge agentId={sub.executorId} compact />
                        <span className="text-[11.5px] text-[#8E8E9A]">
                          进度 {Number(sub.fields.progress ?? 0)}%
                        </span>
                      </div>
                    </div>
                    <StatePill state={sub.aiState} compact />
                  </button>
                ))
              )}
            </div>
          ) : null}

          {tab === 'comments' ? (
            <CollaborationComments
              card={card}
              onTakeover={() => {
                takeoverCard(card.id);
                setTab('overview');
              }}
            />
          ) : null}
        </div>
      </aside>
    </div>
  );
}
