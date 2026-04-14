import type { Logger, PipelineRunner, StateManager, LLMClient, BookConfig } from "../index.js";
import type { InteractionRuntimeTools } from "./runtime.js";
import type { BookCreationDraft } from "./session.js";
type PipelineLike = Pick<PipelineRunner, "writeNextChapter" | "reviseDraft"> & {
    readonly initBook?: (book: BookConfig, options?: {
        readonly externalContext?: string;
        readonly authorIntent?: string;
        readonly currentFocus?: string;
    }) => Promise<void>;
};
type StateLike = Pick<StateManager, "ensureControlDocuments" | "bookDir" | "loadBookConfig" | "loadChapterIndex" | "saveChapterIndex" | "listBooks" | "loadProjectConfig">;
type InstrumentablePipelineLike = PipelineLike & {
    readonly config?: {
        logger?: Logger;
        client?: LLMClient;
        model?: string;
    };
};
type BookCreationDraftInput = Pick<BookCreationDraft, "concept"> & Partial<BookCreationDraft>;
type ProjectInteractionTools = Omit<InteractionRuntimeTools, "developBookDraft" | "createBook" | "exportBook" | "chat"> & {
    readonly developBookDraft: (input: string, existingDraft?: BookCreationDraftInput) => Promise<unknown>;
    readonly createBook: NonNullable<InteractionRuntimeTools["createBook"]>;
    readonly exportBook: NonNullable<InteractionRuntimeTools["exportBook"]>;
    readonly chat: NonNullable<InteractionRuntimeTools["chat"]>;
};
export declare function buildChapterFileLookup(files: ReadonlyArray<string>): ReadonlyMap<number, string>;
export declare function createInteractionToolsFromDeps(pipeline: PipelineLike, state: StateLike, hooks?: {
    readonly onChatTextDelta?: (text: string) => void;
    readonly getChatRequestOptions?: () => {
        readonly temperature?: number;
        readonly maxTokens?: number;
    };
}): ProjectInteractionTools;
export declare function createInteractionToolsFromDeps(pipeline: InstrumentablePipelineLike, state: StateLike, hooks?: {
    readonly onChatTextDelta?: (text: string) => void;
    readonly getChatRequestOptions?: () => {
        readonly temperature?: number;
        readonly maxTokens?: number;
    };
}): ProjectInteractionTools;
export {};
//# sourceMappingURL=project-tools.d.ts.map