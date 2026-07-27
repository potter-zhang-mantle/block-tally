# 记账 App 市场调研报告

调研日期：2026-07-25
调研目的：为新记账 App 寻找差异化定位，并评估「区块链记账」的可行性。

---

## 1. 执行摘要

- 记账 App 是一个**规模大、增速快，但格局分层明显**的市场：国内被随手记寡头垄断（约 60% 份额），海外在 Mint 关停后被 Monarch / Copilot / YNAB 等订阅制产品瓜分。
- 行业公认的核心矛盾：**记账反人性**。手动录入摩擦大、留存差、用户对付费极度敏感。2025 年以来被验证的破局点是 **AI 记账**——商汤「咔皮记账」靠 AI 多模态记账半年做到百万用户。
- **纯上链的记账 App 不可行**（隐私、成本、监管三重硬伤），但区块链有三个真实有价值的角色：钱包交易只读导入、账本链上存证、多方共享账本。
- 确认存在一个**空白蓝海**：加密原生人群的「个人消费记账」。现有 C 端产品（Zerion/DeBank）只做持仓组合追踪，B 端产品（Cryptoworth/Bitwave）面向企业财务，没有产品从**消费与预算视角**统一记录一个人的法币 + 链上支出。
- **建议**：双轨策略。统一「本地优先 + 端到端加密同步」架构；国内版主打 AI 记账 + 数据主权，海外版叠加钱包导入与链上能力。

---

## 2. 市场规模与格局

### 2.1 全球市场

不同机构对「个人理财 App」市场的 2026 年估值口径差异极大，引用时需注意：

| 机构 | 2026 年估值 | 预测 |
|---|---|---|
| The Business Research Company | $207.69B | 2030 年 $507.64B，CAGR 25% |
| CoinLaw 行业统计 | $38.2B | — |
| Business Research Insights | $25.8B | 2035 年 $167.56B，CAGR 20.57% |

> ⚠️ 口径分歧说明高位数字可能包含更广的 fintech 类目。**保守结论：这是一个百亿美元级、年增 20%+ 的市场**，足以容纳新玩家。

### 2.2 国内格局

- 随手科技（随手记）市场份额自 2015 年起保持 50% 以上，近年稳定在约 **60%**，寡头格局明显；头部三家（随手记、51 信用卡管家、挖财）合计占约八成份额。
- 鲨鱼记账为第二梯队领头羊，曾录得 17.6% 增长率，靠会员制变现（周期记账、分类预算、图表分析等收费）。
- **但格局并非铁板一块**：商汤「咔皮记账」2025 年上线半年累计用户破百万，登顶 AI 记账品类，证明「AI 降低记账摩擦」是能撕开寡头格局的切入点。

### 2.3 海外格局

Mint 于 2024 年被 Intuit 关停后，用户迁移形成了明确的订阅制市场：

| 产品 | 定价 | 定位 |
|---|---|---|
| YNAB | $109/年 | 零基预算方法论，教育属性强 |
| Monarch Money | $99.99/年 | Mint 迁移首选，家庭共享预算 |
| Copilot Money | $95/年 | 仅 Apple 平台，设计最佳，少数支持 crypto 资产展示 |

海外产品的共同基础设施是 **Plaid 类银行直连**（国内不存在对等物），共同商业模式是**纯订阅、无免费版或免费版极弱**——客单价高但准入门槛也高。

---

## 3. 竞品分析

### 3.1 国内大众市场

| 产品 | 差异化卖点 | 弱点 |
|---|---|---|
| 随手记 | 功能最全、场景账本、理财导流 | 臃肿、广告多、商业化侵蚀体验 |
| 鲨鱼记账 | 简洁、上手快 | 核心功能（周期记账/预算/图表）锁会员 |
| 钱迹 | 无广告、跨平台最强（手表 + Windows） | 独立开发，增长慢 |
| 一木记账 | 少数派横评总分第一（90.5），悬浮窗对账、通知栏统计 | 知名度低 |
| 薄荷记账 | 免费体验最佳，记账智能预选 | 变现路径不清 |
| 叨叨记账 | 情感化人设记账（和"爱豆"对话），拉新极强 | "生于拉新，死于留存" |
| 咔皮记账（商汤） | AI 文字/语音/多模态"敲一敲"记账、AI 预算与财务分析 | 依赖大厂输血，社区反馈仍在早期 |

### 3.2 Crypto 赛道（关键：确认空白）

| 类型 | 代表产品 | 覆盖什么 | 不覆盖什么 |
|---|---|---|---|
| C 端组合追踪 | Zerion（50+ 链）、DeBank（EVM 深度） | 持仓、PnL、DeFi 头寸、NFT | **预算、消费分类、法币支出、记账习惯** |
| B 端企业财务 | Cryptoworth、Bitwave、Breezing、SoftLedger | 企业级 sub-ledger、税务、审计 | 个人用户，C 端体验 |
| 传统 App 的 crypto 支持 | Copilot Money | 把 crypto 当一种资产类别展示余额 | 链上交易的消费语义（gas、swap、mint 是什么支出） |

**结论：没有产品回答"我这个月在链上花了多少钱、花在哪了、加上法币一共超没超预算"。** 这正是加密原生人群（DeFi 用户、链上打工人、拿币薪的远程工作者）的真实日常问题，且该人群付费意愿显著高于大众记账用户。

---

## 4. 用户痛点与差异化机会

综合少数派 16 款 App 横评、人人都是产品经理行业分析与 AI 记账访谈，痛点按严重度排序：

1. **记账反人性、录入摩擦大**（最大流失原因）。消费发生在微信/支付宝里，用户却要打开另一个 App 手动补录。
   → 机会：AI 一句话/语音记账 + **微信/支付宝账单 CSV 导入 + AI 自动分类**（国内没有银行直连，账单导入就是"国产 Plaid"）。
2. **数据被平台锁死、停服即数据丢失**。网易有钱关停是行业经典事故；少数派横评明确把"不受限的数据导出"列为关键评分项。
   → 机会：**本地优先架构 + 随时全量导出**，把"账本永远是你的"做成品牌承诺而非功能点。
3. **一收费就卸载**。记账用户自带"节俭"属性，对订阅极度敏感（国内）。
   → 机会：基础记账永久免费，把订阅点放在同步、AI 高级分析、多钱包等增值层。
4. **加密原生人群无个人记账工具**（见 3.2）。
   → 机会：海外版核心卖点，蓝海 + 高付费意愿 + 与创始人技术栈（Viem/Wagmi/Solidity）完全匹配。

---

## 5. 区块链可行性评估

### 5.1 反方证据：为什么「纯上链记账」不可行

- **隐私硬伤**：公链数据全公开，个人财务数据是隐私敏感度最高的数据类别之一；即使加密后上链，元数据（写入频率、时间）仍会泄露行为模式。
- **成本与体验**：每笔记账付 gas、等确认，与"3 秒记一笔"的核心体验目标直接冲突。
- **监管硬伤**：面向大陆用户的公链交互类 App 无法通过应用商店审核，国内版必须零区块链暴露。
- **价值缺失**：单人记账场景中，区块链的"去信任"特性没有受益方——用户不需要向任何人证明自己的账本。本地数据库 + 导出就是更优解。

### 5.2 正方结论：区块链的三个正确角色

1. **钱包只读导入（海外版 P0）**：用户添加 watch 地址，通过 Zerion API / Alchemy / Covalent 拉取历史与实时交易，AI 将链上行为翻译为消费语义（swap → 投资调仓，gas → 手续费支出，mint → 消费/收藏，转账 → 转给人的钱）。**不托管、不签名、无私钥风险**。
2. **可选链上存证（P2）**：定期把账本的 Merkle root 锚定上链，提供"账本自某日起未被篡改"的密码学证明。适合报税凭证、共同财产记录等场景。成本极低（一次锚定覆盖全量数据）。
3. **智能合约共享账本（P2+）**：情侣/室友 AA、社团经费、DAO 小组预算——多方记账天然需要"不可抵赖"，这是区块链去信任特性真正有受益方的场景。

### 5.3 架构底线

本地优先（SQLite）+ 端到端加密同步；链只承载「证明」和「多方共识」，永不承载明文账目。

---

## 6. 风险与反面观点

| 风险 | 说明 | 缓解 |
|---|---|---|
| 赛道天花板论 | 行业评论认为记账 App"空有痛点，难有未来"：自律人群有限、增量不明 | 咔皮证明 AI 扩大了可服务人群；crypto 细分是增量而非存量 |
| 留存魔咒 | 叨叨记账式"生于拉新死于留存" | AI 自动化把"坚持记账"改为"偶尔确认"，从根上降低留存成本 |
| 付费敏感（国内） | 一收费就卸载 | 免费核心 + 增值订阅；海外收入反哺 |
| 大厂跟进 | 随手记/支付宝可随时抄 AI 记账 | 数据主权 + 链上能力是大厂因商业模式（数据变现）和合规包袱难以跟进的点 |
| crypto 市场波动 | 熊市时链上活跃度和付费意愿骤降 | 双轨策略对冲：国内版不依赖 crypto 周期 |
| 市场规模数据口径混乱 | 各机构估值差近 10 倍 | 决策基于痛点与空白验证，而非 TAM 数字 |

---

## 7. 结论与建议

1. **做**。市场足够大、痛点真实、且存在一个与创始人能力精确匹配的空白细分。
2. **双轨策略**：统一本地优先架构；国内版 = AI 记账 + 数据主权，海外版 = + 钱包导入与链上统一记账。
3. **区块链是卖点不是地基**：只读导入先行，存证与共享账本后置，永不做纯上链记账。
4. **命名采用「块账 / BlockTally」**（论证见第 8 节）。

---

## 8. 命名方案

**主推：块账 / BlockTally**

- 中文谐音「快账」，直接传达 AI 低摩擦的核心卖点；「块」呼应 block，暗合海外版加密叙事。
- 「BlockTally」经搜索无同名产品冲突（2026-07 检索）。

| 候选 | 含义 | 备注 |
|---|---|---|
| 块账 / BlockTally | 快账谐音 + block | ✅ 主推，双语自洽 |
| 几两 / Tael | "心里有几两"，Tael 为银两英译 | 文化感强；曾有 Tael (WABI) 代币，海外需避讳 |
| Tally3 | tally + web3 | 纯海外向，国内无对应 |
| 墨账 / InkLedger | 落墨为账 | 文艺但传达力弱 |
| ChainBook | — | ❌ 已有同名产品（chainbook.lovable.app） |
| Ledger 系任何名字 | — | ❌ 与硬件钱包公司 Ledger 冲突 |

> 落地前建议再做商标检索（中国商标网 + USPTO）与域名/App Store 查重，本报告仅做了公开搜索层面的撞名检查。

---

## 9. 来源

### 国内市场与竞品
- [少数派：16 款安卓个人记账 APP 大横评](https://sspai.com/post/98549)
- [知乎：鲨鱼记账竞品分析报告](https://zhuanlan.zhihu.com/p/1888310649282593671)
- [知乎：竞品分析报告——鲨鱼记账 VS 随手记](https://zhuanlan.zhihu.com/p/116488189)
- [人人都是产品经理：记账 APP 的尴尬，空有痛点，难有未来](https://www.woshipm.com/it/5208919.html)
- [人人都是产品经理：叨叨记账 APP 的爆火套路](https://www.woshipm.com/operate/4396844.html)
- [新浪科技：对话 AI 记账 TOP1「咔皮记账」](https://finance.sina.com.cn/tech/csj/2025-07-05/doc-infemitn6551468.shtml)
- [腾讯新闻：半年新增百万用户，这款 AI 应用让记账比花钱还上瘾](https://news.qq.com/rain/a/20250709A06F8F00)

### 海外市场
- [NerdWallet: The Best Budget Apps for 2026](https://www.nerdwallet.com/finance/learn/best-budget-apps)
- [Engadget: The best budgeting apps for 2026](https://www.engadget.com/apps/best-budgeting-apps-120036303.html)
- [WalletGrower: YNAB vs Monarch vs Copilot (2026)](https://walletgrower.com/compare/ynab-vs-monarch-vs-copilot)

### 市场规模
- [The Business Research Company: Personal Finance Apps Global Market Report](https://www.thebusinessresearchcompany.com/report/personal-finance-apps-global-market-report)
- [Business Research Insights: Personal Finance App Market](https://www.businessresearchinsights.com/market-reports/personal-finance-app-market-117811)
- [CoinLaw: Personal Finance App Industry Statistics 2026](https://coinlaw.io/personal-finance-app-industry-statistics/)
- [Verified Market Research: Personal Finance Apps Market](https://www.verifiedmarketresearch.com/product/personal-finance-apps-market/)

### Crypto 赛道
- [Zerion: Crypto Wallet Tracker](https://zerion.io/crypto-wallet-tracker)
- [Kubera: Zapper vs Zerion vs DeBank](https://www.kubera.com/blog/zerion-vs-zapper-vs-debank)
- [Cryptoworth: Crypto Accounting Software](https://www.cryptoworth.com/crypto-accounting-software)
- [The CFO Club: 10 Best Blockchain Accounting Software 2026](https://thecfoclub.com/tools/best-blockchain-accounting-software/)
- [Accoxi: Blockchain Technology on Accounting Software](https://www.accoxi.com/blogs/blockchain-technology-on-accounting-software/)
