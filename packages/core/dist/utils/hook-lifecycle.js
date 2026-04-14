import { HOOK_ACTIVITY_THRESHOLDS, HOOK_PHASE_THRESHOLDS, HOOK_PHASE_WEIGHT, HOOK_PRESSURE_WEIGHTS, HOOK_TIMING_PROFILES, } from "./hook-policy.js";
const LABELS = {
    en: {
        immediate: "immediate",
        "near-term": "near-term",
        "mid-arc": "mid-arc",
        "slow-burn": "slow-burn",
        endgame: "endgame",
    },
    zh: {
        immediate: "立即",
        "near-term": "近期",
        "mid-arc": "中程",
        "slow-burn": "慢烧",
        endgame: "终局",
    },
    ko: {
        immediate: "즉시",
        "near-term": "근기",
        "mid-arc": "중기",
        "slow-burn": "장기",
        endgame: "종국",
    },
};
const TIMING_ALIASES = [
    ["immediate", /^(?:立即|马上|当章|本章|下一章|즉시|이번\s*화|다음\s*화|immediate|instant|next(?:\s+chapter|\s+beat)?|right\s+away)$/i],
    ["near-term", /^(?:近期|近几章|短线|근기|곧|단기|soon|short(?:\s+run)?|near(?:\s*-\s*|\s+)term|current\s+sequence)$/i],
    ["mid-arc", /^(?:中程|中期|卷中|중기|중반|mid(?:\s*-\s*|\s+)arc|mid(?:\s*-\s*|\s+)book|middle)$/i],
    ["slow-burn", /^(?:慢烧|长线|后续|장기|후반|서서히|later|late(?:r)?|long(?:\s*-\s*|\s+)arc|slow(?:\s*-\s*|\s+)burn)$/i],
    ["endgame", /^(?:终局|终章|大结局|最终|종국|최종|결말|climax|finale|endgame|late\s+book)$/i],
];
const SIGNAL_PATTERNS = [
    ["endgame", /(终局|终章|大结局|最终揭晓|最终摊牌|종국|최종|결말|대단원|climax|finale|endgame|final reveal|last act)/i],
    ["immediate", /(当章|本章|下一章|马上|立刻|即刻|즉시|이번\s*화|다음\s*화|바로|immediate|next chapter|right away|at once)/i],
    ["near-term", /(近期|近几章|很快|短线|근기|곧|몇\s*화|soon|near-term|short run|current sequence)/i],
    ["mid-arc", /(中期|卷中|本卷中段|중기|중반부|mid-book|mid arc|middle of the arc)/i],
    ["slow-burn", /(长线|慢烧|后续发酵|慢慢揭开|장기|서서히|후반부|later|slow burn|long arc|long tail)/i],
];
export function normalizeHookPayoffTiming(value) {
    const normalized = value?.trim();
    if (!normalized)
        return undefined;
    for (const [timing, pattern] of TIMING_ALIASES) {
        if (pattern.test(normalized)) {
            return timing;
        }
    }
    return undefined;
}
export function inferHookPayoffTiming(params) {
    const combined = [params.expectedPayoff, params.notes]
        .filter((value) => Boolean(value && value.trim()))
        .join(" ")
        .trim();
    if (!combined)
        return "mid-arc";
    for (const [timing, pattern] of SIGNAL_PATTERNS) {
        if (pattern.test(combined)) {
            return timing;
        }
    }
    return "mid-arc";
}
export function resolveHookPayoffTiming(params) {
    return normalizeHookPayoffTiming(params.payoffTiming)
        ?? inferHookPayoffTiming({
            expectedPayoff: params.expectedPayoff,
            notes: params.notes,
        });
}
export function localizeHookPayoffTiming(timing, language) {
    return LABELS[language][timing];
}
export function describeHookLifecycle(params) {
    const timing = resolveHookPayoffTiming(params);
    const profile = HOOK_TIMING_PROFILES[timing];
    const phase = resolveHookPhase(params.chapterNumber, params.targetChapters);
    const age = Math.max(0, params.chapterNumber - Math.max(1, params.startChapter));
    const lastTouchChapter = Math.max(params.startChapter, params.lastAdvancedChapter);
    const dormancy = Math.max(0, params.chapterNumber - Math.max(1, lastTouchChapter));
    const explicitProgressing = /^(progressing|advanced|重大推进|持续推进)$/i.test(params.status.trim());
    const phaseReady = HOOK_PHASE_WEIGHT[phase] >= HOOK_PHASE_WEIGHT[profile.minimumPhase];
    const recentlyTouched = dormancy <= HOOK_ACTIVITY_THRESHOLDS.recentlyTouchedDormancy;
    const overdue = phaseReady && age >= profile.overdueAge;
    const cadenceReady = timing === "slow-burn"
        ? phase === "late" || overdue
        : timing === "endgame"
            ? phase === "late"
            : true;
    const momentum = explicitProgressing || recentlyTouched;
    const stale = phaseReady && (dormancy >= profile.staleDormancy
        || (overdue && !momentum));
    const readyToResolve = phaseReady
        && cadenceReady
        && age >= profile.earliestResolveAge
        && (momentum || (overdue && explicitProgressing));
    return {
        timing,
        phase,
        age,
        dormancy,
        readyToResolve,
        stale,
        overdue,
        advancePressure: age
            + dormancy
            + (stale ? HOOK_PRESSURE_WEIGHTS.staleAdvanceBonus : 0)
            + (overdue ? HOOK_PRESSURE_WEIGHTS.overdueAdvanceBonus : 0),
        resolvePressure: readyToResolve
            ? profile.resolveBias * HOOK_PRESSURE_WEIGHTS.resolveBiasMultiplier
                + (explicitProgressing ? HOOK_PRESSURE_WEIGHTS.progressingResolveBonus : 0)
                + Math.min(HOOK_PRESSURE_WEIGHTS.maxDormancyResolveBonus, dormancy * HOOK_PRESSURE_WEIGHTS.dormancyResolveMultiplier)
                + (overdue ? HOOK_PRESSURE_WEIGHTS.overdueResolveBonus : 0)
            : 0,
    };
}
function resolveHookPhase(chapterNumber, targetChapters) {
    if (targetChapters && targetChapters > 0) {
        const progress = chapterNumber / targetChapters;
        if (progress >= HOOK_PHASE_THRESHOLDS.lateProgress)
            return "late";
        if (progress >= HOOK_PHASE_THRESHOLDS.middleProgress)
            return "middle";
        return "opening";
    }
    if (chapterNumber >= HOOK_PHASE_THRESHOLDS.lateChapter)
        return "late";
    if (chapterNumber >= HOOK_PHASE_THRESHOLDS.middleChapter)
        return "middle";
    return "opening";
}
//# sourceMappingURL=hook-lifecycle.js.map