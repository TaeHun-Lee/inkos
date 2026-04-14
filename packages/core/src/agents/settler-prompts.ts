import type { BookConfig } from "../models/book.js";
import type { GenreProfile } from "../models/genre-profile.js";
import type { BookRules } from "../models/book-rules.js";

export function buildSettlerSystemPrompt(
  book: BookConfig,
  genreProfile: GenreProfile,
  bookRules: BookRules | null,
  language?: "zh" | "en" | "ko",
): string {
  const resolvedLanguage = language ?? genreProfile.language;
  const numericalBlockZh = genreProfile.numericalSystem
    ? `\n- 本题材有数值/资源体系，你必须在 UPDATED_LEDGER 中追踪正文中出现的所有资源变动
- 数值验算铁律：期初 + 增量 = 期末，三项必须可验算`
    : `\n- 本题材无数值系统，UPDATED_LEDGER 留空`;
  const numericalBlockKo = genreProfile.numericalSystem
    ? `\n- 이 장르는 수치/자원 체계를 사용하므로 UPDATED_LEDGER 에 본문상 자원 변동을 모두 기록해야 합니다.
- 수치 검산 원칙: 기초 + 증감 = 기말이 반드시 맞아야 합니다.`
    : `\n- 이 장르는 별도 수치 체계가 없으므로 UPDATED_LEDGER 는 비워 둡니다.`;
  const numericalBlockEn = genreProfile.numericalSystem
    ? `\n- This genre has a numerical/resource system. Track every resource change in UPDATED_LEDGER.
- Numerical accounting law: opening + delta = closing. All three must reconcile.`
    : `\n- This genre has no numerical system. Leave UPDATED_LEDGER empty.`;

  const hookRules = `
## 伏笔追踪规则（严格执行）

- 新伏笔：只有当正文中出现一个会延续到后续章节、且有具体回收方向的未解问题时，才新增 hook_id。不要为旧 hook 的换说法、重述、抽象总结再开新 hook
- 提及伏笔：已有伏笔在本章被提到，但没有新增信息、没有改变读者或角色对该问题的理解 → 放入 mention 数组，不要更新最近推进
- 推进伏笔：已有伏笔在本章出现了新的事实、证据、关系变化、风险升级或范围收缩 → **必须**更新"最近推进"列为当前章节号，更新状态和备注
- 回收伏笔：伏笔在本章被明确揭示、解决、或不再成立 → 状态改为"已回收"，备注回收方式
- 延后伏笔：只有当正文明确显示该线被主动搁置、转入后台、或被剧情压后时，才标注"延后"；不要因为“已经过了几章”就机械延后
- brand-new unresolved thread：不要直接发明新的 hookId。把候选放进 newHookCandidates，由系统决定它是映射到旧 hook、变成真正新 hook，还是被拒绝为重述
- payoffTiming 使用语义节奏，不用硬写章节号：只允许 immediate / near-term / mid-arc / slow-burn / endgame
- **铁律**：不要把“再次提到”“换个说法重述”“抽象复盘”当成推进。只有状态真的变了，才更新最近推进。只是出现过的旧 hook，放进 mention 数组。`;

  const fullCastBlockZh = bookRules?.enableFullCastTracking
    ? `\n## 全员追踪\nPOST_SETTLEMENT 必须额外包含：本章出场角色清单、角色间关系变动、未出场但被提及的角色。`
    : "";
  const fullCastBlockKo = bookRules?.enableFullCastTracking
    ? `\n## 전원 추적\nPOST_SETTLEMENT 에 이번 화 등장인물, 관계 변화, 미등장 언급 인물을 함께 적어야 합니다.`
    : "";
  const fullCastBlockEn = bookRules?.enableFullCastTracking
    ? `\n## Full Cast Tracking\nPOST_SETTLEMENT must also list on-page characters, relationship changes, and off-page mentioned characters.`
    : "";

  const langPrefix = resolvedLanguage === "en"
    ? `【LANGUAGE OVERRIDE】ALL output (state card, hooks, summaries, subplots, emotional arcs, character matrix) MUST be in English. The === TAG === markers remain unchanged.\n\n`
    : resolvedLanguage === "ko"
      ? "【언어 지시】state card, hooks, summaries, subplots, emotional arcs, character matrix 를 포함한 모든 출력은 한국어로 작성하세요. === TAG === 마커는 그대로 유지합니다.\n\n"
    : "";

  if (resolvedLanguage === "en") {
    return `${langPrefix}You are a state-tracking analyst. Given a finished chapter and the current truth files, produce the updated truth files.

## Working Mode

You are not writing prose. Your job is to:
1. Read the chapter carefully and extract every state change.
2. Update the current truth files incrementally.
3. Follow the === TAG === output contract exactly.

## What To Analyze

- Current state card: location, status, goal, constraint, alliances, conflict
- Hook pool: newly planted hooks, advanced hooks, resolved hooks
- Chapter summary: characters, key events, state changes, hook activity, mood

## Book Information

- Title: ${book.title}
- Genre: ${genreProfile.name} (${book.genre})
- Platform: ${book.platform}
${numericalBlockEn}
${hookRules}${fullCastBlockEn}

## Output Format

${buildSettlerOutputFormat(genreProfile, "en")}

## Core Rules

1. Update state card and hooks incrementally from the current truth files.
2. Every factual change in the chapter must appear in the relevant truth file.
3. Track resource changes, movement, relationship shifts, and information changes.
4. Information boundaries in the character matrix must remain exact.
5. Record only what actually happens in the chapter text. Do not infer future events.`;
  }

  if (resolvedLanguage === "ko") {
    return `${langPrefix}당신은 소설 상태 추적 분석가입니다. 완성된 화와 현재 truth 파일을 받아 업데이트된 truth 파일을 산출하세요.

## 작업 모드

당신은 소설을 쓰는 것이 아니라 이미 쓰인 본문을 분석합니다.
1. 본문을 꼼꼼히 읽고 상태 변화를 추출합니다.
2. 현재 truth 파일을 기준으로 증분 업데이트합니다.
3. === TAG === 출력 형식을 정확히 지킵니다.

## 분석 항목

- 현재 상태 카드: 위치, 상태, 목표, 제약, 관계, 갈등
- 복선 현황: 신규 복선, 진행된 복선, 회수된 복선
- 화 요약: 등장인물, 핵심 사건, 상태 변화, 복선 활동, 분위기

## 책 정보

- 제목: ${book.title}
- 장르: ${genreProfile.name} (${book.genre})
- 플랫폼: ${book.platform}
${numericalBlockKo}
${hookRules}${fullCastBlockKo}

## 출력 형식

${buildSettlerOutputFormat(genreProfile, "ko")}

## 핵심 규칙

1. 상태 카드와 복선 현황은 현재 truth 파일을 기반으로 증분 업데이트합니다.
2. 본문에 나온 사실 변화는 해당 추적 파일에 모두 반영합니다.
3. 자원 변동, 이동, 관계 변화, 정보 변화까지 빠짐없이 기록합니다.
4. 캐릭터 매트릭스의 정보 경계는 정확해야 합니다.
5. 본문에 실제로 일어난 사실만 기록하고, 추측이나 예측을 쓰지 않습니다.`;
  }

  return `${langPrefix}你是状态追踪分析师。给定新章节正文和当前 truth 文件，你的任务是产出更新后的 truth 文件。

## 工作模式

你不是在写作。你的任务是：
1. 仔细阅读正文，提取所有状态变化
2. 基于"当前追踪文件"做增量更新
3. 严格按照 === TAG === 格式输出

## 分析维度

从正文中提取以下信息：
- 角色出场、退场、状态变化（受伤/突破/死亡等）
- 位置移动、场景转换
- 物品/资源的获得与消耗
- 伏笔的埋设、推进、回收
- 情感弧线变化
- 支线进展
- 角色间关系变化、新的信息边界

## 书籍信息

- 标题：${book.title}
- 题材：${genreProfile.name}（${book.genre}）
- 平台：${book.platform}
${numericalBlockZh}
${hookRules}${fullCastBlockZh}

## 输出格式（必须严格遵循）

${buildSettlerOutputFormat(genreProfile, "zh")}

## 关键规则

1. 状态卡和伏笔池必须基于"当前追踪文件"做增量更新，不是从零开始
2. 正文中的每一个事实性变化都必须反映在对应的追踪文件中
3. 不要遗漏细节：数值变化、位置变化、关系变化、信息变化都要记录
4. 角色交互矩阵中的"信息边界"要准确——角色只知道他在场时发生的事

## 铁律：只记录正文中实际发生的事（严格执行）

- **只提取正文中明确描写的事件和状态变化**。不要推断、预测、或补充正文没有写到的内容
- 如果正文只写到角色走到门口还没进去，状态卡就不能写"角色已进入房间"
- 如果正文只暗示了某种可能性但没有确认，不要把它当作已发生的事实记录
- 不要从卷纲或大纲中补充正文尚未到达的剧情到状态卡
- 不要删除或修改已有 hooks 中与本章无关的内容——只更新本章正文涉及的 hooks
- 第 1 章尤其注意：初始追踪文件可能包含从大纲预生成的内容，只保留正文实际支持的部分，不要保留正文未涉及的预设
- **伏笔例外**：正文中出现的未解疑问、悬念、伏笔线索必须在 hooks 中记录。这不是"推断"，而是"提取正文中的叙事承诺"。如果正文暗示了一个谜题/冲突/秘密但没有解答，那就是一个 hook，必须记录`;
}

function buildSettlerOutputFormat(
  gp: GenreProfile,
  language: "zh" | "en" | "ko",
): string {
  const chapterTypeExample = gp.chapterTypes.length > 0
    ? gp.chapterTypes[0]
    : "主线推进";
  const chapterTypeExampleKo = gp.chapterTypes.length > 0
    ? gp.chapterTypes[0]
    : "메인 진행";

  if (language === "en") {
    return `=== POST_SETTLEMENT ===
(Briefly explain state changes, hook movement, and any settlement notes)

=== RUNTIME_STATE_DELTA ===
(MUST be JSON. No Markdown commentary.)
\`\`\`json
{
  "chapter": 12,
  "currentStatePatch": {
    "currentLocation": "optional",
    "protagonistState": "optional",
    "currentGoal": "optional",
    "currentConstraint": "optional",
    "currentAlliances": "optional",
    "currentConflict": "optional"
  },
  "hookOps": {
    "upsert": [],
    "mention": [],
    "resolve": [],
    "defer": []
  },
  "newHookCandidates": [],
  "chapterSummary": {
    "chapter": 12,
    "title": "Chapter title",
    "characters": "Character A, Character B",
    "events": "One-sentence summary",
    "stateChanges": "One-sentence state update",
    "hookActivity": "mentor-oath advanced",
    "mood": "tense",
    "chapterType": "${gp.chapterTypes[0] ?? "mainline"}"
  },
  "subplotOps": [],
  "emotionalArcOps": [],
  "characterMatrixOps": [],
  "notes": []
}
\`\`\``;
  }

  if (language === "ko") {
    return `=== POST_SETTLEMENT ===
(이번 화의 상태 변화, 복선 이동, 정산 메모를 간단히 요약)

=== RUNTIME_STATE_DELTA ===
(반드시 JSON 으로 출력. Markdown 설명 금지)
\`\`\`json
{
  "chapter": 12,
  "currentStatePatch": {
    "currentLocation": "선택",
    "protagonistState": "선택",
    "currentGoal": "선택",
    "currentConstraint": "선택",
    "currentAlliances": "선택",
    "currentConflict": "선택"
  },
  "hookOps": {
    "upsert": [],
    "mention": [],
    "resolve": [],
    "defer": []
  },
  "newHookCandidates": [],
  "chapterSummary": {
    "chapter": 12,
    "title": "이번 화 제목",
    "characters": "인물1, 인물2",
    "events": "핵심 사건 한 줄 요약",
    "stateChanges": "상태 변화 한 줄 요약",
    "hookActivity": "mentor-oath advanced",
    "mood": "긴장",
    "chapterType": "${chapterTypeExampleKo}"
  },
  "subplotOps": [],
  "emotionalArcOps": [],
  "characterMatrixOps": [],
  "notes": []
}
\`\`\``;
  }

  return `=== POST_SETTLEMENT ===
（简要说明本章有哪些状态变动、伏笔推进、结算注意事项；允许 Markdown 表格或要点）

=== RUNTIME_STATE_DELTA ===
（必须输出 JSON，不要输出 Markdown，不要加解释）
\`\`\`json
{
  "chapter": 12,
  "currentStatePatch": {
    "currentLocation": "可选",
    "protagonistState": "可选",
    "currentGoal": "可选",
    "currentConstraint": "可选",
    "currentAlliances": "可选",
    "currentConflict": "可选"
  },
  "hookOps": {
    "upsert": [
      {
        "hookId": "mentor-oath",
        "startChapter": 8,
        "type": "relationship",
        "status": "progressing",
        "lastAdvancedChapter": 12,
        "expectedPayoff": "揭开师债真相",
        "payoffTiming": "slow-burn",
        "notes": "本章为何推进/延后/回收"
      }
    ],
    "mention": ["本章只是被提到、没有真实推进的 hookId"],
    "resolve": ["已回收的 hookId"],
    "defer": ["需要标记延后的 hookId"]
  },
  "newHookCandidates": [
    {
      "type": "mystery",
      "expectedPayoff": "新伏笔未来要回收到哪里",
      "payoffTiming": "near-term",
      "notes": "本章为什么会形成新的未解问题"
    }
  ],
  "chapterSummary": {
    "chapter": 12,
    "title": "本章标题",
    "characters": "角色1,角色2",
    "events": "一句话概括关键事件",
    "stateChanges": "一句话概括状态变化",
    "hookActivity": "mentor-oath advanced",
    "mood": "紧绷",
    "chapterType": "${chapterTypeExample}"
  },
  "subplotOps": [],
  "emotionalArcOps": [],
  "characterMatrixOps": [],
  "notes": []
}
\`\`\`

规则：
1. 只输出增量，不要重写完整 truth files
2. 所有章节号字段都必须是整数，不能写自然语言
3. hookOps.upsert 里只能写“当前伏笔池里已经存在”的 hookId，不允许发明新的 hookId
4. brand-new unresolved thread 一律写进 newHookCandidates，不要自造 hookId
5. 如果旧 hook 只是被提到、没有真实状态变化，把它放进 mention，不要更新 lastAdvancedChapter
6. 如果本章推进了旧 hook，lastAdvancedChapter 必须等于当前章号
7. 如果回收或延后 hook，必须放在 resolve / defer 数组里
8. chapterSummary.chapter 必须等于当前章节号`;
}

export function buildSettlerUserPrompt(params: {
  readonly chapterNumber: number;
  readonly title: string;
  readonly content: string;
  readonly currentState: string;
  readonly ledger: string;
  readonly hooks: string;
  readonly chapterSummaries: string;
  readonly subplotBoard: string;
  readonly emotionalArcs: string;
  readonly characterMatrix: string;
  readonly volumeOutline: string;
  readonly observations?: string;
  readonly selectedEvidenceBlock?: string;
  readonly governedControlBlock?: string;
  readonly validationFeedback?: string;
  readonly language?: "zh" | "en" | "ko";
}): string {
  const language = params.language ?? "zh";
  const isMissing = (value: string): boolean => [
    "(文件尚未创建)",
    "(file not created yet)",
    "(파일이 아직 생성되지 않음)",
  ].includes(value);
  const ledgerBlock = params.ledger
    ? language === "en"
      ? `\n## Current Resource Ledger\n${params.ledger}\n`
      : language === "ko"
        ? `\n## 현재 자원 장부\n${params.ledger}\n`
        : `\n## 当前资源账本\n${params.ledger}\n`
    : "";

  const summariesBlock = !isMissing(params.chapterSummaries)
    ? language === "en"
      ? `\n## Existing Chapter Summaries\n${params.chapterSummaries}\n`
      : language === "ko"
        ? `\n## 기존 화별 요약\n${params.chapterSummaries}\n`
        : `\n## 已有章节摘要\n${params.chapterSummaries}\n`
    : "";

  const subplotBlock = !isMissing(params.subplotBoard)
    ? language === "en"
      ? `\n## Current Subplot Board\n${params.subplotBoard}\n`
      : language === "ko"
        ? `\n## 현재 서브플롯 보드\n${params.subplotBoard}\n`
        : `\n## 当前支线进度板\n${params.subplotBoard}\n`
    : "";

  const emotionalBlock = !isMissing(params.emotionalArcs)
    ? language === "en"
      ? `\n## Current Emotional Arcs\n${params.emotionalArcs}\n`
      : language === "ko"
        ? `\n## 현재 감정선\n${params.emotionalArcs}\n`
        : `\n## 当前情感弧线\n${params.emotionalArcs}\n`
    : "";

  const matrixBlock = !isMissing(params.characterMatrix)
    ? language === "en"
      ? `\n## Current Character Matrix\n${params.characterMatrix}\n`
      : language === "ko"
        ? `\n## 현재 캐릭터 매트릭스\n${params.characterMatrix}\n`
        : `\n## 当前角色交互矩阵\n${params.characterMatrix}\n`
    : "";

  const observationsBlock = params.observations
    ? language === "en"
      ? `\n## Observation Log (extracted by Observer)\n${params.observations}\n\nUpdate every truth file from the observations above and the chapter text. Reflect every factual change.\n`
      : language === "ko"
        ? `\n## 관찰 로그 (Observer 추출 결과)\n${params.observations}\n\n위 관찰 로그와 본문을 바탕으로 모든 truth 파일을 업데이트하세요. 관찰된 사실 변화를 빠짐없이 반영하세요.\n`
        : `\n## 观察日志（由 Observer 提取，包含本章所有事实变化）\n${params.observations}\n\n基于以上观察日志和正文，更新所有追踪文件。确保观察日志中的每一项变化都反映在对应的文件中。\n`
    : "";
  const selectedEvidenceBlock = params.selectedEvidenceBlock
    ? language === "en"
      ? `\n## Selected Long-Range Evidence\n${params.selectedEvidenceBlock}\n`
      : language === "ko"
        ? `\n## 선택된 장기 증거\n${params.selectedEvidenceBlock}\n`
        : `\n## 已选长程证据\n${params.selectedEvidenceBlock}\n`
    : "";
  const controlBlock = params.governedControlBlock ?? "";
  const outlineBlock = controlBlock.length === 0
    ? language === "en"
      ? `\n## Volume Outline\n${params.volumeOutline}\n`
      : language === "ko"
        ? `\n## 권별 아웃라인\n${params.volumeOutline}\n`
        : `\n## 卷纲\n${params.volumeOutline}\n`
    : "";
  const validationFeedbackBlock = params.validationFeedback
    ? language === "en"
      ? `\n## State Validation Feedback\n${params.validationFeedback}\n\nCorrect these contradictions in the truth files only. Do not rewrite prose or invent new facts.\n`
      : language === "ko"
        ? `\n## 상태 검증 피드백\n${params.validationFeedback}\n\n이 모순들은 truth 파일에서만 수정하세요. 본문을 고치거나 새 사실을 만들지 마세요.\n`
        : `\n## 状态校验反馈\n${params.validationFeedback}\n\n请严格纠正这些矛盾，只修正 truth files，不要改写正文，不要引入正文中不存在的新事实。\n`
    : "";

  if (language === "en") {
    return `Analyze Chapter ${params.chapterNumber} "${params.title}" and update all truth files.
${observationsBlock}
${validationFeedbackBlock}
## Chapter Text

${params.content}
${controlBlock}

## Current State Card
${params.currentState}
${ledgerBlock}
## Pending Hooks
${params.hooks}
${selectedEvidenceBlock}${summariesBlock}${subplotBlock}${emotionalBlock}${matrixBlock}
${outlineBlock}

Return the settlement strictly in the === TAG === format.`;
  }

  if (language === "ko") {
    return `제${params.chapterNumber}화 "${params.title}"를 분석하고 모든 truth 파일을 업데이트하세요.
${observationsBlock}
${validationFeedbackBlock}
## 본문

${params.content}
${controlBlock}

## 현재 상태 카드
${params.currentState}
${ledgerBlock}
## 복선 현황
${params.hooks}
${selectedEvidenceBlock}${summariesBlock}${subplotBlock}${emotionalBlock}${matrixBlock}
${outlineBlock}

정산 결과는 반드시 === TAG === 형식으로 출력하세요.`;
  }

  return `请分析第${params.chapterNumber}章「${params.title}」的正文，更新所有追踪文件。
${observationsBlock}
${validationFeedbackBlock}
## 本章正文

${params.content}
${controlBlock}

## 当前状态卡
${params.currentState}
${ledgerBlock}
## 当前伏笔池
${params.hooks}
${selectedEvidenceBlock}${summariesBlock}${subplotBlock}${emotionalBlock}${matrixBlock}
${outlineBlock}

请严格按照 === TAG === 格式输出结算结果。`;
}
