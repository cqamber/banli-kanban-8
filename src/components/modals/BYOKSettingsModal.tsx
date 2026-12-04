import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import {
  clearBYOKConfig,
  loadBYOKConfig,
  requestOpenAICompatible,
  saveBYOKConfig,
} from '../../engine/llmAdapter';
import { useKanbanStore } from '../../store/useKanbanStore';

interface BYOKSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export function BYOKSettingsModal({
  open,
  onClose,
  onUpdated,
}: BYOKSettingsModalProps) {
  const pushToast = useKanbanStore((state) => state.pushToast);

  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const cfg = loadBYOKConfig();
    setBaseUrl(cfg.baseUrl);
    setApiKey(cfg.apiKey);
    setModel(cfg.model);
    setTestResult(null);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = () => {
    saveBYOKConfig({ baseUrl, apiKey, model });
    onUpdated();
    pushToast({
      tone: 'success',
      title: apiKey.trim() ? 'BYOK 模型配置已保存' : '已切换为内置零配置仿真引擎',
      detail: apiKey.trim()
        ? `当前端点：${baseUrl} · 模型：${model}`
        : '所有 AI 交互将使用内置确定性仿真引擎。',
    });
    onClose();
  };

  const handleResetSimulation = () => {
    clearBYOKConfig();
    const fresh = loadBYOKConfig();
    setBaseUrl(fresh.baseUrl);
    setApiKey('');
    setModel(fresh.model);
    setTestResult(null);
    onUpdated();
    pushToast({
      tone: 'info',
      title: '已清除 API Key，切回内置仿真引擎',
    });
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      setTestResult({
        ok: true,
        message: '未填写 API Key：当前零配置默认运行内置仿真引擎，开箱即用。',
      });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await requestOpenAICompatible(
        { baseUrl, apiKey, model },
        {
          system: '你是板栗看板 8.0 连接测试助手，请仅回复 OK。',
          prompt: 'ping',
          task: 'summarize_progress',
        },
      );
      setTestResult({
        ok: true,
        message: `连接成功！模型返回：${reply.slice(0, 80)}`,
      });
    } catch (error) {
      setTestResult({
        ok: false,
        message: `连接失败（${error instanceof Error ? error.message : '网络异常'}），实际执行时将自动降级至内置仿真引擎。`,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="AI 模型设置 (BYOK)"
      data-testid="byok-settings-modal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="panel-float w-full max-w-[500px] overflow-hidden rounded-[16px] bg-white"
      >
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[rgba(91,91,214,0.09)] text-[#5B5BD6]">
              <SlidersHorizontal size={15} strokeWidth={1.5} />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-[#18181B]">
                AI 模型设置（BYOK）
              </h2>
              <p className="text-[11.5px] text-[#8E8E9A]">
                密钥仅保存在当前浏览器 localStorage，零配置默认走内置仿真引擎
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#8E8E9A] hover:bg-black/[0.05] hover:text-[#18181B]"
            aria-label="关闭模型设置"
          >
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="rounded-[10px] bg-[#F7F8FA] px-3.5 py-2.5 text-[12px] text-[#52525B]">
            当前运行模式：
            <strong className="ml-1 text-[#18181B]">
              {apiKey.trim() ? 'BYOK 自定义 OpenAI 兼容端点（失败自动降级）' : '内置零配置仿真引擎'}
            </strong>
          </div>

          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-[#18181B]">
              OpenAI 兼容 Base URL
            </span>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              className="w-full rounded-[9px] bg-[#F6F7F9] px-3 py-2 text-[12.5px] text-[#18181B] focus:bg-white focus:outline-none focus:ring-1.5 focus:ring-[#5B5BD6]/35"
            />
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[12px] font-medium text-[#18181B]">
              <KeyRound size={12.5} strokeWidth={1.5} className="text-[#8E8E9A]" />
              API Key（留空则使用内置仿真引擎）
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full rounded-[9px] bg-[#F6F7F9] px-3 py-2 font-mono text-[12.5px] text-[#18181B] focus:bg-white focus:outline-none focus:ring-1.5 focus:ring-[#5B5BD6]/35"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-[#18181B]">
              模型名称（Model）
            </span>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gpt-4.1-mini / deepseek-chat / qwen-plus"
              className="w-full rounded-[9px] bg-[#F6F7F9] px-3 py-2 font-mono text-[12.5px] text-[#18181B] focus:bg-white focus:outline-none focus:ring-1.5 focus:ring-[#5B5BD6]/35"
            />
          </label>

          {testResult ? (
            <div
              className={`flex items-start gap-2 rounded-[9px] px-3 py-2.5 text-[12px] ${
                testResult.ok
                  ? 'bg-[rgba(5,150,105,0.08)] text-[#047857]'
                  : 'bg-[rgba(225,29,72,0.08)] text-[#BE123C]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 size={14} strokeWidth={1.5} className="mt-0.5 shrink-0" />
              ) : (
                <XCircle size={14} strokeWidth={1.5} className="mt-0.5 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          ) : null}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5"
          style={{ borderTop: '1px solid var(--hairline)' }}
        >
          <button
            type="button"
            onClick={handleResetSimulation}
            className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium text-[#52525B] hover:bg-black/[0.05] hover:text-[#18181B]"
          >
            <RefreshCw size={12.5} strokeWidth={1.5} />
            切回仿真引擎
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestConnection()}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-black/[0.045] px-3 py-1.5 text-[12px] font-medium text-[#18181B] hover:bg-black/[0.085]"
            >
              {testing ? (
                <Loader2 size={13} strokeWidth={1.5} className="animate-spin" />
              ) : null}
              测试连接
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-[8px] bg-[#5B5BD6] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#4C4CC4]"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
