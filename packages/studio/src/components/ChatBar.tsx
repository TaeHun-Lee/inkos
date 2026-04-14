import { useState, useRef, useEffect, useMemo } from "react";
import type { TFunction } from "../hooks/use-i18n";
import type { SSEMessage } from "../hooks/use-sse";
import { cn } from "../lib/utils";
import { fetchJson, postApi } from "../hooks/use-api";
import {
  // Panel controls
  Sparkles,
  Trash2,
  PanelRightClose,
  ArrowUp,
  Loader2,
  MessageSquare,
  Lightbulb,
  // Message avatars
  User,
  CheckCircle2,
  XCircle,
  BotMessageSquare,
  // Message content badges
  BadgeCheck,
  CircleAlert,
  // Status phase icons
  Brain,
  PenTool,
  Shield,
  Wrench,
  AlertTriangle,
  // Quick command chips
  Zap,
  Search,
  FileOutput,
  TrendingUp,
} from "lucide-react";

// ── Types ──

interface ChatMessage {
  readonly role: "user" | "assistant";
  readonly content: string;
  readonly timestamp: number;
}

interface SharedSessionMeta {
  readonly activeBookId?: string;
  readonly automationMode?: string;
  readonly currentStage?: string;
  readonly pendingSummary?: string;
  readonly draftTitle?: string;
}

interface BookRef {
  readonly id: string;
}

export function coerceSharedSessionMessages(
  messages: ReadonlyArray<{ role: "user" | "assistant" | "system"; content: string; timestamp: number }>,
): ReadonlyArray<ChatMessage> {
  return messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: message.content,
      timestamp: message.timestamp,
    }));
}

export function resolveDirectWriteTarget(
  activeBookId: string | undefined,
  books: ReadonlyArray<BookRef>,
): { bookId: string | null; reason: "active" | "single" | "missing" | "ambiguous" } {
  if (activeBookId && books.some((book) => book.id === activeBookId)) {
    return { bookId: activeBookId, reason: "active" };
  }
  if (books.length === 1) {
    return { bookId: books[0]!.id, reason: "single" };
  }
  if (books.length === 0) {
    return { bookId: null, reason: "missing" };
  }
  return { bookId: null, reason: "ambiguous" };
}

export function formatSharedSessionContext(meta: SharedSessionMeta): string {
  return formatSharedSessionContextWithLabels(meta, {
    noBook: "no-book",
    draftPrefix: "draft",
    defaultAutomationMode: "semi",
  });
}

function formatSharedSessionContextWithLabels(
  meta: SharedSessionMeta,
  labels: {
    readonly noBook: string;
    readonly draftPrefix: string;
    readonly defaultAutomationMode: string;
  },
): string {
  return [
    meta.activeBookId ?? labels.noBook,
    meta.draftTitle ? `${labels.draftPrefix}:${meta.draftTitle}` : undefined,
    meta.automationMode ?? labels.defaultAutomationMode,
    meta.currentStage,
  ].filter(Boolean).join(" · ");
}

// ── Sub-components ──

function StatusIcon({ phase }: { readonly phase: string }) {
  const lower = phase.toLowerCase();

  if (lower.includes("think") || lower.includes("plan"))
    return <Brain size={14} className="text-purple-500 animate-pulse" />;
  if (lower.includes("writ") || lower.includes("draft") || lower.includes("stream"))
    return <PenTool size={14} className="text-blue-500 chat-icon-write" />;
  if (lower.includes("audit") || lower.includes("review"))
    return <Shield size={14} className="text-amber-500 animate-pulse" />;
  if (lower.includes("revis") || lower.includes("fix") || lower.includes("spot"))
    return <Wrench size={14} className="text-orange-500 chat-icon-spin-slow" />;
  if (lower.includes("complet") || lower.includes("done") || lower.includes("success"))
    return <CheckCircle2 size={14} className="text-emerald-500 chat-icon-pop" />;
  if (lower.includes("error") || lower.includes("fail"))
    return <AlertTriangle size={14} className="text-destructive animate-pulse" />;
  return <Loader2 size={14} className="text-primary animate-spin" />;
}

function EmptyState({ title, hint }: { readonly title: string; readonly hint: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center opacity-40 select-none fade-in">
      <div className="w-14 h-14 rounded-2xl border border-dashed border-border flex items-center justify-center mb-4 bg-secondary/30">
        <BotMessageSquare size={24} className="text-muted-foreground" />
      </div>
      <p className="text-sm italic font-serif mb-1">{title}</p>
      <p className="text-[10px] text-muted-foreground/60 uppercase tracking-widest">{hint}</p>
    </div>
  );
}

function ThinkingBubble() {
  return (
    <div className="flex gap-2.5 chat-msg-assistant">
      <div className="w-7 h-7 rounded-lg bg-secondary flex items-center justify-center shrink-0 chat-thinking-glow">
        <Brain size={14} className="text-primary animate-pulse" />
      </div>
      <div className="bg-card border border-border/50 px-3.5 py-2.5 rounded-2xl rounded-tl-sm flex gap-1.5 items-center">
        <span className="w-1.5 h-1.5 bg-primary/50 rounded-full chat-typing-dot" />
        <span className="w-1.5 h-1.5 bg-primary/50 rounded-full chat-typing-dot" />
        <span className="w-1.5 h-1.5 bg-primary/50 rounded-full chat-typing-dot" />
      </div>
    </div>
  );
}

function MessageBubble({
  msg,
  completeLabel,
  errorLabel,
}: {
  readonly msg: ChatMessage;
  readonly completeLabel: string;
  readonly errorLabel: string;
}) {
  const isUser = msg.role === "user";
  const isStatus = msg.content.startsWith("⋯");
  const isSuccess = msg.content.startsWith("✓");
  const isError = msg.content.startsWith("✗");

  return (
    <div className={cn(
      "flex gap-2.5",
      isUser ? "flex-row-reverse chat-msg-user" : "chat-msg-assistant",
    )}>
      {/* Avatar */}
      <div className={cn(
        "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors",
        isUser ? "bg-primary/10" : "bg-secondary",
      )}>
        {isUser ? (
          <User size={14} className="text-primary" />
        ) : isSuccess ? (
          <CheckCircle2 size={14} className="text-emerald-500 chat-icon-pop" />
        ) : isError ? (
          <XCircle size={14} className="text-destructive" />
        ) : isStatus ? (
          <Loader2 size={14} className="text-primary animate-spin" />
        ) : (
          <Sparkles size={14} className="text-primary" />
        )}
      </div>

      {/* Bubble */}
      <div className={cn(
        "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm",
        isUser
          ? "bg-primary text-primary-foreground font-medium rounded-tr-sm"
          : isStatus
            ? "bg-secondary/50 border border-border/30 text-muted-foreground font-mono text-xs rounded-tl-sm"
            : "bg-card border border-border/50 text-foreground font-serif rounded-tl-sm",
      )}>
        {/* Status badge */}
        {isSuccess && (
          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-sans font-medium text-[10px] mb-1 uppercase tracking-wider">
            <BadgeCheck size={11} />
            {completeLabel}
          </span>
        )}
        {isError && (
          <span className="flex items-center gap-1.5 text-destructive font-sans font-medium text-[10px] mb-1 uppercase tracking-wider">
            <CircleAlert size={11} />
            {errorLabel}
          </span>
        )}

        <div>{msg.content}</div>

        {/* Timestamp */}
        <div className={cn(
          "text-[9px] mt-1.5 font-mono",
          isUser ? "text-primary-foreground/40" : "text-muted-foreground/40",
        )}>
          {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </div>
      </div>
    </div>
  );
}

function QuickChip({ icon, label, onClick }: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-secondary/50 border border-border/30 text-[10px] font-medium text-muted-foreground hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-all group"
    >
      <span className="group-hover:scale-110 transition-transform">{icon}</span>
      {label}
    </button>
  );
}

// ── Main Component ──

export function ChatPanel({ open, onClose, t, sse, activeBookId }: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly t: TFunction;
  readonly sse: { messages: ReadonlyArray<SSEMessage>; connected: boolean };
  readonly activeBookId?: string;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ReadonlyArray<ChatMessage>>([]);
  const [loading, setLoading] = useState(false);
  const [sessionMeta, setSessionMeta] = useState<SharedSessionMeta>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lang = t("nav.connected") === "연결됨" ? "ko" : t("nav.connected") === "Connected" ? "en" : "zh";
  const ui = lang === "ko"
    ? {
        emptyTitle: "오늘은 무엇부터 진행할까요?",
        emptyHint: "아래에 명령을 입력하세요",
        complete: "완료",
        error: "오류",
        unknownError: "알 수 없는 오류",
        initializing: "초기화 중...",
        acknowledged: "확인했습니다.",
        assistant: "InkOS 어시스턴트",
        clearConversation: "대화 지우기",
        closePanel: "패널 닫기",
        noBook: "책 없음",
        draftPrefix: "초안",
        defaultAutomationMode: "semi",
        chars: (count: number | string) => `${count}자`,
        starting: (bookId: string) => `⋯ ${bookId} 집필을 시작합니다...`,
        noBooks: "✗ 아직 책이 없습니다. 먼저 책을 만들어 주세요.",
        multipleBooks: '✗ 책이 여러 권 있습니다. 대상 책을 먼저 열고 "다음 화 쓰기"를 실행하세요.',
        tips: [
          "다음 화 쓰기",
          "1화 감사",
          "새 판타지 소설 만들기",
          "시장 트렌드 스캔",
          "epub으로 내보내기",
          "문체 분석 후 가져오기",
          "기존 화 가져와 이어쓰기",
          "팬픽 만들기",
          "5화 스팟 수정",
        ],
      }
    : lang === "en"
      ? {
          emptyTitle: "How shall we proceed today?",
          emptyHint: "Type a command below",
          complete: "Complete",
          error: "Error",
          unknownError: "Unknown error",
          initializing: "Initializing...",
          acknowledged: "Acknowledged.",
          assistant: "InkOS Assistant",
          clearConversation: "Clear conversation",
          closePanel: "Close panel",
          noBook: "no-book",
          draftPrefix: "draft",
          defaultAutomationMode: "semi",
          chars: (count: number | string) => `${count} chars`,
          starting: (bookId: string) => `⋯ Starting ${bookId}...`,
          noBooks: "✗ No books yet. Create one first.",
          multipleBooks: '✗ Multiple books found. Open the target book first, then run "write next".',
          tips: [
            "write next chapter",
            "audit chapter 5",
            "create a LitRPG novel",
            "scan market trends",
            "export book as epub",
            "analyze style → import",
            "import chapters to continue",
            "create a progression fantasy fanfic",
            "revise chapter 5, spot-fix",
          ],
        }
      : {
          emptyTitle: "今天先做什么？",
          emptyHint: "在下方输入指令",
          complete: "完成",
          error: "错误",
          unknownError: "未知错误",
          initializing: "初始化中...",
          acknowledged: "已收到。",
          assistant: "InkOS Assistant",
          clearConversation: "清空对话",
          closePanel: "关闭面板",
          noBook: "no-book",
          draftPrefix: "draft",
          defaultAutomationMode: "semi",
          chars: (count: number | string) => `${count}字`,
          starting: (bookId: string) => `⋯ 开始处理《${bookId}》...`,
          noBooks: "✗ 还没有书，先创建一本再写。",
          multipleBooks: "✗ 当前有多本书，请先打开目标书籍后再执行“写下一章”。",
          tips: [
            "写下一章",
            "审计第5章",
            "帮我创建一本都市修仙小说",
            "扫描市场趋势",
            "导出全书为 epub",
            "分析文风 → 导入到我的书",
            "导入已有章节续写",
            "创建一个玄幻题材的同人",
            "修订第5章，spot-fix",
          ],
        };

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, sse.messages.length]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    void fetchJson<{
      session?: {
        activeBookId?: string;
        automationMode?: string;
        creationDraft?: {
          title?: string;
        };
        currentExecution?: {
          status?: string;
          stageLabel?: string;
        };
        pendingDecision?: {
          summary?: string;
        };
        messages?: ReadonlyArray<{ role: "user" | "assistant" | "system"; content: string; timestamp: number }>;
      };
      activeBookId?: string;
    }>("/interaction/session").then((data) => {
      if (cancelled) return;
      setSessionMeta({
        activeBookId: data.activeBookId ?? data.session?.activeBookId,
        draftTitle: data.session?.creationDraft?.title,
        automationMode: data.session?.automationMode,
        currentStage: data.session?.currentExecution?.stageLabel ?? data.session?.currentExecution?.status,
        pendingSummary: data.session?.pendingDecision?.summary,
      });
      setMessages((current) => {
        if (current.length > 0) return current;
        return coerceSharedSessionMessages(data.session?.messages ?? []);
      });
    }).catch(() => {
      // keep local empty state on session fetch failures
    });

    return () => {
      cancelled = true;
    };
  }, [open]);

  // SSE events → assistant messages
  const loadingRef = useRef(false);
  loadingRef.current = loading;

  useEffect(() => {
    const recent = sse.messages.slice(-1)[0];
    if (!recent || recent.event === "ping") return;

    const d = recent.data as Record<string, unknown>;

    if (recent.event === "write:complete" || recent.event === "draft:complete") {
      setLoading(false);
      const title = d.title ?? `Chapter ${d.chapterNumber}`;
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: `✓ ${title} (${ui.chars((d.wordCount as number)?.toLocaleString() ?? "?")})`,
        timestamp: Date.now(),
      }]);
    }
    if (recent.event === "write:error" || recent.event === "draft:error") {
      setLoading(false);
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: `✗ ${d.error ?? ui.unknownError}`,
        timestamp: Date.now(),
      }]);
    }
    if (recent.event === "log" && loadingRef.current) {
      const msg = d.message as string;
      if (
        msg
        && (
          msg.includes("Phase")
          || msg.includes("streaming")
          || msg.includes("Writing")
          || msg.includes("Audit")
          || msg.includes("Revis")
          || msg.includes("阶段")
          || msg.includes("写")
          || msg.includes("审计")
          || msg.includes("修订")
          || msg.includes("단계")
          || msg.includes("작성")
          || msg.includes("감사")
          || msg.includes("수정")
        )
      ) {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === "assistant" && last.content.startsWith("⋯")) {
            return [...prev.slice(0, -1), { role: "assistant", content: `⋯ ${msg}`, timestamp: Date.now() }];
          }
          return [...prev, { role: "assistant", content: `⋯ ${msg}`, timestamp: Date.now() }];
        });
      }
    }
  }, [sse.messages.length]);

  // Current phase for status bar
  const currentPhase = useMemo(() => {
    const lastStatus = [...messages].reverse().find((m) => m.role === "assistant" && m.content.startsWith("⋯"));
    return lastStatus?.content.replace("⋯ ", "") ?? ui.initializing;
  }, [messages, ui.initializing]);

  const executeCommand = async (text: string) => {
    const lower = text.toLowerCase();

    try {
      if (lower.match(/^(写下一章|write next|다음 화|다음 장)/)) {
        const { books } = await fetchJson<{ books: ReadonlyArray<BookRef> }>("/books");
        const target = resolveDirectWriteTarget(activeBookId, books);

        const targetBookId = target.bookId;
        if (targetBookId) {
          setMessages((prev) => [...prev, {
            role: "assistant",
            content: ui.starting(targetBookId),
            timestamp: Date.now(),
          }]);
          await postApi(`/books/${targetBookId}/write-next`, {});
          return;
        }

        setLoading(false);
        setMessages((prev) => [...prev, {
          role: "assistant",
          content: target.reason === "missing" ? ui.noBooks : ui.multipleBooks,
          timestamp: Date.now(),
        }]);
        return;
      }

      const data = await fetchJson<{
        response?: string;
        error?: string;
        session?: {
          activeBookId?: string;
          automationMode?: string;
          creationDraft?: { title?: string };
          currentExecution?: { status?: string; stageLabel?: string };
          pendingDecision?: { summary?: string };
          messages?: ReadonlyArray<{ role: "user" | "assistant" | "system"; content: string; timestamp: number }>;
        };
      }>("/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: text, activeBookId }),
      });
      setLoading(false);
      if (data.session) {
        setSessionMeta({
          activeBookId: data.session.activeBookId ?? activeBookId,
          draftTitle: data.session.creationDraft?.title,
          automationMode: data.session.automationMode,
          currentStage: data.session.currentExecution?.stageLabel ?? data.session.currentExecution?.status,
          pendingSummary: data.session.pendingDecision?.summary,
        });
      }
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: data.response ?? ui.acknowledged,
        timestamp: Date.now(),
      }]);
    } catch (e) {
      setLoading(false);
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: `✗ ${e instanceof Error ? e.message : String(e)}`,
        timestamp: Date.now(),
      }]);
    }
  };

  const handleSubmit = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text, timestamp: Date.now() }]);
    setLoading(true);
    await executeCommand(text);
  };

  const handleQuickCommand = async (command: string) => {
    if (loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: command, timestamp: Date.now() }]);
    setLoading(true);
    await executeCommand(command);
  };
  const tips = ui.tips;
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * tips.length));

  useEffect(() => {
    if (input) return;
    const timer = setInterval(() => setTipIndex((i) => (i + 1) % tips.length), 8000);
    return () => clearInterval(timer);
  }, [input, tips.length]);

  return (
    <aside
      className={cn(
        "h-full flex flex-col border-l border-border/40 bg-background/80 backdrop-blur-md chat-panel-enter shrink-0 overflow-hidden",
        open ? "w-[380px] opacity-100" : "w-0 opacity-0",
      )}
    >
      {open && (
        <>
          {/* ── Section 1: Header ── */}
          <div className="h-12 shrink-0 px-4 flex items-center justify-between border-b border-border/40">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <Sparkles size={15} className="text-primary chat-icon-glow" />
                {loading && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-primary rounded-full animate-ping" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground">
                  {ui.assistant}
                </div>
                <div className="text-[10px] text-muted-foreground/60 truncate">
                  {formatSharedSessionContextWithLabels({
                    activeBookId: sessionMeta.activeBookId ?? activeBookId,
                    automationMode: sessionMeta.automationMode,
                    currentStage: sessionMeta.currentStage,
                  }, {
                    noBook: ui.noBook,
                    draftPrefix: ui.draftPrefix,
                    defaultAutomationMode: ui.defaultAutomationMode,
                  })}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMessages([])}
                className="p-1.5 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors group"
                title={ui.clearConversation}
              >
                <Trash2 size={14} className="group-hover:animate-[shake_0.3s_ease-in-out]" />
              </button>
              <button
                onClick={onClose}
                className="p-1.5 rounded-md text-muted-foreground hover:bg-secondary transition-colors group"
                title={ui.closePanel}
              >
                <PanelRightClose size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>

          {/* ── Section 2: Status Bar (when loading) ── */}
          {loading && (
            <div className="shrink-0 px-4 py-2 border-b border-border/30 bg-primary/[0.03] fade-in">
              <div className="flex items-center gap-2.5">
                <StatusIcon phase={currentPhase} />
                <span className="text-xs font-medium text-primary truncate flex-1">
                  {currentPhase}
                </span>
                <div className="flex gap-1">
                  <span className="w-1 h-1 bg-primary/40 rounded-full chat-typing-dot" />
                  <span className="w-1 h-1 bg-primary/40 rounded-full chat-typing-dot" />
                  <span className="w-1 h-1 bg-primary/40 rounded-full chat-typing-dot" />
                </div>
              </div>
            </div>
          )}

          {!loading && sessionMeta.pendingSummary && (
            <div className="shrink-0 px-4 py-2 border-b border-border/30 bg-amber-500/[0.06] fade-in">
              <div className="flex items-center gap-2 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertTriangle size={12} />
                <span className="truncate">{sessionMeta.pendingSummary}</span>
              </div>
            </div>
          )}

          {/* ── Section 3: Messages ── */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
          >
            {messages.length === 0 && !loading && <EmptyState title={ui.emptyTitle} hint={ui.emptyHint} />}

            {messages.map((msg, i) => (
              <MessageBubble
                key={`${msg.timestamp}-${i}`}
                msg={msg}
                completeLabel={ui.complete}
                errorLabel={ui.error}
              />
            ))}

            {loading && !messages.some((m) => m.content.startsWith("⋯")) && (
              <ThinkingBubble />
            )}
          </div>

          {/* ── Section 4: Quick Commands ── */}
          <div className="shrink-0 px-3 py-2 border-t border-border/30 flex gap-1.5 overflow-x-auto">
            <QuickChip
              icon={<Zap size={11} />}
              label={t("dash.writeNext")}
              onClick={() => void handleQuickCommand(lang === "zh" ? "写下一章" : "write next")}
            />
            <QuickChip
              icon={<Search size={11} />}
              label={t("book.audit")}
              onClick={() => void handleQuickCommand(lang === "zh" ? "审计第1章" : "audit chapter 1")}
            />
            <QuickChip
              icon={<FileOutput size={11} />}
              label={t("book.export")}
              onClick={() => void handleQuickCommand(lang === "zh" ? "导出全书" : "export book as epub")}
            />
            <QuickChip
              icon={<TrendingUp size={11} />}
              label={t("nav.radar")}
              onClick={() => void handleQuickCommand(lang === "zh" ? "扫描市场趋势" : "scan market trends")}
            />
          </div>

          {/* ── Section 5: Input ── */}
          <div className="shrink-0 p-3 border-t border-border/40">
            <div className="flex items-center gap-2 rounded-xl bg-secondary/30 border border-border/40 px-3 py-1.5 focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10 transition-all">
              <MessageSquare size={14} className="text-muted-foreground/50 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={t("common.enterCommand")}
                disabled={loading}
                className="flex-1 bg-transparent text-sm placeholder:text-muted-foreground/50 outline-none ring-0 shadow-none disabled:opacity-50"
                style={{ outline: "none", boxShadow: "none" }}
              />
              <button
                onClick={handleSubmit}
                disabled={!input.trim() || loading}
                className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center hover:scale-105 active:scale-95 transition-all disabled:opacity-20 disabled:scale-100 shadow-sm shadow-primary/20"
              >
                {loading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ArrowUp size={14} strokeWidth={2.5} />
                )}
              </button>
            </div>

            {/* Rotating tip */}
            {!input && (
              <div className="mt-1.5 px-1 flex items-center gap-1.5">
                <Lightbulb size={10} className="text-muted-foreground/30 shrink-0" />
                <span className="text-[9px] text-muted-foreground/40 truncate fade-in" key={tipIndex}>
                  {tips[tipIndex]}
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
