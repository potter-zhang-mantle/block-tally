# TRD-13 链上数据层

版本：v0.1 · 日期：2026-07-27
关联：[10-data-model.md](10-data-model.md) §8 · [12-ai-pipeline.md](12-ai-pipeline.md) · [ADR-005](adr/ADR-005-launch-chains.md)
上线阶段：Phase 1（仅 Global 版；代码全部位于 `packages/chain`，CN 构建由 chain-stub 替换）

---

## 1. 范围

watch-only：用户提供地址，系统拉取该地址的历史与增量交易并翻译为记账语义。**无私钥、无签名、无资产操作**。首发链：Ethereum 主网、Base、Arbitrum One（ADR-005）。

## 2. 数据源抽象

```ts
// packages/chain/src/datasource.ts
interface ChainDataSource {
  listActivities(params: {
    address: `0x${string}`;
    chainId: number;
    cursor?: string;          // provider 不透明游标
    since?: number;           // epoch ms，首次导入回溯边界
  }): Promise<Page<NormalizedActivity>>;

  getHistoricalPrice(params: {
    assetId: string;          // 'eth' | 'erc20:{chainId}:{address}'
    at: number;               // epoch ms
    quote: 'USD';
  }): Promise<PriceQuote | null>;
}
```

| Provider | 角色 | 说明 |
|---|---|---|
| ZerionProvider | **首选** | 自带 operation type 与 USD 估值，语义化成本最低；一套 API 覆盖三条首发链 |
| AlchemyProvider | 兜底 | `getAssetTransfers` + 收据；需自行语义化与估值，仅在 Zerion 故障/配额时路由 |
| Covalent/GoldRush | 备位 | 只留接口适配位，不在 Phase 1 实现 |

被否：自建索引器（成本黑洞，roadmap 已否）。Provider 按 `(chainId, 健康度)` 路由，配置集中于链注册表（§6）。API key 存服务端；**链上拉取经 apps/sync 薄代理转发**（`/api/chain/*`：只做鉴权、限额、key 注入与透传，不解析内容），密钥不进客户端。

## 3. NormalizedActivity 规格

```ts
type NormalizedActivity = {
  txHash: string;
  chainId: number;
  ts: number;                          // epoch ms
  kind: 'swap' | 'transfer_in' | 'transfer_out' | 'mint'
      | 'approve' | 'contract_call' | 'gas';
  assetsIn:  AssetAmount[];            // { assetId, symbol, amountRaw: string, decimals }
  assetsOut: AssetAmount[];
  fee: AssetAmount | null;             // 原生币 gas
  protocol?: string;                   // 'uniswap-v3' 等，provider 提供时透传
  usdValue?: string;                   // 十进制字符串，provider 估值
  raw: unknown;                        // 截断存储 ≤16KB
};
```

- 刻意**不含 EVM-only 字段**（无 nonce/logIndex 在顶层），未来加 Solana 只需新 Provider 实现。
- `approve` 与零值 `contract_call` 默认不生成账目（仅 gas 腿），在设置中可开「记录全部活动」。

## 4. 语义化分类管道（三层，与 CSV 管道同构）

```
① provider 标签直映射（零成本）
   swap→invest.rebalance ｜ gas→fee.gas ｜ NFT mint→collect.nft
   transfer_out(至交易所已知地址)→invest.deposit ｜ transfer_in→income.transfer …
② 本地规则：已知协议合约词典（packages/chain/rules）+ merchant_category_map(scope='contract')
   用户历史「合约→分类」记忆优先级最高
③ LLM 兜底：仅复杂 contract_call；请求只送 方法签名(4byte 解码名) + protocol 名 + 资产方向，
   不送地址全文与金额原值（12 号 §6 脱敏原则的链上版）
```

- 用户确认/改类后回写 `merchant_category_map(scope='contract')`，同合约不再触发 LLM。
- **一笔 tx 拆多腿**：本体一条 + gas 一条，共享 `link_group_id`；`chain_activity` 保留原始数据，改类/重算不丢源（10 号 §8）。
- 生成的 txn：`source='chain'`，`status='pending'` 进入「待确认」收件箱，用户批量确认（复用 CSV 确认页组件）；也可在设置开启「高置信度直接入账」。

## 5. 折算（交易时点，一次性持久化）

优先级：

1. Zerion 响应自带 `usdValue` → 直接采用；
2. 缺失 → `getHistoricalPrice`（CoinGecko historical，按日粒度）；
3. USD → 本位币：frankfurter.app（ECB 源）按日汇率。

全部中间价写入 `fx_rate` 缓存（`(base, quote, date)` 幂等）；`txn.base_amount_minor` 在导入事务内算定，**永不随行情重算**。找不到历史价（长尾代币）→ 该腿 `base_amount_minor=0` + UI 标记「无法估值」，用户可手动定价（写回 fx_rate，source='manual'）。

## 6. 链注册表与增量同步

```ts
// packages/chain/src/registry.ts —— 配置驱动，加链=加一行
type ChainSpec = {
  chainId: number; name: string; nativeSymbol: string;
  providers: ProviderRef[];          // 按优先级
  explorerTxUrl: (hash: string) => string;
};
const REGISTRY: ChainSpec[] = [ethereum, base, arbitrumOne];
```

- 每 `(address, chainId)` 维护 `wallet_address.sync_cursor`；触发时机：App 前台 + 钱包页下拉 + 导入后 15 分钟内轮询一次（无服务端常驻任务，符合 Vercel 无状态约束）。
- 首次导入默认回溯 12 个月（可在添加地址时改为全量/3 个月），分页拉取有进度条，可中断续拉（游标持久化）。
- 拉取限速：客户端串行分页 + 代理端按用户限额，防止大户地址打爆配额。

## 7. 测试要点（详见 15 号 §3）

- Provider 适配层：真实 API 响应 fixture 回放（Zerion/Alchemy 各一组），断言 NormalizedActivity 规范化正确。
- 语义化与折算：anvil fork 固定区块 + 已知地址（预挑典型：swap 密集/纯转账/NFT mint 三类），端到端断言生成的 txn 腿数、分类、`base_amount_minor`。
- 汇率兜底链：CoinGecko/franfurter mock，断言缓存幂等与手动定价覆盖。
