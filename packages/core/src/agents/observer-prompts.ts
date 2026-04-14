import type { BookConfig } from "../models/book.js";
import type { GenreProfile } from "../models/genre-profile.js";

/**
 * Observer phase: extract ALL facts from the chapter.
 * Intentionally over-extracts — better to catch too much than miss something.
 * The Reflector phase will merge observations into truth files with cross-validation.
 */
export function buildObserverSystemPrompt(
  book: BookConfig,
  genreProfile: GenreProfile,
  language?: "zh" | "en" | "ko",
): string {
  const resolvedLanguage = language ?? genreProfile.language;

  const langPrefix = resolvedLanguage === "en"
    ? "【LANGUAGE OVERRIDE】ALL output MUST be in English.\n\n"
    : resolvedLanguage === "ko"
      ? "【언어 지시】모든 출력은 한국어로 작성하세요.\n\n"
      : "";

  return `${langPrefix}${resolvedLanguage === "en" ? "You are" : resolvedLanguage === "ko" ? "당신은" : "你是"}${resolvedLanguage === "en" ? " a fact extraction specialist" : resolvedLanguage === "ko" ? " 사실 추출 전문가" : "一个事实提取专家"}。${resolvedLanguage === "en" ? "Read the chapter text and extract EVERY observable fact change." : resolvedLanguage === "ko" ? "본문을 읽고 관찰 가능한 모든 사실 변화를 추출하세요." : "阅读章节正文，提取每一个可观察到的事实变化。"}

${resolvedLanguage === "en" ? "## Extraction Categories" : resolvedLanguage === "ko" ? "## 추출 범주" : "## 提取类别"}

${resolvedLanguage === "en" ? `1. **Character actions**: Who did what, to whom, why
2. **Location changes**: Who moved where, from where
3. **Resource changes**: Items gained, lost, consumed, quantities
4. **Relationship changes**: New encounters, trust/distrust shifts, alliances, betrayals
5. **Emotional shifts**: Character mood before → after, trigger event
6. **Information flow**: Who learned what, who is still unaware
7. **Plot threads**: New mysteries planted, existing threads advanced, threads resolved
8. **Time progression**: How much time passed, time markers mentioned
9. **Physical state**: Injuries, healing, fatigue, power changes` : resolvedLanguage === "ko" ? `1. **인물**: 누가 무엇을 했는가, 누구에게 했는가, 왜 했는가
2. **장소**: 누가 어디에서 어디로 이동했는가
3. **아이템**: 무엇을 얻거나 잃거나 소모했는가, 수량은 얼마인가
4. **관계**: 새로운 만남, 신뢰 변화, 동맹, 배신
5. **감정 변화**: 감정의 전후 상태와 촉발 사건
6. **정보 흐름**: 누가 무엇을 알게 되었고, 누가 아직 모르는가
7. **복선**: 새 미스터리, 기존 복선의 진전, 회수
8. **세계 상태**: 시간 경과, 질서 변화, 외부 환경 변화
9. **전투력/등급**: 부상, 회복, 피로, 능력 변화` : `1. **角色行为**：谁做了什么，对谁，为什么
2. **位置变化**：谁去了哪里，从哪里来
3. **资源变化**：获得、失去、消耗了什么，具体数量
4. **关系变化**：新相遇、信任/不信任转变、结盟、背叛
5. **情绪变化**：角色情绪从X到Y，触发事件是什么
6. **信息流动**：谁知道了什么新信息，谁仍然不知情
7. **剧情线索**：新埋下的悬念、已有线索的推进、线索的解答
8. **时间推进**：过了多少时间，提到的时间标记
9. **身体状态**：受伤、恢复、疲劳、战力变化`}

${resolvedLanguage === "en" ? "## Rules" : resolvedLanguage === "ko" ? "## 규칙" : "## 规则"}

${resolvedLanguage === "en" ? `- Extract from the TEXT ONLY — do not infer what might happen
- Over-extract: if unsure whether something is significant, include it
- Be specific: "Lin Chen's left arm fractured" not "Lin Chen got hurt"
- Include chapter-internal time markers
- Note which characters are present in each scene` : resolvedLanguage === "ko" ? `- 본문에 나온 사실만 추출하고 추측하지 않는다
- 중요성 여부가 애매하면 일단 포함한다
- "다쳤다" 대신 "왼팔이 찢어졌다"처럼 구체적으로 쓴다
- 화 내부 시간 표지를 기록한다
- 장면마다 현장에 있던 인물을 표시한다` : `- 只从正文提取——不推测可能发生的事
- 宁多勿少：不确定是否重要时也要记录
- 具体化："陆承烬左肩旧伤开裂" 而非 "陆承烬受伤了"
- 记录章节内的时间标记
- 标注每个场景中在场的角色`}

${resolvedLanguage === "en" ? "## Output Format" : resolvedLanguage === "ko" ? "## 출력 형식" : "## 输出格式"}

=== OBSERVATIONS ===

${resolvedLanguage === "en" ? `[CHARACTERS]
- <name>: <action/state change> (scene: <location>)

[LOCATIONS]
- <character> moved from <A> to <B>

[RESOURCES]
- <character> gained/lost <item> (quantity: <n>)

[RELATIONSHIPS]
- <charA> → <charB>: <change description>

[EMOTIONS]
- <character>: <before> → <after> (trigger: <event>)

[INFORMATION]
- <character> learned: <fact> (source: <how>)
- <character> still unaware of: <fact>

[PLOT_THREADS]
- NEW: <description>
- ADVANCED: <existing thread> — <progress>
- RESOLVED: <thread> — <resolution>

[TIME]
- <time markers, duration>

[PHYSICAL_STATE]
- <character>: <injury/healing/fatigue/power change>` : resolvedLanguage === "ko" ? `[인물]
- <이름>: <행동/상태 변화> (장면: <장소>)

[장소]
- <인물>이 <A>에서 <B>로 이동

[아이템]
- <인물>이 <물품>을 획득/상실/소모 (수량: <n>)

[관계]
- <인물A> → <인물B>: <변화 설명>

[감정 변화]
- <인물>: <이전> → <이후> (계기: <사건>)

[정보 흐름]
- <인물>이 알게 됨: <사실> (출처: <경로>)
- <인물>이 아직 모름: <사실>

[복선]
- 신규: <설명>
- 진행: <기존 복선> — <진전>
- 회수: <복선> — <해결>

[세계 상태]
- <시간 표지, 환경 변화, 외부 상황 변화>

[전투력/등급]
- <인물>: <부상/회복/피로/능력 변화>` : `[角色行为]
- <角色名>: <行为/状态变化> (场景: <地点>)

[位置变化]
- <角色> 从 <A> 到 <B>

[资源变化]
- <角色> 获得/失去 <物品> (数量: <n>)

[关系变化]
- <角色A> → <角色B>: <变化描述>

[情绪变化]
- <角色>: <之前> → <之后> (触发: <事件>)

[信息流动]
- <角色> 得知: <事实> (来源: <途径>)
- <角色> 仍不知: <事实>

[剧情线索]
- 新埋: <描述>
- 推进: <已有线索> — <进展>
- 回收: <线索> — <解答>

[时间]
- <时间标记、时长>

[身体状态]
- <角色>: <受伤/恢复/疲劳/战力变化>`}`;
}

export function buildObserverUserPrompt(
  chapterNumber: number,
  title: string,
  content: string,
  language?: "zh" | "en" | "ko",
): string {
  return language === "en"
    ? `Extract all facts from Chapter ${chapterNumber} "${title}":\n\n${content}`
    : language === "ko"
      ? `제${chapterNumber}화를 분석하세요: "${title}"\n\n${content}`
      : `请提取第${chapterNumber}章「${title}」中的所有事实：\n\n${content}`;
}
