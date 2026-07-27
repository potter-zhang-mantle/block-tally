# ADR-005 首发链：Ethereum + Base + Arbitrum One（EVM only）

状态：已接受（产品负责人拍板，2026-07-27） · 详细设计：[../13-chain-data.md](../13-chain-data.md)

## 背景

Phase 1 海外版需要选择钱包导入的首发链范围，在覆盖面与工期之间取舍。

## 决策

首发仅支持 Ethereum 主网、Base、Arbitrum One 三条 EVM 链。

## 理由

- Zerion 一套 API 全覆盖三链，语义化与估值开箱即用，验证「crypto-native 付费意愿」这一 Phase 1 唯一目标足够。
- L2（Base/Arbitrum）是当前 gas 消费的主力场景，覆盖目标画像的日常支出。

## 被否方案

| 方案 | 否决原因 |
|---|---|
| 加入 Solana | 另一套数据源与账户模型（非 EIP-155/无 EVM 语义），Phase 1 工期 +2 周，与验证目标无关 |
| 仅 ETH 主网 | L2 用户（gas 消费主力）体验缺失，样本失真 |

## 后果

- `NormalizedActivity` 与链注册表设计已保证加链低成本（13 号 §3/§6）；Solana 列入 Phase 2 评估。
- 用户添加不支持链的地址时给出明确文案与「催更」反馈入口（需求信号收集）。
