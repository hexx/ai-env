// pi-types.ts
// ai-env の型定義とバリデーション用定数を集約したモジュール。

// ===== 型定義 =====

// 設定ファイル 1 プロジェクトぶんの設定。
// session は廃止(コンテナ内 cwd をプロジェクトごとに分け、pi 標準の pi -c / --session で
// セッション再開を実現するため。詳細は docs/adr/0005 を参照)。
// 後方互換のため、旧形式の値(セッション ID 文字列)も受け付ける(読み飛ばされる)。
export interface ProjectConfig {
  provider?: string;
  model?: string;
  apiKeyEnv?: string;
  // サンドボックスのメモリ量(例: "8g")。未指定なら container の既定
  // (Apple Container 1 GiB / config.toml [container] memory)に委ねる。
  memory?: string;
}

// ai-env が認識するクレデンシャル名。
// 配列は Keychain のサービス名、コンテナ内の環境変数名、credentialKeys の値で
// 共通して使う正規の名前一覧。新しいクレデンシャルを追加する場合は、まずここへ追加する。
export const CREDENTIAL_NAMES = [
  "BRAVE_SEARCH_API_KEY",
  "DEEPSEEK_API_KEY",
  "GH_TOKEN",
  "JINA_API_KEY",
  "LITELLM_API_KEY",
  "LLM_API_KEY",
  "OPENAI_API_KEY",
  "OPENCODE_API_KEY",
  "OPENROUTER_API_KEY",
  "QWEN_TOKEN_PLAN_API_KEY",
  "WORK_API_KEY",
  "XIAOMI_TOKEN_PLAN_SGP_API_KEY",
  "ZAI_PLATFORM_API_KEY",
] as const;

export type CredentialName = (typeof CREDENTIAL_NAMES)[number];

// プロファイル 1 個ぶんの OCR 全体設定とクレデンシャル許可リスト。
// OCR_LLM_TOKEN_KEY には CREDENTIAL_NAMES のキー名(例: "OPENCODE_API_KEY")を
// 指定し、credentials[OCR_LLM_TOKEN_KEY] を --env=OCR_LLM_TOKEN= に注入する。
// credentialKeys は、この Profile のサンドボックスへ取得・注入してよいキーの一覧。
// OCR_LLM_EXTRA_HEADERS は ocr が LLM へ送る追加ヘッダー(name=value のカンマ区切り)。
// OpenCode の zen/go は x-opencode-session を要求するため、その指定に使う。
// provider / model / apiKeyEnv はプロジェクト側の未指定時のフォールバック値として
// 利用される(ProjectConfig の同名フィールドが優先される)。
export interface ProfileConfig {
  credentialKeys: CredentialName[];
  OCR_USE_ANTHROPIC: string;
  OCR_LLM_URL: string;
  OCR_LLM_TOKEN_KEY: string;
  OCR_LLM_MODEL: string;
  OCR_LLM_EXTRA_HEADERS?: string;
  provider?: string;
  model?: string;
  apiKeyEnv?: string;
}

// 設定ファイル全体の構造。
export interface AiEnvConfig {
  profiles: Record<string, ProfileConfig>;
  projects: Record<string, ProjectConfig>;
}

// ===== バリデーション用定数 =====

// pi セッション ID として登録可能なプロジェクト数の下限(0 件は不可)。
export const MIN_PROJECTS = 1;
// プロファイル数の下限(0 件は不可)。
export const MIN_PROFILES = 1;

// プロジェクト名 / セッション ID / provider などの「シェルを経由する
// 値」に使う文字セット。bash case パターン(?, *, [, ])やコマンド置換
// ($, `)等のシェルメタ文字を排除。URL には使えない。
// model は model:thinkingLevel のコロン区切り書式を許容するため
// 別途 SAFE_MODEL_PATTERN を使用する。
export const SAFE_SHELL_PATTERN = /^[a-zA-Z0-9._-]+$/u;

// model 値に使う文字セット。
// pi の --model フラグは model:thinkingLevel のコロン区切り書式を
// サポートしているため、SAFE_SHELL_PATTERN にコロン(:) を追加。
// シェル引数としてのコロンは特別な意味を持たず安全。
export const SAFE_MODEL_PATTERN = /^[a-zA-Z0-9._:-]+$/u;

// POSIX 準拠のシェル環境変数名バリデーションパターン。
// 英字またはアンダースコアで始まり、英数字とアンダースコアのみ。
// apiKeyEnv (コンテナ内の環境変数名) に使用。SAFE_SHELL_PATTERN と異なり
// ドット(.)やハイフン(-)は不可(シェルが $MY.KEY を $MY として展開するため)。
export const SAFE_ENV_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/u;

// OCR_LLM_URL やより複雑な model 名など「container --env=KEY=VALUE の値として
// そのまま渡す」用途に許容する文字セット。spawnSync 経由なのでシェルを
// 通さず、VALUE 内のスペース以外で分割されることはない。URL で必要になる
// ':' '/' '@' '?' '&' '=' '#' '%' '+' を含むことができる。
export const SAFE_ENV_PATTERN = /^[a-zA-Z0-9._:/@?&=#%+-]+$/u;

// サンドボックスのメモリ量に使う単位付き表記。<1 以上の整数><b|k|m|g|t>。
// container は裸の整数をバイトとして解釈するため、単位を必須にして
// "4294967296" のような意図しない指定を弾く。大文字は受け付け、保存時に
// 小文字へ正規化する(4G → 4g)。
export const SAFE_MEMORY_PATTERN = /^\d+[bkmgt]$/iu;

// OCR_LLM_EXTRA_HEADERS 用の許可文字パターン。
// SAFE_ENV_PATTERN 相当の文字種をカンマ区切りで 1 個以上繰り返す形式。
// `name=value,name2=value2` を許容し、空セグメント(前後・連続カンマ)は不可。
export const SAFE_EXTRA_HEADERS_PATTERN =
  /^[a-zA-Z0-9._:/@?&=#%+-]+(?:,[a-zA-Z0-9._:/@?&=#%+-]+)*$/u;
