import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BUILTIN_AGENTS,
  SCENARIO_TEMPLATES,
  detectScenarioTemplate,
} from '../../data/templates';
import { loadBYOKConfig, runAIWithFallback } from '../../engine/llmAdapter';
import { useKanbanStore } from '../../store/useKanbanStore';
import { AGENT_ROLES } from '../../types/kanban';

interface IntentBoardModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function IntentBoardModal({
  open,
  onClose,
  onCreated,
}: IntentBoardModalProps) {
  const createIntentBoard = useKanbanStore((state) => state.createIntentBoard);
  const pushToast = useKanbanStore((state) => state.pushToast);

  const [intent, setIntent] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeTemplate = useMemo(() => {
    if (selectedTemplateId) {
      return (
        SCENARIO_TEMPLATES.find((pack) => pack.id === selectedTemplateId) ??
        SCENARIO_TEMPLATES[0]!
      );
    }
    return detectScenarioTemplate(intent);
  }, [intent, selectedTemplateId]);

  if (!open) return null;

  const byok = loadBYOKConfig();
  const hasBYOK = Boolean(byok.apiKey.trim());

  const handleCreate = async () => {
    setCreating(true);
    try {
      let modeLabel = '本地智能模板引擎';
      if (hasBYOK && intent.trim()) {
        const aiRes = await runAIWithFallback({
          system: '你是板栗看板 8.0 意图建板助手，请提炼一个简洁看板标题（20字以内）。',
          prompt: intent.trim(),
          task: 'generate_board',
        });
        modeLabel = aiRes.mode === 'byok' ? `BYOK (${byok.model})` : '本地模板引擎（BYOK 降级）';
      }
      createIntentBoard(
        intent.trim() || activeTemplate.title,
        undefined,
        selectedTemplateId ?? undefined,
      );
      pushToast({
        tone: 'success',
        title: `已创建并切换至新看板`,
        detail: `匹配模板「${activeTemplate.title}」· 驱动方式：${modeLabel}`,
      });
      setIntent('');
      setSelectedTemplateId(null);
      onCreated();
      onClose();
    } finally {
      setCreating(false);
    }
  };

  const previewCards = [
    `完成 ${activeTemplate.title} 首个闭环`,
    '确认关键输入与验收标准',
    '安排下一轮协作与人工检查点',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="意图一键建板"
      data-testid="intent-board-modal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="panel-float flex max-h-[88vh] w-full max-w-[820px] flex-col overflow-hidden rounded-[18px] bg-white"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-[9px] text-white"
              style={{ background: 'var(--ai-accent)' }}
            >
              <Sparkles size={16} strokeWidth={1.5} />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-[#18181B]">
                意图一键建板（Intent-to-Board）
              </h2>
              <p className="text-[12px] text-[#8E8E9A]">
                输入一句话项目目标或点选 CUTE-11 场景模板，自动装配列表、字段白名单与 4 角色分工
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#8E8E9A] hover:bg-black/[0.05] hover:text-[#18181B]"
            aria-label="关闭弹窗"
          >
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Natural Language Input */}
          <div>
            <label className="mb-1.5 block text-[12px] font-semibold text-[#18181B]">
              一句话描述你的项目目标
            </label>
            <textarea
              rows={2}
              data-testid="intent-input"
              value={intent}
              onChange={(e) => {
                setIntent(e.target.value);
                setSelectedTemplateId(null);
              }}
              placeholder="例如：帮我搭建一个小红书双十二内容审稿与发布排期看板，确保高风险稿件必须人工审批..."
              className="w-full resize-none rounded-[11px] bg-[#F6F7F9] px-3.5 py-2.5 text-[13px] text-[#18181B] placeholder:text-[#A1A1AA] focus:bg-white focus:outline-none focus:ring-1.5 focus:ring-[#5B5BD6]/40"
            />
          </div>

          {/* 4 Preset Scenario Packs */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#18181B]">
                或直接选择 CUTE-11 场景模板
              </span>
              <span className="text-[11px] text-[#5B5BD6]">
                当前匹配：{activeTemplate.title}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SCENARIO_TEMPLATES.map((pack) => {
                const active = activeTemplate.id === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    data-testid={`scenario-pack-${pack.id}`}
                    onClick={() => {
                      setSelectedTemplateId(pack.id);
                      if (!intent.trim()) {
                        setIntent(pack.objectives[0] ?? pack.title);
                      }
                    }}
                    className={`rounded-[11px] p-3.5 text-left transition ${
                      active
                        ? 'bg-[rgba(91,91,214,0.065)] ring-1.5 ring-[#5B5BD6]/55'
                        : 'bg-[#F7F8FA] hover:bg-[#F1F2F6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#18181B]">
                        {pack.title}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] text-[#52525B] pill-shadow">
                        {pack.lists.length} 列表 · {pack.fields.length} 字段
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] text-[#52525B]">
                      {pack.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Preview Panel */}
          <div className="rounded-[14px] bg-[#F6F7F9] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#18181B]">
                <Layers size={14} strokeWidth={1.5} className="text-[#5B5BD6]" />
                动态生成结构预览
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52525B] pill-shadow">
                {hasBYOK ? `BYOK 已启用 · ${byok.model}` : '零配置本地智能模板引擎'}
              </span>
            </div>

            {/* Lists Preview */}
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-[#8E8E9A]">
                业务列表（5 阶段流转，终局列由人类把关）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeTemplate.lists.map((list, idx) => (
                  <span
                    key={list.title}
                    className="inline-flex items-center gap-1.5 rounded-[7px] bg-white px-2.5 py-1 text-[12px] font-medium text-[#18181B] pill-shadow"
                  >
                    <span className="font-mono text-[10.5px] text-[#8E8E9A]">{idx + 1}</span>
                    {list.title}
                    {list.kind === 'done' ? (
                      <Lock size={10.5} strokeWidth={1.5} className="text-[#047857]" />
                    ) : null}
                  </span>
                ))}
              </div>
            </div>

            {/* Starter Cards & Writable Fields */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-[10px] bg-white p-3">
                <div className="mb-2 text-[11.5px] font-semibold text-[#18181B]">
                  预置结构化起始卡片
                </div>
                <ul className="space-y-1.5">
                  {previewCards.map((title) => (
                    <li
                      key={title}
                      className="flex items-center gap-1.5 text-[12px] text-[#3F3F46]"
                    >
                      <CheckCircle2 size={12.5} strokeWidth={1.5} className="text-[#5B5BD6]" />
                      {title}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[10px] bg-white p-3">
                <div className="mb-2 text-[11.5px] font-semibold text-[#18181B]">
                  字段白名单权限划分
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeTemplate.fields.map((field) => {
                    const isHuman = field.fillMode === 'human' || field.readOnly;
                    return (
                      <span
                        key={field.id}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] ${
                          isHuman
                            ? 'bg-black/[0.045] text-[#52525B]'
                            : 'bg-[rgba(91,91,214,0.085)] text-[#4C4CC4]'
                        }`}
                      >
                        {isHuman ? (
                          <Lock size={10} strokeWidth={1.5} />
                        ) : (
                          <Sparkles size={10} strokeWidth={1.5} />
                        )}
                        {field.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4-Role Agent Division */}
            <div className="rounded-[10px] bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[#18181B]">
                  内置 4 智能体角色分工与人工检查点
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#047857]">
                  <ShieldCheck size={12} strokeWidth={1.5} />
                  {activeTemplate.checkpoints.length} 个高风险检查点
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {AGENT_ROLES.map((role) => (
                  <div key={role} className="rounded-[8px] bg-[#F7F8FA] px-2.5 py-2 text-[11.5px]">
                    <div className="font-semibold text-[#18181B]">
                      {BUILTIN_AGENTS[role].name}{' '}
                      <span className="font-normal text-[#5B5BD6]">({role})</span>
                    </div>
                    <div className="mt-0.5 text-[#52525B]">{activeTemplate.roles[role]}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-6 py-3.5"
          style={{ borderTop: '1px solid var(--hairline)' }}
        >
          <span className="text-[11.5px] text-[#8E8E9A]">
            新看板将自动持久化到本地存储，可随时通过顶部看板切换器切回
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[8px] bg-black/[0.045] px-3.5 py-1.5 text-[12.5px] font-medium text-[#52525B] hover:bg-black/[0.08]"
            >
              取消
            </button>
            <button
              type="button"
              data-testid="confirm-create-intent-board"
              disabled={creating}
              onClick={() => void handleCreate()}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#5B5BD6] px-4 py-1.5 text-[12.5px] font-medium text-white transition hover:bg-[#4C4CC4] disabled:opacity-60"
            >
              {creating ? (
                <Loader2 size={14} strokeWidth={1.5} className="animate-spin" />
              ) : (
                <Sparkles size={14} strokeWidth={1.5} />
              )}
              <span>一键创建并切换看板</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
