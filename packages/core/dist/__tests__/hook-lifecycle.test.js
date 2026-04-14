import { describe, expect, it } from "vitest";
import { inferHookPayoffTiming, localizeHookPayoffTiming, normalizeHookPayoffTiming, } from "../utils/hook-lifecycle.js";
describe("hook lifecycle", () => {
    it("localizes hook timing labels to Korean", () => {
        expect(localizeHookPayoffTiming("immediate", "ko")).toBe("즉시");
        expect(localizeHookPayoffTiming("slow-burn", "ko")).toBe("장기");
    });
    it("normalizes Korean timing aliases", () => {
        expect(normalizeHookPayoffTiming("이번화")).toBe("immediate");
        expect(normalizeHookPayoffTiming("중반")).toBe("mid-arc");
        expect(normalizeHookPayoffTiming("종국")).toBe("endgame");
    });
    it("infers Korean timing signals from notes", () => {
        expect(inferHookPayoffTiming({
            expectedPayoff: "이번 화 안에 바로 정체가 드러난다.",
        })).toBe("immediate");
        expect(inferHookPayoffTiming({
            notes: "최종 결말에서 모든 진상이 드러난다.",
        })).toBe("endgame");
    });
});
//# sourceMappingURL=hook-lifecycle.test.js.map