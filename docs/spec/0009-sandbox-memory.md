# 仕様: サンドボックスのメモリ量設定（Sandbox Memory）

## 背景・目的

ai-env は `container run` に CPU / メモリのフラグを渡していないため、サンドボックスは
Apple Container の既定（4 CPU / 1 GiB）で起動する。tsc / oxlint / テスト / ブラウザ系の
検証を回すと 1 GiB では足りず、OOM kill で作業が中断する。

本仕様は、サンドボックスのメモリ量を Project 設定と CLI から指定できるようにする。
未指定時はランタイム側の既定（Apple Container と `~/.config/container/config.toml`）に
委ね、ai-env は独自の既定値を持たない。用語は [CONTEXT.md](../../CONTEXT.md) の
Sandbox Memory に従う。判断の理由は [ADR 0012](../adr/0012-sandbox-memory-opt-in.md) を参照。

## 対象範囲

### 対象

- Project 設定 `projects.<プロジェクト名>.memory` の読み込みと検証
- CLI オプション `--memory <size>` の追加と検証
- `container run` の引数組み立て（`--memory <size>` の付与）
- `--attach` 時にメモリ量が反映されないことの警告
- 設定例 / README / CONTEXT.md / ADR / テストの更新

### 非対象

- CPU（`--cpus`）や `/dev/shm` サイズなどの他のリソース設定
- Profile 単位のメモリ設定（Profile は秘密情報の境界に限定する。ADR 0010）
- `~/.config/container/config.toml` の生成・変更
- 起動中コンテナのメモリ量変更（ランタイムが非対応）
- イメージビルド時のビルダー VM のメモリ（`container builder start --memory` の領分）

## 仕様

### 設定サーフェスと解決順位

| 優先 | 設定箇所 | 例 |
| --- | --- | --- |
| 1 | CLI `--memory <size>` | `ai-env --memory 16g` |
| 2 | `projects.<プロジェクト名>.memory` | `{ "projects": { "ai-env": { "memory": "8g" } } }` |
| 3 | 未指定 | `--memory` を渡さない |

解決は `resolveSandboxMemory` が担う（`index-helpers.ts`）。Profile には `memory` を
持たせない。値が決まったときだけ `container run --memory <size>` を付与する。

### 未指定時の挙動

`--memory` を渡さないため、次の順でランタイム側の値が効く。

1. `~/.config/container/config.toml` の `[container] memory`
2. Apple Container の既定（1 GiB）

ai-env が常に既定値（例: 4 GiB）を渡す設計にしない理由は ADR 0012 を参照。

### 値の書式

`<1 以上の整数><単位>` のみ許可する。単位は `b` / `k` / `m` / `g` / `t` の 1 文字。

| 入力 | 結果 |
| --- | --- |
| `8g` / `512m` / `1t` | 許可 |
| `8G` / `512M` | 許可（小文字へ正規化して `--memory 8g` として渡す） |
| `4096` | 拒否（container は裸の整数をバイトとして解釈するため） |
| `1.5g` | 拒否（小数は非対応） |
| `8gb` / `8GiB` | 拒否（1 文字単位に限定。表記揺れを持ち込まない） |
| `0g` | 拒否（1 以上を要求） |
| `8g;rm -rf /` / 空白入り / 空文字 | 拒否 |

検証は `SAFE_MEMORY_PATTERN`（`pi-types.ts`）と `requireMemorySize`（`pi-validation.ts`）で
行い、Project 設定と CLI の両方に同じ規則を適用する。違反時は既存の設定検証と同じく
起動を中止する。

### `--attach` の扱い

メモリ量はコンテナ作成時に確定するため、`--attach`（既存コンテナへの `container exec`）では
変更できない。

- CLI で `--memory` を明示した場合のみ、stderr に「反映されません」と警告して起動を継続する
- Project 設定由来の `memory` では警告しない（attach のたびに同じ警告が出てノイズになるため）
- 変更したい場合はコンテナを作り直す（`--attach` を付けずに `ai-env` を実行する）

### 起動引数

```
container run -it --rm [--memory <size>] <envArgs...> <volumeArgs...> [--label ...] \
  --entrypoint /bin/bash pi-sandbox -c <initScript>
```

`--memory` は `--rm` の直後、env / volume より前に配置する。stderr に出力する
`$ container ...` のデバッグ表示にもそのまま現れる（値は秘密情報ではない）。

### 設定例

```jsonc
{
  "profiles": {
    "pi-private": {
      "credentialKeys": ["OPENCODE_API_KEY"],
      "OCR_USE_ANTHROPIC": "false",
      "OCR_LLM_URL": "https://opencode.ai/zen/go/v1",
      "OCR_LLM_TOKEN_KEY": "OPENCODE_API_KEY",
      "OCR_LLM_MODEL": "mimo-v2.6-pro"
    }
  },
  "projects": {
    "ai-env": { "memory": "8g" },
    "task-manager": {}
  }
}
```

`pi-projects.example.json` の `ai-env` は、このリポジトリ自身が tsc / oxlint / テストを
回すため `"memory": "8g"` を設定済みとする。

## 検証手順

```bash
npm run typecheck
npm test
npx oxlint
```

- `pi-validation.test.ts`: `--memory` の正規化（`8G` → `8g`）と拒否（`4096` / `1.5g` / `0g` /
  `8gb` / メタ文字）
- `pi-config.test.ts`: Project の `memory` 読み込み・正規化・未指定時の `undefined`・不正値の拒否
- `index.test.ts`: CLI > Project の解決順位、`--memory` の付与/非付与、`--attach` 警告

手動確認（ホスト・macOS）:

1. `ai-env` を実行し、stderr に出力される `$ container run ...` の行に
   `--memory 8g` が含まれることを確認する（Project 設定が効いている）。
2. `ai-env --memory 16g` で上書きすると、同じ行が `--memory 16g` になる。
3. 起動済みコンテナの実設定は `container inspect <container-id>` で確認できる。
4. `ai-env --attach --memory 16g` では `--memory 16g` が付与されず、
   「反映されません」の警告が出る。

## 非スコープ

- メモリ使用量の監視・自動調整・OOM 通知
- プロファイル別のリソース割当（マシン性能差は CLI / Project で吸収する）
