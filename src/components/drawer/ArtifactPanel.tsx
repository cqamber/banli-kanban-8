import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Link2,
  RotateCcw,
} from 'lucide-react';
import { useKanbanStore } from '../../store/useKanbanStore';
import type { Card } from '../../types/kanban';
import { AgentBadge } from '../common/StatePill';

interface ArtifactPanelProps {
  card: Card;
  isInDoneList: boolean;
}

function renderMarkdownBlocks(content: string) {
  const lines = content.split('\n');
  return lines.map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={index} className="h-2" />;
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h5 key={index} className="mt-3 mb-1 text-[13px] font-semibold text-[#18181B]">
          {trimmed.slice(3)}
        </h5>
      );
    }
    if (trimmed.startsWith('# ')) {
      return (
        <h4 key={index} className="mt-1 mb-2 text-[14.5px] font-semibold text-[#18181B]">
          {trimmed.slice(2)}
        </h4>
      );
    }
    if (trimmed.startsWith('- ') || /^\d+\.\s/.test(trimmed)) {
      const bulletText = trimmed.startsWith('- ') ? trimmed.slice(2) : trimmed;
      return (
        <div key={index} className="flex items-start gap-2 pl-1 text-[12.5px] leading-[1.6] text-[#3F3F46]">
          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#8E8E9A]" />
          <span>{bulletText.replace(/\*\*/g, '')}</span>
        </div>
      );
    }
    return (
      <p key={index} className="text-[12.5px] leading-[1.65] text-[#3F3F46]">
        {trimmed.replace(/\*\*/g, '')}
      </p>
    );
  });
}

export function ArtifactPanel({ card, isInDoneList }: ArtifactPanelProps) {
  const acceptCardToDone = useKanbanStore((state) => state.acceptCardToDone);
  const rejectCardArtifact = useKanbanStore((state) => state.rejectCardArtifact);

  const sortedVersions = [...card.artifactVersions].sort((a, b) => b.version - a.version);
  const [selectedId, setSelectedId] = useState<string>(sortedVersions[0]?.id ?? '');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    if (!sortedVersions.some((item) => item.id === selectedId)) {
      setSelectedId(sortedVersions[0]?.id ?? '');
    }
  }, [selectedId, sortedVersions]);

  const activeArtifact =
    sortedVersions.find((item) => item.id === selectedId) ?? sortedVersions[0];

  if (sortedVersions.length === 0) {
    return (
      <div className="rounded-[12px] bg-[#F7F7F9] px-5 py-10 text-center">
        <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#8E8E9A] pill-shadow">
          <FileText size={17} strokeWidth={1.5} />
        </div>
        <div className="text-[13px] font-medium text-[#18181B]">暂无版本化产物</div>
        <p className="mt-1 text-[12px] text-[#8E8E9A]">
          可在「评论区」中 @Creator 或 @Planner 触发生成，或在「AI 协作链路」中运行接力演示。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="artifact-panel">
      {/* Version Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {sortedVersions.map((ver) => {
            const active = ver.id === activeArtifact?.id;
            return (
              <button
                key={ver.id}
                type="button"
                data-testid={`artifact-version-btn-v${ver.version}`}
                onClick={() => setSelectedId(ver.id)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[12px] font-medium transition ${
                  active
                    ? 'bg-[#5B5BD6] text-white'
                    : 'bg-black/[0.045] text-[#52525B] hover:bg-black/[0.08]'
                }`}
              >
                <FileText size={12} strokeWidth={1.5} />
                <span>v{ver.version}</span>
                {ver.version === sortedVersions[0]?.version ? (
                  <span
                    className={`rounded px-1 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-black/[0.06] text-[#52525B]'
                    }`}
                  >
                    最新
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Human Acceptance Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="reject-artifact-btn"
            onClick={() => setRejectOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-black/[0.045] px-3 py-1.5 text-[12px] font-medium text-[#52525B] transition hover:bg-black/[0.08] hover:text-[#18181B]"
          >
            <RotateCcw size={13} strokeWidth={1.5} />
            打回重试
          </button>
          <button
            type="button"
            data-testid="accept-to-done-btn"
            disabled={isInDoneList}
            onClick={() => void acceptCardToDone(card.id)}
            className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-medium text-white transition ${
              isInDoneList
                ? 'cursor-not-allowed bg-[#047857]/50'
                : 'bg-[#047857] hover:bg-[#065F46]'
            }`}
          >
            <CheckCircle2 size={13} strokeWidth={1.5} />
            {isInDoneList ? '已验收完成' : '人工验收移入已完成'}
          </button>
        </div>
      </div>

      {/* Reject Reason Box */}
      {rejectOpen ? (
        <div className="rounded-[10px] bg-[#FDF7EE] p-3">
          <div className="text-[12px] font-medium text-[#92400E]">填写打回修改说明</div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="例如：补充老看板一键回滚的异常兜底说明..."
              className="flex-1 rounded-[7px] bg-white px-2.5 py-1.5 text-[12px] focus:outline-none focus:ring-1 focus:ring-[#B45309]/40"
            />
            <button
              type="button"
              onClick={() => {
                rejectCardArtifact(card.id, rejectReason.trim());
                setRejectReason('');
                setRejectOpen(false);
              }}
              className="rounded-[7px] bg-[#B45309] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#92400E]"
            >
              确认打回
            </button>
          </div>
        </div>
      ) : null}

      {/* Artifact Document Surface */}
      {activeArtifact ? (
        <div className="rounded-[12px] bg-[#F7F8FA] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--hairline)' }}>
            <div>
              <div className="text-[14px] font-semibold text-[#18181B]">
                {activeArtifact.title}
              </div>
              <div className="mt-0.5 text-[11.5px] text-[#52525B]">
                {activeArtifact.summary}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AgentBadge agentId={activeArtifact.createdBy} compact />
              <span className="inline-flex items-center gap-1 text-[11px] text-[#8E8E9A]">
                <Clock size={11} strokeWidth={1.5} />
                {activeArtifact.createdAt.slice(0, 16).replace('T', ' ')}
              </span>
            </div>
          </div>

          <div className="rounded-[10px] bg-white p-4">
            {renderMarkdownBlocks(activeArtifact.content)}
          </div>

          {activeArtifact.sourceRefs.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-[#8E8E9A]">
              <Link2 size={11.5} strokeWidth={1.5} />
              <span>溯源引用：</span>
              {activeArtifact.sourceRefs.map((ref) => (
                <span
                  key={ref}
                  className="rounded bg-black/[0.045] px-1.5 py-0.5 font-mono text-[10.5px] text-[#52525B]"
                >
                  {ref}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
