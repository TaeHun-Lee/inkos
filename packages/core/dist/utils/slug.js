const MULTILINGUAL_SLUG_PATTERN = /[^a-z0-9\u4e00-\u9fff\uac00-\ud7af]+/g;
export function normalizeSlugLikeText(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(MULTILINGUAL_SLUG_PATTERN, "-")
        .replace(/^-+|-+$/g, "");
}
//# sourceMappingURL=slug.js.map