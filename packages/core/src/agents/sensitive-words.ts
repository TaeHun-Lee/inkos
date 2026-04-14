/**
 * Sensitive word detection — rule-based analysis (no LLM).
 *
 * Detects politically sensitive, sexually explicit, and extremely violent terms
 * in Chinese web novel content. Used in audit pipeline to flag or block content.
 */

import type { AuditIssue } from "./continuity.js";

export interface SensitiveWordMatch {
  readonly word: string;
  readonly count: number;
  readonly severity: "block" | "warn";
}

export interface SensitiveWordResult {
  readonly issues: ReadonlyArray<AuditIssue>;
  readonly found: ReadonlyArray<SensitiveWordMatch>;
}

type SensitiveWordLanguage = "zh" | "en" | "ko";

const POLITICAL_WORDS: Record<SensitiveWordLanguage, ReadonlyArray<string>> = {
  zh: [
    "习近平", "习主席", "习总书记", "共产党", "中国共产党", "共青团",
    "六四", "天安门事件", "天安门广场事件", "法轮功", "法轮大法",
    "台独", "藏独", "疆独", "港独",
    "新疆集中营", "再教育营",
    "维吾尔", "达赖喇嘛", "达赖",
    "刘晓波", "艾未未", "赵紫阳",
    "文化大革命", "文革", "大跃进",
    "反右运动", "镇压", "六四屠杀",
    "中南海", "政治局常委",
    "翻墙", "防火长城",
  ],
  en: [],
  ko: ["대통령", "국회의원", "여당", "야당"],
};

const SEXUAL_WORDS: Record<SensitiveWordLanguage, ReadonlyArray<string>> = {
  zh: [
    "性交", "做爱", "口交", "肛交", "自慰", "手淫",
    "阴茎", "阴道", "阴蒂", "乳房", "乳头",
    "射精", "高潮", "潮吹",
    "淫荡", "淫乱", "荡妇", "婊子",
    "强奸", "轮奸",
  ],
  en: [],
  ko: [
    "성행위", "성관계", "자위", "강간", "성폭행", "성추행",
    "음경", "질", "유두", "사정", "오르가즘",
    "근친", "수간", "소아성애",
  ],
};

const VIOLENCE_EXTREME: Record<SensitiveWordLanguage, ReadonlyArray<string>> = {
  zh: [
    "肢解", "碎尸", "挖眼", "剥皮", "开膛破肚",
    "虐杀", "凌迟", "活剥", "活埋", "烹煮活人",
  ],
  en: [],
  ko: ["참수", "내장", "사지절단", "고문", "학살", "생체실험", "인체해부", "식인", "자해"],
};

interface WordListEntry {
  readonly words: ReadonlyArray<string>;
  readonly severity: "block" | "warn";
  readonly label: Record<SensitiveWordLanguage, string>;
  readonly englishLabel: string;
}

const WORD_LISTS: ReadonlyArray<WordListEntry> = [
  {
    words: [],
    severity: "block",
    label: { zh: "政治敏感词", en: "political sensitive terms", ko: "정치 민감어" },
    englishLabel: "political sensitive terms",
  },
  {
    words: [],
    severity: "warn",
    label: { zh: "色情敏感词", en: "sexual sensitive terms", ko: "성적 민감어" },
    englishLabel: "sexual sensitive terms",
  },
  {
    words: [],
    severity: "warn",
    label: { zh: "极端暴力词", en: "extreme violence terms", ko: "극단적 폭력어" },
    englishLabel: "extreme violence terms",
  },
];

function resolveWords(entry: WordListEntry, language: SensitiveWordLanguage): ReadonlyArray<string> {
  if (entry.englishLabel === "political sensitive terms") return POLITICAL_WORDS[language];
  if (entry.englishLabel === "sexual sensitive terms") return SEXUAL_WORDS[language];
  return VIOLENCE_EXTREME[language];
}

function localize(language: SensitiveWordLanguage, en: string, zh: string, ko: string): string {
  if (language === "en") return en;
  if (language === "ko") return ko;
  return zh;
}

/**
 * Analyze text content for sensitive words.
 * Returns issues that can be merged into audit results.
 */
export function analyzeSensitiveWords(
  content: string,
  customWords?: ReadonlyArray<string>,
  language: SensitiveWordLanguage = "zh",
): SensitiveWordResult {
  const found: SensitiveWordMatch[] = [];
  const issues: AuditIssue[] = [];
  const joiner = language === "zh" ? "、" : ", ";

  // Check built-in word lists
  for (const list of WORD_LISTS) {
    const matches = scanWords(content, resolveWords(list, language), list.severity);
    if (matches.length > 0) {
      found.push(...matches);
      const wordSummary = matches.map((m) => `"${m.word}"×${m.count}`).join(joiner);
      issues.push({
        severity: list.severity === "block" ? "critical" : "warning",
        category: localize(language, "Sensitive terms", "敏感词", "민감어"),
        description: localize(
          language,
          `Detected ${list.englishLabel}: ${wordSummary}`,
          `检测到${list.label.zh}：${wordSummary}`,
          `${list.label.ko}가 감지되었습니다: ${wordSummary}`,
        ),
        suggestion: localize(
          language,
          list.severity === "block"
            ? "You must remove or replace these blocked terms before publication"
            : `Replace or soften these ${list.englishLabel} to reduce moderation risk`,
          list.severity === "block"
            ? "必须删除或替换政治敏感词，否则无法发布"
            : `建议替换或弱化${list.label.zh}，避免平台审核问题`,
          list.severity === "block"
            ? "출판 전 해당 차단 단어를 삭제하거나 교체해야 합니다."
            : `${list.label.ko}를 완화하거나 대체해 심의 위험을 낮추세요.`,
        ),
      });
    }
  }

  // Check custom words
  if (customWords && customWords.length > 0) {
    const customMatches = scanWords(content, customWords, "warn");
    if (customMatches.length > 0) {
      found.push(...customMatches);
      const wordSummary = customMatches.map((m) => `"${m.word}"×${m.count}`).join(joiner);
      issues.push({
        severity: "warning",
        category: localize(language, "Sensitive terms", "敏感词", "민감어"),
        description: localize(
          language,
          `Detected custom sensitive term(s): ${wordSummary}`,
          `检测到自定义敏感词：${wordSummary}`,
          `사용자 정의 민감어가 감지되었습니다: ${wordSummary}`,
        ),
        suggestion: localize(
          language,
          "Replace or remove these terms according to project rules",
          "根据项目规则替换或删除这些词语",
          "프로젝트 규칙에 따라 해당 단어를 교체하거나 삭제하세요.",
        ),
      });
    }
  }

  return { issues, found };
}

function scanWords(
  content: string,
  words: ReadonlyArray<string>,
  severity: "block" | "warn",
): ReadonlyArray<SensitiveWordMatch> {
  const matches: SensitiveWordMatch[] = [];
  for (const word of words) {
    const regex = new RegExp(escapeRegExp(word), "g");
    const hits = content.match(regex);
    if (hits && hits.length > 0) {
      matches.push({ word, count: hits.length, severity });
    }
  }
  return matches;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
