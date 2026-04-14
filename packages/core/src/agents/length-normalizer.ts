import { BaseAgent } from "./base.js";
import type { LengthNormalizeMode, LengthSpec } from "../models/length-governance.js";
import { countChapterLength, chooseNormalizeMode, isOutsideHardRange, isOutsideSoftRange } from "../utils/length-metrics.js";

export interface NormalizeLengthInput {
  readonly chapterContent: string;
  readonly lengthSpec: LengthSpec;
  readonly chapterIntent?: string;
  readonly reducedControlBlock?: string;
}

export interface NormalizeLengthOutput {
  readonly normalizedContent: string;
  readonly finalCount: number;
  readonly applied: boolean;
  readonly mode: LengthNormalizeMode;
  readonly warning?: string;
  readonly tokenUsage?: {
    readonly promptTokens: number;
    readonly completionTokens: number;
    readonly totalTokens: number;
  };
}

export class LengthNormalizerAgent extends BaseAgent {
  get name(): string {
    return "length-normalizer";
  }

  async normalizeChapter(input: NormalizeLengthInput): Promise<NormalizeLengthOutput> {
    const originalCount = countChapterLength(input.chapterContent, input.lengthSpec.countingMode);
    const mode = input.lengthSpec.normalizeMode === "none"
      ? chooseNormalizeMode(originalCount, input.lengthSpec)
      : input.lengthSpec.normalizeMode;

    if (mode === "none") {
      return {
        normalizedContent: input.chapterContent,
        finalCount: originalCount,
        applied: false,
        mode,
      };
    }

    const language = this.languageFromCountingMode(input.lengthSpec.countingMode);
    const systemPrompt = this.buildSystemPrompt(mode, language);
    const userPrompt = this.buildUserPrompt(input, originalCount, mode, language);
    const response = await this.chat(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      {
        temperature: 0.2,
        maxTokens: Math.max(4096, Math.ceil(originalCount * 1.2)),
      },
    );

    const normalizedContent = this.sanitizeNormalizedContent(response.content, input.chapterContent);
    const finalCount = countChapterLength(normalizedContent, input.lengthSpec.countingMode);
    const warning = this.buildWarning(finalCount, input.lengthSpec);

    return {
      normalizedContent,
      finalCount,
      applied: true,
      mode,
      warning,
      tokenUsage: response.usage,
    };
  }

  private languageFromCountingMode(countingMode: string): "zh" | "en" | "ko" {
    if (countingMode === "en_words") return "en";
    if (countingMode === "ko_chars") return "ko";
    return "zh";
  }

  private buildSystemPrompt(mode: LengthNormalizeMode, language: "zh" | "en" | "ko"): string {
    if (language === "en") {
      const action = mode === "compress" ? "compress" : "expand";
      return `You are a chapter length normalizer. Your task is to perform a single-pass correction on the chapter text. Only one pass — no recursive rewriting.

Correction goals:
- ${action} the chapter length to the given target range
- Preserve the chapter's existing facts, key hooks, character names, and required markers
- Do not introduce new subplots, future reveals, or additional summaries
- Output only the corrected text, with no explanations`;
    }

    if (language === "ko") {
      const action = mode === "compress" ? "압축" : "확장";
      return `당신은 화 길이 보정기입니다. 본문에 대해 단 한 번의 보정만 수행하세요. 재귀적 재작성은 금지입니다.

보정 목표:
- 화 길이를 주어진 목표 구간으로 ${action}
- 기존 사실, 핵심 복선, 인명, 보존 마커를 유지
- 새 서브플롯, 미래 정보, 해설을 추가하지 마세요
- 설명 없이 수정된 본문만 출력하세요`;
    }

    const action = mode === "compress" ? "compress" : "expand";
    return `你是一位章节长度修正器。你的任务是对章节正文做一次单次修正，只能执行一次，不得递归重写。

修正目标：
- ${action} 章节长度到给定目标区间
- 保留章节原有事实、关键钩子、角色名和必须保留的标记
- 不要引入新的支线、未来揭示或额外总结
- 不要在正文外输出任何解释`;
  }

  private buildUserPrompt(
    input: NormalizeLengthInput,
    originalCount: number,
    mode: LengthNormalizeMode,
    language: "zh" | "en" | "ko",
  ): string {
    const intentBlock = input.chapterIntent
      ? `\n## Chapter Intent\n${input.chapterIntent}\n`
      : "";
    const controlBlock = input.reducedControlBlock
      ? `\n## Reduced Control Block\n${input.reducedControlBlock}\n`
      : "";

    const specBlock = `## Length Spec
- Target: ${input.lengthSpec.target}
- Soft Range: ${input.lengthSpec.softMin}-${input.lengthSpec.softMax}
- Hard Range: ${input.lengthSpec.hardMin}-${input.lengthSpec.hardMax}
- Counting Mode: ${input.lengthSpec.countingMode}

## Current Count
${originalCount}`;

    if (language === "en") {
      const action = mode === "compress" ? "compression" : "expansion";
      return `Perform a single ${action} correction on the text below.

${specBlock}

## Correction Rules
- Single pass only, no recursion
- Preserve key markers, character names, location names, and established facts
- Do not invent new subplots
- Do not insert explanatory summaries or analysis
- Output the complete corrected text with no tags

${intentBlock}${controlBlock}
## Chapter Content
${input.chapterContent}`;
    }

    if (language === "ko") {
      const action = mode === "compress" ? "압축" : "확장";
      return `아래 본문에 대해 한 번의 ${action} 보정을 수행하세요.

${specBlock}

## 보정 규칙
- 단 한 번만 보정, 재귀 금지
- 본문의 핵심 마커, 인명, 지명, 기존 사실을 보존
- 새 서브플롯을 만들지 마세요
- 해설적 요약이나 분석을 삽입하지 마세요
- 수정된 완전한 본문만 출력하고 태그를 붙이지 마세요

${intentBlock}${controlBlock}
## 본문
${input.chapterContent}`;
    }

    return `请对下面正文做一次${mode === "compress" ? "压缩" : "扩写"}修正。

${specBlock}

## Correction Rules
- 只修正一次，不要递归
- 保留正文中的关键标记、人物名、地点名和已有事实
- 不要凭空新增子情节
- 不要插入解释性总结或分析
- 输出修正后的完整正文，不要加标签

${intentBlock}${controlBlock}
## Chapter Content
${input.chapterContent}`;
  }

  private buildWarning(finalCount: number, lengthSpec: LengthSpec): string | undefined {
    if (!isOutsideSoftRange(finalCount, lengthSpec)) {
      return undefined;
    }

    if (isOutsideHardRange(finalCount, lengthSpec)) {
      return `Final count ${finalCount} is outside the hard range ${lengthSpec.hardMin}-${lengthSpec.hardMax} after one normalization pass.`;
    }

    return `Final count ${finalCount} is outside the soft range ${lengthSpec.softMin}-${lengthSpec.softMax} after one normalization pass.`;
  }

  private sanitizeNormalizedContent(rawContent: string, fallbackContent: string): string {
    const trimmed = rawContent.trim();
    if (!trimmed) return fallbackContent;

    const fenced = this.extractFirstFencedBlock(trimmed);
    if (fenced) return fenced;

    const stripped = this.stripCommonWrappers(trimmed);
    if (stripped !== undefined) {
      // Empty after stripping = response was only wrapper text, use original
      if (!stripped) return fallbackContent;
      // Guard: if stripping removed more than 50% of content, the regex was too aggressive.
      if (stripped.length < trimmed.length * 0.5) return trimmed;
      return stripped;
    }

    return trimmed;
  }

  private extractFirstFencedBlock(content: string): string | undefined {
    const match = content.match(/```(?:[a-zA-Z-]+)?\s*\n([\s\S]*?)\n```/);
    if (!match) return undefined;
    const body = match[1]?.trim();
    return body ? body : undefined;
  }

  private stripCommonWrappers(content: string): string | undefined {
    const lines = content.split("\n");
    let removedAny = false;
    const keptLines: string[] = [];

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (this.isWrapperLine(trimmed)) {
        removedAny = true;
        continue;
      }
      keptLines.push(rawLine);
    }

    if (!removedAny) {
      return undefined;
    }

    return keptLines.join("\n").trim();
  }

  private isWrapperLine(line: string): boolean {
    if (!line) return false;
    if (/^```/.test(line)) return true;
    if (/^#+\s*(说明|解释|注释|설명|해설|분석|analysis|analysis note)\b/i.test(line)) return true;

    if (/^(下面是|以下是).*(正文|章节|压缩|扩写|修正|修改|调整|改写|润色|结果|内容|输出|版本)/i.test(line)) {
      return true;
    }

    if (/^我先.*(压缩|扩写|修正|修改|调整|改写|润色|处理).*(正文|章节)?/i.test(line)) {
      return true;
    }

    if (/^(here(?:'s| is)|below is).*(chapter|draft|content|rewrite|revised|compressed|expanded|normalized|adjusted|output|version|result)/i.test(line)) {
      return true;
    }

    if (/^i(?:'ll| will)\s+(rewrite|revise|reword|compress|expand|normalize|adjust|shorten|lengthen|trim|fix)\b/i.test(line)) {
      return true;
    }

    // Korean wrappers: "다음은 수정된 본문입니다", "아래는 압축한 본문입니다", etc.
    if (/^(다음은|아래는).*(본문|결과|내용|출력|버전)/i.test(line)) {
      return true;
    }

    // Korean wrappers: "먼저 본문을 압축하겠습니다", "본문을 확장하겠습니다"
    if (/^(먼저|우선).*(압축|확장|보정|수정|조정|개작|윤색|처리)/i.test(line)) {
      return true;
    }

    // Korean result labels: "수정된 본문:", "압축 결과:", "확장 결과:"
    if (/^(수정된 본문|압축 결과|확장 결과|보정 결과|조정 결과)[：:]/.test(line)) {
      return true;
    }

    return false;
  }
}
