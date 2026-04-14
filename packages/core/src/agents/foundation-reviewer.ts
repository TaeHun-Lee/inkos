import { BaseAgent } from "./base.js";
import type { ArchitectOutput } from "./architect.js";

export interface FoundationReviewResult {
  readonly passed: boolean;
  readonly totalScore: number;
  readonly dimensions: ReadonlyArray<{
    readonly name: string;
    readonly score: number;
    readonly feedback: string;
  }>;
  readonly overallFeedback: string;
}

const PASS_THRESHOLD = 80;
const DIMENSION_FLOOR = 60;

export class FoundationReviewerAgent extends BaseAgent {
  get name(): string {
    return "foundation-reviewer";
  }

  async review(params: {
    readonly foundation: ArchitectOutput;
    readonly mode: "original" | "fanfic" | "series";
    readonly sourceCanon?: string;
    readonly styleGuide?: string;
    readonly language: "zh" | "en" | "ko";
  }): Promise<FoundationReviewResult> {
    const canonBlock = params.sourceCanon
      ? `\n## ${params.language === "en" ? "Source Canon Reference" : params.language === "ko" ? "원작 정전 참조" : "原作正典参照"}\n${params.sourceCanon.slice(0, 8000)}\n`
      : "";
    const styleBlock = params.styleGuide
      ? `\n## ${params.language === "en" ? "Source Style Reference" : params.language === "ko" ? "원작 문체 참조" : "原作风格参照"}\n${params.styleGuide.slice(0, 2000)}\n`
      : "";

    const dimensions = params.mode === "original"
      ? this.originalDimensions(params.language)
      : this.derivativeDimensions(params.language, params.mode);

    const systemPrompt = params.language === "en"
      ? this.buildEnglishReviewPrompt(dimensions, canonBlock, styleBlock)
      : params.language === "ko"
        ? this.buildKoreanReviewPrompt(dimensions, canonBlock, styleBlock)
        : this.buildChineseReviewPrompt(dimensions, canonBlock, styleBlock);

    const userPrompt = this.buildFoundationExcerpt(params.foundation, params.language);

    const response = await this.chat([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ], { maxTokens: 4096, temperature: 0.3 });

    return this.parseReviewResult(response.content, dimensions);
  }

  private originalDimensions(language: "zh" | "en" | "ko"): ReadonlyArray<string> {
    return language === "en"
      ? [
          "Core Conflict (Is there a clear, compelling central conflict that can sustain 40 chapters?)",
          "Opening Momentum (Can the first 5 chapters create a page-turning hook?)",
          "World Coherence (Is the worldbuilding internally consistent and specific?)",
          "Character Differentiation (Are the main characters distinct in voice and motivation?)",
          "Pacing Feasibility (Does the volume outline have enough variety — not the same beat for 10 chapters?)",
        ]
      : language === "ko"
        ? [
            "핵심 갈등 (40화를 지탱할 수 있는 명확하고 강력한 중심 갈등이 있는가?)",
            "도입 추진력 (첫 5화가 페이지 터닝을 유발하는 훅을 만들 수 있는가?)",
            "세계관 일관성 (세계관이 내부적으로 일관되고 구체적인가?)",
            "캐릭터 차별성 (주요 캐릭터의 목소리와 동기가 각각 구별되는가?)",
            "페이싱 실현성 (아웃라인에 충분한 변화가 있는가 — 10화 연속 같은 비트가 아닌가?)",
          ]
        : [
            "核心冲突（是否有清晰且有足够张力的核心冲突支撑40章？）",
            "开篇节奏（前5章能否形成翻页驱动力？）",
            "世界一致性（世界观是否内洽且具体？）",
            "角色区分度（主要角色的声音和动机是否各不相同？）",
            "节奏可行性（卷纲是否有足够变化——不会连续10章同一种节拍？）",
          ];
  }

  private derivativeDimensions(language: "zh" | "en" | "ko", mode: "fanfic" | "series"): ReadonlyArray<string> {
    const modeLabel = mode === "fanfic"
      ? (language === "en" ? "Fan Fiction" : language === "ko" ? "동인" : "同人")
      : (language === "en" ? "Series" : language === "ko" ? "시리즈" : "系列");

    return language === "en"
      ? [
          `Source DNA Preservation (Does the ${modeLabel} respect the original's world rules, character personalities, and established facts?)`,
          `New Narrative Space (Is there a clear divergence point or new territory that gives the story room to be ORIGINAL, not a retelling?)`,
          "Core Conflict (Is the new story's central conflict compelling and distinct from the original?)",
          "Opening Momentum (Can the first 5 chapters create a page-turning hook without requiring 3 chapters of setup?)",
          `Pacing Feasibility (Does the outline avoid the trap of re-walking the original's plot beats?)`,
        ]
      : language === "ko"
        ? [
            `원작 DNA 보존 (${modeLabel}이 원작의 세계 규칙, 캐릭터 성격, 확립된 사실을 존중하는가?)`,
            `새로운 서사 공간 (원작과 구별되는 명확한 분기점이나 새 영역이 있어 복사가 아닌 창작 여지를 주는가?)`,
            "핵심 갈등 (새 이야기의 중심 갈등이 매력적이고 원작과 차별화되는가?)",
            "도입 추진력 (첫 5화가 3화의 설정 없이도 페이지 터닝 훅을 만들 수 있는가?)",
            `페이싱 실현성 (아웃라인이 원작의 줄거리 비트를 그대로 따라가는 함정을 피하는가?)`,
          ]
        : [
            `原作DNA保留（${modeLabel}是否尊重原作的世界规则、角色性格、已确立事实？）`,
            `新叙事空间（是否有明确的分岔点或新领域，让故事有原创空间，而非复述原作？）`,
            "核心冲突（新故事的核心冲突是否有足够张力且区别于原作？）",
            "开篇节奏（前5章能否形成翻页驱动力，不需要3章铺垫？）",
            `节奏可行性（卷纲是否避免了重走原作剧情节拍的陷阱？）`,
          ];
  }

  private buildChineseReviewPrompt(
    dimensions: ReadonlyArray<string>,
    canonBlock: string,
    styleBlock: string,
  ): string {
    return `你是一位资深小说编辑，正在审核一本新书的基础设定（世界观 + 大纲 + 规则）。

你需要从以下维度逐项打分（0-100），并给出具体意见：

${dimensions.map((dim, i) => `${i + 1}. ${dim}`).join("\n")}

## 评分标准
- 80+ 通过，可以开始写作
- 60-79 有明显问题，需要修改
- <60 方向性错误，需要重新设计

## 输出格式（严格遵守）
=== DIMENSION: 1 ===
分数：{0-100}
意见：{具体反馈}

=== DIMENSION: 2 ===
分数：{0-100}
意见：{具体反馈}

...（每个维度一个 block）

=== OVERALL ===
总分：{加权平均}
通过：{是/否}
总评：{1-2段总结，指出最大的问题和最值得保留的优点}
${canonBlock}${styleBlock}

审核时要严格。不要因为"还行"就给高分。80分意味着"可以直接开写，不需要改"。`;
  }

  private buildEnglishReviewPrompt(
    dimensions: ReadonlyArray<string>,
    canonBlock: string,
    styleBlock: string,
  ): string {
    return `You are a senior fiction editor reviewing a new book's foundation (worldbuilding + outline + rules).

Score each dimension (0-100) with specific feedback:

${dimensions.map((dim, i) => `${i + 1}. ${dim}`).join("\n")}

## Scoring
- 80+ Pass — ready to write
- 60-79 Needs revision
- <60 Fundamental direction problem

## Output format (strict)
=== DIMENSION: 1 ===
Score: {0-100}
Feedback: {specific feedback}

=== DIMENSION: 2 ===
Score: {0-100}
Feedback: {specific feedback}

...

=== OVERALL ===
Total: {weighted average}
Passed: {yes/no}
Summary: {1-2 paragraphs — biggest problem and best quality}
${canonBlock}${styleBlock}

Be strict. 80 means "ready to write without changes."`;
  }

  private buildKoreanReviewPrompt(
    dimensions: ReadonlyArray<string>,
    canonBlock: string,
    styleBlock: string,
  ): string {
    return `당신은 숙련된 소설 편집자로, 신작의 기초 설정(세계관 + 아웃라인 + 규칙)을 심사하고 있습니다.

다음 차원별로 각각 점수(0-100)를 매기고 구체적인 피드백을 제공하세요:

${dimensions.map((dim, i) => `${i + 1}. ${dim}`).join("\n")}

## 채점 기준
- 80+ 통과 — 바로 집필 가능
- 60-79 수정 필요
- <60 방향 자체에 문제

## 출력 형식 (엄격 준수)
=== DIMENSION: 1 ===
점수: {0-100}
의견: {구체적 피드백}

=== DIMENSION: 2 ===
점수: {0-100}
의견: {구체적 피드백}

...(각 차원마다 하나의 블록)

=== OVERALL ===
총점: {가중 평균}
통과: {예/아니오}
총평: {1-2 단락 — 가장 큰 문제와 가장 잘 된 점}
${canonBlock}${styleBlock}

엄격하게 심사하세요. 80점은 "수정 없이 바로 집필 가능"을 뜻합니다.`;
  }

  private buildFoundationExcerpt(foundation: ArchitectOutput, language: "zh" | "en" | "ko"): string {
    return language === "en"
      ? `## Story Bible\n${foundation.storyBible.slice(0, 3000)}\n\n## Volume Outline\n${foundation.volumeOutline.slice(0, 3000)}\n\n## Book Rules\n${foundation.bookRules.slice(0, 1500)}\n\n## Initial State\n${foundation.currentState.slice(0, 1000)}\n\n## Initial Hooks\n${foundation.pendingHooks.slice(0, 1000)}`
      : language === "ko"
        ? `## 세계관\n${foundation.storyBible.slice(0, 3000)}\n\n## 권별 아웃라인\n${foundation.volumeOutline.slice(0, 3000)}\n\n## 규칙\n${foundation.bookRules.slice(0, 1500)}\n\n## 초기 상태\n${foundation.currentState.slice(0, 1000)}\n\n## 초기 복선\n${foundation.pendingHooks.slice(0, 1000)}`
        : `## 世界设定\n${foundation.storyBible.slice(0, 3000)}\n\n## 卷纲\n${foundation.volumeOutline.slice(0, 3000)}\n\n## 规则\n${foundation.bookRules.slice(0, 1500)}\n\n## 初始状态\n${foundation.currentState.slice(0, 1000)}\n\n## 初始伏笔\n${foundation.pendingHooks.slice(0, 1000)}`;
  }

  private parseReviewResult(
    content: string,
    dimensions: ReadonlyArray<string>,
  ): FoundationReviewResult {
    const parsedDimensions: Array<{ readonly name: string; readonly score: number; readonly feedback: string }> = [];

    for (let i = 0; i < dimensions.length; i++) {
      const regex = new RegExp(
        `=== DIMENSION: ${i + 1} ===\\s*[\\s\\S]*?(?:점수|分数|Score)[：:]\\s*(\\d+)[\\s\\S]*?(?:의견|意见|Feedback)[：:]\\s*([\\s\\S]*?)(?==== |$)`,
      );
      const match = content.match(regex);
      parsedDimensions.push({
        name: dimensions[i]!,
        score: match ? parseInt(match[1]!, 10) : 50,
        feedback: match ? match[2]!.trim() : "(parse failed)",
      });
    }

    const totalScore = parsedDimensions.length > 0
      ? Math.round(parsedDimensions.reduce((sum, d) => sum + d.score, 0) / parsedDimensions.length)
      : 0;
    const anyBelowFloor = parsedDimensions.some((d) => d.score < DIMENSION_FLOOR);
    const passed = totalScore >= PASS_THRESHOLD && !anyBelowFloor;

    const overallMatch = content.match(
      /=== OVERALL ===[\s\S]*?(?:총평|总评|Summary)[：:]\s*([\s\S]*?)$/,
    );
    const overallFeedback = overallMatch ? overallMatch[1]!.trim() : "(parse failed)";

    return { passed, totalScore, dimensions: parsedDimensions, overallFeedback };
  }
}
