# BlockTally MVP

Expo SDK **57**（开工日锁定）。

## 开发

```bash
pnpm install
pnpm test
pnpm --filter @blocktally/mobile start
```

## Phase 0 MVP 已包含

- 3 秒手动记账（自定义数字键盘 + 分类宫格）
- 首页本月结余 + 最近账目
- 报表分类占比
- JSON / CSV 全量导出
- 本地 SQLite（expo-sqlite）+ oplog 追加写路径
- CN 构建使用 `@blocktally/chain-stub`

## 尚未做（按 TRD 后续周）

- SQLCipher 全库加密（见 [ADR-009](docs/trd/adr/ADR-009-sqlcipher-deferred.md)：MVP 暂缓，内测前必须落地）
- AI 一句话 / CSV 导入（Phase 0.5）
- 云同步 / 账号（Phase 1）
