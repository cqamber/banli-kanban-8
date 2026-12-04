import { useState, type FormEvent } from 'react';
import {
  Hand,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { BUILTIN_AGENTS } from '../../data/templates';
import {
  HUMAN_MEMBERS,
  useKanbanStore,
} from '../../store/useKanbanStore';
import { AGENT_ROLES, type AgentRole, type Card } from '../../types/kanban';
import { AgentBadge } from '../common/StatePill';

interface CollaborationCommentsProps {
  card: Card;
  onTakeover: () => void;
}

export function CollaborationComments({
  card,
  onTakeover,
}: CollaborationCommentsProps) {
  const commentsMap = useKanbanStore((state) => state.comments);
  const addCommentAndMention = useKanbanStore((state) => state.addCommentAndMention);
  const triggerHighRiskRequest = useKanbanStore((state) => state.triggerHighRiskRequest);

  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const comments = commentsMap[card.id] ?? [];

  const insertMention = (role: AgentRole) => {
    const prefix = `@${role} `;
    setDraft((prev) => (prev.startsWith(prefix) ? prev : `${prefix}${prev}`));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || submitting) return;
    setSubmitting(true);
    try {
      const text = draft.trim();
      setDraft('');
      await addCommentAndMention(card.id, text, HUMAN_MEMBERS[0]!.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="comments-panel">
      {/* Quick High-Risk & Takeover Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[#F7F8FA] px-3 py-2">
        <span className="text-[11.5px] text-[#52525B]">人机协同快捷操作</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              void triggerHighRiskRequest(
                card.id,
                'external_send',
                '请求向外部飞书发布群发送本卡片最新进展摘要（需人类审批）。',
                {
                  action: 'external_send',
                  cardId: card.id,
                  channel: '飞书 #项目协作群',
                },
              )
            }
            className="inline-flex items-center gap-1 rounded-[7px] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#B45309] pill-shadow hover:bg-[#FFFBF2]"
          >
            <ShieldAlert size={12} strokeWidth={1.5} />
            模拟外发审批
          </button>
          <button
            type="button"
            onClick={onTakeover}
            className="inline-flex items-center gap-1 rounded-[7px] bg-[rgba(225,29,72,0.08)] px-2.5 py-1 text-[11.5px] font-medium text-[#BE123C] hover:bg-[rgba(225,29,72,0.14)]"
          >
            <Hand size={12} strokeWidth={1.5} />
            一键接管
          </button>
        </div>
      </div>

      {/* Comment Thread */}
      <div className="space-y-2.5">
        {comments.length === 0 ? (
          <div className="rounded-[10px] bg-[#F7F7F9] py-6 text-center text-[12px] text-[#8E8E9A]">
            暂无评论，试试输入 @Creator 或 @Reviewer 驱动智能体推进任务。
          </div>
        ) : (
          comments.map((comment) => {
            const isAgent = comment.authorType === 'agent';
            return (
              <div
                key={comment.id}
                className={`rounded-[11px] p-3.5 ${
                  isAgent ? 'bg-[rgba(91,91,214,0.045)]' : 'bg-[#F7F7F9]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isAgent ? (
                      <AgentBadge agentId={comment.authorId} role={comment.role} compact />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#18181B]">
                        <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#0f766e] text-[10px] text-white">
                          {comment.authorName.slice(0, 1)}
                        </span>
                        {comment.authorName}
                      </span>
                    )}
                    {comment.mode ? (
                      <span className="rounded bg-black/[0.045] px-1.5 py-0.5 text-[10px] text-[#8E8E9A]">
                        {comment.mode === 'byok' ? 'BYOK 模型' : '仿真引擎'}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-[#8E8E9A]">
                    {comment.createdAt.slice(11, 16)}
                  </span>
                </div>
                <div className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#27272A]">
                  {comment.content}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Composer with @Role Mentions */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[12px] bg-[#F7F8FA] p-3"
      >
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8E8E9A]">点选 @唤醒智能体：</span>
          {AGENT_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => insertMention(role)}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#5B5BD6] pill-shadow transition hover:bg-[rgba(91,91,214,0.08)]"
            >
              <Sparkles size={10} strokeWidth={1.5} />@{role}
              <span className="text-[#8E8E9A] font-normal">
                {BUILTIN_AGENTS[role].name}
              </span>
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          data-testid="comment-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="输入协作意见，或 @Creator 生成新版本产物、@Reviewer 执行只读审校..."
          className="w-full resize-none rounded-[9px] bg-white px-3 py-2 text-[12.5px] text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-1 focus:ring-[#5B5BD6]/35"
        />

        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-[#8E8E9A]">
            支持 BYOK 真实模型或零配置本地仿真推进
          </span>
          <button
            type="submit"
            data-testid="send-comment-btn"
            disabled={submitting || !draft.trim()}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#5B5BD6] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#4C4CC4] disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 size={13} strokeWidth={1.5} className="animate-spin" />
            ) : (
              <Send size={13} strokeWidth={1.5} />
            )}
            <span>{submitting ? '智能体处理中...' : '发送并触发'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
