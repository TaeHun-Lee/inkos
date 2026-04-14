import { localizeHookPayoffTiming, normalizeHookPayoffTiming, resolveHookPayoffTiming, } from "./hook-lifecycle.js";
export function renderSummarySnapshot(summaries, language = "zh") {
    if (summaries.length === 0)
        return language === "ko" ? "- 없음" : "- none";
    const headers = language === "en"
        ? [
            "| chapter | title | characters | events | stateChanges | hookActivity | mood | chapterType |",
            "| --- | --- | --- | --- | --- | --- | --- | --- |",
        ]
        : language === "ko"
            ? [
                "| 화 | 제목 | 등장인물 | 핵심사건 | 상태변화 | 복선활동 | 분위기 | 화 유형 |",
                "| --- | --- | --- | --- | --- | --- | --- | --- |",
            ]
            : [
                "| 章节 | 标题 | 出场人物 | 关键事件 | 状态变化 | 伏笔动态 | 情绪基调 | 章节类型 |",
                "| --- | --- | --- | --- | --- | --- | --- | --- |",
            ];
    return [
        ...headers,
        ...summaries.map((summary) => [
            summary.chapter,
            summary.title,
            summary.characters,
            summary.events,
            summary.stateChanges,
            summary.hookActivity,
            summary.mood,
            summary.chapterType,
        ].map(escapeTableCell).join(" | ")).map((row) => `| ${row} |`),
    ].join("\n");
}
export function renderHookSnapshot(hooks, language = "zh") {
    if (hooks.length === 0)
        return language === "ko" ? "- 없음" : "- none";
    const headers = language === "en"
        ? [
            "| hook_id | start_chapter | type | status | last_advanced | expected_payoff | payoff_timing | notes |",
            "| --- | --- | --- | --- | --- | --- | --- | --- |",
        ]
        : language === "ko"
            ? [
                "| hook_id | 시작화 | 유형 | 상태 | 최근진행 | 예상회수 | 회수시점 | 비고 |",
                "| --- | --- | --- | --- | --- | --- | --- | --- |",
            ]
            : [
                "| hook_id | 起始章节 | 类型 | 状态 | 最近推进 | 预期回收 | 回收节奏 | 备注 |",
                "| --- | --- | --- | --- | --- | --- | --- | --- |",
            ];
    return [
        ...headers,
        ...hooks.map((hook) => [
            hook.hookId,
            hook.startChapter,
            hook.type,
            hook.status,
            hook.lastAdvancedChapter,
            hook.expectedPayoff,
            localizeHookPayoffTiming(resolveHookPayoffTiming(hook), language),
            hook.notes,
        ].map((cell) => escapeTableCell(String(cell))).join(" | ")).map((row) => `| ${row} |`),
    ].join("\n");
}
export function parseChapterSummariesMarkdown(markdown) {
    const rows = parseMarkdownTableRows(markdown)
        .filter((row) => /^\d+$/.test(row[0] ?? ""));
    return rows.map((row) => ({
        chapter: parseInt(row[0], 10),
        title: row[1] ?? "",
        characters: row[2] ?? "",
        events: row[3] ?? "",
        stateChanges: row[4] ?? "",
        hookActivity: row[5] ?? "",
        mood: row[6] ?? "",
        chapterType: row[7] ?? "",
    }));
}
export function parsePendingHooksMarkdown(markdown) {
    const tableRows = parseMarkdownTableRows(markdown)
        .filter((row) => (row[0] ?? "").toLowerCase() !== "hook_id");
    if (tableRows.length > 0) {
        return tableRows
            .filter((row) => normalizeHookId(row[0]).length > 0)
            .map((row) => parsePendingHookRow(row));
    }
    return markdown
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("-"))
        .map((line) => line.replace(/^-\s*/, ""))
        .filter(Boolean)
        .map((line, index) => ({
        hookId: `hook-${index + 1}`,
        startChapter: 0,
        type: "unspecified",
        status: "open",
        lastAdvancedChapter: 0,
        expectedPayoff: "",
        payoffTiming: undefined,
        notes: line,
    }));
}
export function parseCurrentStateFacts(markdown, fallbackChapter) {
    const tableRows = parseMarkdownTableRows(markdown);
    const fieldValueRows = tableRows
        .filter((row) => row.length >= 2)
        .filter((row) => !isStateTableHeaderRow(row));
    if (fieldValueRows.length > 0) {
        const chapterFromTable = fieldValueRows.find((row) => isCurrentChapterLabel(row[0] ?? ""));
        const stateChapter = parseInteger(chapterFromTable?.[1]) || fallbackChapter;
        return fieldValueRows
            .filter((row) => !isCurrentChapterLabel(row[0] ?? ""))
            .flatMap((row) => {
            const label = (row[0] ?? "").trim();
            const value = (row[1] ?? "").trim();
            if (!label || !value)
                return [];
            return [{
                    subject: inferFactSubject(label),
                    predicate: label,
                    object: value,
                    validFromChapter: stateChapter,
                    validUntilChapter: null,
                    sourceChapter: stateChapter,
                }];
        });
    }
    const bulletFacts = markdown
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("-"))
        .map((line) => line.replace(/^-\s*/, ""))
        .filter(Boolean);
    return bulletFacts.map((line, index) => ({
        subject: "current_state",
        predicate: `note_${index + 1}`,
        object: line,
        validFromChapter: fallbackChapter,
        validUntilChapter: null,
        sourceChapter: fallbackChapter,
    }));
}
export function parseMarkdownTableRows(markdown) {
    return markdown
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("|"))
        .filter((line) => !line.includes("---"))
        .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()))
        .filter((cells) => cells.some(Boolean));
}
export function isStateTableHeaderRow(row) {
    const first = (row[0] ?? "").trim().toLowerCase();
    const second = (row[1] ?? "").trim().toLowerCase();
    return (first === "字段" && second === "值") || (first === "field" && second === "value") || (first === "항목" && second === "값");
}
export function isCurrentChapterLabel(label) {
    return /^(当前章节|current chapter|현재 화수)$/i.test(label.trim());
}
export function inferFactSubject(label) {
    if (/^(当前位置|current location|현재 위치)$/i.test(label))
        return "protagonist";
    if (/^(主角状态|protagonist state|주인공 상태)$/i.test(label))
        return "protagonist";
    if (/^(当前目标|current goal|현재 목표)$/i.test(label))
        return "protagonist";
    if (/^(当前限制|current constraint|현재 제약)$/i.test(label))
        return "protagonist";
    if (/^(当前敌我|current alliances|current relationships|현재 관계)$/i.test(label))
        return "protagonist";
    if (/^(当前冲突|current conflict|현재 갈등)$/i.test(label))
        return "protagonist";
    return "current_state";
}
export function parseInteger(value) {
    if (!value)
        return 0;
    const match = value.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
}
/**
 * Strict integer parse — only accepts cells that are purely numeric
 * (after stripping markdown formatting). Returns 0 for cells containing
 * prose like "第141号文明" to prevent narrative numbers from being
 * mistaken for chapter/progress values.
 */
function parseStrictChapterInteger(value) {
    if (!value)
        return 0;
    const stripped = normalizeHookId(value);
    return /^\d+$/.test(stripped) ? parseInt(stripped, 10) : 0;
}
export function normalizeHookId(value) {
    let normalized = (value ?? "").trim();
    let previous = "";
    while (normalized && normalized !== previous) {
        previous = normalized;
        normalized = normalized
            .replace(/^\[(.+?)\]\([^)]+\)$/u, "$1")
            .replace(/^\*\*(.+)\*\*$/u, "$1")
            .replace(/^__(.+)__$/u, "$1")
            .replace(/^\*(.+)\*$/u, "$1")
            .replace(/^_(.+)_$/u, "$1")
            .replace(/^`(.+)`$/u, "$1")
            .replace(/^~~(.+)~~$/u, "$1")
            .trim();
    }
    return normalized;
}
function parsePendingHookRow(row) {
    const legacyShape = row.length < 8;
    const payoffTiming = legacyShape ? undefined : normalizeHookPayoffTiming(row[6]);
    const notes = legacyShape ? (row[6] ?? "") : (row[7] ?? "");
    return {
        hookId: normalizeHookId(row[0]),
        startChapter: parseStrictChapterInteger(row[1]),
        type: row[2] ?? "",
        status: row[3] ?? "open",
        lastAdvancedChapter: parseStrictChapterInteger(row[4]),
        expectedPayoff: row[5] ?? "",
        payoffTiming,
        notes,
    };
}
function escapeTableCell(value) {
    return String(value).replace(/\|/g, "\\|").trim();
}
//# sourceMappingURL=story-markdown.js.map