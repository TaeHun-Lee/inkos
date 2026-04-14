import { routeInteractionRequest } from "./request-router.js";
import { appendInteractionEvent, bindActiveBook, clearCreationDraft, clearPendingDecision, updateCreationDraft, updateAutomationMode, } from "./session.js";
function extractToolMetadata(value) {
    const chapterNumber = typeof value === "object" && value !== null && "chapterNumber" in value
        && typeof value.chapterNumber === "number"
        ? value.chapterNumber
        : undefined;
    if (!value || typeof value !== "object" || !("__interaction" in value)) {
        return {
            ...(chapterNumber !== undefined ? { activeChapterNumber: chapterNumber } : {}),
        };
    }
    const interaction = value.__interaction;
    return {
        ...interaction,
        ...(interaction?.activeChapterNumber === undefined && chapterNumber !== undefined
            ? { activeChapterNumber: chapterNumber }
            : {}),
    };
}
function resolveRuntimeLanguage(request) {
    if (request.language === "en")
        return "en";
    if (request.language === "ko")
        return "ko";
    return "zh";
}
function localize(language, messages) {
    return language === "en" ? messages.en : language === "ko" ? messages.ko : messages.zh;
}
function localizeMode(mode, language) {
    if (language === "en") {
        return mode;
    }
    if (language === "ko") {
        return {
            auto: "자동",
            semi: "반자동",
            manual: "수동",
        }[mode] ?? mode;
    }
    return {
        auto: "自动",
        semi: "半自动",
        manual: "手动",
    }[mode] ?? mode;
}
function renderCreationDraft(draft, language) {
    const lines = language === "en"
        ? [
            "# Current Book Draft",
            draft.title ? `- Title: ${draft.title}` : undefined,
            draft.genre ? `- Genre: ${draft.genre}` : undefined,
            draft.platform ? `- Platform: ${draft.platform}` : undefined,
            draft.worldPremise ? `- World: ${draft.worldPremise}` : undefined,
            draft.protagonist ? `- Protagonist: ${draft.protagonist}` : undefined,
            draft.conflictCore ? `- Core Conflict: ${draft.conflictCore}` : undefined,
            draft.volumeOutline ? `- Volume Direction: ${draft.volumeOutline}` : undefined,
            draft.blurb ? `- Blurb: ${draft.blurb}` : undefined,
            draft.nextQuestion ? `- Next: ${draft.nextQuestion}` : undefined,
        ]
        : language === "ko"
            ? [
                "# 현재 창작 초안",
                draft.title ? `- 제목: ${draft.title}` : undefined,
                draft.genre ? `- 장르: ${draft.genre}` : undefined,
                draft.platform ? `- 플랫폼: ${draft.platform}` : undefined,
                draft.worldPremise ? `- 세계관: ${draft.worldPremise}` : undefined,
                draft.protagonist ? `- 주인공: ${draft.protagonist}` : undefined,
                draft.conflictCore ? `- 핵심 갈등: ${draft.conflictCore}` : undefined,
                draft.volumeOutline ? `- 권 방향: ${draft.volumeOutline}` : undefined,
                draft.blurb ? `- 소개: ${draft.blurb}` : undefined,
                draft.nextQuestion ? `- 다음 질문: ${draft.nextQuestion}` : undefined,
            ]
            : [
                "# 当前创作草案",
                draft.title ? `- 书名：${draft.title}` : undefined,
                draft.genre ? `- 题材：${draft.genre}` : undefined,
                draft.platform ? `- 平台：${draft.platform}` : undefined,
                draft.worldPremise ? `- 世界观：${draft.worldPremise}` : undefined,
                draft.protagonist ? `- 主角：${draft.protagonist}` : undefined,
                draft.conflictCore ? `- 核心冲突：${draft.conflictCore}` : undefined,
                draft.volumeOutline ? `- 卷纲方向：${draft.volumeOutline}` : undefined,
                draft.blurb ? `- 简介：${draft.blurb}` : undefined,
                draft.nextQuestion ? `- 下一步：${draft.nextQuestion}` : undefined,
            ];
    return lines.filter(Boolean).join("\n");
}
function buildTaskStartedState(session, request, language) {
    switch (request.intent) {
        case "write_next":
        case "continue_book":
            return {
                status: "planning",
                bookId: request.bookId ?? session.activeBookId,
                chapterNumber: session.activeChapterNumber,
                stageLabel: localize(language, {
                    zh: "准备章节输入",
                    en: "preparing chapter inputs",
                    ko: "화 입력 준비",
                }),
            };
        case "develop_book":
            return {
                status: "planning",
                bookId: request.bookId ?? session.activeBookId,
                stageLabel: localize(language, {
                    zh: "收敛创作草案",
                    en: "developing book draft",
                    ko: "작품 초안 정리",
                }),
            };
        case "create_book":
            return {
                status: "planning",
                bookId: request.bookId ?? session.activeBookId,
                stageLabel: localize(language, {
                    zh: "创建作品基础",
                    en: "creating book foundation",
                    ko: "작품 기초 설정 생성",
                }),
            };
        case "export_book":
            return {
                status: "persisting",
                bookId: request.bookId ?? session.activeBookId,
                chapterNumber: session.activeChapterNumber,
                stageLabel: localize(language, {
                    zh: "导出作品文件",
                    en: "exporting book artifacts",
                    ko: "작품 파일 내보내기",
                }),
            };
        case "revise_chapter":
        case "rewrite_chapter":
            return {
                status: "repairing",
                bookId: request.bookId ?? session.activeBookId,
                chapterNumber: request.chapterNumber ?? session.activeChapterNumber,
                stageLabel: request.intent === "rewrite_chapter"
                    ? localize(language, { zh: "重写章节", en: "rewriting chapter", ko: "화 재작성" })
                    : localize(language, { zh: "修订章节", en: "revising chapter", ko: "화 수정" }),
            };
        case "update_focus":
        case "update_author_intent":
        case "edit_truth":
            return {
                status: "persisting",
                bookId: request.bookId ?? session.activeBookId,
                chapterNumber: session.activeChapterNumber,
                stageLabel: localize(language, {
                    zh: "应用项目修改",
                    en: "applying project edit",
                    ko: "프로젝트 수정 적용",
                }),
            };
        case "pause_book":
        case "discard_book_draft":
            return {
                status: "blocked",
                bookId: request.bookId ?? session.activeBookId,
                chapterNumber: session.activeChapterNumber,
                stageLabel: localize(language, {
                    zh: "已由用户暂停",
                    en: "paused by user",
                    ko: "사용자가 일시중지함",
                }),
            };
        default:
            return {
                status: "planning",
                bookId: request.bookId ?? session.activeBookId,
                chapterNumber: session.activeChapterNumber,
                stageLabel: localize(language, {
                    zh: `处理中：${request.intent}`,
                    en: `handling ${request.intent}`,
                    ko: `처리 중: ${request.intent}`,
                }),
            };
    }
}
function shouldWaitForHuman(automationMode, request) {
    const contentIntent = request.intent === "write_next"
        || request.intent === "continue_book"
        || request.intent === "revise_chapter"
        || request.intent === "rewrite_chapter"
        || request.intent === "patch_chapter_text";
    const editIntent = request.intent === "update_focus"
        || request.intent === "update_author_intent"
        || request.intent === "edit_truth"
        || request.intent === "rename_entity";
    if (automationMode === "auto") {
        return false;
    }
    if (automationMode === "semi") {
        return contentIntent;
    }
    return contentIntent || editIntent;
}
function buildPendingDecision(session, request, language, chapterNumber) {
    if (!shouldWaitForHuman(session.automationMode, request)) {
        return undefined;
    }
    const bookId = request.bookId ?? session.activeBookId;
    if (!bookId) {
        return undefined;
    }
    return {
        kind: "review-next-step",
        bookId,
        ...(chapterNumber !== undefined ? { chapterNumber } : {}),
        summary: session.automationMode === "manual"
            ? localize(language, {
                zh: "执行已完成。请明确选择下一步操作。",
                en: "Execution finished. Choose the next action explicitly.",
                ko: "실행이 완료되었습니다. 다음 작업을 명시해 주세요.",
            })
            : localize(language, {
                zh: "执行已完成，等待你的下一步决定。",
                en: "Execution finished. Waiting for your next decision.",
                ko: "실행이 완료되었습니다. 다음 결정을 기다립니다.",
            }),
    };
}
function buildWaitingExecution(session, request, language, chapterNumber) {
    return {
        status: "waiting_human",
        bookId: request.bookId ?? session.activeBookId,
        ...(chapterNumber !== undefined ? { chapterNumber } : {}),
        stageLabel: localize(language, {
            zh: "等待你的下一步决定",
            en: "waiting for your next decision",
            ko: "다음 결정을 기다리는 중",
        }),
    };
}
function appendToolEvents(session, events) {
    if (!events || events.length === 0) {
        return session;
    }
    const baseTimestamp = Date.now();
    return events.reduce((nextSession, event, index) => appendInteractionEvent(nextSession, {
        ...event,
        timestamp: baseTimestamp - events.length + index,
    }), session);
}
async function handleDraftLifecycleRequest(params) {
    const { session, request, tools, helpers } = params;
    const { language, addEvent, markCompleted } = helpers;
    switch (request.intent) {
        case "develop_book": {
            if (!tools.developBookDraft) {
                throw new Error(localize(language, {
                    zh: "创作草案会话暂未实现。",
                    en: "Book-draft ideation is not implemented yet.",
                    ko: "작품 초안 구상 기능이 아직 구현되지 않았습니다.",
                }));
            }
            if (!request.instruction) {
                throw new Error(localize(language, {
                    zh: "创作草案需要一条用户输入。",
                    en: "Book-draft ideation requires user input.",
                    ko: "작품 초안 구상에는 사용자 입력이 필요합니다.",
                }));
            }
            const toolResult = await tools.developBookDraft(request.instruction, session.creationDraft);
            const metadata = extractToolMetadata(toolResult);
            const draft = metadata.details?.creationDraft;
            if (!draft) {
                throw new Error(localize(language, {
                    zh: "创作草案工具没有返回草案数据。",
                    en: "Book-draft tool did not return draft data.",
                    ko: "초안 도구가 초안 데이터를 반환하지 않았습니다.",
                }));
            }
            const nextSession = appendToolEvents(updateCreationDraft(session, draft), metadata.events);
            const completed = {
                ...markCompleted(nextSession),
                currentExecution: metadata.currentExecution ?? markCompleted(nextSession).currentExecution,
            };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: "已更新创作草案。",
                    en: "Updated the book draft.",
                    ko: "창작 초안이 업데이트되었습니다.",
                })),
                responseText: metadata.responseText ?? localize(language, {
                    zh: "已更新创作草案。",
                    en: "Updated the book draft.",
                    ko: "창작 초안이 업데이트되었습니다.",
                }),
                details: metadata.details,
            };
        }
        case "show_book_draft": {
            if (!session.creationDraft) {
                return {
                    session: markCompleted(session),
                    responseText: localize(language, {
                        zh: "当前还没有创作草案。先告诉我你想写什么，再逐步把书收出来。",
                        en: "There is no active book draft yet. Start by telling me what you want to write.",
                        ko: "아직 활성 창작 초안이 없습니다. 무엇을 쓰고 싶은지 알려주세요.",
                    }),
                };
            }
            return {
                session: markCompleted(session),
                responseText: renderCreationDraft(session.creationDraft, language),
            };
        }
        case "create_book": {
            if (!tools.createBook) {
                throw new Error(localize(language, {
                    zh: "交互运行时暂未实现创建作品。",
                    en: "Book creation is not implemented in the interaction runtime yet.",
                    ko: "작품 생성 기능이 아직 구현되지 않았습니다.",
                }));
            }
            const effectiveDraft = session.creationDraft;
            const title = request.title ?? effectiveDraft?.title;
            if (!title) {
                throw new Error(localize(language, {
                    zh: "创建作品需要标题。",
                    en: "Book creation requires a title.",
                    ko: "작품 생성에는 제목이 필요합니다.",
                }));
            }
            const toolResult = await tools.createBook({
                title,
                genre: request.genre ?? effectiveDraft?.genre,
                platform: request.platform ?? effectiveDraft?.platform,
                language: request.language ?? effectiveDraft?.language,
                chapterWordCount: request.chapterWordCount ?? effectiveDraft?.chapterWordCount,
                targetChapters: request.targetChapters ?? effectiveDraft?.targetChapters,
                blurb: request.blurb ?? effectiveDraft?.blurb,
                worldPremise: request.worldPremise ?? effectiveDraft?.worldPremise,
                settingNotes: request.settingNotes ?? effectiveDraft?.settingNotes,
                protagonist: request.protagonist ?? effectiveDraft?.protagonist,
                supportingCast: request.supportingCast ?? effectiveDraft?.supportingCast,
                conflictCore: request.conflictCore ?? effectiveDraft?.conflictCore,
                volumeOutline: request.volumeOutline ?? effectiveDraft?.volumeOutline,
                constraints: request.constraints ?? effectiveDraft?.constraints,
                authorIntent: request.authorIntent ?? effectiveDraft?.authorIntent,
                currentFocus: request.currentFocus ?? effectiveDraft?.currentFocus,
            });
            const metadata = extractToolMetadata(toolResult);
            const createdBookId = typeof toolResult === "object" && toolResult !== null && "bookId" in toolResult
                && typeof toolResult.bookId === "string"
                ? toolResult.bookId
                : undefined;
            if (!createdBookId) {
                throw new Error(localize(language, {
                    zh: "创建作品工具没有返回作品 ID。",
                    en: "Create-book tool did not return a book id.",
                    ko: "작품 생성 도구가 작품 ID를 반환하지 않았습니다.",
                }));
            }
            const nextSession = appendToolEvents(clearCreationDraft(bindActiveBook(session, createdBookId)), metadata.events);
            const completed = {
                ...markCompleted(nextSession),
                currentExecution: metadata.currentExecution ?? markCompleted(nextSession).currentExecution,
            };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已创建作品 ${createdBookId}。`,
                    en: `Created ${createdBookId}.`,
                    ko: `${createdBookId} 작품이 생성되었습니다.`,
                })),
                responseText: metadata.responseText ?? localize(language, {
                    zh: `已创建作品 ${createdBookId}。`,
                    en: `Created ${createdBookId}.`,
                    ko: `${createdBookId} 작품이 생성되었습니다.`,
                }),
                details: metadata.details,
            };
        }
        case "discard_book_draft": {
            const completed = markCompleted(clearCreationDraft(session));
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: "已丢弃当前创作草案。",
                    en: "Discarded the current book draft.",
                    ko: "현재 창작 초안을 폐기했습니다.",
                })),
                responseText: localize(language, {
                    zh: "已丢弃当前创作草案。",
                    en: "Discarded the current book draft.",
                    ko: "현재 창작 초안을 폐기했습니다.",
                }),
            };
        }
        default:
            return undefined;
    }
}
async function handleBookSelectionRequest(params) {
    const { session, request, tools, helpers } = params;
    const { language, addEvent, markCompleted } = helpers;
    switch (request.intent) {
        case "list_books": {
            const books = await tools.listBooks();
            const completed = markCompleted(session);
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已列出 ${books.length} 本作品。`,
                    en: `Listed ${books.length} book(s).`,
                    ko: `${books.length}개 작품을 조회했습니다.`,
                })),
                responseText: books.length > 0
                    ? localize(language, {
                        zh: `作品列表：${books.join("、")}`,
                        en: `Books: ${books.join(", ")}`,
                        ko: `작품 목록: ${books.join(", ")}`,
                    })
                    : localize(language, {
                        zh: "当前项目下没有作品。",
                        en: "No books found in this project.",
                        ko: "이 프로젝트에서 작품을 찾을 수 없습니다.",
                    }),
            };
        }
        case "select_book": {
            if (!request.bookId) {
                throw new Error(localize(language, {
                    zh: "切换作品需要提供作品 ID。",
                    en: "Book selection requires a book id.",
                    ko: "작품 선택에는 작품 ID가 필요합니다.",
                }));
            }
            const books = await tools.listBooks();
            if (!books.includes(request.bookId)) {
                throw new Error(localize(language, {
                    zh: `当前项目中找不到作品「${request.bookId}」。`,
                    en: `Book "${request.bookId}" not found in this project.`,
                    ko: `이 프로젝트에서 "${request.bookId}" 작품을 찾을 수 없습니다.`,
                }));
            }
            const completed = markCompleted(bindActiveBook(session, request.bookId));
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已切换当前作品到 ${request.bookId}。`,
                    en: `Bound active book to ${request.bookId}.`,
                    ko: `활성 작품을 ${request.bookId}로 바인딩했습니다.`,
                })),
                responseText: localize(language, {
                    zh: `当前作品：${request.bookId}`,
                    en: `Active book: ${request.bookId}`,
                    ko: `활성 작품: ${request.bookId}`,
                }),
            };
        }
        default:
            return undefined;
    }
}
export async function runInteractionRequest(params) {
    const request = routeInteractionRequest(params.request);
    const language = resolveRuntimeLanguage(request);
    let session = params.session;
    const addEvent = (nextSession, kind, status, detail) => appendInteractionEvent(nextSession, {
        kind,
        timestamp: Date.now(),
        status,
        bookId: nextSession.activeBookId,
        chapterNumber: nextSession.activeChapterNumber,
        detail,
    });
    if (request.mode) {
        session = updateAutomationMode(session, request.mode);
    }
    session = clearPendingDecision({
        ...session,
        currentExecution: buildTaskStartedState(session, request, language),
    });
    session = addEvent(session, "task.started", session.currentExecution.status, localize(language, {
        zh: `开始执行 ${request.intent}。`,
        en: `Started ${request.intent}.`,
        ko: `${request.intent} 작업을 시작했습니다.`,
    }));
    const markCompleted = (nextSession) => ({
        ...nextSession,
        currentExecution: {
            status: "completed",
            bookId: nextSession.activeBookId,
            chapterNumber: nextSession.activeChapterNumber,
            stageLabel: localize(language, {
                zh: "已完成",
                en: "completed",
                ko: "완료",
            }),
        },
    });
    const helperContext = {
        language,
        addEvent,
        markCompleted,
    };
    const draftLifecycleResult = await handleDraftLifecycleRequest({
        session,
        request,
        tools: params.tools,
        helpers: helperContext,
    });
    if (draftLifecycleResult) {
        return draftLifecycleResult;
    }
    const bookSelectionResult = await handleBookSelectionRequest({
        session,
        request,
        tools: params.tools,
        helpers: helperContext,
    });
    if (bookSelectionResult) {
        return bookSelectionResult;
    }
    switch (request.intent) {
        case "write_next":
        case "continue_book": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            const toolResult = await params.tools.writeNextChapter(bookId);
            const metadata = extractToolMetadata(toolResult);
            session = bindActiveBook(session, bookId, metadata.activeChapterNumber);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language, metadata.activeChapterNumber);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language, metadata.activeChapterNumber),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已为 ${bookId} 完成下一章写作。`,
                    en: `Completed write_next for ${bookId}.`,
                    ko: `${bookId}의 다음 화 작성이 완료되었습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: `已为 ${bookId} 完成下一章写作，等待你的下一步决定。`,
                        en: `Completed write_next for ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}의 다음 화 작성이 완료되었습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: `已为 ${bookId} 完成下一章写作。`,
                        en: `Completed write_next for ${bookId}.`,
                        ko: `${bookId}의 다음 화 작성이 완료되었습니다.`,
                    })),
            };
        }
        case "revise_chapter":
        case "rewrite_chapter": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            if (!request.chapterNumber) {
                throw new Error(localize(language, {
                    zh: "修订章节需要章节号。",
                    en: "Chapter number is required for chapter revision.",
                    ko: "화 수정에는 화 번호가 필요합니다.",
                }));
            }
            const mode = request.intent === "rewrite_chapter" ? "rewrite" : "local-fix";
            const toolResult = await params.tools.reviseDraft(bookId, request.chapterNumber, mode);
            const metadata = extractToolMetadata(toolResult);
            const chapterNumber = metadata.activeChapterNumber ?? request.chapterNumber;
            session = bindActiveBook(session, bookId, chapterNumber);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language, chapterNumber);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language, chapterNumber),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: request.intent === "rewrite_chapter"
                        ? `已为 ${bookId} 完成章节重写。`
                        : `已为 ${bookId} 完成章节修订。`,
                    en: `Completed ${request.intent} for ${bookId}.`,
                    ko: `${bookId}의 ${request.intent}가 완료되었습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: request.intent === "rewrite_chapter"
                            ? `已为 ${bookId} 完成章节重写，等待你的下一步决定。`
                            : `已为 ${bookId} 完成章节修订，等待你的下一步决定。`,
                        en: `Completed ${request.intent} for ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}의 ${request.intent}가 완료되었습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: request.intent === "rewrite_chapter"
                            ? `已为 ${bookId} 完成章节重写。`
                            : `已为 ${bookId} 完成章节修订。`,
                        en: `Completed ${request.intent} for ${bookId}.`,
                        ko: `${bookId}의 ${request.intent}가 완료되었습니다.`,
                    })),
            };
        }
        case "patch_chapter_text": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            if (!request.chapterNumber || !request.targetText || !request.replacementText) {
                throw new Error(localize(language, {
                    zh: "正文修补需要章节号、目标文本和替换文本。",
                    en: "Chapter patch requires chapter number, target text, and replacement text.",
                    ko: "화 패치에는 화 번호, 대상 텍스트, 대체 텍스트가 필요합니다.",
                }));
            }
            const toolResult = await params.tools.patchChapterText(bookId, request.chapterNumber, request.targetText, request.replacementText);
            const metadata = extractToolMetadata(toolResult);
            const chapterNumber = metadata.activeChapterNumber ?? request.chapterNumber;
            session = bindActiveBook(session, bookId, chapterNumber);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language, chapterNumber);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language, chapterNumber),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已修补 ${bookId} 的第 ${chapterNumber} 章。`,
                    en: `Patched chapter ${chapterNumber} for ${bookId}.`,
                    ko: `${bookId}의 ${chapterNumber}화 패치가 완료되었습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: `已修补 ${bookId} 的第 ${chapterNumber} 章，等待你的下一步决定。`,
                        en: `Patched chapter ${chapterNumber} for ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}의 ${chapterNumber}화 패치가 완료되었습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: `已修补 ${bookId} 的第 ${chapterNumber} 章。`,
                        en: `Patched chapter ${chapterNumber} for ${bookId}.`,
                        ko: `${bookId}의 ${chapterNumber}화 패치가 완료되었습니다.`,
                    })),
            };
        }
        case "rename_entity": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            if (!request.oldValue || !request.newValue) {
                throw new Error(localize(language, {
                    zh: "实体改名需要旧值和新值。",
                    en: "Entity rename requires old and new values.",
                    ko: "엔티티 이름 변경에는 기존 값과 새 값이 필요합니다.",
                }));
            }
            const toolResult = await params.tools.renameEntity(bookId, request.oldValue, request.newValue);
            const metadata = extractToolMetadata(toolResult);
            session = bindActiveBook(session, bookId, metadata.activeChapterNumber);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language, metadata.activeChapterNumber);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language, metadata.activeChapterNumber),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已在 ${bookId} 中把 ${request.oldValue} 改成 ${request.newValue}。`,
                    en: `Renamed ${request.oldValue} to ${request.newValue} in ${bookId}.`,
                    ko: `${bookId}에서 ${request.oldValue}를 ${request.newValue}로 변경했습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: `已在 ${bookId} 中把 ${request.oldValue} 改成 ${request.newValue}，等待你的下一步决定。`,
                        en: `Renamed ${request.oldValue} to ${request.newValue} in ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}에서 ${request.oldValue}를 ${request.newValue}로 변경했습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: `已在 ${bookId} 中把 ${request.oldValue} 改成 ${request.newValue}。`,
                        en: `Renamed ${request.oldValue} to ${request.newValue} in ${bookId}.`,
                        ko: `${bookId}에서 ${request.oldValue}를 ${request.newValue}로 변경했습니다.`,
                    })),
            };
        }
        case "update_focus": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            if (!request.instruction) {
                throw new Error(localize(language, {
                    zh: "更新焦点需要提供内容。",
                    en: "Focus update requires instruction content.",
                    ko: "초점 업데이트에는 지시 내용이 필요합니다.",
                }));
            }
            const toolResult = await params.tools.updateCurrentFocus(bookId, request.instruction);
            const metadata = extractToolMetadata(toolResult);
            session = bindActiveBook(session, bookId);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已更新 ${bookId} 的当前焦点。`,
                    en: `Updated current focus for ${bookId}.`,
                    ko: `${bookId}의 현재 초점이 업데이트되었습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: `已更新 ${bookId} 的当前焦点，等待你的下一步决定。`,
                        en: `Updated current focus for ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}의 현재 초점이 업데이트되었습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: `已更新 ${bookId} 的当前焦点。`,
                        en: `Updated current focus for ${bookId}.`,
                        ko: `${bookId}의 현재 초점이 업데이트되었습니다.`,
                    })),
            };
        }
        case "update_author_intent": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            if (!request.instruction) {
                throw new Error(localize(language, {
                    zh: "更新作者意图需要提供内容。",
                    en: "Author intent update requires instruction content.",
                    ko: "작가 의도 업데이트에는 지시 내용이 필요합니다.",
                }));
            }
            const toolResult = await params.tools.updateAuthorIntent(bookId, request.instruction);
            const metadata = extractToolMetadata(toolResult);
            session = bindActiveBook(session, bookId);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已更新 ${bookId} 的作者意图。`,
                    en: `Updated author intent for ${bookId}.`,
                    ko: `${bookId}의 작가 의도가 업데이트되었습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: `已更新 ${bookId} 的作者意图，等待你的下一步决定。`,
                        en: `Updated author intent for ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}의 작가 의도가 업데이트되었습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: `已更新 ${bookId} 的作者意图。`,
                        en: `Updated author intent for ${bookId}.`,
                        ko: `${bookId}의 작가 의도가 업데이트되었습니다.`,
                    })),
            };
        }
        case "edit_truth": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            if (!request.fileName || !request.instruction) {
                throw new Error(localize(language, {
                    zh: "编辑真相文件需要文件名和内容。",
                    en: "Truth-file edit requires a file name and content.",
                    ko: "진실 파일 편집에는 파일 이름과 내용이 필요합니다.",
                }));
            }
            const toolResult = await params.tools.writeTruthFile(bookId, request.fileName, request.instruction);
            const metadata = extractToolMetadata(toolResult);
            session = bindActiveBook(session, bookId);
            session = appendToolEvents(session, metadata.events);
            const pendingDecision = metadata.pendingDecision ?? buildPendingDecision(session, request, language);
            const completed = pendingDecision
                ? {
                    ...session,
                    pendingDecision,
                    currentExecution: metadata.currentExecution ?? buildWaitingExecution(session, request, language),
                }
                : {
                    ...markCompleted(session),
                    currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
                };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已更新 ${bookId} 的 ${request.fileName}。`,
                    en: `Updated ${request.fileName} for ${bookId}.`,
                    ko: `${bookId}의 ${request.fileName}이 업데이트되었습니다.`,
                })),
                responseText: metadata.responseText ?? (pendingDecision
                    ? localize(language, {
                        zh: `已更新 ${bookId} 的 ${request.fileName}，等待你的下一步决定。`,
                        en: `Updated ${request.fileName} for ${bookId}; waiting for your next decision.`,
                        ko: `${bookId}의 ${request.fileName}이 업데이트되었습니다. 다음 결정을 기다립니다.`,
                    })
                    : localize(language, {
                        zh: `已更新 ${bookId} 的 ${request.fileName}。`,
                        en: `Updated ${request.fileName} for ${bookId}.`,
                        ko: `${bookId}의 ${request.fileName}이 업데이트되었습니다.`,
                    })),
            };
        }
        case "export_book": {
            const bookId = request.bookId ?? session.activeBookId;
            if (!params.tools.exportBook) {
                throw new Error(localize(language, {
                    zh: "交互运行时暂未实现导出作品。",
                    en: "Book export is not implemented in the interaction runtime yet.",
                    ko: "작품 내보내기 기능이 아직 구현되지 않았습니다.",
                }));
            }
            if (!bookId) {
                throw new Error(localize(language, {
                    zh: "当前交互会话还没有绑定作品。",
                    en: "No active book is bound to the interaction session.",
                    ko: "세션에 바인딩된 활성 작품이 없습니다.",
                }));
            }
            const toolResult = await params.tools.exportBook(bookId, {
                format: request.format,
                approvedOnly: request.approvedOnly,
                outputPath: request.outputPath,
            });
            const metadata = extractToolMetadata(toolResult);
            session = bindActiveBook(session, bookId, metadata.activeChapterNumber);
            session = appendToolEvents(session, metadata.events);
            const completed = {
                ...markCompleted(session),
                currentExecution: metadata.currentExecution ?? markCompleted(session).currentExecution,
            };
            return {
                session: addEvent(completed, "task.completed", "completed", localize(language, {
                    zh: `已导出 ${bookId}。`,
                    en: `Exported ${bookId}.`,
                    ko: `${bookId} 내보내기가 완료되었습니다.`,
                })),
                responseText: metadata.responseText ?? localize(language, {
                    zh: `已导出 ${bookId}。`,
                    en: `Exported ${bookId}.`,
                    ko: `${bookId} 내보내기가 완료되었습니다.`,
                }),
                details: metadata.details,
            };
        }
        case "switch_mode":
            session = markCompleted(session);
            return {
                session: addEvent(session, "task.completed", "completed", localize(language, {
                    zh: `已切换到${localizeMode(session.automationMode, language)}模式。`,
                    en: `Switched mode to ${session.automationMode}.`,
                    ko: `모드를 ${session.automationMode}(으)로 전환했습니다.`,
                })),
                responseText: localize(language, {
                    zh: `已切换到${localizeMode(session.automationMode, language)}模式。`,
                    en: `Switched mode to ${session.automationMode}.`,
                    ko: `모드를 ${session.automationMode}(으)로 전환했습니다.`,
                }),
            };
        case "pause_book": {
            const bookId = request.bookId ?? session.activeBookId;
            const paused = {
                ...session,
                currentExecution: {
                    status: "blocked",
                    bookId,
                    chapterNumber: session.activeChapterNumber,
                    stageLabel: localize(language, {
                        zh: "已由用户暂停",
                        en: "paused by user",
                        ko: "사용자가 일시중지함",
                    }),
                },
            };
            return {
                session: addEvent(paused, "task.completed", "blocked", localize(language, {
                    zh: `已暂停${bookId ?? "当前作品"}。`,
                    en: `Paused ${bookId ?? "current book"}.`,
                    ko: `${bookId ?? "현재 작품"}이 일시중지되었습니다.`,
                })),
                responseText: localize(language, {
                    zh: `已暂停${bookId ?? "当前作品"}。`,
                    en: `Paused ${bookId ?? "current book"}.`,
                    ko: `${bookId ?? "현재 작품"}이 일시중지되었습니다.`,
                }),
            };
        }
        case "resume_book": {
            const bookId = request.bookId ?? session.activeBookId;
            const resumed = {
                ...session,
                currentExecution: {
                    status: "completed",
                    bookId,
                    chapterNumber: session.activeChapterNumber,
                    stageLabel: localize(language, {
                        zh: "可继续执行",
                        en: "ready to continue",
                        ko: "계속할 준비 완료",
                    }),
                },
            };
            return {
                session: addEvent(resumed, "task.completed", "completed", localize(language, {
                    zh: `已恢复${bookId ?? "当前作品"}。`,
                    en: `Resumed ${bookId ?? "current book"}.`,
                    ko: `${bookId ?? "현재 작품"}이 재개되었습니다.`,
                })),
                responseText: localize(language, {
                    zh: `已恢复${bookId ?? "当前作品"}。`,
                    en: `Resumed ${bookId ?? "current book"}.`,
                    ko: `${bookId ?? "현재 작품"}이 재개되었습니다.`,
                }),
            };
        }
        case "chat": {
            const bookId = request.bookId ?? session.activeBookId;
            const prompt = request.instruction?.trim().toLowerCase() ?? "";
            const toolResult = params.tools.chat
                ? await params.tools.chat(request.instruction ?? "", {
                    bookId,
                    automationMode: session.automationMode,
                })
                : undefined;
            const metadata = extractToolMetadata(toolResult);
            const responseText = metadata.responseText ?? (/^(hi|hello|hey|你好|嗨|哈喽)$/i.test(prompt)
                ? (bookId
                    ? localize(language, {
                        zh: `你好。当前作品是 ${bookId}。你可以让我继续写、修订章节，或者解释当前卡住的原因。`,
                        en: `Hi. Active book is ${bookId}. Ask me to continue, revise a chapter, or explain what is blocked.`,
                        ko: `안녕하세요. 활성 작품은 ${bookId}입니다. 이어쓰기, 화 수정, 또는 막힌 부분 설명을 요청하세요.`,
                    })
                    : localize(language, {
                        zh: "你好。当前还没有激活作品。你可以先打开作品、列出作品，或者直接告诉我你要写什么。",
                        en: "Hi. No active book yet. Open a book, list books, or tell me what you want to write.",
                        ko: "안녕하세요. 아직 활성 작품이 없습니다. 작품을 열거나, 목록을 조회하거나, 쓰고 싶은 것을 알려주세요.",
                    }))
                : (bookId
                    ? localize(language, {
                        zh: `我在。当前作品是 ${bookId}。你可以让我继续写、修订章节、重写、调整焦点，或者查看流水线为何停止。`,
                        en: `I’m here. Active book is ${bookId}. You can ask me to continue, revise a chapter, rewrite, change focus, or inspect why the pipeline stopped.`,
                        ko: `여기 있습니다. 활성 작품은 ${bookId}입니다. 이어쓰기, 화 수정, 재작성, 초점 변경, 파이프라인 중단 원인 확인을 요청할 수 있습니다.`,
                    })
                    : localize(language, {
                        zh: "我在。当前还没有绑定作品。先打开作品、列出作品，或者直接描述你要写什么。",
                        en: "I’m here. No active book is bound yet. Open a book, list books, or describe what you want to write.",
                        ko: "여기 있습니다. 아직 바인딩된 활성 작품이 없습니다. 작품을 열거나, 목록을 조회하거나, 쓰고 싶은 것을 알려주세요.",
                    })));
            const completed = markCompleted(session);
            return {
                session: addEvent(completed, "task.completed", "completed", responseText),
                responseText,
            };
        }
        case "explain_status":
        case "explain_failure": {
            const bookId = request.bookId ?? session.activeBookId;
            const baselineExecution = params.session.currentExecution;
            const stage = baselineExecution?.stageLabel ?? baselineExecution?.status ?? "idle";
            const summary = request.intent === "explain_failure"
                ? localize(language, {
                    zh: `当前失败上下文：${bookId ?? "当前无激活作品"} 处于 ${stage}。`,
                    en: `Current failure context: ${bookId ?? "no active book"} is at ${stage}.`,
                    ko: `현재 실패 컨텍스트: ${bookId ?? "활성 작품 없음"}이 ${stage} 단계에 있습니다.`,
                })
                : localize(language, {
                    zh: `当前状态：${bookId ?? "当前无激活作品"} 处于 ${stage}。`,
                    en: `Current status: ${bookId ?? "no active book"} is at ${stage}.`,
                    ko: `현재 상태: ${bookId ?? "활성 작품 없음"}이 ${stage} 단계에 있습니다.`,
                });
            const completed = markCompleted(session);
            return {
                session: addEvent(completed, "task.completed", "completed", summary),
                responseText: summary,
            };
        }
        default:
            throw new Error(localize(language, {
                zh: `交互运行时暂未实现意图「${request.intent}」。`,
                en: `Intent "${request.intent}" is not implemented in the interaction runtime yet.`,
                ko: `"${request.intent}" 인텐트는 아직 상호작용 런타임에 구현되지 않았습니다.`,
            }));
    }
}
//# sourceMappingURL=runtime.js.map