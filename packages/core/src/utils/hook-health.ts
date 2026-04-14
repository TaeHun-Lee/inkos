import type { AuditIssue } from "../agents/continuity.js";
import type { HookRecord, RuntimeStateDelta } from "../models/runtime-state.js";
import { classifyHookDisposition, collectStaleHookDebt } from "./hook-governance.js";
import { describeHookLifecycle, localizeHookPayoffTiming } from "./hook-lifecycle.js";
import { HOOK_HEALTH_DEFAULTS } from "./hook-policy.js";

type HookHealthLanguage = "zh" | "en" | "ko";

function localize(
  language: HookHealthLanguage,
  en: string,
  zh: string,
  ko: string,
): string {
  if (language === "en") return en;
  if (language === "ko") return ko;
  return zh;
}

export function analyzeHookHealth(params: {
  readonly language: HookHealthLanguage;
  readonly chapterNumber: number;
  readonly targetChapters?: number;
  readonly hooks: ReadonlyArray<HookRecord>;
  readonly delta?: Pick<RuntimeStateDelta, "chapter" | "hookOps">;
  readonly existingHookIds?: ReadonlyArray<string>;
  readonly maxActiveHooks?: number;
  readonly staleAfterChapters?: number;
  readonly noAdvanceWindow?: number;
  readonly newHookBurstThreshold?: number;
}): AuditIssue[] {
  const maxActiveHooks = params.maxActiveHooks ?? HOOK_HEALTH_DEFAULTS.maxActiveHooks;
  const staleAfterChapters = params.staleAfterChapters ?? HOOK_HEALTH_DEFAULTS.staleAfterChapters;
  const noAdvanceWindow = params.noAdvanceWindow ?? HOOK_HEALTH_DEFAULTS.noAdvanceWindow;
  const newHookBurstThreshold = params.newHookBurstThreshold ?? HOOK_HEALTH_DEFAULTS.newHookBurstThreshold;
  const issues: AuditIssue[] = [];

  const activeHooks = params.hooks.filter((hook) => hook.status !== "resolved");
  const lifecycleEntries = activeHooks.map((hook) => ({
    hook,
    lifecycle: describeHookLifecycle({
      payoffTiming: hook.payoffTiming,
      expectedPayoff: hook.expectedPayoff,
      notes: hook.notes,
      startChapter: hook.startChapter,
      lastAdvancedChapter: hook.lastAdvancedChapter,
      status: hook.status,
      chapterNumber: params.chapterNumber,
      targetChapters: params.targetChapters,
    }),
  }));

  if (activeHooks.length > maxActiveHooks) {
    issues.push(warning(
      params.language,
      localize(
        params.language,
        `There are ${activeHooks.length} active hooks, above the recommended cap of ${maxActiveHooks}.`,
        `当前有 ${activeHooks.length} 个活跃伏笔，已经高于建议上限 ${maxActiveHooks} 个。`,
        `현재 활성 복선이 ${activeHooks.length}개로 권장 상한 ${maxActiveHooks}개를 넘었습니다.`,
      ),
      localize(
        params.language,
        "Prefer advancing, resolving, or deferring existing debt before opening more hooks.",
        "优先推进、回收或延后已有伏笔，再继续开新伏笔。",
        "새 복선을 더 열기 전에 기존 복선을 먼저 진행·회수·명시적으로 유예하세요.",
      ),
    ));
  }

  const staleHookIds = new Set(collectStaleHookDebt({
    hooks: activeHooks,
    chapterNumber: params.chapterNumber,
    targetChapters: params.targetChapters,
    staleAfterChapters,
  }).map((hook) => hook.hookId));
  const pressuredHooks = lifecycleEntries.filter(({ hook, lifecycle }) =>
    staleHookIds.has(hook.hookId)
    || lifecycle.readyToResolve
    || lifecycle.overdue,
  );
  const unresolvedPressure = pressuredHooks.filter(({ hook }) => {
    if (!params.delta) {
      return true;
    }

    const disposition = classifyHookDisposition({
      hookId: hook.hookId,
      delta: params.delta,
    });
    return disposition === "none" || disposition === "mention";
  });
  if (unresolvedPressure.length > 0) {
    issues.push(warning(
      params.language,
      buildPressureDescription({
        language: params.language,
        entries: unresolvedPressure,
        mentionsCurrentChapter: Boolean(params.delta),
      }),
      localize(
        params.language,
        "Move one pressured hook with a real payoff, escalation, or explicit defer before opening adjacent debt.",
        "先让一个已进入压力区的伏笔发生真实推进、回收或明确延后，再继续扩展同类债务。",
        "인접한 부채를 더 열기 전에 압력 구간에 들어온 복선 하나를 실제 회수·격화·명시적 유예로 처리하세요.",
      ),
    ));
  } else {
    const latestRealAdvance = activeHooks.reduce(
      (max, hook) => Math.max(max, hook.lastAdvancedChapter),
      0,
    );
    if (
      params.noAdvanceWindow !== undefined
      && activeHooks.length > 0
      && params.chapterNumber - latestRealAdvance >= noAdvanceWindow
    ) {
      issues.push(warning(
        params.language,
        localize(
          params.language,
          `No real hook advancement has landed for ${params.chapterNumber - latestRealAdvance} chapters.`,
          `已经连续 ${params.chapterNumber - latestRealAdvance} 章没有真实伏笔推进。`,
          `최근 ${params.chapterNumber - latestRealAdvance}화 동안 실질적인 복선 진전이 없습니다.`,
        ),
        localize(
          params.language,
          "Schedule one old hook for real movement instead of opening parallel restatements.",
          "下一章优先让一个旧伏笔发生真实推进，而不是继续平行重述。",
          "다음 화에서는 병렬 재진술 대신 오래된 복선 하나를 실제로 움직이세요.",
        ),
      ));
    }
  }

  if (params.delta) {
    const existingHookIds = new Set(params.existingHookIds ?? []);
    const resultingHookIds = new Set(params.hooks.map((hook) => hook.hookId));
    const newHookIds = params.delta.hookOps.upsert
      .map((hook) => hook.hookId)
      .filter((hookId) => !existingHookIds.has(hookId) && resultingHookIds.has(hookId));

    if (newHookIds.length >= newHookBurstThreshold && params.delta.hookOps.resolve.length === 0) {
      issues.push(warning(
        params.language,
        localize(
          params.language,
          `Opened ${newHookIds.length} new hooks without resolving any older debt.`,
          `本章新开了 ${newHookIds.length} 个伏笔，但没有回收任何旧债。`,
          `이번 화에 새 복선 ${newHookIds.length}개를 열었지만 오래된 부채는 하나도 회수하지 않았습니다.`,
        ),
        localize(
          params.language,
          "Keep the hook table from ballooning by pairing new openings with old payoffs.",
          "控制伏笔膨胀，新开伏笔时尽量配套回收旧伏笔。",
          "복선표가 비대해지지 않도록 새 복선을 열 때는 기존 복선 회수를 함께 배치하세요.",
        ),
      ));
    }
  }

  return issues;
}

function buildPressureDescription(params: {
  readonly language: HookHealthLanguage;
  readonly entries: ReadonlyArray<{
    readonly hook: HookRecord;
    readonly lifecycle: ReturnType<typeof describeHookLifecycle>;
  }>;
  readonly mentionsCurrentChapter: boolean;
}): string {
  const summarized = params.entries
    .slice(0, 3)
    .map(({ hook, lifecycle }) => {
      const timing = localizeHookPayoffTiming(lifecycle.timing, params.language);
      const pressure = localizePressureLabel(lifecycle, params.language);
      return params.language === "zh"
        ? `${hook.hookId}（${timing}，${pressure}）`
        : `${hook.hookId} (${timing}, ${pressure})`;
    });
  const suffix = params.entries.length > summarized.length
    ? localize(
      params.language,
      `, +${params.entries.length - summarized.length} more`,
      `，另有 ${params.entries.length - summarized.length} 条`,
      `, 외 ${params.entries.length - summarized.length}개`,
    )
    : "";

  if (params.language === "en") {
    return params.mentionsCurrentChapter
      ? `Hooks are already under payoff pressure but this chapter left them untouched: ${summarized.join(", ")}${suffix}.`
      : `Hooks are already under payoff pressure without recent movement: ${summarized.join(", ")}${suffix}.`;
  }

  if (params.language === "ko") {
    return params.mentionsCurrentChapter
      ? `이 복선들은 이미 회수/진행 압력 구간에 들어왔지만 이번 화에서 제대로 다뤄지지 않았습니다: ${summarized.join(", ")}${suffix}.`
      : `이 복선들은 이미 회수/진행 압력 구간에 들어왔지만 최근 실질적인 진전이 없습니다: ${summarized.join(", ")}${suffix}.`;
  }

  return params.mentionsCurrentChapter
    ? `这些伏笔已经进入回收/推进压力，但本章没有真正处理：${summarized.join("、")}${suffix}。`
    : `这些伏笔已经进入回收/推进压力，但近期没有真实推进：${summarized.join("、")}${suffix}。`;
}

function localizePressureLabel(
  lifecycle: ReturnType<typeof describeHookLifecycle>,
  language: HookHealthLanguage,
): string {
  if (lifecycle.overdue) {
    return localize(language, "overdue", "已逾期", "기한초과");
  }
  if (lifecycle.readyToResolve) {
    return localize(language, "ready to pay off", "可回收", "회수 가능");
  }
  return localize(language, "stale", "陈旧", "정체됨");
}

function warning(
  language: HookHealthLanguage,
  description: string,
  suggestion: string,
): AuditIssue {
  return {
    severity: "warning",
    category: localize(language, "Hook Debt", "伏笔债务", "복선 부채"),
    description,
    suggestion,
  };
}
