export function resolveChatDepthProfile(depth) {
    switch (depth) {
        case "light":
            return { depth, temperature: 0.3, maxTokens: 160, label: "light" };
        case "deep":
            return { depth, temperature: 0.45, maxTokens: 420, label: "deep" };
        case "normal":
        default:
            return { depth: "normal", temperature: 0.4, maxTokens: 240, label: "normal" };
    }
}
//# sourceMappingURL=chat-depth.js.map