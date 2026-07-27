# TRD-03 Phase 2：护城河（存证 · 共享账本 · AI 分析）

版本：v0.1 · 日期：2026-07-27 · **粒度声明**：本阶段为概要设计，Phase 1 验证数据出来后再细化为可执行 TRD。
关联：[11-sync-protocol.md](11-sync-protocol.md) §9 · [ADR-008](adr/ADR-008-shared-ledger.md)

---

## 1. 范围与前置条件

| 特性 | 启动条件 |
|---|---|
| 链上存证 | Phase 1 订阅转化达标（≥5%），作为订阅增值项上线 |
| 共享账本 | 用户访谈确认多人记账需求强度后启动 |
| AI 财务分析 | AI 记账留存数据验证后；CN 版需先过内容安全评估（12 号 §5） |

## 2. 链上存证（LedgerAnchor）

### 2.1 数据面

oplog 天然是哈希链（11 号 §3）。周期性（每周或每 1000 op，取先到）：

```
区间 ops → 各 op 哈希为叶 → Merkle 树 → root
本地保存 (区间起止 seq, root, 树参数)，inclusion proof 按需现算
```

### 2.2 合约（极简，攻击面趋零）

```solidity
// contracts/src/LedgerAnchor.sol —— 无 owner、无升级、无资金、无 storage
contract LedgerAnchor {
    event Anchored(address indexed submitter, bytes32 root, uint64 indexed idx);
    function anchor(bytes32 root, uint64 idx) external {
        emit Anchored(msg.sender, root, idx);
    }
}
```

- **事件式设计不写 storage**：gas 最省，历史靠事件日志索引（部署于 Base，ADR-005 生态内）。
- 提交身份：默认由用户设备直发（需用户自备少量 gas）体验差 → **推荐代提交模式**：客户端把 root 发给 apps/sync，由服务方运营钱包统一 `anchor()`（root 是哈希，服务方仍零知识）；`idx` 关联用户侧区间记录。两种模式并存，重度用户可自提交实现完全自证。
- 验证体验：App 内「验证账本完整性」按钮 = 重算本地链哈希 → 比对链上事件 root → 展示「账本自 {日期} 起未被篡改 ✓」。
- 隐私边界：root 无法反推任何账目内容；代提交模式下服务方额外获知「用户使用存证功能的频率」——写入隐私政策。

### 2.3 交付物

anchor 合约 + Foundry 测试（fuzz：任意 root/idx 事件正确性）+ 客户端 Merkle 构建/证明模块（`packages/sync-client` 扩展）+ 验证 UI。

## 3. 共享账本（概要草图，ADR-008）

### 3.1 链下层（先行，可独立发布）

```
群主创建共享账本 → 生成 Group Key (GK)
  → 用各成员设备公钥（X25519 sealed box）分发 GK
成员写账 → op 附 ed25519 签名（成员身份密钥）
  → GK 加密 → 同一密文信箱通道（11 号 §6），server 按 group 分发
成员端：验签 → 合并（同 11 号 §4 规则）
```

- 明文永远只在成员端；服务端多了 group 维度路由，仍零知识。
- 成员管理：邀请 = 群主用新成员公钥 sealed box 重分发 GK；踢人 = GK 轮换（新 op 用新 GK，旧成员只能读历史）。
- oplog schema 演进：op 增加可选 `group_id` + `author_pubkey` + `signature`（schema_version 升级，11 号 §7 兼容机制处理）。

### 3.2 链上共识层（可选增强，「不可抵赖」卖点）

| 方案 | 评估 |
|---|---|
| A. 逐笔/逐批 m-of-n 多签确认后生效 | ❌ 记账是高频低价值写入，逐笔多签摩擦直接否定可用性 |
| B. **乐观提交 + 挑战期（推荐）** | 任一成员周期性提交批次 root 上链；挑战期（如 7 天）内其他成员可提交异议事件；异议触发客户端仲裁流程（展示双方签名 op 差异）与账本标记 |

- 合约职责刻意最小化：只存「root + 提交者 + 异议标记」事件，**仲裁在客户端凭签名 op 完成**——链是公告板，不是法官。
- 适用画像：AA 长期账本（室友/情侣财产协议）、社团经费公示、DAO 小组预算。

## 4. AI 财务分析

- 输入：本地聚合结果（core 报表函数输出的结构化摘要，非明细流水）→ 脱敏后送 LLM → 生成消费洞察/预算建议/订阅扣费识别。
- 明细不出端是底线；「订阅扣费识别」用本地规则（周期性同额同商户检测，core 纯函数）先行，LLM 只做文案与建议层。
- CN 版：自由文本生成面须过内容安全评估后启用（12 号 §5）。

## 5. 明确不做（Phase 2 边界）

- ❌ 任何形式的资产托管、交易、swap 引导
- ❌ 把账目明文（即使加密）写上链——存证只上 root
- ❌ 通用 DAO 财库管理（Cryptoworth/Bitwave 的 B2B 战场，非个人记账）
- ❌ 共享账本的链上自动清算/代币化——「记录与共识」到此为止
- ❌ 银行直连（重新评估最早也在 Phase 2 之后）
