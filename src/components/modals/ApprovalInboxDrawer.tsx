import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle2,
  Hand,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { usePendingApprovals } from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import { AgentBadge, ApprovalTypeLabel } from '../common/StatePill';

interface ApprovalInboxDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenCard: (cardId: string) => void;
}

export function ApprovalInboxDrawer({
  open,
  onClose,
  onOpenCard,
}: ApprovalInboxDrawerProps) {
  const activeBoardId = useKanbanStore((state) => state.activeBoardId);
  const approvalsMap = useKanbanStore((state) => state.approvals);
  const cardsMap = useKanbanStore((state) => state.cards);
  const pendingApprovals = usePendingApprovals();
  const resolveApproval = useKanbanStore((state) => state.resolveApproval);

  const [tab, setTab] = useState<'pending' | 'resolved'>('pending');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resolvedApprovals = Object.values(approvalsMap)
    .filter((item) => item.boardId === activeBoardId && item.status !== 'pending')
    .sort((a, b) => (b.resolvedAt ?? b.createdAt).localeCompare(a.resolvedAt ?? a.createdAt));

  const items = tab === 'pending' ? pendingApprovals : resolvedApprovals;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/15 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="待我拍板收件箱"
      data-testid="approval-inbox-drawer"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="panel-float flex h-full w-full max-w-[540px] flex-col bg-white"
      >
        <div
          className="flex shrink-0 items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[rgba(217,119,6,0.1)] text-[#B45309]">
              <Bell size={16} strokeWidth={1.5} />
            </div>
            <div>
              <h2 className="text-[15.5px] font-semibold text-[#18181B]">
                待我拍板 · 人类检查点
              </h2>
              <p className="text-[11.5px] text-[#8E8E9A]">
                仅汇总改目标 / 移入已完成 / 外发 IM 等高风险动作，彻底消除低价值噪音
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-approvals-btn"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#8E8E9A] hover:bg-black/[0.05] hover:text-[#18181B]"
            aria-label="关闭待我拍板"
          >
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>

        {/* Sub-tabs */}
        <div
          className="flex shrink-0 items-center gap-4 px-6"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`relative py-2.5 text-[12.5px] font-medium ${
              tab === 'pending' ? 'text-[#18181B]' : 'text-[#8E8E9A]'
            }`}
          >
            待拍板 ({pendingApprovals.length})
            {tab === 'pending' ? (
              <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#18181B]" />
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setTab('resolved')}
            className={`relative py-2.5 text-[12.5px] font-medium ${
              tab === 'resolved' ? 'text-[#18181B]' : 'text-[#8E8E9A]'
            }`}
          >
            已处理记录 ({resolvedApprovals.length})
            {tab === 'resolved' ? (
              <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#18181B]" />
            ) : null}
          </button>
        </div>

        {/* Approval List */}
        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {items.length === 0 ? (
            <div className="rounded-[12px] bg-[#F7F8FA] py-12 text-center">
              <CheckCircle2
                size={24}
                strokeWidth={1.5}
                className="mx-auto text-[#047857]"
              />
              <div className="mt-2 text-[13.5px] font-semibold text-[#18181B]">
                {tab === 'pending' ? '所有高风险检查点均已拍板' : '暂无已处理审批记录'}
              </div>
              <p className="mt-1 text-[12px] text-[#8E8E9A]">
                AI 智能体将在授权白名单内安静推进任务。
              </p>
            </div>
          ) : (
            items.map((item) => {
              const card = cardsMap[item.cardId];
              const isPending = item.status === 'pending';
              return (
                <article
                  key={item.id}
                  data-testid={`approval-item-${item.id}`}
                  className="card-v2 relative overflow-hidden rounded-[12px] bg-white p-4"
                >
                  {isPending ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 left-0 w-[2.5px] bg-[#D97706]"
                    />
                  ) : null}

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ApprovalTypeLabel type={item.type} />
                      <AgentBadge agentId={item.requestedBy} compact />
                    </div>
                    {card ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCard(card.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-black/[0.04] px-2 py-0.5 text-[11px] font-medium text-[#52525B] hover:bg-black/[0.08] hover:text-[#18181B]"
                      >
                        查看卡片
                        <ArrowUpRight size={11} strokeWidth={1.5} />
                      </button>
                    ) : null}
                  </div>

                  {card ? (
                    <div className="mt-2 text-[13px] font-semibold text-[#18181B]">
                      {card.title}
                    </div>
                  ) : null}
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#52525B]">
                    {item.reason}
                  </p>

                  {/* Digest & Field Integrity Box */}
                  <div className="mt-2.5 rounded-[8px] bg-[#F7F8FA] px-3 py-2 text-[11px] text-[#52525B]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-medium text-[#047857]">
                        <ShieldCheck size={12} strokeWidth={1.5} />
                        SHA-256 防 TOCTOU 摘要已锁定
                      </span>
                      <span className="font-mono text-[#8E8E9A]">
                        rev={item.targetCardRevision}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-mono text-[10.5px] text-[#8E8E9A]">
                      {item.payloadDigest}
                    </div>
                  </div>

                  {/* Pending Actions */}
                  {isPending ? (
                    rejectingId === item.id ? (
                      <div className="mt-3 flex gap-2">
                        <input
                          type="text"
                          autoFocus
                          data-testid={`reject-input-${item.id}`}
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="输入驳回原因与修改意见..."
                          className="flex-1 rounded-[7px] bg-[#F7F8FA] px-2.5 py-1.5 text-[12px] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#B45309]/40"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void resolveApproval(
                              item.id,
                              'reject',
                              'human_owner',
                              rejectReason.trim() || '请按验收标准修订',
                            );
                            setRejectingId(null);
                            setRejectReason('');
                          }}
                          className="rounded-[7px] bg-[#B45309] px-3 py-1.5 text-[12px] font-medium text-white"
                        >
                          确认驳回
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid={`approve-btn-${item.id}`}
                          onClick={() =>
                            void resolveApproval(item.id, 'approve', 'human_owner')
                          }
                          className="inline-flex items-center gap-1 rounded-[7px] bg-[#047857] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#065F46]"
                        >
                          <Check size={13} strokeWidth={1.7} />
                          批准
                        </button>
                        <button
                          type="button"
                          data-testid={`reject-btn-${item.id}`}
                          onClick={() => setRejectingId(item.id)}
                          className="inline-flex items-center gap-1 rounded-[7px] bg-black/[0.045] px-3 py-1.5 text-[12px] font-medium text-[#52525B] hover:bg-black/[0.08] hover:text-[#18181B]"
                        >
                          <RotateCcw size={12.5} strokeWidth={1.5} />
                          驳回并附说明
                        </button>
                        <button
                          type="button"
                          data-testid={`takeover-btn-${item.id}`}
                          onClick={() =>
                            void resolveApproval(item.id, 'takeover', 'human_owner')
                          }
                          className="inline-flex items-center gap-1 rounded-[7px] bg-[rgba(225,29,72,0.09)] px-3 py-1.5 text-[12px] font-medium text-[#BE123C] hover:bg-[rgba(225,29,72,0.15)]"
                        >
                          <Hand size={12.5} strokeWidth={1.5} />
                          人工接管
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            item.status === 'approved'
                              ? 'bg-[rgba(5,150,105,0.09)] text-[#047857]'
                              : item.status === 'taken_over'
                                ? 'bg-[rgba(225,29,72,0.09)] text-[#BE123C]'
                                : 'bg-black/[0.05] text-[#52525B]'
                          }`}
                        >
                          {item.status === 'approved'
                            ? '已批准放行'
                            : item.status === 'taken_over'
                              ? '已人工接管'
                              : '已驳回重试'}
                        </span>
                        {item.resolutionComment ? (
                          <span className="text-[#8E8E9A]">{item.resolutionComment}</span>
                        ) : null}
                      </div>

                      {item.takeoverSnapshot ? (
                        <div
                          data-testid={`inbox-snapshot-${item.id}`}
                          className="rounded-[9px] bg-[#FEF2F4] p-3 text-[11.5px] text-[#9F1239]"
                        >
                          <div className="font-semibold">
                            交接快照 · frozen_epoch={item.takeoverSnapshot.frozenLeaseEpoch}
                          </div>
                          <div className="mt-1 text-[#52525B]">
                            下一步：{item.takeoverSnapshot.nextStep}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
