function localize(language, messages) {
    if (language === "en") {
        return messages.en;
    }
    if (language === "ko") {
        return messages.ko ?? messages.zh;
    }
    return messages.zh;
}
export async function retrySettlementAfterValidationFailure(params) {
    params.logWarn?.({
        zh: `状态校验失败，正在仅重试结算层（第${params.chapterNumber}章）`,
        en: `State validation failed; retrying settlement only for chapter ${params.chapterNumber}`,
        ko: `상태 검증 실패로 ${params.chapterNumber}화 결산 단계만 재시도합니다`,
    });
    const retryOutput = await params.writer.settleChapterState({
        book: params.book,
        bookDir: params.bookDir,
        chapterNumber: params.chapterNumber,
        title: params.title,
        content: params.content,
        allowReapply: true,
        chapterIntent: params.reducedControlInput?.chapterIntent,
        contextPackage: params.reducedControlInput?.contextPackage,
        ruleStack: params.reducedControlInput?.ruleStack,
        validationFeedback: buildStateValidationFeedback(params.originalValidation.warnings, params.language),
    });
    let retryValidation;
    try {
        retryValidation = await params.validator.validate(params.content, params.chapterNumber, params.oldState, retryOutput.updatedState, params.oldHooks, retryOutput.updatedHooks, params.language);
    }
    catch (error) {
        throw new Error(`State validation retry failed for chapter ${params.chapterNumber}: ${String(error)}`);
    }
    if (retryValidation.warnings.length > 0) {
        params.logWarn?.({
            zh: `状态校验重试后，第${params.chapterNumber}章仍有 ${retryValidation.warnings.length} 条警告`,
            en: `State validation retry still reports ${retryValidation.warnings.length} warning(s) for chapter ${params.chapterNumber}`,
            ko: `상태 검증 재시도 후에도 ${params.chapterNumber}화에 경고 ${retryValidation.warnings.length}건이 남아 있습니다`,
        });
        for (const warning of retryValidation.warnings) {
            params.logger?.warn(`  [${warning.category}] ${warning.description}`);
        }
    }
    if (retryValidation.passed) {
        return {
            kind: "recovered",
            output: retryOutput,
            validation: retryValidation,
        };
    }
    return {
        kind: "degraded",
        issues: buildStateDegradedIssues(retryValidation.warnings, params.language),
    };
}
export function buildStateValidationFeedback(warnings, language) {
    if (warnings.length === 0) {
        return localize(language, {
            zh: "上一次状态结算与正文矛盾。请严格以正文为准修正 truth files。",
            en: "The previous settlement contradicted the chapter text. Reconcile truth files strictly to the body.",
            ko: "이전 상태 결산이 본문과 충돌했습니다. 본문을 기준으로 truth files를 엄격히 바로잡으세요.",
        });
    }
    if (language === "en") {
        return [
            "The previous settlement failed validation. Fix these contradictions against the chapter body:",
            ...warnings.map((warning) => `- [${warning.category}] ${warning.description}`),
        ].join("\n");
    }
    if (language === "ko") {
        return [
            "이전 상태 결산이 검증에 실패했습니다. 본문과 대조해 아래 모순을 수정하세요:",
            ...warnings.map((warning) => `- [${warning.category}] ${warning.description}`),
        ].join("\n");
    }
    return [
        "上一次状态结算未通过校验。请对照正文修正以下矛盾：",
        ...warnings.map((warning) => `- [${warning.category}] ${warning.description}`),
    ].join("\n");
}
export function buildStateDegradedIssues(warnings, language) {
    if (warnings.length > 0) {
        return warnings.map((warning) => ({
            severity: "warning",
            category: "state-validation",
            description: warning.description,
            suggestion: localize(language, {
                zh: "请先基于已保存正文修复本章 state，再继续后续章节。",
                en: "Repair chapter state from the persisted body before continuing.",
                ko: "저장된 본문을 기준으로 이번 화의 state를 먼저 복구한 뒤 다음 화로 진행하세요.",
            }),
        }));
    }
    return [{
            severity: "warning",
            category: "state-validation",
            description: localize(language, {
                zh: "状态结算重试后仍未通过校验。",
                en: "State validation still failed after settlement retry.",
                ko: "상태 결산 재시도 후에도 검증을 통과하지 못했습니다.",
            }),
            suggestion: localize(language, {
                zh: "请先基于已保存正文修复本章 state，再继续后续章节。",
                en: "Repair chapter state from the persisted body before continuing.",
                ko: "저장된 본문을 기준으로 이번 화의 state를 먼저 복구한 뒤 다음 화로 진행하세요.",
            }),
        }];
}
export function buildStateDegradedPersistenceOutput(params) {
    return {
        ...params.output,
        runtimeStateDelta: undefined,
        runtimeStateSnapshot: undefined,
        updatedState: params.oldState,
        updatedLedger: params.oldLedger,
        updatedHooks: params.oldHooks,
        updatedChapterSummaries: undefined,
    };
}
export function buildStateDegradedReviewNote(baseStatus, issues) {
    return JSON.stringify({
        kind: "state-degraded",
        baseStatus,
        injectedIssues: issues.map((issue) => `[${issue.severity}] ${issue.description}`),
    });
}
export function parseStateDegradedReviewNote(reviewNote) {
    if (!reviewNote) {
        return null;
    }
    try {
        const parsed = JSON.parse(reviewNote);
        if (parsed.kind !== "state-degraded"
            || (parsed.baseStatus !== "ready-for-review" && parsed.baseStatus !== "audit-failed")
            || !Array.isArray(parsed.injectedIssues)) {
            return null;
        }
        return {
            kind: "state-degraded",
            baseStatus: parsed.baseStatus,
            injectedIssues: parsed.injectedIssues.filter((issue) => typeof issue === "string"),
        };
    }
    catch {
        return null;
    }
}
export function resolveStateDegradedBaseStatus(chapter) {
    const metadata = parseStateDegradedReviewNote(chapter.reviewNote);
    if (metadata) {
        return metadata.baseStatus;
    }
    return chapter.auditIssues.some((issue) => issue.startsWith("[critical]"))
        ? "audit-failed"
        : "ready-for-review";
}
//# sourceMappingURL=chapter-state-recovery.js.map