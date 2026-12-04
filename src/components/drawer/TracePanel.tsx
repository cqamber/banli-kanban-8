import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coins,
  Cpu,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { TraceStep } from '../../types/kanban';
import { AgentBadge } from '../common/StatePill';

interface TracePanelProps {
  steps: TraceStep[];
}

export function TracePanel({ steps }: TracePanelProps) {
  // Default collapsed per CUTE-16 requirement
  const [expanded, setExpanded] = useState(false);

  const totalCredits = steps.reduce((sum, step) => sum + step.credits, 0);

  if (steps.length === 0) {
    return (
      <div className="rounded-[12px] bg-[#F7F7F9] px-5 py-8 text-center">
        <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#8E8E9A] pill-shadow">
          <Cpu size={16} strokeWidth={1.5} />
        </div>
        <div className="text-[13px] font-medium text-[#18181B]">暂无 AI 执行轨迹</div>
        <p className="mt-1 text-[12px] text-[#8E8E9A]">
          指派智能体或评论区 @智能体 推进后，思考摘要、工具调用与权限校验将记录于此。
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[12px] bg-[#F7F8FA] p-3" data-testid="trace-panel">
      <button
        type="button"
        data-testid="toggle-trace-expand"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-[9px] bg-white px-3.5 py-2.5 text-left transition hover:bg-[#FAFAFC] pill-shadow"
      >
        <div className="flex items-center gap-2">
          {expanded ? (
            <ChevronDown size={14} strokeWidth={1.5} className="text-[#52525B]" />
          ) : (
            <ChevronRight size={14} strokeWidth={1.5} className="text-[#52525B]" />
          )}
          <Cpu size={14} strokeWidth={1.5} className="text-[#5B5BD6]" />
          <span className="text-[12.5px] font-semibold text-[#18181B]">
            AI 执行轨迹（{steps.length} 步）
          </span>
          <span className="rounded-full bg-[rgba(91,91,214,0.08)] px-2 py-0.5 text-[11px] font-medium text-[#5B5BD6]">
            {expanded ? '点击收起' : '默认折叠 · 点击展开'}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-[#52525B]">
          <Coins size={12} strokeWidth={1.5} className="text-[#8E8E9A]" />
          {totalCredits} Credits
        </span>
      </button>

      {expanded ? (
        <div className="mt-3 space-y-2.5" data-testid="trace-steps-list">
          {steps.map((step, index) => {
            const statusIcon =
              step.status === 'succeeded' ? (
                <CheckCircle2 size={13.5} strokeWidth={1.5} className="text-[#047857]" />
              ) : step.status === 'blocked' ? (
                <ShieldAlert size={13.5} strokeWidth={1.5} className="text-[#B45309]" />
              ) : (
                <XCircle size={13.5} strokeWidth={1.5} className="text-[#BE123C]" />
              );

            const permLabel =
              step.permissionDecision === 'allowed'
                ? { text: '白名单放行', cls: 'bg-[rgba(5,150,105,0.09)] text-[#047857]' }
                : step.permissionDecision === 'approval_required'
                  ? { text: '需人工拍板', cls: 'bg-[rgba(217,119,6,0.1)] text-[#B45309]' }
                  : { text: '越权拦截', cls: 'bg-[rgba(225,29,72,0.09)] text-[#BE123C]' };

            return (
              <div
                key={step.id}
                className="rounded-[10px] bg-white p-3.5"
                style={{ boxShadow: 'var(--ring-card)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#8E8E9A]">
                      #{index + 1}
                    </span>
                    {statusIcon}
                    <span className="inline-flex items-center gap-1 rounded bg-black/[0.045] px-1.5 py-0.5 font-mono text-[11px] text-[#18181B]">
                      <Terminal size={10.5} strokeWidth={1.5} className="text-[#5B5BD6]" />
                      {step.toolName ?? step.action}
                    </span>
                    <AgentBadge agentId={step.agentId} compact />
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${permLabel.cls}`}
                    >
                      <ShieldCheck size={10.5} strokeWidth={1.5} />
                      {permLabel.text}
                    </span>
                    <span className="font-mono text-[11px] text-[#8E8E9A]">
                      epoch={step.leaseEpoch} · {step.credits} cr
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-[12.5px] leading-relaxed text-[#3F3F46]">
                  {step.summary}
                </p>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
