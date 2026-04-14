import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type {
  InteractionEvent,
  Logger,
  PipelineRunner,
  StateManager,
  ReviseMode,
  LLMClient,
  BookConfig,
  Platform,
} from "../index.js";
import { chatCompletion } from "../index.js";
import { normalizeSlugLikeText } from "../utils/slug.js";
import { executeEditTransaction } from "./edit-controller.js";
import type { InteractionRuntimeTools } from "./runtime.js";
import type { BookCreationDraft } from "./session.js";

type PipelineLike = Pick<PipelineRunner, "writeNextChapter" | "reviseDraft"> & {
  readonly initBook?: (
    book: BookConfig,
    options?: {
      readonly externalContext?: string;
      readonly authorIntent?: string;
      readonly currentFocus?: string;
    },
  ) => Promise<void>;
};
type StateLike = Pick<StateManager, "ensureControlDocuments" | "bookDir" | "loadBookConfig" | "loadChapterIndex" | "saveChapterIndex" | "listBooks" | "loadProjectConfig">;
type InstrumentablePipelineLike = PipelineLike & {
  readonly config?: {
    logger?: Logger;
    client?: LLMClient;
    model?: string;
  };
};

type BookCreationDraftInput = Pick<BookCreationDraft, "concept"> & Partial<BookCreationDraft>;

type ProjectInteractionTools = Omit<InteractionRuntimeTools, "developBookDraft" | "createBook" | "exportBook" | "chat"> & {
  readonly developBookDraft: (
    input: string,
    existingDraft?: BookCreationDraftInput,
  ) => Promise<unknown>;
  readonly createBook: NonNullable<InteractionRuntimeTools["createBook"]>;
  readonly exportBook: NonNullable<InteractionRuntimeTools["exportBook"]>;
  readonly chat: NonNullable<InteractionRuntimeTools["chat"]>;
};

type InteractionLanguage = "zh" | "en" | "ko";

function normalizePlatform(platform?: string): Platform {
  switch (platform) {
    case "tomato":
    case "feilu":
    case "qidian":
      return platform;
    default:
      return "other";
  }
}

function extractBalancedJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index]!;

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === "\"") {
        inString = false;
      }
      continue;
    }

    if (char === "\"") {
      inString = true;
      continue;
    }

    if (char === "{") {
      depth += 1;
      continue;
    }

    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, index + 1);
      }
      if (depth < 0) {
        return null;
      }
    }
  }

  return null;
}

function parseCreationDraftResult(text: string): {
  readonly assistantReply: string;
  readonly draft: BookCreationDraft;
} | null {
  const candidate = extractBalancedJsonObject(text);
  if (!candidate) {
    return null;
  }

  try {
    const parsed = JSON.parse(candidate) as {
      assistantReply?: string;
      draft?: BookCreationDraft;
    };
    if (!parsed.assistantReply || !parsed.draft) {
      return null;
    }
    return {
      assistantReply: parsed.assistantReply,
      draft: parsed.draft,
    };
  } catch {
    return null;
  }
}

function deriveBookId(title: string): string {
  return normalizeSlugLikeText(title).slice(0, 30) || "book";
}

function buildBookConfig(input: {
  readonly title: string;
  readonly genre?: string;
  readonly platform?: string;
  readonly language?: "zh" | "en" | "ko";
  readonly chapterWordCount?: number;
  readonly targetChapters?: number;
}): BookConfig {
  const now = new Date().toISOString();
  return {
    id: deriveBookId(input.title),
    title: input.title,
    platform: normalizePlatform(input.platform),
    genre: input.genre ?? "other",
    status: "outlining",
    targetChapters: input.targetChapters ?? 200,
    chapterWordCount: input.chapterWordCount ?? 3000,
    ...(input.language ? { language: input.language } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

function buildCreationExternalContext(input: {
  readonly blurb?: string;
  readonly worldPremise?: string;
  readonly settingNotes?: string;
  readonly protagonist?: string;
  readonly supportingCast?: string;
  readonly conflictCore?: string;
  readonly volumeOutline?: string;
  readonly constraints?: string;
  readonly language?: string;
}): string | undefined {
  const lang = input.language ?? "zh";
  const h = (en: string, ko: string, zh: string) =>
    lang === "en" ? en : lang === "ko" ? ko : zh;

  const sections = [
    input.worldPremise ? `## ${h("World & Core Setting", "세계관과 핵심 설정", "世界观与核心设定")}\n${input.worldPremise}` : undefined,
    input.settingNotes ? `## ${h("Supplementary Setting", "보충 설정", "补充设定")}\n${input.settingNotes}` : undefined,
    input.protagonist ? `## ${h("Protagonist", "주인공 설정", "主角设定")}\n${input.protagonist}` : undefined,
    input.supportingCast ? `## ${h("Key Characters & Factions", "핵심 인물과 세력", "关键角色与势力")}\n${input.supportingCast}` : undefined,
    input.conflictCore ? `## ${h("Core Conflict", "핵심 갈등", "核心冲突")}\n${input.conflictCore}` : undefined,
    input.volumeOutline ? `## ${h("Volume Direction", "권 방향", "卷纲方向")}\n${input.volumeOutline}` : undefined,
    input.blurb ? `## ${h("Pitch Points", "소개 포인트", "简介卖点")}\n${input.blurb}` : undefined,
    input.constraints ? `## ${h("Creative Constraints", "창작 제약", "创作约束")}\n${input.constraints}` : undefined,
  ].filter((section): section is string => Boolean(section?.trim()));

  if (sections.length === 0) {
    return undefined;
  }

  return sections.join("\n\n");
}

export function buildChapterFileLookup(files: ReadonlyArray<string>): ReadonlyMap<number, string> {
  const lookup = new Map<number, string>();
  for (const file of files) {
    if (!file.endsWith(".md") || !/^\d{4}/.test(file)) {
      continue;
    }
    const chapterNumber = parseInt(file.slice(0, 4), 10);
    if (!lookup.has(chapterNumber)) {
      lookup.set(chapterNumber, file);
    }
  }
  return lookup;
}

async function exportBookToPath(state: StateLike, bookId: string, options: {
  readonly format?: "txt" | "md" | "epub";
  readonly approvedOnly?: boolean;
  readonly outputPath?: string;
}) {
  const format = options.format ?? "txt";
  const index = await state.loadChapterIndex(bookId);
  const book = await state.loadBookConfig(bookId);
  const chapters = options.approvedOnly
    ? index.filter((chapter) => chapter.status === "approved")
    : index;

  if (chapters.length === 0) {
    throw new Error("No chapters to export.");
  }

  const bookDir = state.bookDir(bookId);
  const chaptersDir = join(bookDir, "chapters");
  const projectRoot = dirname(dirname(bookDir));
  const outputPath = options.outputPath ?? join(projectRoot, `${bookId}_export.${format}`);
  const chapterFiles = buildChapterFileLookup(await readdir(chaptersDir));

  if (format === "epub") {
    const sections: string[] = [
      "<!DOCTYPE html>",
      `<html><head><meta charset="utf-8"><title>${book.title}</title><style>body{font-family:serif;max-width:40em;margin:auto;padding:2em;line-height:1.8}h2{margin-top:3em}</style></head><body>`,
      `<h1>${book.title}</h1>`,
    ];

    for (const chapter of chapters) {
      const match = chapterFiles.get(chapter.number);
      if (!match) {
        continue;
      }
      const markdown = await readFile(join(chaptersDir, match), "utf-8");
      const title = markdown.match(/^#\s+(.+)/m)?.[1] ?? match.replace(/\.md$/, "");
      const htmlBody = markdown
        .split("\n")
        .filter((line) => !line.startsWith("#"))
        .map((line) => line.trim() ? `<p>${line}</p>` : "")
        .join("\n");
      sections.push(`<h2>${title}</h2>`);
      sections.push(htmlBody);
    }
    sections.push("</body></html>");
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, sections.join("\n"), "utf-8");
  } else {
    const parts: string[] = [];
    parts.push(format === "md" ? `# ${book.title}\n\n---\n` : `${book.title}\n\n`);
    for (const chapter of chapters) {
      const match = chapterFiles.get(chapter.number);
      if (!match) {
        continue;
      }
      parts.push(await readFile(join(chaptersDir, match), "utf-8"));
      parts.push("\n\n");
    }
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, parts.join(format === "md" ? "\n---\n\n" : "\n"), "utf-8");
  }

  return {
    outputPath,
    chaptersExported: chapters.length,
    totalWords: chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0),
    format,
  };
}

function mapStageMessageToStatus(message: string): InteractionEvent["status"] | undefined {
  const lower = message.trim().toLowerCase();
  if (
    lower.includes("planning next chapter")
    || lower.includes("generating foundation")
    || lower.includes("reviewing foundation")
    || lower.includes("preparing chapter inputs")
    || message.includes("规划下一章意图")
    || message.includes("生成基础设定")
    || message.includes("审核基础设定")
    || message.includes("准备章节输入")
    || message.includes("기초 설정 심사")
    || message.includes("기초 설정 생성")
    || message.includes("동인 기초 설정 생성")
    || message.includes("동인 정전 가져오기")
    || message.includes("원작 문체 지문 추출")
    || message.includes("화 입력 준비")
    || message.includes("다음 화 의도 계획")
  ) {
    return "planning";
  }
  if (
    lower.includes("composing chapter runtime context")
    || message.includes("组装章节运行时上下文")
    || message.includes("화 런타임 컨텍스트 구성")
  ) {
    return "composing";
  }
  if (
    lower.includes("writing chapter draft")
    || message.includes("撰写章节草稿")
    || message.includes("화 초안 작성")
  ) {
    return "writing";
  }
  if (
    lower.includes("auditing draft")
    || message.includes("审计草稿")
    || message.includes("감사")
  ) {
    return "assessing";
  }
  if (
    lower.includes("fixing")
    || lower.includes("revising chapter")
    || lower.includes("rewrite")
    || lower.includes("repair")
    || message.includes("自动修复")
    || message.includes("整章改写")
    || message.includes("修订第")
    || message.includes("수정 컨텍스트 로드")
    || message.includes("화 상태 결산 복구")
    || /제\d+화 수정/.test(message)
  ) {
    return "repairing";
  }
  if (
    lower.includes("persist")
    || lower.includes("saving")
    || lower.includes("snapshot")
    || lower.includes("rebuilding final truth files")
    || lower.includes("validating truth file updates")
    || lower.includes("syncing memory indexes")
    || message.includes("落盘")
    || message.includes("保存")
    || message.includes("快照")
    || message.includes("校验真相文件变更")
    || message.includes("生成最终真相文件")
    || message.includes("同步记忆索引")
    || message.includes("최종 화 저장")
    || message.includes("최종 진실 파일 재구성")
    || message.includes("진실 파일 변경 검증")
    || message.includes("메모리 인덱스 동기화")
    || message.includes("제어 문서 초기화")
    || message.includes("초기 스냅샷 생성")
    || message.includes("초안 및 진실 파일 저장")
    || message.includes("기초 설정 파일 작성")
    || message.includes("작품 설정 저장")
    || message.includes("수정 결과 저장")
    || message.includes("인덱스 및 스냅샷 업데이트")
    || message.includes("편집된 본문에서 진실 파일과 인덱스 동기화")
  ) {
    return "persisting";
  }
  return undefined;
}

function extractStageDetail(message: string): string | undefined {
  if (message.startsWith("Stage: ")) {
    return message.slice("Stage: ".length).trim();
  }
  if (message.startsWith("阶段：")) {
    return message.slice("阶段：".length).trim();
  }
  if (message.startsWith("단계: ")) {
    return message.slice("단계: ".length).trim();
  }
  return undefined;
}

function createInteractionLogger(
  original: Logger | undefined,
  events: InteractionEvent[],
  bookId: string,
): Logger {
  const emit = (level: "debug" | "info" | "warn" | "error", message: string): void => {
    const stageDetail = extractStageDetail(message);
    const stageStatus = stageDetail ? mapStageMessageToStatus(stageDetail) : undefined;

    if (stageDetail && stageStatus) {
      events.push({
        kind: "stage.changed",
        timestamp: Date.now(),
        status: stageStatus,
        bookId,
        detail: stageDetail,
      });
      return;
    }

    if (level === "warn") {
      events.push({
        kind: "task.warning",
        timestamp: Date.now(),
        status: "blocked",
        bookId,
        detail: message,
      });
      return;
    }

    if (level === "error") {
      events.push({
        kind: "task.failed",
        timestamp: Date.now(),
        status: "failed",
        bookId,
        detail: message,
      });
    }
  };

  const wrap = (base: Logger | undefined): Logger => ({
    debug: (msg, ctx) => {
      emit("debug", msg);
      base?.debug(msg, ctx);
    },
    info: (msg, ctx) => {
      emit("info", msg);
      base?.info(msg, ctx);
    },
    warn: (msg, ctx) => {
      emit("warn", msg);
      base?.warn(msg, ctx);
    },
    error: (msg, ctx) => {
      emit("error", msg);
      base?.error(msg, ctx);
    },
    child: (tag, extraCtx) => wrap(base?.child(tag, extraCtx)),
  });

  return wrap(original);
}

async function withPipelineInteractionTelemetry<T extends { chapterNumber?: number }>(
  pipeline: InstrumentablePipelineLike,
  bookId: string,
  executor: () => Promise<T>,
): Promise<T & {
  __interaction: {
    events: ReadonlyArray<InteractionEvent>;
    activeChapterNumber?: number;
  };
}> {
  const events: InteractionEvent[] = [];
  const originalLogger = pipeline.config?.logger;
  if (pipeline.config) {
    pipeline.config.logger = createInteractionLogger(originalLogger, events, bookId);
  }

  try {
    const result = await executor();
    return {
      ...result,
      __interaction: {
        events,
        ...(typeof result.chapterNumber === "number"
          ? { activeChapterNumber: result.chapterNumber }
          : {}),
      },
    };
  } finally {
    if (pipeline.config) {
      pipeline.config.logger = originalLogger;
    }
  }
}

export function createInteractionToolsFromDeps(
  pipeline: PipelineLike,
  state: StateLike,
  hooks?: {
    readonly onChatTextDelta?: (text: string) => void;
    readonly getChatRequestOptions?: () => {
      readonly temperature?: number;
      readonly maxTokens?: number;
    };
  },
): ProjectInteractionTools;
export function createInteractionToolsFromDeps(
  pipeline: InstrumentablePipelineLike,
  state: StateLike,
  hooks?: {
    readonly onChatTextDelta?: (text: string) => void;
    readonly getChatRequestOptions?: () => {
      readonly temperature?: number;
      readonly maxTokens?: number;
    };
  },
): ProjectInteractionTools;
export function createInteractionToolsFromDeps(
  pipeline: PipelineLike,
  state: StateLike,
  hooks?: {
    readonly onChatTextDelta?: (text: string) => void;
    readonly getChatRequestOptions?: () => {
      readonly temperature?: number;
      readonly maxTokens?: number;
    };
  },
): ProjectInteractionTools {
  const instrumentedPipeline = pipeline as PipelineLike & Partial<InstrumentablePipelineLike>;
  const normalizeInteractionLanguage = (value: unknown): InteractionLanguage =>
    value === "en" || value === "ko" || value === "zh" ? value : "zh";
  const resolveInteractionLanguage = async (bookId?: string): Promise<InteractionLanguage> => {
    if (bookId) {
      try {
        const bookConfig = await state.loadBookConfig(bookId);
        return normalizeInteractionLanguage(bookConfig.language);
      } catch {
        // Fall through to project-level language.
      }
    }

    try {
      const projectConfig = await state.loadProjectConfig();
      return normalizeInteractionLanguage(projectConfig.language);
    } catch {
      return "zh";
    }
  };

  return {
    listBooks: () => state.listBooks(),
    developBookDraft: async (input, existingDraft) => {
      if (!instrumentedPipeline.config?.client || !instrumentedPipeline.config?.model) {
        const concept = existingDraft?.concept ?? input;
        const draftLang = existingDraft?.language ?? "zh";
        const fallbackResponse = draftLang === "en"
          ? "Let's narrow down the direction for this book first. Do you want a long-running serial or a shorter format around 10 chapters?"
          : draftLang === "ko"
            ? "우선 이 책의 큰 방향부터 좁히겠습니다. 장편 연재로 갈지, 10여 화 내외의 짧은 구성으로 갈지 먼저 정해 주세요."
            : "先把这本书的大概方向收住。你更想写长篇连载，还是十来章能收住的版本？";
        const fallbackNextQuestion = draftLang === "en"
          ? "Do you want a long-running serial or a shorter format around 10 chapters?"
          : draftLang === "ko"
            ? "장편 연재로 갈지, 10여 화 내외의 짧은 구성으로 갈지 먼저 정해 주세요."
            : "你更想写长篇连载，还是十来章能收住的版本？";
        return {
          __interaction: {
            responseText: fallbackResponse,
            details: {
              creationDraft: {
                concept,
                title: existingDraft?.title,
                genre: existingDraft?.genre,
                platform: existingDraft?.platform,
                language: existingDraft?.language,
                targetChapters: existingDraft?.targetChapters,
                chapterWordCount: existingDraft?.chapterWordCount,
                blurb: existingDraft?.blurb,
                authorIntent: existingDraft?.authorIntent,
                currentFocus: existingDraft?.currentFocus,
                nextQuestion: fallbackNextQuestion,
                missingFields: existingDraft?.missingFields ?? ["title", "genre", "targetChapters"],
                readyToCreate: existingDraft?.readyToCreate ?? false,
              } satisfies BookCreationDraft,
            },
          },
        };
      }

      const response = await chatCompletion(
        instrumentedPipeline.config.client,
        instrumentedPipeline.config.model,
        [
          {
            role: "system",
            content: [
              "You are InkOS book ideation assistant.",
              "Turn the user's latest message and the current draft into a tighter book creation draft.",
              "Ask at most one sharp next question.",
              `Reply in ${existingDraft?.language === "en" ? "English" : existingDraft?.language === "ko" ? "Korean" : "Chinese"}. Match the draft language.`,
              "Return JSON only with keys assistantReply and draft.",
              "draft must include concept and may include title, genre, platform, language, targetChapters, chapterWordCount, blurb, worldPremise, settingNotes, protagonist, supportingCast, conflictCore, volumeOutline, constraints, authorIntent, currentFocus, nextQuestion, missingFields, readyToCreate.",
              "Help the user decide and revise worldview, setting, protagonist, supporting cast, core conflict, blurb, and volume direction.",
              "Be conservative: only mark readyToCreate=true when the draft already has a workable title, genre, targetChapters, chapterWordCount, and enough setting/conflict detail to generate a foundation.",
            ].join(" "),
          },
          {
            role: "user",
            content: JSON.stringify({
              currentDraft: existingDraft ?? null,
              latestMessage: input,
            }, null, 2),
          },
        ],
        { temperature: 0.4, maxTokens: 700 },
      );

      const parsed = parseCreationDraftResult(response.content);
      if (!parsed) {
        throw new Error("Book draft assistant returned invalid JSON.");
      }

      return {
        __interaction: {
          responseText: parsed.assistantReply,
          details: {
            creationDraft: parsed.draft,
          },
        },
      };
    },
    createBook: async (input) => {
      const book = buildBookConfig(input);
      if (!pipeline.initBook) {
        throw new Error("Pipeline does not support shared book creation.");
      }
      await pipeline.initBook(book, {
        externalContext: buildCreationExternalContext(input),
        authorIntent: input.authorIntent,
        currentFocus: input.currentFocus,
      });
      const createResponseText = input.language === "ko"
        ? `${book.title} (${book.id}) 작품을 생성했습니다.`
        : input.language === "en"
          ? `Created ${book.title} (${book.id}).`
          : `已创建 ${book.title} (${book.id})。`;
      return {
        bookId: book.id,
        title: book.title,
        __interaction: {
          responseText: createResponseText,
          details: {
            bookId: book.id,
            title: book.title,
          },
        },
      };
    },
    exportBook: async (bookId, options) => {
      const result = await exportBookToPath(state, bookId, options);
      let exportLang = "en";
      try {
        const bookConfig = await state.loadBookConfig(bookId);
        exportLang = bookConfig.language ?? "zh";
      } catch { /* fallback to en */ }
      const exportResponseText = exportLang === "ko"
        ? `${bookId} 작품을 ${result.outputPath}로 내보냈습니다. (${result.chaptersExported}화)`
        : exportLang === "zh"
          ? `已导出 ${bookId} 到 ${result.outputPath}（${result.chaptersExported} 章）。`
          : `Exported ${bookId} to ${result.outputPath} (${result.chaptersExported} chapters).`;
      return {
        ...result,
        __interaction: {
          responseText: exportResponseText,
          details: {
            outputPath: result.outputPath,
            chaptersExported: result.chaptersExported,
            totalWords: result.totalWords,
            format: result.format,
          },
        },
      };
    },
    chat: async (input, options) => {
      const bookLabel = options.bookId ?? "none";
      const chatLang = await resolveInteractionLanguage(options.bookId);
      const chatRequestOptions = hooks?.getChatRequestOptions?.() ?? {};
      const response = instrumentedPipeline.config?.client && instrumentedPipeline.config?.model
        ? await chatCompletion(
          instrumentedPipeline.config.client,
          instrumentedPipeline.config.model,
          [
            {
              role: "system",
              content: [
                "You are InkOS inside the terminal workbench.",
                `Respond conversationally and briefly in ${chatLang === "ko" ? "Korean" : chatLang === "zh" ? "Chinese" : "English"}.`,
                "If there is no active book, help the user decide what to write next.",
                "If there is an active book, keep the answer grounded in that book context.",
              ].join(" "),
            },
            {
              role: "user",
              content: `activeBook=${bookLabel}\nautomationMode=${options.automationMode}\nmessage=${input}`,
            },
          ],
          {
            temperature: chatRequestOptions.temperature ?? 0.4,
            maxTokens: chatRequestOptions.maxTokens ?? 240,
            onTextDelta: hooks?.onChatTextDelta,
          },
        )
        : undefined;

      const chatFallback = chatLang === "ko"
        ? (options.bookId
          ? `여기 있습니다. 현재 활성 작품은 ${options.bookId}입니다.`
          : "여기 있습니다. 아직 활성 작품은 없습니다.")
        : chatLang === "zh"
          ? (options.bookId
            ? `我在这里。当前活跃作品是 ${options.bookId}。`
            : "我在这里。还没有活跃作品。")
          : (options.bookId
            ? `I’m here. Active book is ${options.bookId}.`
            : "I’m here. No active book yet.");

      return {
        __interaction: {
          responseText: response?.content?.trim() || chatFallback,
        },
      };
    },
    writeNextChapter: (bookId) => withPipelineInteractionTelemetry(
      instrumentedPipeline,
      bookId,
      () => pipeline.writeNextChapter(bookId),
    ),
    reviseDraft: (bookId, chapterNumber, mode) => withPipelineInteractionTelemetry(
      instrumentedPipeline,
      bookId,
      () => pipeline.reviseDraft(bookId, chapterNumber, mode as ReviseMode),
    ),
    patchChapterText: async (bookId, chapterNumber, targetText, replacementText) => {
      const execution = await executeEditTransaction(
        {
          bookDir: (targetBookId) => state.bookDir(targetBookId),
          loadChapterIndex: (targetBookId) => state.loadChapterIndex(targetBookId),
          saveChapterIndex: (targetBookId, index) => state.saveChapterIndex(targetBookId, index),
        },
        {
          kind: "chapter-local-edit",
          bookId,
          chapterNumber,
          instruction: `Replace ${targetText} with ${replacementText}`,
          targetText,
          replacementText,
        },
      );
      return {
        __interaction: {
          activeChapterNumber: chapterNumber,
          responseText: execution.summary,
        },
      };
    },
    renameEntity: async (bookId, oldValue, newValue) => {
      const execution = await executeEditTransaction(
        {
          bookDir: (targetBookId) => state.bookDir(targetBookId),
          loadChapterIndex: (targetBookId) => state.loadChapterIndex(targetBookId),
          saveChapterIndex: (targetBookId, index) => state.saveChapterIndex(targetBookId, index),
        },
        {
          kind: "entity-rename",
          bookId,
          entityType: "character",
          oldValue,
          newValue,
        },
      );
      return {
        __interaction: {
          responseText: execution.summary,
        },
      };
    },
    updateCurrentFocus: async (bookId, content) => {
      await state.ensureControlDocuments(bookId);
      await writeFile(join(state.bookDir(bookId), "story", "current_focus.md"), content, "utf-8");
    },
    updateAuthorIntent: async (bookId, content) => {
      await state.ensureControlDocuments(bookId);
      await writeFile(join(state.bookDir(bookId), "story", "author_intent.md"), content, "utf-8");
    },
    writeTruthFile: async (bookId, fileName, content) => {
      await state.ensureControlDocuments(bookId);
      await writeFile(join(state.bookDir(bookId), "story", fileName), content, "utf-8");
    },
  };
}
