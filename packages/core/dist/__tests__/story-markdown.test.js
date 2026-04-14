import { describe, expect, it } from "vitest";
import { renderHookSnapshot, renderSummarySnapshot, } from "../utils/story-markdown.js";
describe("story markdown", () => {
    it("renders Korean summary and hook table headers", () => {
        const summary = renderSummarySnapshot([
            {
                chapter: 3,
                title: "회귀 전야",
                characters: "윤서",
                events: "회귀 단서 확인",
                stateChanges: "경계심 증가",
                hookActivity: "회귀 떡밥 강화",
                mood: "긴장",
                chapterType: "조사",
            },
        ], "ko");
        const hooks = renderHookSnapshot([
            {
                hookId: "H001",
                startChapter: 1,
                type: "mystery",
                status: "open",
                lastAdvancedChapter: 3,
                expectedPayoff: "정체 공개",
                payoffTiming: "immediate",
                notes: "회귀의 원인",
            },
        ], "ko");
        expect(summary).toContain("| 화 | 제목 | 등장인물 | 핵심사건 | 상태변화 | 복선활동 | 분위기 | 화 유형 |");
        expect(hooks).toContain("| hook_id | 시작화 | 유형 | 상태 | 최근진행 | 예상회수 | 회수시점 | 비고 |");
        expect(hooks).toContain("즉시");
    });
    it("uses a Korean empty-state marker when no rows are available", () => {
        expect(renderSummarySnapshot([], "ko")).toBe("- 없음");
        expect(renderHookSnapshot([], "ko")).toBe("- 없음");
    });
});
//# sourceMappingURL=story-markdown.test.js.map