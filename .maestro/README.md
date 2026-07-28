# Maestro E2E flows

必测清单实现（TRD-15 §2）。每个 flow 开头 `clearState`，所以互相独立，可单独跑。

## 本地运行

```bash
# 一次性安装 Maestro
curl -Ls "https://get.maestro.mobile.dev" | bash

# 生成原生工程并装到模拟器（CN 版）
cd apps/mobile
EXPO_PUBLIC_EDITION=cn npx expo prebuild --platform ios
EXPO_PUBLIC_EDITION=cn npx expo run:ios

# 跑全套 / 单个
maestro test .maestro -e APP_ID=com.blocktally.cn
maestro test .maestro/01-record-txn.yaml -e APP_ID=com.blocktally.cn

# Global 版换包名
maestro test .maestro -e APP_ID=app.blocktally.global
```

`APP_ID` 由参数传入而不是写死，因为两个 edition 是不同包名（ADR-004 §3）。

## 覆盖范围

| Flow | 覆盖 | 依据 |
|---|---|---|
| `01-record-txn` | 记一笔 → 列表可见 → 报表数字变化 | TRD-15 §2 必测流 |
| `02-undo-txn` | 撤销条软删除 | TRD-01 §3 |
| `03-export` | 导出 JSON 到分享面板 + 明文警告 | TRD-01 §5 |
| `04-clear-ledger` | 两级确认 + 清空后可继续记账 | TRD-01 §5 |

## 选择器约定

优先 `id:`（RN `testID`），不用中文文案定位交互元素——文案会随产品迭代变化，
而 `testID` 是为测试存在的契约。当前已埋点的 id：

- `tab-add` / `tab-index` / `tab-stats` / `tab-budget` / `tab-settings`
- `keypad-key-{0-9}` / `keypad-key-小数点` / `keypad-save`
- `txn-row`
- `donut-center-label`

文案断言只用于验证**文案本身就是被测内容**的场景，例如导出前的明文警告、
清空账本的两级确认——这些地方文案变了就该让测试失败。

## 尚未覆盖

- **回导 JSON**：需要驱动系统文件选择器，Maestro 跨平台支持不稳定。
  解析与校验逻辑由 `backup-text.test.ts` 和 `restore.test.ts` 覆盖。
- **导出文件内容**：Maestro 读不到沙盒文件；字节级断言在
  `export-format.test.ts` 里做。
- Phase 0.5 的 AI 一句话与 CSV 导入、Phase 1 的地址导入与双语启动冒烟。
