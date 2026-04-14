import { describe, expect, it, vi } from "vitest";
import { FoundationReviewerAgent } from "../agents/foundation-reviewer.js";
function makeAgent() {
    return new FoundationReviewerAgent({
        client: { provider: "openai" },
        model: "test",
        projectRoot: "/tmp",
    });
}
const stubFoundation = {
    storyBible: "bible",
    volumeOutline: "outline",
    bookRules: "rules",
    currentState: "state",
    pendingHooks: "hooks",
};
function mockChat(agent, content) {
    vi.spyOn(agent, "chat").mockResolvedValue({ content });
}
describe("FoundationReviewerAgent.parseReviewResult — Korean labels", () => {
    it("parses Korean 점수/의견/총평 labels", async () => {
        const agent = makeAgent();
        mockChat(agent, `=== DIMENSION: 1 ===
점수: 85
의견: 핵심 갈등이 명확합니다.

=== DIMENSION: 2 ===
점수: 78
의견: 초반 모멘텀이 부족합니다.

=== DIMENSION: 3 ===
점수: 82
의견: 세계관이 일관됩니다.

=== DIMENSION: 4 ===
점수: 90
의견: 캐릭터 차별화가 뛰어납니다.

=== DIMENSION: 5 ===
점수: 75
의견: 페이싱에 변화가 필요합니다.

=== OVERALL ===
총점: 82
통과: 예
총평: 전반적으로 잘 구성되어 있으나 초반 모멘텀과 페이싱 개선이 필요합니다.`);
        const result = await agent.review({
            foundation: stubFoundation,
            mode: "original",
            language: "ko",
        });
        expect(result.dimensions[0].score).toBe(85);
        expect(result.dimensions[0].feedback).toContain("핵심 갈등");
        expect(result.dimensions[1].score).toBe(78);
        expect(result.dimensions[3].score).toBe(90);
        expect(result.overallFeedback).toContain("초반 모멘텀");
        expect(result.overallFeedback).not.toBe("(parse failed)");
    });
    it("still parses English Score/Feedback/Summary labels", async () => {
        const agent = makeAgent();
        mockChat(agent, `=== DIMENSION: 1 ===
Score: 88
Feedback: Solid core conflict.

=== DIMENSION: 2 ===
Score: 80
Feedback: Good opening.

=== DIMENSION: 3 ===
Score: 85
Feedback: World is coherent.

=== DIMENSION: 4 ===
Score: 82
Feedback: Distinct characters.

=== DIMENSION: 5 ===
Score: 79
Feedback: Pacing needs work.

=== OVERALL ===
Total: 83
Pass: Yes
Summary: Overall well-structured foundation.`);
        const result = await agent.review({
            foundation: stubFoundation,
            mode: "original",
            language: "en",
        });
        expect(result.dimensions[0].score).toBe(88);
        expect(result.dimensions[0].feedback).toContain("Solid core conflict");
        expect(result.overallFeedback).toContain("well-structured");
    });
    it("still parses Chinese 分数/意见/总评 labels", async () => {
        const agent = makeAgent();
        mockChat(agent, `=== DIMENSION: 1 ===
分数: 86
意见: 核心冲突清晰。

=== DIMENSION: 2 ===
分数: 81
意见: 开局有吸引力。

=== DIMENSION: 3 ===
分数: 84
意见: 世界观一致。

=== DIMENSION: 4 ===
分数: 83
意见: 角色鲜明。

=== DIMENSION: 5 ===
分数: 77
意见: 节奏需改进。

=== OVERALL ===
总分: 82
通过: 是
总评: 整体框架良好，需要改进节奏。`);
        const result = await agent.review({
            foundation: stubFoundation,
            mode: "original",
            language: "zh",
        });
        expect(result.dimensions[0].score).toBe(86);
        expect(result.dimensions[0].feedback).toContain("核心冲突");
        expect(result.overallFeedback).toContain("整体框架");
    });
});
//# sourceMappingURL=foundation-reviewer.test.js.map