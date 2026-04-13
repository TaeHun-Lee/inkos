<p align="center">
  <img src="assets/logo.svg" width="120" height="120" alt="InkOS Logo">
  <img src="assets/inkos-text.svg" width="240" height="65" alt="InkOS">
</p>

<h1 align="center">자율 소설 집필 CLI AI 에이전트</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@actalk/inkos"><img src="https://img.shields.io/npm/v/@actalk/inkos.svg?color=cb3837&logo=npm" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg" alt="Node.js"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.x-3178C6.svg?logo=typescript&logoColor=white" alt="TypeScript"></a>
</p>

<p align="center">
  <a href="README.md">中文</a> | <a href="README.en.md">English</a> | <a href="README.ja.md">日本語</a> | 한국어
</p>

---

InkOS는 소설을 자율적으로 작성, 감사, 수정하는 오픈 소스 CLI AI 에이전트입니다. 사람이 검토하는 게이트를 두어 최종 통제권을 유지할 수 있습니다. LitRPG, 성장 판타지, 이세계, 로맨타지, SF 등 다양한 장르를 지원하며 이어쓰기, 스핀오프, 팬픽, 문체 모방 워크플로를 제공합니다.

**InkOS Studio 출시!** `inkos studio`를 실행하면 로컬 웹 작업대를 열 수 있습니다. 도서 관리, 장 검토와 편집, 실시간 집필 진행 상황, 시장 레이더, 분석, AI 감지, 문체 분석, 장르 관리, 데몬 제어, 진실 파일 편집까지 CLI에서 하던 작업을 시각적으로 다룰 수 있습니다.

**영어 원어 소설 집필을 지원합니다!** 전용 페이싱 규칙, 피로 단어 목록, 감사 차원을 갖춘 영어 장르 프로필 10개가 포함되어 있습니다. `--lang en`을 지정하면 바로 사용할 수 있습니다.

## 빠른 시작

### 설치

```bash
npm i -g @actalk/inkos
```

### OpenClaw로 사용 🦞

InkOS는 [OpenClaw](https://clawhub.ai/narcooo/inkos) Skill로 배포되어 Claude Code, OpenClaw 등 호환 에이전트에서 바로 호출할 수 있습니다.

```bash
clawhub install inkos          # ClawHub에서 설치
```

npm으로 설치했거나 이 저장소를 클론했다면 `skills/SKILL.md`가 이미 포함되어 있으므로 별도의 ClawHub 설치 없이 🦞가 직접 읽을 수 있습니다.

설치 후 Claw는 `exec`로 InkOS의 원자 명령과 제어 표면 작업(`plan chapter`/`compose chapter`/`draft`/`audit`/`revise`/`write next`)을 호출할 수 있으며, `--json` 출력으로 구조화된 의사결정을 할 수 있습니다. 권장 흐름은 `author_intent.md` 또는 `current_focus.md`를 업데이트한 뒤 `plan` / `compose`를 실행하고, 이후 `draft` 또는 전체 `write next` 파이프라인 호출 여부를 결정하는 방식입니다. [ClawHub](https://clawhub.ai)에서 `inkos`를 검색해 온라인으로도 볼 수 있습니다.

### 설정

**방법 1: 전역 설정(권장, 1회 설정)**

```bash
inkos config set-global \
  --lang en \
  --provider <openai|anthropic|custom> \
  --base-url <API endpoint> \
  --api-key <your API key> \
  --model <model name>

# provider: openai / anthropic / custom (OpenAI 호환 프록시는 custom 사용)
# base-url: API 제공자 URL
# api-key: API 키
# model: 모델 이름
```

`--lang en`은 모든 프로젝트의 기본 집필 언어를 영어로 설정합니다. 설정은 `~/.inkos/.env`에 저장되며 새 프로젝트에서 바로 재사용됩니다.

**방법 2: 프로젝트별 `.env`**

```bash
inkos init my-novel     # 프로젝트 초기화
# my-novel/.env 편집
```

```bash
# 필수
INKOS_LLM_PROVIDER=                               # openai / anthropic / custom (OpenAI 호환 API는 custom 사용)
INKOS_LLM_BASE_URL=                               # API endpoint
INKOS_LLM_API_KEY=                                 # API Key
INKOS_LLM_MODEL=                                   # Model name

# 언어(전역 설정 또는 장르 기본값을 사용)
# INKOS_DEFAULT_LANGUAGE=en                        # en 또는 zh

# 선택
# INKOS_LLM_TEMPERATURE=0.7                       # 온도
# INKOS_LLM_MAX_TOKENS=8192                        # 최대 출력 토큰
# INKOS_LLM_THINKING_BUDGET=0                      # Anthropic 확장 사고 예산
```

프로젝트 `.env`는 전역 설정을 덮어씁니다. 덮어쓸 필요가 없으면 생략해도 됩니다.

**방법 3: 다중 모델 라우팅(선택)**

에이전트마다 다른 모델을 배정해 품질과 비용을 조절할 수 있습니다.

```bash
# 에이전트별 모델/제공자 지정
inkos config set-model writer <model> --provider <provider> --base-url <url> --api-key-env <ENV_VAR>
inkos config set-model auditor <model> --provider <provider>
inkos config show-models        # 현재 라우팅 보기
```

별도로 지정하지 않은 에이전트는 전역 모델로 돌아갑니다.

### v0.6 업데이트

**구조화된 상태 + 복선 거버넌스 + 길이 거버넌스**

장편 집필의 세 가지 구조적 문제를 해결합니다. **20장 이후 컨텍스트가 비대해져 느려지거나 400 오류가 발생하는 문제**(Settler 전체 주입 → JSON delta + 선택적 검색), **복선은 쌓이기만 하고 회수율이 0%에 가까운 문제**(Planner 스케줄링 + Settler 사각지대 보완 + 감사 부채 추적), **글자 수가 50% 이상 빗나가고 normalizer가 장을 망가뜨릴 수 있는 문제**(LengthSpec + 안전망)입니다.

- 파이프라인을 10개 에이전트로 업그레이드: Planner, Composer, Observer, Reflector, Normalizer 추가
- 진실 파일을 `story/state/*.json`으로 이전(Zod 검증), Settler는 전체 markdown이 아닌 JSON delta 출력, 기존 책 자동 마이그레이션
- Node 22+에서 SQLite 시계열 메모리 데이터베이스를 활성화해 관련도 기반 과거 사실 검색
- Planner가 `hookAgenda`를 생성해 복선 진전과 회수를 예약하고, Settler working set이 휴면 부채까지 포괄
- 새 `mention` 의미로 가짜 복선 진전을 방지하고, `analyzeHookHealth`가 복선 부채를 감사하며, `evaluateHookAdmission`이 중복 복선을 차단
- 길이 거버넌스: `LengthSpec` + Normalizer 단일 패스 보정, 파괴적 정규화를 막는 안전망
- 사용자 `INKOS_LLM_MAX_TOKENS`가 전역 상한으로 동작하고, `llm.extra`의 예약 키는 자동 제거
- 장 간 반복 감지, 대화 중심 가이드, 영어 variance brief, 다인물 장면 저항 요구
- 장 요약 중복 제거, ESM `node:sqlite` 수정, consolidate 전각 괄호 지원
- 이중 언어 CLI 출력과 로깅

### 첫 책 쓰기

영어 장르 프로필에서는 영어가 기본값입니다. 장르를 고르고 시작하세요.

```bash
inkos book create --title "The Last Delver" --genre litrpg       # LitRPG 소설(영어 기본)
inkos write next my-book                                         # 다음 장 작성(초안 → 감사 → 수정)
inkos status                                                     # 상태 확인
inkos review list my-book                                        # 초안 검토
inkos review approve-all my-book                                 # 일괄 승인
inkos export my-book --format epub                               # EPUB 내보내기(휴대폰/Kindle)
```

언어는 기본적으로 장르별로 설정됩니다. `--lang en` 또는 `--lang zh`로 명시적으로 덮어쓸 수 있습니다. `inkos genre list`로 사용 가능한 장르와 기본 언어를 확인하세요.

<p align="center">
  <img src="assets/screenshot-terminal.png" width="700" alt="터미널 스크린샷">
</p>

---

## 영어 장르 프로필

InkOS에는 영어 원어 장르 프로필 10개가 포함되어 있습니다. 각 프로필은 장르별 규칙, 페이싱, 피로 단어 감지, 감사 차원을 포함합니다.

| 장르 | 핵심 메커니즘 |
|------|---------------|
| **LitRPG** | 수치 시스템, 파워 스케일링, 능력치 성장 |
| **Progression Fantasy** | 파워 스케일링, 수치 시스템 불필요 |
| **Isekai** | 시대 조사, 세계 대비, 문화적 이질감 |
| **Cultivation** | 파워 스케일링, 경지 성장 |
| **System Apocalypse** | 수치 시스템, 생존 메커니즘 |
| **Dungeon Core** | 수치 시스템, 파워 스케일링, 영역 관리 |
| **Romantasy** | 감정선, 이중 POV 페이싱 |
| **Sci-Fi** | 시대 조사, 기술 일관성 |
| **Tower Climber** | 수치 시스템, 층 진행 |
| **Cozy Fantasy** | 낮은 긴장도 페이싱, 편안함 우선 톤 |

중국 웹소설 장르 5개(xuanhuan, xianxia, urban, horror, other)도 지원해 이중 언어 창작자가 함께 사용할 수 있습니다.

모든 장르에는 **피로 단어 목록**이 포함되어 있습니다. 예를 들어 LitRPG에서는 "delve", "tapestry", "testament", "intricate", "pivotal" 같은 단어를 감사자가 자동으로 표시해 AI가 쓴 듯한 반복적 문체를 줄입니다.

---

## 주요 기능

### 33차원 감사 + AI 티 제거

Continuity Auditor 에이전트는 캐릭터 기억, 자원 연속성, 복선 회수, 대강 이탈, 서사 페이싱, 감정선 등 33개 차원으로 모든 초안을 점검합니다. 내장 AI 티 감지는 과용 단어, 단조로운 문장 패턴, 과도한 요약 같은 "LLM 목소리"를 자동으로 포착합니다. 감사에 실패하면 자동 수정 루프가 실행됩니다.

AI 티 제거 규칙은 Writer 에이전트 프롬프트에 내장되어 있습니다. 피로 단어 목록, 금지 패턴, 문체 지문 주입을 통해 원천적으로 AI 흔적을 줄입니다. `revise --mode anti-detect`는 기존 장에 전용 반감지 리라이트를 수행합니다.

### 문체 복제

`inkos style analyze`는 참고 텍스트를 분석해 문장 길이 분포, 단어 빈도 패턴, 리듬 프로필 같은 통계 지문과 LLM이 읽을 수 있는 문체 가이드를 추출합니다. `inkos style import`는 이 지문을 책에 주입해 이후 모든 장이 해당 문체를 따르게 하고, Reviser도 그 기준으로 감사를 수행합니다.

### 창작 브리프

`inkos book create --brief my-ideas.md`로 아이디어 노트, 세계관 문서, 캐릭터 시트를 전달할 수 있습니다. Architect 에이전트는 빈 상태에서 발명하는 대신 이 브리프를 바탕으로 `story_bible.md`와 `book_rules.md`를 만들고, 브리프를 `story/author_intent.md`에 저장해 장기 의도가 초기화 시점 이후에도 사라지지 않게 합니다.

### 입력 거버넌스 제어 표면

모든 책에는 장기적으로 편집 가능한 두 개의 Markdown 제어 문서가 있습니다.

- `story/author_intent.md`: 이 책이 장기적으로 무엇이 되어야 하는지
- `story/current_focus.md`: 다음 1-3장이 어디로 주의를 되돌려야 하는지

집필 전에 다음을 실행할 수 있습니다.

```bash
inkos plan chapter my-book --context "Pull attention back to the mentor conflict first"
inkos compose chapter my-book
```

이 명령은 `story/runtime/chapter-XXXX.intent.md`, `context.json`, `rule-stack.yaml`, `trace.json`을 생성합니다. `intent.md`는 사람이 읽는 계약이며, 나머지는 실행과 디버깅용 산출물입니다. `plan` / `compose`는 로컬 문서와 상태만 컴파일하므로 API 키 설정을 마치기 전에도 실행할 수 있습니다.

### 길이 거버넌스

`draft`, `write next`, `revise`는 같은 보수적 길이 거버너를 공유합니다.

- `--words`는 정확한 글자 수 약속이 아니라 목표 범위를 설정합니다.
- 중국어 장은 기본적으로 `zh_chars`, 영어 장은 기본적으로 `en_words`를 사용합니다.
- 장이 soft 범위를 벗어나면 InkOS는 본문을 잘라내는 대신 최대 1회의 보정 정규화(압축 또는 확장)를 실행할 수 있습니다.
- 한 번의 보정 후에도 hard range를 벗어나면 장은 저장되지만 결과와 chapter index에 길이 경고와 telemetry가 남습니다.

### 이어쓰기

`inkos import chapters`는 기존 소설 텍스트를 가져오고, 세계 상태, 캐릭터 매트릭스, 자원 장부, 플롯 훅 등 7개 진실 파일을 자동 역공학합니다. `Chapter N`과 사용자 지정 분할 패턴, 재개 가능한 가져오기를 지원합니다. 가져온 뒤에는 `inkos write next`로 자연스럽게 이어 쓸 수 있습니다.

### 팬픽

`inkos fanfic init --from source.txt --mode canon`은 원작 자료에서 팬픽 책을 만듭니다. 네 가지 모드 canon(정전 연장), au(대체 세계), ooc(캐릭터 재해석), cp(커플링 중심)를 지원합니다. 정전 가져오기 도구, 팬픽 전용 감사 차원, 정보 경계 제어를 포함해 설정 충돌을 막습니다.

### 다중 모델 라우팅

에이전트마다 다른 모델과 제공자를 사용할 수 있습니다. Writer는 Claude(창의력), Auditor는 GPT-4o(저렴하고 빠름), Radar는 로컬 모델(무비용)을 쓰는 식입니다. `inkos config set-model`로 에이전트별 설정을 지정하고, 미설정 에이전트는 전역 모델로 돌아갑니다.

### 데몬 모드 + 알림

`inkos up`은 일정에 따라 장을 작성하는 자율 백그라운드 루프를 시작합니다. 파이프라인은 비핵심 문제에서는 무인으로 실행되고, 필요한 경우 사람 검토를 위해 일시정지합니다. Telegram과 Webhook 알림(HMAC-SHA256 서명 + 이벤트 필터링)을 지원합니다. 로그는 `inkos.log`(JSON Lines)에 기록되며, `-q`로 조용한 모드를 사용할 수 있습니다.

### 로컬 모델 호환성

OpenAI 호환 엔드포인트라면 무엇이든 지원합니다(`--provider custom`). SSE를 지원하지 않으면 스트림 모드에서 sync 모드로 자동 재시도합니다. fallback parser는 작은 모델의 비표준 출력을 처리하고, 스트림 중단 시 부분 콘텐츠 복구를 수행합니다.

### 신뢰성

모든 장은 자동 상태 스냅샷을 만들며, `inkos write rewrite`로 임의 장을 작성 전 상태로 롤백할 수 있습니다. Writer는 집필 전 체크리스트(컨텍스트 범위, 자원, 미해결 복선, 위험)와 집필 후 정산표를 출력하고, Auditor는 둘을 교차 검증합니다. 파일 잠금은 동시 쓰기를 방지합니다. 집필 후 검증기는 장 간 반복 감지와 11개 하드 규칙 자동 spot-fix를 포함합니다.

복선 시스템은 Zod 스키마 검증을 사용합니다. `lastAdvancedChapter`는 정수여야 하며, `status`는 open/progressing/deferred/resolved 중 하나여야 합니다. LLM이 출력한 JSON delta는 저장 전에 `applyRuntimeStateDelta`의 immutable update와 `validateRuntimeState`의 구조 검증을 거칩니다. 손상된 데이터는 전파하지 않고 거부합니다.

사용자가 설정한 `INKOS_LLM_MAX_TOKENS`는 모든 API 호출의 전역 상한으로 작동합니다. `llm.extra`의 예약 키(max_tokens, temperature 등)는 실수로 덮어쓰는 일을 막기 위해 자동 제거됩니다.

---

## 작동 방식

각 장은 여러 에이전트가 순서대로 처리하며, 전체 과정은 무인으로 진행됩니다.

<p align="center">
  <img src="assets/screenshot-pipeline.png" width="800" alt="파이프라인 다이어그램">
</p>

| 에이전트 | 책임 |
|---------|------|
| **Radar** | 플랫폼 트렌드와 독자 선호를 스캔해 이야기 방향에 반영(플러그형, 생략 가능) |
| **Planner** | 작가 의도 + 현재 초점 + 메모리 검색 결과를 읽고 장 의도(must-keep / must-avoid)를 생성 |
| **Composer** | 모든 진실 파일에서 관련 컨텍스트를 선택하고 rule stack 및 runtime artifact를 컴파일 |
| **Architect** | 장 구조를 설계: 대강, 장면 비트, 페이싱 목표 |
| **Writer** | 조합된 컨텍스트로 본문 작성(길이 거버넌스, 대화 중심) |
| **Observer** | 장 텍스트에서 9개 범주의 사실을 과추출: 캐릭터, 장소, 자원, 관계, 감정, 정보, 복선, 시간, 물리 상태 |
| **Reflector** | 전체 markdown이 아닌 JSON delta 출력, 코드 계층이 Zod 스키마 검증 후 immutable write 수행 |
| **Normalizer** | 단일 패스로 압축/확장해 장 길이를 목표 범위로 맞춤 |
| **Continuity Auditor** | 초안을 7개 표준 진실 파일과 33차원 검사로 검증 |
| **Reviser** | Auditor가 찾은 문제를 수정하고, 치명적 문제는 자동 수정하며 나머지는 사람 검토로 표시 |

감사에 실패하면 파이프라인은 모든 치명적 문제가 해결될 때까지 수정 → 재감사 루프에 자동 진입합니다.

### 표준 진실 파일

모든 책은 단일 진실 공급원으로 7개의 진실 파일을 유지합니다.

| 파일 | 목적 |
|------|------|
| `current_state.md` | 세계 상태: 캐릭터 위치, 관계, 지식, 감정선 |
| `particle_ledger.md` | 자원 회계: 아이템, 돈, 보급품의 수량과 소모 추적 |
| `pending_hooks.md` | 열린 플롯 스레드: 심은 복선, 독자와의 약속, 미해결 갈등 |
| `chapter_summaries.md` | 장별 요약: 캐릭터, 주요 사건, 상태 변화, 복선 동역학 |
| `subplot_board.md` | 서브플롯 진행 보드: A/B/C 라인 상태 추적 |
| `emotional_arcs.md` | 감정선: 캐릭터별 감정 추적과 성장 |
| `character_matrix.md` | 캐릭터 상호작용 매트릭스: 조우 기록과 정보 경계 |

Continuity Auditor는 모든 초안을 이 파일들과 대조합니다. 캐릭터가 본 적 없는 것을 "기억"하거나 두 장 전에 잃은 무기를 꺼내면 감사자가 잡아냅니다.

0.6.0부터 진실 파일의 권위 있는 원천은 markdown에서 `story/state/*.json`(Zod 스키마 검증)으로 이동했습니다. Settler는 더 이상 전체 markdown 파일을 출력하지 않고 JSON delta를 생성하며, 이는 저장 전에 immutable 적용과 구조 검증을 거칩니다. Markdown 파일은 사람이 읽을 수 있는 projection으로 유지됩니다. 기존 책은 첫 실행 때 자동 마이그레이션됩니다.

Node 22+에서는 SQLite 시계열 메모리 데이터베이스(`story/memory.db`)가 자동으로 활성화되어 과거 사실, 복선, 장 요약을 관련도 기반으로 검색합니다. 이로써 전체 파일 주입으로 인한 컨텍스트 비대를 방지합니다.

<p align="center">
  <img src="assets/screenshot-state.png" width="800" alt="진실 파일 스냅샷">
</p>

### 제어 표면과 런타임 산출물

7개 진실 파일과 함께 InkOS는 guardrail과 사용자 맞춤을 검토 가능한 제어 문서로 분리합니다.

- `story/author_intent.md`: 장기 작가 의도
- `story/current_focus.md`: 단기 steering
- `story/runtime/chapter-XXXX.intent.md`: 장 목표, keep/avoid 목록, 갈등 해결
- `story/runtime/chapter-XXXX.context.json`: 이 장에 실제로 선택된 컨텍스트
- `story/runtime/chapter-XXXX.rule-stack.yaml`: 우선순위 계층과 override 관계
- `story/runtime/chapter-XXXX.trace.json`: 이 장의 컴파일 trace

브리프, 대강 노드, 책 규칙, 현재 요청이 하나의 프롬프트 덩어리에 뒤섞이지 않습니다. InkOS가 먼저 컴파일한 다음 집필합니다.

### 집필 규칙 시스템

Writer 에이전트는 모든 장르에 적용되는 약 25개의 공통 집필 규칙을 갖습니다. 캐릭터 공예, 서사 기법, 논리 일관성, 언어 제약, AI 티 제거가 포함됩니다.

그 위에 장르별 전용 규칙(금지 사항, 언어 제약, 페이싱, 감사 차원)과 책별 `book_rules.md`(주인공 성격, 수치 상한, 커스텀 금지 사항), `story_bible.md`(세계관), `author_intent.md`(장기 방향), `current_focus.md`(단기 steering)가 적용됩니다. `volume_outline.md`는 여전히 기본 계획으로 작동하지만 v2 입력 거버넌스에서는 더 이상 현재 장 의도를 자동으로 덮어쓰지 않습니다.

## 사용 모드

InkOS는 세 가지 상호작용 모드를 제공하며, 모두 같은 원자 작업을 공유합니다.

### 1. 전체 파이프라인(명령 하나)

```bash
inkos write next my-book              # 초안 → 감사 → 자동 수정
inkos write next my-book --count 5    # 5장을 순서대로 작성
```

`write next`는 기본적으로 `plan -> compose -> write` 거버넌스 체인을 사용합니다. 예전 프롬프트 조립 경로가 필요하면 `inkos.json`에 명시적으로 설정하세요.

```json
{
  "inputGovernanceMode": "legacy"
}
```

기본값은 이제 `v2`입니다. `legacy`는 명시적 fallback으로 남아 있습니다.

### 2. 원자 명령(조합 가능, 외부 에이전트 친화적)

```bash
inkos plan chapter my-book --context "Focus on the mentor conflict first" --json
inkos compose chapter my-book --json
inkos draft my-book --context "Focus on the dungeon boss encounter and party dynamics" --json
inkos audit my-book 31 --json
inkos revise my-book 31 --json
```

각 명령은 하나의 작업만 독립적으로 수행합니다. `--json`은 구조화된 데이터를 출력합니다. `plan` / `compose`는 입력을 거버닝하고, `draft` / `audit` / `revise`는 본문과 품질 검사를 담당합니다. 외부 AI 에이전트가 `exec`로 호출하거나 스크립트에서 사용할 수 있습니다.

### 3. 자연어 에이전트 모드

```bash
inkos agent "Write a LitRPG novel where the MC is a healer class in a dungeon world"
inkos agent "Write the next chapter, focus on the boss fight and loot distribution"
inkos agent "Create a progression fantasy about a mage who can only use one spell"
```

내장 도구 18개(write_draft, plan_chapter, compose_chapter, audit_chapter, revise_chapter, scan_market, create_book, update_author_intent, update_current_focus, get_book_status, read_truth_files, list_books, write_full_pipeline, web_fetch, import_style, import_canon, import_chapters, write_truth_file)를 제공하며, LLM이 tool-use로 호출 순서를 결정합니다. 권장 에이전트 흐름은 먼저 제어 표면을 조정하고, `plan` / `compose`를 실행한 뒤, 초안만 쓸지 전체 파이프라인을 실행할지 선택하는 방식입니다.

## CLI 참조

| 명령 | 설명 |
|------|------|
| `inkos init [name]` | 프로젝트 초기화(이름을 생략하면 현재 디렉터리 초기화) |
| `inkos book create` | 새 책 생성(`--genre`, `--chapter-words`, `--target-chapters`, `--brief <file>`, `--lang en/zh`) |
| `inkos book update [id]` | 책 설정 업데이트(`--chapter-words`, `--target-chapters`, `--status`, `--lang`) |
| `inkos book list` | 모든 책 목록 |
| `inkos book delete <id>` | 책과 모든 데이터 삭제(`--force`로 확인 생략) |
| `inkos genre list/show/copy/create` | 장르 보기, 복사, 생성 |
| `inkos plan chapter [id]` | 다음 장의 `intent.md` 생성(`--context` / `--context-file`로 현재 steering 지정) |
| `inkos compose chapter [id]` | 다음 장의 `context.json`, `rule-stack.yaml`, `trace.json` 생성 |
| `inkos write next [id]` | 전체 파이프라인: 다음 장 작성(`--words`로 덮어쓰기, `--count`로 일괄 작성, `-q` 조용한 모드) |
| `inkos write rewrite [id] <n>` | N장 다시 쓰기(상태 스냅샷 복원, `--force`로 확인 생략) |
| `inkos draft [id]` | 초안만 작성(`--words`로 목표 단어 수 덮어쓰기, `-q` 조용한 모드) |
| `inkos audit [id] [n]` | 특정 장 감사 |
| `inkos revise [id] [n]` | 특정 장 수정 |
| `inkos agent <instruction>` | 자연어 에이전트 모드 |
| `inkos review list [id]` | 초안 검토 |
| `inkos review approve-all [id]` | 일괄 승인 |
| `inkos status [id]` | 프로젝트 상태 |
| `inkos export [id]` | 책 내보내기(`--format txt/md/epub`, `--output <path>`, `--approved-only`) |
| `inkos fanfic init` | 원작 자료에서 팬픽 책 생성(`--from`, `--mode canon/au/ooc/cp`) |
| `inkos config set-global` | 전역 LLM 설정(~/.inkos/.env) |
| `inkos config set-model <agent> <model>` | 에이전트별 모델 override(`--base-url`, `--provider`, `--api-key-env`) |
| `inkos config show-models` | 현재 모델 라우팅 표시 |
| `inkos doctor` | 설정 문제 진단(API 연결 테스트 + provider 호환성 힌트) |
| `inkos detect [id] [n]` | AIGC 감지(`--all`은 모든 장, `--stats`는 통계) |
| `inkos style analyze <file>` | 참고 텍스트를 분석해 문체 지문 추출 |
| `inkos style import <file> [id]` | 문체 지문을 책에 가져오기 |
| `inkos import chapters [id] --from <path>` | 이어쓰기를 위해 기존 장 가져오기(`--split`, `--resume-from`) |
| `inkos analytics [id]` / `inkos stats [id]` | 책 분석(감사 통과율, 주요 문제, 장 순위, 토큰 사용량) |
| `inkos studio` | 웹 작업대 시작(`-p`로 포트 지정, 기본 4567) |
| `inkos up / down` | 데몬 시작/중지(`-q` 조용한 모드, `inkos.log` 자동 기록) |

프로젝트에 책이 하나뿐이면 `[id]`는 자동 감지됩니다. 모든 명령은 구조화 출력용 `--json`을 지원합니다. `draft` / `write next` / `plan chapter` / `compose chapter`는 steering용 `--context`를 받으며, `--words`로 목표 장 길이를 덮어쓸 수 있습니다. `book create`는 `--brief <file>`을 지원해 Architect가 빈 상태에서 생성하지 않고 사용자의 아이디어를 바탕으로 구축합니다. `plan chapter` / `compose chapter`는 라이브 LLM이 없어도 실행할 수 있으므로 API 설정을 끝내기 전에 governed input을 검사할 수 있습니다.

## 로드맵

- [x] ~~`packages/studio` 웹 UI 작업대(Vite + React + Hono)~~ — 출시됨, `inkos studio` 실행
- [ ] 인터랙티브 픽션(분기 서사 + 독자 선택)
- [ ] 부분 장 개입(장의 절반만 다시 쓰고 진실 파일 갱신 연쇄 적용)
- [ ] 커스텀 에이전트 플러그인 시스템

## 기여

기여를 환영합니다. 이슈나 PR을 열어 주세요.

```bash
pnpm install
pnpm dev          # 모든 패키지 watch mode
pnpm test         # 테스트 실행
pnpm typecheck    # emit 없이 타입 검사
```

## Star History

<a href="https://www.star-history.com/#Narcooo/inkos&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Narcooo/inkos&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=Narcooo/inkos&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=Narcooo/inkos&type=date&legend=top-left" />
 </picture>
</a>

## Repobeats

![Alt](https://repobeats.axiom.co/api/embed/024114415c1505a8c27fb121e3b392524e48f583.svg "Repobeats analytics image")

## Contributors

<a href="https://github.com/Narcooo/inkos/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Narcooo/inkos" />
</a>

## License

[MIT](LICENSE)


• 2026년 4월 8일 기준, 공식 가격 페이지에서 확인한 API 종량제 가격입니다. 모두 USD 기준, 텍스트 생성에 주로 쓰는 입력/출력 100만 토큰당 가격입니다.

  | 제공사 | 최신 주요 API 모델 | 입력 | 캐시 입력/읽기 | 출력 |
  |---|---:|---:|---:|---:|
  | OpenAI | GPT-5.4 | $2.50 | $0.25 cached input | $15.00 |
  | OpenAI | GPT-5.4 mini | $0.75 | $0.075 cached input | $4.50 |
  | OpenAI | GPT-5.4 nano | $0.20 | $0.02 cached input | $1.25 |
  | Anthropic Claude | Opus 4.6 | $5.00 | $0.50 cache read / $6.25 cache write | $25.00 |
  | Anthropic Claude | Sonnet 4.6 | $3.00 | $0.30 cache read / $3.75 cache write | $15.00 |
  | Anthropic Claude | Haiku 4.5 | $1.00 | $0.10 cache read / $1.25 cache write | $5.00 |
  | Google Gemini | Gemini 3.1 Pro Preview, Standard | $2.00 ≤200k / $4.00 >200k | $0.20 ≤200k / $0.40 >200k + storage | $12.00 ≤200k / $18.00 >200k |
  | Google Gemini | Gemini 3.1 Pro Preview, Batch/Flex | $1.00 ≤200k / $2.00 >200k | $0.20 ≤200k / $0.40 >200k + storage | $6.00 ≤200k / $9.00 >200k |
  | Google Gemini | Gemini 3.1 Flash-Lite Preview, Standard | $0.25 text/image/video, $0.50 audio | $0.025 text/image/video, $0.05 audio + storage | $1.50 |
  | Google Gemini | Gemini 3 Flash Preview, Standard | $0.50 text/image/video, $1.00 audio | $0.05 text/image/video, $0.10 audio + storage | $3.00 |
  | Google Gemini | Gemini 2.5 Pro, Standard | $1.25 ≤200k / $2.50 >200k | $0.125 ≤200k / $0.25 >200k + storage | $10.00 ≤200k / $15.00 >200k |
  | Google Gemini | Gemini 2.5 Flash, Standard | $0.30 text/image/video, $1.00 audio | $0.03 text/image/video, $0.10 audio + storage | $2.50 |

  InkOS 같은 장문 생성 파이프라인 기준으로 보면 대략:

  - 최고급: GPT-5.4, Claude Opus 4.6, Gemini 3.1 Pro Preview
  - 비용/성능 균형: GPT-5.4 mini, Claude Sonnet 4.6, Gemini 2.5 Flash 또는 Gemini 3 Flash Preview
  - 저비용 대량 처리: GPT-5.4 nano, Claude Haiku 4.5, Gemini 3.1 Flash-Lite Preview

  주의할 점:

  - Gemini 3.x 계열은 문서상 Preview가 붙은 모델이 많아 안정성/쿼터/모델명 변경 가능성이 더 큽니다.
  - OpenAI는 2026년 3월 5일 이후 출시 모델의 Data residency/Regional Processing endpoint에 10% 추가 요금이 붙는다고 명시되어 있습니다.
  - Anthropic은 US-only inference가 필요한 워크로드에 입력/출력 토큰 1.1배 가격이 적용된다고 명시합니다.
  - Batch API는 OpenAI/Anthropic/Gemini 모두 비용 절감 옵션이 있으나, InkOS에서 바로 쓰려면 별도 구현이 필요합니다.
