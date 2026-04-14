import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { BaseAgent } from "./base.js";
import { parseBookRules } from "../models/book-rules.js";
import { ChapterIntentSchema } from "../models/input-governance.js";
import { parseChapterSummariesMarkdown, renderHookSnapshot, renderSummarySnapshot, retrieveMemorySelection, } from "../utils/memory-retrieval.js";
import { analyzeChapterCadence } from "../utils/chapter-cadence.js";
import { buildPlannerHookAgenda } from "../utils/hook-agenda.js";
export class PlannerAgent extends BaseAgent {
    get name() {
        return "planner";
    }
    async planChapter(input) {
        const storyDir = join(input.bookDir, "story");
        const runtimeDir = join(storyDir, "runtime");
        await mkdir(runtimeDir, { recursive: true });
        const sourcePaths = {
            authorIntent: join(storyDir, "author_intent.md"),
            currentFocus: join(storyDir, "current_focus.md"),
            storyBible: join(storyDir, "story_bible.md"),
            volumeOutline: join(storyDir, "volume_outline.md"),
            chapterSummaries: join(storyDir, "chapter_summaries.md"),
            bookRules: join(storyDir, "book_rules.md"),
            currentState: join(storyDir, "current_state.md"),
        };
        const [authorIntent, currentFocus, storyBible, volumeOutline, chapterSummaries, bookRulesRaw, currentState,] = await Promise.all([
            this.readFileOrDefault(sourcePaths.authorIntent),
            this.readFileOrDefault(sourcePaths.currentFocus),
            this.readFileOrDefault(sourcePaths.storyBible),
            this.readFileOrDefault(sourcePaths.volumeOutline),
            this.readFileOrDefault(sourcePaths.chapterSummaries),
            this.readFileOrDefault(sourcePaths.bookRules),
            this.readFileOrDefault(sourcePaths.currentState),
        ]);
        const outlineNode = this.findOutlineNode(volumeOutline, input.chapterNumber);
        const matchedOutlineAnchor = this.hasMatchedOutlineAnchor(volumeOutline, input.chapterNumber);
        const goal = this.deriveGoal(input.externalContext, currentFocus, authorIntent, outlineNode, input.chapterNumber);
        const parsedRules = parseBookRules(bookRulesRaw);
        const mustKeep = this.collectMustKeep(currentState, storyBible);
        const mustAvoid = this.collectMustAvoid(currentFocus, parsedRules.rules.prohibitions);
        const styleEmphasis = this.collectStyleEmphasis(authorIntent, currentFocus);
        const conflicts = this.collectConflicts(input.externalContext, currentFocus, outlineNode, volumeOutline);
        const planningAnchor = conflicts.length > 0 ? undefined : outlineNode;
        const memorySelection = await retrieveMemorySelection({
            bookDir: input.bookDir,
            chapterNumber: input.chapterNumber,
            goal,
            outlineNode: planningAnchor,
            mustKeep,
        });
        const activeHookCount = memorySelection.activeHooks.filter((hook) => hook.status !== "resolved" && hook.status !== "deferred").length;
        const hookAgenda = buildPlannerHookAgenda({
            hooks: memorySelection.activeHooks,
            chapterNumber: input.chapterNumber,
            targetChapters: input.book.targetChapters,
            language: input.book.language ?? "zh",
        });
        const directives = this.buildStructuredDirectives({
            chapterNumber: input.chapterNumber,
            language: input.book.language,
            volumeOutline,
            outlineNode,
            matchedOutlineAnchor,
            chapterSummaries,
        });
        const intent = ChapterIntentSchema.parse({
            chapter: input.chapterNumber,
            goal,
            outlineNode,
            ...directives,
            mustKeep,
            mustAvoid,
            styleEmphasis,
            conflicts,
            hookAgenda,
        });
        const runtimePath = join(runtimeDir, `chapter-${String(input.chapterNumber).padStart(4, "0")}.intent.md`);
        const intentMarkdown = this.renderIntentMarkdown(intent, input.book.language ?? "zh", renderHookSnapshot(memorySelection.hooks, input.book.language ?? "zh"), renderSummarySnapshot(memorySelection.summaries, input.book.language ?? "zh"), activeHookCount);
        await writeFile(runtimePath, intentMarkdown, "utf-8");
        return {
            intent,
            intentMarkdown,
            plannerInputs: [
                ...Object.values(sourcePaths),
                join(storyDir, "pending_hooks.md"),
                ...(memorySelection.dbPath ? [memorySelection.dbPath] : []),
            ],
            runtimePath,
        };
    }
    buildStructuredDirectives(input) {
        const recentSummaries = parseChapterSummariesMarkdown(input.chapterSummaries)
            .filter((summary) => summary.chapter < input.chapterNumber)
            .sort((left, right) => left.chapter - right.chapter)
            .slice(-4);
        const cadence = analyzeChapterCadence({
            language: this.isChineseLanguage(input.language) ? "zh" : this.isKoreanLanguage(input.language) ? "ko" : "en",
            rows: recentSummaries.map((summary) => ({
                chapter: summary.chapter,
                title: summary.title,
                mood: summary.mood,
                chapterType: summary.chapterType,
            })),
        });
        return {
            arcDirective: this.buildArcDirective(input.language, input.volumeOutline, input.outlineNode, input.matchedOutlineAnchor),
            sceneDirective: this.buildSceneDirective(input.language, cadence),
            moodDirective: this.buildMoodDirective(input.language, cadence),
            titleDirective: this.buildTitleDirective(input.language, cadence),
        };
    }
    deriveGoal(externalContext, currentFocus, authorIntent, outlineNode, chapterNumber) {
        const first = this.extractFirstDirective(externalContext);
        if (first)
            return first;
        const localOverride = this.extractLocalOverrideGoal(currentFocus);
        if (localOverride)
            return localOverride;
        const outline = this.extractFirstDirective(outlineNode);
        if (outline)
            return outline;
        const focus = this.extractFocusGoal(currentFocus);
        if (focus)
            return focus;
        const author = this.extractFirstDirective(authorIntent);
        if (author)
            return author;
        return `Advance chapter ${chapterNumber} with clear narrative focus.`;
    }
    collectMustKeep(currentState, storyBible) {
        return this.unique([
            ...this.extractListItems(currentState, 2),
            ...this.extractListItems(storyBible, 2),
        ]).slice(0, 4);
    }
    collectMustAvoid(currentFocus, prohibitions) {
        const avoidSection = this.extractSection(currentFocus, [
            "avoid",
            "must avoid",
            "禁止",
            "避免",
            "避雷",
            "피해야 할 것",
            "금지",
            "주의",
            "회피",
            "하지 말 것",
        ]);
        const focusAvoids = avoidSection
            ? this.extractListItems(avoidSection, 10)
            : currentFocus
                .split("\n")
                .map((line) => line.trim())
                .filter((line) => line.startsWith("-") &&
                /avoid|don't|do not|不要|别|禁止|피하|금지|하지 말|삼가|회피/i.test(line))
                .map((line) => this.cleanListItem(line))
                .filter((line) => Boolean(line));
        return this.unique([...focusAvoids, ...prohibitions]).slice(0, 6);
    }
    collectStyleEmphasis(authorIntent, currentFocus) {
        return this.unique([
            ...this.extractFocusStyleItems(currentFocus),
            ...this.extractListItems(authorIntent, 2),
        ]).slice(0, 4);
    }
    collectConflicts(externalContext, currentFocus, outlineNode, volumeOutline) {
        const outlineText = outlineNode ?? volumeOutline;
        if (!outlineText || outlineText === "(文件尚未创建)")
            return [];
        if (externalContext) {
            const indicatesOverride = /ignore|skip|defer|instead|不要|别|先别|暂停|무시|건너뛰|미루|대신|잠시|보류/i.test(externalContext);
            if (!indicatesOverride && this.hasKeywordOverlap(externalContext, outlineText))
                return [];
            return [
                {
                    type: "outline_vs_request",
                    resolution: "allow local outline deferral",
                },
            ];
        }
        const localOverride = this.extractLocalOverrideGoal(currentFocus);
        if (!localOverride || !outlineNode) {
            return [];
        }
        return [
            {
                type: "outline_vs_current_focus",
                resolution: "allow explicit current focus override",
                detail: localOverride,
            },
        ];
    }
    extractFirstDirective(content) {
        if (!content)
            return undefined;
        return content
            .split("\n")
            .map((line) => line.trim())
            .find((line) => line.length > 0
            && !line.startsWith("#")
            && !line.startsWith("-")
            && !this.isTemplatePlaceholder(line));
    }
    extractListItems(content, limit) {
        return content
            .split("\n")
            .map((line) => line.trim())
            .filter((line) => line.startsWith("-"))
            .map((line) => this.cleanListItem(line))
            .filter((line) => Boolean(line))
            .slice(0, limit);
    }
    extractFocusGoal(currentFocus) {
        const focusSection = this.extractSection(currentFocus, [
            "active focus",
            "focus",
            "当前聚焦",
            "当前焦点",
            "近期聚焦",
            "현재 초점",
            "활성 초점",
            "현재 집중",
            "현재 중점",
            "우선 초점",
        ]) ?? currentFocus;
        const directives = this.extractFocusStyleItems(focusSection, 3);
        if (directives.length === 0) {
            return this.extractFirstDirective(focusSection);
        }
        return directives.join(this.containsChinese(focusSection) ? "；" : "; ");
    }
    extractLocalOverrideGoal(currentFocus) {
        const overrideSection = this.extractSection(currentFocus, [
            "local override",
            "explicit override",
            "chapter override",
            "local task override",
            "局部覆盖",
            "本章覆盖",
            "临时覆盖",
            "当前覆盖",
            "로컬 오버라이드",
            "명시적 오버라이드",
            "이번 화 오버라이드",
            "임시 오버라이드",
            "현재 오버라이드",
        ]);
        if (!overrideSection) {
            return undefined;
        }
        const directives = this.extractListItems(overrideSection, 3);
        if (directives.length > 0) {
            return directives.join(this.containsChinese(overrideSection) ? "；" : "; ");
        }
        return this.extractFirstDirective(overrideSection);
    }
    extractFocusStyleItems(currentFocus, limit = 3) {
        const focusSection = this.extractSection(currentFocus, [
            "active focus",
            "focus",
            "当前聚焦",
            "当前焦点",
            "近期聚焦",
            "현재 초점",
            "활성 초점",
            "현재 집중",
            "현재 중점",
            "우선 초점",
        ]) ?? currentFocus;
        return this.extractListItems(focusSection, limit);
    }
    buildArcDirective(language, volumeOutline, outlineNode, matchedOutlineAnchor) {
        if (matchedOutlineAnchor || !outlineNode || volumeOutline === "(文件尚未创建)") {
            return undefined;
        }
        return this.isChineseLanguage(language)
            ? "不要继续依赖卷纲的 fallback 指令，必须把本章推进到新的弧线节点或地点变化。"
            : this.isKoreanLanguage(language)
                ? "아웃라인 fallback 지시에만 기대지 말고, 이번 화를 새로운 아크 비트나 장소 변화로 밀어가세요."
                : "Do not keep leaning on the outline fallback. Force this chapter toward a fresh arc beat or location change.";
    }
    buildSceneDirective(language, cadence) {
        if (cadence.scenePressure?.pressure !== "high") {
            return undefined;
        }
        const repeatedType = cadence.scenePressure.repeatedType;
        return this.isChineseLanguage(language)
            ? `最近章节连续停留在“${repeatedType}”，本章必须更换场景容器、地点或行动方式。`
            : this.isKoreanLanguage(language)
                ? `최근 화들이 "${repeatedType}" 패턴에 머물러 있습니다. 이번 화는 장면 용기, 장소, 행동 방식을 바꾸세요.`
                : `Recent chapters are stuck in repeated ${repeatedType} beats. Change the scene container, location, or action pattern this chapter.`;
    }
    buildMoodDirective(language, cadence) {
        if (cadence.moodPressure?.pressure !== "high") {
            return undefined;
        }
        const moods = cadence.moodPressure.recentMoods;
        return this.isChineseLanguage(language)
            ? `最近${moods.length}章情绪持续高压（${moods.slice(0, 3).join("、")}），本章必须降调——安排日常/喘息/温情/幽默场景，让读者呼吸。`
            : this.isKoreanLanguage(language)
                ? `최근 ${moods.length}화가 계속 고압 감정선(${moods.slice(0, 3).join(", ")})입니다. 이번 화는 일상, 숨 고르기, 온기, 유머로 톤을 낮춰 독자에게 숨을 주세요.`
                : `The last ${moods.length} chapters have been relentlessly tense (${moods.slice(0, 3).join(", ")}). This chapter must downshift — write a quieter scene with warmth, humor, or breathing room.`;
    }
    buildTitleDirective(language, cadence) {
        if (cadence.titlePressure?.pressure !== "high") {
            return undefined;
        }
        const repeatedToken = cadence.titlePressure.repeatedToken;
        return this.isChineseLanguage(language)
            ? `标题不要再围绕“${repeatedToken}”重复命名，换一个新的意象或动作焦点。`
            : this.isKoreanLanguage(language)
                ? `이번 화 제목은 더 이상 "${repeatedToken}" 축으로 반복하지 말고, 새로운 이미지나 행동 초점으로 바꾸세요.`
                : `Avoid another ${repeatedToken}-centric title. Pick a new image or action focus for this chapter title.`;
    }
    renderHookBudget(activeCount, language) {
        const cap = 12;
        if (activeCount < 10) {
            return language === "en"
                ? `### Hook Budget\n- ${activeCount} active hooks (capacity: ${cap})`
                : language === "ko"
                    ? `### 복선 예산\n- 현재 활성 복선 ${activeCount}개 (최대 ${cap})`
                    : `### 伏笔预算\n- 当前 ${activeCount} 条活跃伏笔（容量：${cap}）`;
        }
        const remaining = Math.max(0, cap - activeCount);
        return language === "en"
            ? `### Hook Budget\n- ${activeCount} active hooks — approaching capacity (${cap}). Only ${remaining} new hook(s) allowed. Prioritize resolving existing debt over opening new threads.`
            : language === "ko"
                ? `### 복선 예산\n- 현재 활성 복선 ${activeCount}개로 상한(${cap})에 가깝습니다. 신규 복선은 ${remaining}개만 허용됩니다. 새 줄기를 열기보다 기존 부채를 먼저 회수하세요.`
                : `### 伏笔预算\n- 当前 ${activeCount} 条活跃伏笔——接近容量上限（${cap}）。仅剩 ${remaining} 个新坑位。优先回收旧债，不要轻易开新线。`;
    }
    extractSection(content, headings) {
        const targets = headings.map((heading) => this.normalizeHeading(heading));
        const lines = content.split("\n");
        let buffer = null;
        let sectionLevel = 0;
        for (const line of lines) {
            const headingMatch = line.match(/^(#+)\s*(.+?)\s*$/);
            if (headingMatch) {
                const level = headingMatch[1].length;
                const heading = this.normalizeHeading(headingMatch[2]);
                if (buffer && level <= sectionLevel) {
                    break;
                }
                if (targets.includes(heading)) {
                    buffer = [];
                    sectionLevel = level;
                    continue;
                }
            }
            if (buffer) {
                buffer.push(line);
            }
        }
        const section = buffer?.join("\n").trim();
        return section && section.length > 0 ? section : undefined;
    }
    normalizeHeading(heading) {
        return heading
            .toLowerCase()
            .replace(/[*_`:#]/g, "")
            .replace(/\s+/g, " ")
            .trim();
    }
    cleanListItem(line) {
        const cleaned = line.replace(/^-\s*/, "").trim();
        if (cleaned.length === 0)
            return undefined;
        if (/^[-|]+$/.test(cleaned))
            return undefined;
        if (this.isTemplatePlaceholder(cleaned))
            return undefined;
        return cleaned;
    }
    isTemplatePlaceholder(line) {
        const normalized = line.trim();
        if (!normalized)
            return false;
        return (/^\((describe|briefly describe|write)\b[\s\S]*\)$/i.test(normalized)
            || /^（(?:在这里描述|描述|填写|写下)[\s\S]*）$/u.test(normalized)
            || /^\((?:미정|추후|작성|설명)[\s\S]*\)$/u.test(normalized)
            || /^\[(?:미정|TBD|추후)\]$/u.test(normalized));
    }
    containsChinese(content) {
        return /[\u4e00-\u9fff]/.test(content);
    }
    findOutlineNode(volumeOutline, chapterNumber) {
        const lines = volumeOutline.split("\n").map((line) => line.trim()).filter(Boolean);
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index];
            const match = this.matchExactOutlineLine(line, chapterNumber);
            if (!match)
                continue;
            const inlineContent = this.cleanOutlineContent(match[1]);
            if (inlineContent) {
                return inlineContent;
            }
            const nextContent = this.findNextOutlineContent(lines, index + 1);
            if (nextContent) {
                return nextContent;
            }
        }
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index];
            const match = this.matchRangeOutlineLine(line, chapterNumber);
            if (!match)
                continue;
            const inlineContent = this.cleanOutlineContent(match[3]);
            if (inlineContent) {
                return inlineContent;
            }
            const nextContent = this.findNextOutlineContent(lines, index + 1);
            if (nextContent) {
                return nextContent;
            }
        }
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index];
            if (!this.isOutlineAnchorLine(line))
                continue;
            const exactMatch = this.matchAnyExactOutlineLine(line);
            if (exactMatch) {
                const inlineContent = this.cleanOutlineContent(exactMatch[1]);
                if (inlineContent) {
                    return inlineContent;
                }
            }
            const rangeMatch = this.matchAnyRangeOutlineLine(line);
            if (rangeMatch) {
                const inlineContent = this.cleanOutlineContent(rangeMatch[3]);
                if (inlineContent) {
                    return inlineContent;
                }
            }
            const nextContent = this.findNextOutlineContent(lines, index + 1);
            if (nextContent) {
                return nextContent;
            }
            break;
        }
        return this.extractFirstDirective(volumeOutline);
    }
    cleanOutlineContent(content) {
        const cleaned = content?.trim();
        if (!cleaned)
            return undefined;
        if (/^[*_`~:：-]+$/.test(cleaned))
            return undefined;
        return cleaned;
    }
    findNextOutlineContent(lines, startIndex) {
        for (let index = startIndex; index < lines.length; index += 1) {
            const line = lines[index];
            if (!line) {
                continue;
            }
            if (this.isOutlineAnchorLine(line)) {
                return undefined;
            }
            if (line.startsWith("#")) {
                continue;
            }
            const cleaned = this.cleanOutlineContent(line);
            if (cleaned) {
                return cleaned;
            }
        }
        return undefined;
    }
    hasMatchedOutlineAnchor(volumeOutline, chapterNumber) {
        const lines = volumeOutline.split("\n").map((line) => line.trim()).filter(Boolean);
        return lines.some((line) => this.matchExactOutlineLine(line, chapterNumber) !== undefined
            || this.matchRangeOutlineLine(line, chapterNumber) !== undefined);
    }
    matchExactOutlineLine(line, chapterNumber) {
        const patterns = [
            new RegExp(`^(?:#+\\s*)?(?:[-*]\\s+)?(?:\\*\\*)?Chapter\\s*${chapterNumber}(?!\\d|\\s*[-~–—]\\s*\\d)(?:[:：-])?(?:\\*\\*)?\\s*(.*)$`, "i"),
            new RegExp(`^(?:#+\\s*)?(?:[-*]\\s+)?(?:\\*\\*)?第\\s*${chapterNumber}\\s*章(?!\\d|\\s*[-~–—]\\s*\\d)(?:[:：-])?(?:\\*\\*)?\\s*(.*)$`),
            new RegExp(`^(?:#+\\s*)?(?:[-*]\\s+)?(?:\\*\\*)?제\\s*${chapterNumber}\\s*화(?!\\d|\\s*[-~–—]\\s*\\d)(?:[:：-])?(?:\\*\\*)?\\s*(.*)$`),
        ];
        return patterns
            .map((pattern) => line.match(pattern))
            .find((result) => Boolean(result));
    }
    matchAnyExactOutlineLine(line) {
        const patterns = [
            /^(?:#+\s*)?(?:[-*]\s+)?(?:\*\*)?Chapter\s*\d+(?!\s*[-~–—]\s*\d)(?:[:：-])?(?:\*\*)?\s*(.*)$/i,
            /^(?:#+\s*)?(?:[-*]\s+)?(?:\*\*)?第\s*\d+\s*章(?!\s*[-~–—]\s*\d)(?:[:：-])?(?:\*\*)?\s*(.*)$/i,
            /^(?:#+\s*)?(?:[-*]\s+)?(?:\*\*)?제\s*\d+\s*화(?!\s*[-~–—]\s*\d)(?:[:：-])?(?:\*\*)?\s*(.*)$/i,
        ];
        return patterns
            .map((pattern) => line.match(pattern))
            .find((result) => Boolean(result));
    }
    matchRangeOutlineLine(line, chapterNumber) {
        const match = this.matchAnyRangeOutlineLine(line);
        if (!match)
            return undefined;
        if (this.isChapterWithinRange(match[1], match[2], chapterNumber)) {
            return match;
        }
        return undefined;
    }
    matchAnyRangeOutlineLine(line) {
        const patterns = [
            /^(?:#+\s*)?(?:[-*]\s+)?(?:\*\*)?Chapter\s*(\d+)\s*[-~–—]\s*(\d+)\b(?:[:：-])?(?:\*\*)?\s*(.*)$/i,
            /^(?:#+\s*)?(?:[-*]\s+)?(?:\*\*)?第\s*(\d+)\s*[-~–—]\s*(\d+)\s*章(?:[:：-])?(?:\*\*)?\s*(.*)$/i,
            /^(?:#+\s*)?(?:[-*]\s+)?(?:\*\*)?제\s*(\d+)\s*[-~–—]\s*(\d+)\s*화(?:[:：-])?(?:\*\*)?\s*(.*)$/i,
        ];
        return patterns
            .map((pattern) => line.match(pattern))
            .find((result) => Boolean(result));
    }
    isOutlineAnchorLine(line) {
        return this.matchAnyExactOutlineLine(line) !== undefined
            || this.matchAnyRangeOutlineLine(line) !== undefined;
    }
    isChapterWithinRange(startText, endText, chapterNumber) {
        const start = Number.parseInt(startText ?? "", 10);
        const end = Number.parseInt(endText ?? "", 10);
        if (!Number.isFinite(start) || !Number.isFinite(end))
            return false;
        const lower = Math.min(start, end);
        const upper = Math.max(start, end);
        return chapterNumber >= lower && chapterNumber <= upper;
    }
    hasKeywordOverlap(left, right) {
        const keywords = this.extractKeywords(left);
        if (keywords.length === 0)
            return false;
        const normalizedRight = right.toLowerCase();
        return keywords.some((keyword) => normalizedRight.includes(keyword.toLowerCase()));
    }
    extractKeywords(content) {
        const english = content.match(/[a-z]{4,}/gi) ?? [];
        const chinese = content.match(/[\u4e00-\u9fff]{2,4}/g) ?? [];
        const korean = content.match(/[가-힣]{2,5}/g) ?? [];
        return this.unique([...english, ...chinese, ...korean]);
    }
    renderIntentMarkdown(intent, language, pendingHooks, chapterSummaries, activeHookCount) {
        const conflictLines = intent.conflicts.length > 0
            ? intent.conflicts.map((conflict) => `- ${conflict.type}: ${conflict.resolution}`).join("\n")
            : "- none";
        const mustKeep = intent.mustKeep.length > 0
            ? intent.mustKeep.map((item) => `- ${item}`).join("\n")
            : "- none";
        const mustAvoid = intent.mustAvoid.length > 0
            ? intent.mustAvoid.map((item) => `- ${item}`).join("\n")
            : "- none";
        const styleEmphasis = intent.styleEmphasis.length > 0
            ? intent.styleEmphasis.map((item) => `- ${item}`).join("\n")
            : "- none";
        const directives = [
            intent.arcDirective ? `- arc: ${intent.arcDirective}` : undefined,
            intent.sceneDirective ? `- scene: ${intent.sceneDirective}` : undefined,
            intent.moodDirective ? `- mood: ${intent.moodDirective}` : undefined,
            intent.titleDirective ? `- title: ${intent.titleDirective}` : undefined,
        ].filter(Boolean).join("\n") || "- none";
        const hookAgenda = [
            "### Must Advance",
            intent.hookAgenda.mustAdvance.length > 0
                ? intent.hookAgenda.mustAdvance.map((item) => `- ${item}`).join("\n")
                : "- none",
            "",
            "### Eligible Resolve",
            intent.hookAgenda.eligibleResolve.length > 0
                ? intent.hookAgenda.eligibleResolve.map((item) => `- ${item}`).join("\n")
                : "- none",
            "",
            "### Stale Debt",
            intent.hookAgenda.staleDebt.length > 0
                ? intent.hookAgenda.staleDebt.map((item) => `- ${item}`).join("\n")
                : "- none",
            "",
            "### Avoid New Hook Families",
            intent.hookAgenda.avoidNewHookFamilies.length > 0
                ? intent.hookAgenda.avoidNewHookFamilies.map((item) => `- ${item}`).join("\n")
                : "- none",
            "",
            this.renderHookBudget(activeHookCount, language),
        ].join("\n");
        if (language === "ko") {
            return [
                "# 본화 의도",
                "",
                "## 목표",
                intent.goal,
                "",
                "## 아웃라인 노드",
                intent.outlineNode ?? "(없음)",
                "",
                "## 반드시 유지",
                mustKeep,
                "",
                "## 반드시 회피",
                mustAvoid,
                "",
                "## 스타일 강조",
                styleEmphasis,
                "",
                "## 구조화 지시",
                directives,
                "",
                "## 복선 아젠다",
                hookAgenda,
                "",
                "## 충돌",
                conflictLines,
                "",
                "## 복선 현황 스냅샷",
                pendingHooks,
                "",
                "## 화별 요약 스냅샷",
                chapterSummaries,
                "",
            ].join("\n");
        }
        return [
            "# Chapter Intent",
            "",
            "## Goal",
            intent.goal,
            "",
            "## Outline Node",
            intent.outlineNode ?? "(not found)",
            "",
            "## Must Keep",
            mustKeep,
            "",
            "## Must Avoid",
            mustAvoid,
            "",
            "## Style Emphasis",
            styleEmphasis,
            "",
            "## Structured Directives",
            directives,
            "",
            "## Hook Agenda",
            hookAgenda,
            "",
            "## Conflicts",
            conflictLines,
            "",
            "## Pending Hooks Snapshot",
            pendingHooks,
            "",
            "## Chapter Summaries Snapshot",
            chapterSummaries,
            "",
        ].join("\n");
    }
    unique(values) {
        return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
    }
    isChineseLanguage(language) {
        return (language ?? "zh").toLowerCase().startsWith("zh");
    }
    isKoreanLanguage(language) {
        return (language ?? "").toLowerCase().startsWith("ko");
    }
    async readFileOrDefault(path) {
        try {
            return await readFile(path, "utf-8");
        }
        catch {
            return "(文件尚未创建)";
        }
    }
}
//# sourceMappingURL=planner.js.map