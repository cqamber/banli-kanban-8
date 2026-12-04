import { Sparkles } from 'lucide-react';
import { BUILTIN_AGENTS } from '../../data/templates';
import { HUMAN_MEMBERS } from '../../store/useKanbanStore';
import type { AIRunState, AgentMember, AgentRole } from '../../types/kanban';

export interface StateMeta {
  label: string;
  fg: string;
  bg: string;
  dot: string;
  pulse?: boolean;
  accentBar?: string;
}

export const AI_STATE_META: Record<AIRunState, StateMeta> = {
  idle: {
    label: '待开始',
    fg: '#64748B',
    bg: 'rgba(100, 116, 139, 0.09)',
    dot: '#94A3B8',
  },
  running: {
    label: '执行中',
    fg: '#2563EB',
    bg: 'rgba(37, 99, 235, 0.09)',
    dot: '#3B82F6',
    pulse: true,
  },
  waiting_input: {
    label: '等待输入',
    fg: '#0E7490',
    bg: 'rgba(8, 145, 178, 0.09)',
    dot: '#06B6D4',
  },
  waiting_approval: {
    label: '待确认',
    fg: '#B45309',
    bg: 'rgba(217, 119, 6, 0.10)',
    dot: '#D97706',
    accentBar: 'rgba(217, 119, 6, 0.68)',
  },
  blocked: {
    label: '受阻',
    fg: '#BE123C',
    bg: 'rgba(225, 29, 72, 0.09)',
    dot: '#E11D48',
    accentBar: 'rgba(225, 29, 72, 0.68)',
  },
  ready_for_review: {
    label: '待验收',
    fg: '#6D28D9',
    bg: 'rgba(109, 40, 217, 0.09)',
    dot: '#7C3AED',
  },
};

export function StatePill({
  state,
  compact = false,
}: {
  state: AIRunState;
  compact?: boolean;
}) {
  const meta = AI_STATE_META[state];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-[3px] text-[11.5px]'
      }`}
      style={{ color: meta.fg, background: meta.bg }}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.pulse ? 'animate-pulse-dot' : ''}`}
        style={{ background: meta.dot }}
      />
      {meta.label}
    </span>
  );
}

export function findAgentById(id: string | null | undefined): AgentMember | undefined {
  if (!id) return undefined;
  return Object.values(BUILTIN_AGENTS).find((agent) => agent.id === id);
}

export function findHumanById(id: string | null | undefined) {
  return HUMAN_MEMBERS.find((member) => member.id === id) ?? HUMAN_MEMBERS[0]!;
}

export function AgentBadge({
  agentId,
  role,
  compact = false,
}: {
  agentId?: string | null;
  role?: AgentRole;
  compact?: boolean;
}) {
  const agent = role ? BUILTIN_AGENTS[role] : findAgentById(agentId);
  if (!agent) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-[11.5px]'
      }`}
      style={{
        background: 'rgba(91, 91, 214, 0.085)',
        color: '#4C4CC4',
      }}
      title={`${agent.name} (${agent.role})`}
    >
      <Sparkles size={11} strokeWidth={1.5} />
      <span>{agent.name}</span>
      {!compact && <span className="text-[10.5px] opacity-70">{agent.role}</span>}
    </span>
  );
}

export function HumanBadge({
  memberId,
  prefix,
}: {
  memberId: string;
  prefix?: string;
}) {
  const member = findHumanById(memberId);
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#52525B] whitespace-nowrap">
      <span
        className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] font-semibold text-white"
        style={{ background: member.color }}
      >
        {member.initials}
      </span>
      <span>
        {prefix ? <span className="text-[#8E8E9A] mr-0.5">{prefix}</span> : null}
        {member.name}
      </span>
    </span>
  );
}

export function ApprovalTypeLabel({ type }: { type: string }) {
  const map: Record<string, { label: string; tone: string }> = {
    move_to_done: { label: '移入已完成', tone: 'text-[#B45309] bg-[rgba(217,119,6,0.1)]' },
    modify_goal: { label: '修改母卡目标', tone: 'text-[#6D28D9] bg-[rgba(109,40,217,0.09)]' },
    external_send: { label: '外发 IM 通知', tone: 'text-[#BE123C] bg-[rgba(225,29,72,0.09)]' },
    budget_override: { label: '预算超限覆盖', tone: 'text-[#BE123C] bg-[rgba(225,29,72,0.09)]' },
    unauthorized_field: { label: '越权字段写入', tone: 'text-[#B45309] bg-[rgba(217,119,6,0.1)]' },
    high_risk: { label: '高风险动作', tone: 'text-[#B45309] bg-[rgba(217,119,6,0.1)]' },
  };
  const item = map[type] ?? { label: type, tone: 'text-[#52525B] bg-black/5' };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${item.tone}`}>
      {item.label}
    </span>
  );
}
