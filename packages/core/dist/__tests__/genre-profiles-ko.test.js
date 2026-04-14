import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getBuiltinGenresDir, listAvailableGenres, parseGenreProfile, readGenreProfile, } from "../index.js";
const KOREAN_GENRE_IDS = [
    "ko-fantasy",
    "regression",
    "system",
    "murim",
    "ko-romance",
];
describe("Korean built-in genre profiles", () => {
    it.each(KOREAN_GENRE_IDS)("parses %s as a built-in Korean genre profile", async (genreId) => {
        const raw = await readFile(join(getBuiltinGenresDir(), `${genreId}.md`), "utf-8");
        const { profile, body } = parseGenreProfile(raw);
        expect(profile.id).toBe(genreId);
        expect(profile.language).toBe("ko");
        expect(profile.chapterTypes.length).toBeGreaterThan(0);
        expect(profile.fatigueWords.length).toBeGreaterThan(0);
        expect(profile.satisfactionTypes.length).toBeGreaterThan(0);
        expect(profile.auditDimensions.length).toBeGreaterThan(0);
        expect(body).toContain("##");
    });
    it("reads Korean built-in profiles through the genre loader", async () => {
        const { profile } = await readGenreProfile("/tmp/nonexistent-project-root", "ko-fantasy");
        expect(profile.name).toBe("한국형 판타지");
        expect(profile.language).toBe("ko");
    });
    it("lists the new Korean genres as built-in options", async () => {
        const genres = await listAvailableGenres("/tmp/nonexistent-project-root");
        const byId = new Map(genres.map((genre) => [genre.id, genre]));
        for (const genreId of KOREAN_GENRE_IDS) {
            expect(byId.get(genreId)).toEqual(expect.objectContaining({
                id: genreId,
                source: "builtin",
            }));
        }
    });
});
//# sourceMappingURL=genre-profiles-ko.test.js.map