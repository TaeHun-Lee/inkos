/**
 * Structural AI-tell detection — pure rule-based analysis (no LLM).
 *
 * Detects patterns common in AI-generated Chinese text:
 * - dim 20: Paragraph length uniformity (low variance)
 * - dim 21: Filler/hedge word density
 * - dim 22: Formulaic transition patterns
 * - dim 23: List-like structure (consecutive same-prefix sentences)
 */

export interface AITellIssue {
  readonly severity: "warning" | "info";
  readonly category: string;
  readonly description: string;
  readonly suggestion: string;
}

export interface AITellResult {
  readonly issues: ReadonlyArray<AITellIssue>;
}

type AITellLanguage = "zh" | "en" | "ko";

const HEDGE_WORDS: Record<AITellLanguage, ReadonlyArray<string>> = {
  zh: ["似乎", "可能", "或许", "大概", "某种程度上", "一定程度上", "在某种意义上"],
  en: ["seems", "seemed", "perhaps", "maybe", "apparently", "in some ways", "to some extent"],
  ko: [
    "어쩌면", "아마도", "혹시", "다소", "약간", "어느 정도",
    "그런 셈이다", "일종의", "말하자면", "사실상", "거의",
    "비교적", "상당히", "꽤나", "나름대로", "어찌 보면",
  ],
};

const TRANSITION_WORDS: Record<AITellLanguage, ReadonlyArray<string>> = {
  zh: ["然而", "不过", "与此同时", "另一方面", "尽管如此", "话虽如此", "但值得注意的是"],
  en: ["however", "meanwhile", "on the other hand", "nevertheless", "even so", "still"],
  ko: [
    "그러나", "하지만", "그런데", "한편", "반면에", "게다가",
    "더욱이", "뿐만 아니라", "따라서", "그러므로", "결국",
    "마침내", "동시에", "이윽고", "그때", "순간",
    "갑자기", "문득", "이내", "차마",
  ],
};

function localize(language: AITellLanguage, en: string, zh: string, ko: string): string {
  if (language === "en") return en;
  if (language === "ko") return ko;
  return zh;
}

/**
 * Analyze text content for structural AI-tell patterns.
 * Returns issues that can be merged into audit results.
 */
export function analyzeAITells(content: string, language: AITellLanguage = "zh"): AITellResult {
  const issues: AITellIssue[] = [];
  const isLatinScriptLanguage = language === "en" || language === "ko";
  const joiner = language === "zh" ? "、" : ", ";

  const paragraphs = content
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  // dim 20: Paragraph length uniformity (needs ≥3 paragraphs)
  if (paragraphs.length >= 3) {
    const paragraphLengths = paragraphs.map((p) => p.length);
    const mean = paragraphLengths.reduce((a, b) => a + b, 0) / paragraphLengths.length;
    if (mean > 0) {
      const variance = paragraphLengths.reduce((sum, l) => sum + (l - mean) ** 2, 0) / paragraphLengths.length;
      const stdDev = Math.sqrt(variance);
      const cv = stdDev / mean;
      if (cv < 0.15) {
        issues.push({
          severity: "warning",
          category: localize(language, "Paragraph uniformity", "段落等长", "문단 획일성"),
          description: localize(
            language,
            `Paragraph-length coefficient of variation is only ${cv.toFixed(3)} (threshold <0.15), which suggests unnaturally uniform paragraph sizing`,
            `段落长度变异系数仅${cv.toFixed(3)}（阈值<0.15），段落长度过于均匀，呈现AI生成特征`,
            `문단 길이 변동계수가 ${cv.toFixed(3)}에 불과합니다(기준 <0.15). 문단 길이가 지나치게 비슷합니다.`,
          ),
          suggestion: localize(
            language,
            "Increase paragraph-length contrast: use shorter beats for impact and longer blocks for immersive detail",
            "增加段落长度差异：短段落用于节奏加速或冲击，长段落用于沉浸描写",
            "짧은 문단과 긴 문단을 섞어 문단 길이 대비를 키우세요.",
          ),
        });
      }
    }
  }

  // dim 21: Hedge word density
  const totalChars = content.length;
  if (totalChars > 0) {
    let hedgeCount = 0;
    for (const word of HEDGE_WORDS[language]) {
      const regex = new RegExp(word, language === "en" ? "gi" : "g");
      const matches = content.match(regex);
      hedgeCount += matches?.length ?? 0;
    }
    const hedgeDensity = hedgeCount / (totalChars / 1000);
    if (hedgeDensity > 3) {
      issues.push({
        severity: "warning",
        category: localize(language, "Hedge density", "套话密度", "회피어"),
        description: localize(
          language,
          `Hedge-word density is ${hedgeDensity.toFixed(1)} per 1k characters (threshold >3), making the prose sound overly tentative`,
          `套话词（似乎/可能/或许等）密度为${hedgeDensity.toFixed(1)}次/千字（阈值>3），语气过于模糊犹豫`,
          `회피어 밀도가 1,000자당 ${hedgeDensity.toFixed(1)}회입니다(기준 >3). 문체가 과하게 머뭇거립니다.`,
        ),
        suggestion: localize(
          language,
          "Replace hedges with firmer narration: remove vague qualifiers and use concrete detail instead",
          "用确定性叙述替代模糊表达：去掉「似乎」直接描述状态，用具体细节替代「可能」",
          "회피어를 구체적인 표현으로 바꾸세요. 모호한 수식어 대신 감각과 행동을 직접 쓰세요.",
        ),
      });
    }
  }

  // dim 22: Formulaic transition repetition
  const transitionCounts: Record<string, number> = {};
  for (const word of TRANSITION_WORDS[language]) {
    const regex = new RegExp(word, language === "en" ? "gi" : "g");
    const matches = content.match(regex);
    const count = matches?.length ?? 0;
    if (count > 0) {
      transitionCounts[language === "en" ? word.toLowerCase() : word] = count;
    }
  }
  const repeatedTransitions = Object.entries(transitionCounts)
    .filter(([, count]) => count >= 3);
  if (repeatedTransitions.length > 0) {
    const detail = repeatedTransitions
      .map(([word, count]) => `"${word}"×${count}`)
      .join(joiner);
    issues.push({
      severity: "warning",
      category: localize(language, "Formulaic transitions", "公式化转折", "전환어 밀도"),
      description: localize(
        language,
        `Transition words repeat too often: ${detail}. Reusing the same transition pattern 3+ times creates a formulaic AI texture`,
        `转折词重复使用：${detail}。同一转折模式≥3次暴露AI生成痕迹`,
        `전환어가 반복됩니다: ${detail}. 같은 전환 패턴이 3회 이상 반복됩니다.`,
      ),
      suggestion: localize(
        language,
        "Let scenes pivot through action, timing, or viewpoint shifts instead of repeating the same transitions",
        "用情节自然转折替代转折词，或换用不同的过渡手法（动作切入、时间跳跃、视角切换）",
        "전환어 대신 행동, 타이밍, 시점 이동으로 장면을 전환하세요.",
      ),
    });
  }

  // dim 23: List-like structure (consecutive sentences with same prefix pattern)
  const sentences = content
    .split(language === "zh" ? /[。！？\n]/ : /[.!?\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  if (sentences.length >= 3) {
    let consecutiveSamePrefix = 1;
    let maxConsecutive = 1;
    for (let i = 1; i < sentences.length; i++) {
      const prevPrefix = isLatinScriptLanguage
        ? sentences[i - 1]!.split(/\s+/)[0]?.toLowerCase() ?? ""
        : sentences[i - 1]!.slice(0, 2);
      const currPrefix = isLatinScriptLanguage
        ? sentences[i]!.split(/\s+/)[0]?.toLowerCase() ?? ""
        : sentences[i]!.slice(0, 2);
      if (prevPrefix === currPrefix) {
        consecutiveSamePrefix++;
        maxConsecutive = Math.max(maxConsecutive, consecutiveSamePrefix);
      } else {
        consecutiveSamePrefix = 1;
      }
    }
    if (maxConsecutive >= 3) {
      issues.push({
        severity: "info",
        category: localize(language, "List-like structure", "列表式结构", "정형화된 도입"),
        description: localize(
          language,
          `Detected ${maxConsecutive} consecutive sentences with the same opening pattern, creating a list-like generated cadence`,
          `检测到${maxConsecutive}句连续以相同开头的句子，呈现列表式AI生成结构`,
          `${maxConsecutive}개의 문장이 비슷한 도입으로 연속 시작됩니다. 정형화된 전개로 읽힙니다.`,
        ),
        suggestion: localize(
          language,
          "Vary how sentences open: change subject, timing, or action entry to break the list effect",
          "变换句式开头：用不同主语、时间词、动作词开头，打破列表感",
          "문장 시작을 바꾸세요. 주어, 타이밍, 행동 진입점을 번갈아 사용하세요.",
        ),
      });
    }
  }

  return { issues };
}
