# サンドボックスのメモリは明示時のみ `--memory` を渡し、既定はランタイムに委ねる

サンドボックスは Apple Container の既定（1 GiB）で起動しており OOM が起きていたため、`projects.<name>.memory` と CLI `--memory` を追加した。ただし**未指定時は `--memory` を一切渡さない**。ai-env が独自の既定（例: 4 GiB）を常に渡すと、`~/.config/container/config.toml` の `[container] memory` というホスト全体の設定を ai-env だけが静かに上書きしてしまい、「どこで決まった値か」が読めなくなるためである。

## Considered Options

- **ai-env の既定を 4 GiB / 8 GiB にする**: 設定なしで OOM が直るが、`config.toml` の `[container] memory` が ai-env に限って無効化される。ホスト全体の方針（例: マシンが 16 GiB なので控えめにする）を ai-env が知らないまま破ることになるため却下。
- **`~/.config/container/config.toml` の運用だけを README で案内する**: 実装ゼロだが、全コンテナ共通の設定になり、プロジェクト単位の重い/軽いを表現できない。ai-env 側の設定ファイルと二重管理にもなるため却下。
- **Project 設定 + CLI 上書き + 未指定はランタイム既定**（採用）: メモリ需要はプロジェクトのワークロードに紐づき、未指定ならランタイムの値を尊重する。

## Consequences

- 導入しただけでは 1 GiB のままなので、重いプロジェクトでは `memory` を書くか `--memory` を渡す必要がある（`pi-projects.example.json` の `ai-env` は `8g` 済み）。
- Profile はメモリを持たない。秘密情報の境界（ADR 0010）とリソース割当の軸を混ぜない。
- メモリ量は作成時に確定するため `--attach` では反映されない。CLI で明示した場合だけ警告する。
- 単位は 1 文字（`b`/`k`/`m`/`g`/`t`）に限定し、裸の整数（バイト解釈）と複合単位（`gb`/`gib`）は受け付けない。将来 container 側の表記が広がっても、ai-env の設定ファイル上で表記揺れを持ち込まないための線引きである。
