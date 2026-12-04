import { Bot, KanbanSquare, ShieldCheck, Sparkles } from 'lucide-react';

const capabilities = [
  '六态 AI 运行态',
  'Fencing Token 单写锁',
  '审批闸口与人工接管',
  '多智能体接力执行',
];

export default function App() {
  return (
    <main className="min-h-screen bg-[#f6f7f9] px-6 py-12 text-[#222a35]">
      <section className="mx-auto max-w-5xl">
        <div className="mb-10 flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-[#eef0ff] text-[#5263d9]">
            <KanbanSquare strokeWidth={1.5} />
          </div>
          <div>
            <p className="text-xs font-medium tracking-[0.18em] text-[#8a93a3]">BANLI KANBAN</p>
            <h1 className="text-2xl font-semibold tracking-tight">板栗看板 8.0</h1>
          </div>
        </div>

        <div className="rounded-[28px] bg-white px-8 py-10 shadow-[0_18px_60px_rgba(35,42,53,0.07)] md:px-12">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-[#f1f3ff] px-3 py-1.5 text-sm text-[#5263d9]">
            <Sparkles size={16} strokeWidth={1.5} />
            AI 协作协议内核已就绪
          </div>
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.03em] md:text-5xl">
            让人类与多个智能体，共同推进同一件工作。
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-[#677182]">
            Stage 1 已交付与界面解耦的协议引擎、归一化状态层、四套场景模板与
            BYOK 适配器。前端协作界面将在下一阶段接入。
          </p>

          <div className="mt-9 grid gap-3 sm:grid-cols-2">
            {capabilities.map((capability) => (
              <div
                className="flex items-center gap-3 rounded-2xl bg-[#f8f9fb] px-4 py-3 text-sm"
                key={capability}
              >
                <ShieldCheck size={18} strokeWidth={1.5} className="text-[#5263d9]" />
                {capability}
              </div>
            ))}
          </div>

          <div className="mt-9 flex items-center gap-2 text-xs text-[#8a93a3]">
            <Bot size={16} strokeWidth={1.5} />
            Coordinator · Planner · Creator · Reviewer
          </div>
        </div>
      </section>
    </main>
  );
}
