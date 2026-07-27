# TRD-11 端到端加密同步协议

版本：v0.1 · 日期：2026-07-27
关联：[10-data-model.md](10-data-model.md) §7 · [14-security-threat-model.md](14-security-threat-model.md) · [ADR-001](adr/ADR-001-sync-protocol.md) · [ADR-002](adr/ADR-002-key-management.md)
上线阶段：Phase 1（oplog 写入自 Phase 0 即开始）

---

## 1. 目标与约束

- 单用户多设备同步为主场景；冲突频率低（个人记账极少双设备同秒写同行）。
- **服务端零知识**：Vercel 上的 apps/sync 只做「密文信箱」，无解密能力。
- 无状态函数环境：无常驻连接，无服务端定时器；同步由客户端在前台/操作后触发。
- 向前演进：协议须为 Phase 2 的链上存证（op 哈希链→Merkle root）与共享账本（多方签名 op）留好接口。

方案选型论证见 ADR-001（oplog+checkpoint，否掉全量快照与 CRDT）。

## 2. 总体流程

```
设备 A                         apps/sync (Vercel)                    设备 B
──────                        ──────────────────                    ──────
本地写 → repository
  └─ 追加 oplog(seq, hlc, prev_hash)
打包未同步 ops
  └─ MK 加密 → POST /api/ops  ──▶ 存 (user, device, server_seq,
                                    ciphertext)，返回 server_seq
                                                          ◀── GET /api/ops?since=cursor
                                                              解密 → 按 (hlc, device_id) 排序
                                                              → 幂等重放（op_id 去重）
                                                              → 列级 LWW 合并 → 本地库
```

## 3. oplog 语义

- **写路径唯一**：所有本地变更经 repository 层，事务内同时写业务表与 oplog（同一 SQLite 事务，保证不掉 op）。
- payload = 变更列集（upsert 时为该行被修改的列及新值 + `schema_version`；delete 无 payload）。行级全列快照被否：列级才能做列级 LWW。
- **HLC 格式**：`{phys_ms}:{counter}:{device_short}`，比较按字典序等价于数值序（phys_ms 定宽 13 位、counter 定宽 4 位）。生成规则：`phys = max(now, 已见最大 phys)`；同 ms 内 counter 自增。时钟回拨被 max 吸收。
- **哈希链**：`prev_hash = sha256(canonical(上一条 op))`，canonical = 键排序 JSON。首条 op 的 prev_hash = sha256(device_id)。链内断裂即本地库被篡改的信号（Phase 2 存证的基础，03 号 §2）。

## 4. 合并规则（客户端执行）

1. 拉取解密后，全部 op 按 `(hlc, device_id)` 全序排序（device_id 打破平局，保证全设备确定性一致）。
2. **幂等**：op_id 已应用则跳过（本地 `applied_op` 布隆 + 精确表，或直接查 oplog.op_id UNIQUE）。
3. **列级 LWW**：同一行同一列，HLC 大者胜；不同列互不覆盖。
4. **delete vs update**：HLC 大者胜。delete 胜则行软删除；update 胜于更早的 delete 则行复活（符合直觉：后做的操作生效）。
5. transfer 双腿 / link_group：合并后运行组一致性修复器（组内一腿被删则另一腿标记异常，UI 提示，不自动删——避免合并放大数据丢失）。
6. 重放在单事务内批量执行；**重放产生的行变更不再生成新 op**（repository 提供 `applyRemote` 通道）。

## 5. 密钥管理（ADR-002 摘要）

```
                 ┌── wrap#1: KEK_pw = Argon2id(口令, salt_pw)      ──┐
MK (随机 32B) ──┤                                                    ├──▶ 服务端只存两个 wrapped MK
                 └── wrap#2: KEK_rc = Argon2id(恢复码, salt_rc)     ──┘
本地：MK 明文存 Keychain / Android Keystore（expo-secure-store）
```

- **MK**：`crypto_secretbox` 用的随机 32B 数据主密钥；所有同步密文（ops 包与 checkpoint）用 MK 经 XChaCha20-Poly1305 AEAD 加密，nonce 随机 24B 前置。
- **口令 KEK**：Argon2id（libsodium `crypto_pwhash`，OPSLIMIT_MODERATE / MEMLIMIT_MODERATE），盐随机 16B 随 wrapped 包存储。
- **恢复码**：生成 MK 时一次性展示，base32 分组（8 组 × 4 字符，约 160 bit 熵），引导用户抄写；同样派生 KEK wrap MK。
- 收益：改口令 = 重新 wrap（一次小上传），**不重加密全量数据**；丢口令用恢复码救回。
- 显式声明的边界：口令与恢复码同时丢失 → 云端数据不可恢复（本地库仍在）；这是零知识的代价，写入 UI 文案与威胁模型。
- 新设备加入：登录（magic link）→ 下载 wrapped MK → 输口令解 wrap → MK 入 Keychain → 拉 checkpoint + 增量 ops。

## 6. 传输与服务端

### 6.1 API（apps/sync，全部要求 Bearer session）

| 端点 | 方法 | 语义 |
|---|---|---|
| `/api/ops` | POST | 上传密文 op 包 `{device_id, count, ciphertext}` → 返回 `{server_seq}` |
| `/api/ops?since={seq}&limit=` | GET | 拉取 server_seq > since 的密文包列表 |
| `/api/snapshot` | PUT | 上传加密 checkpoint `{as_of_server_seq, ciphertext}` |
| `/api/snapshot` | GET | 最新 checkpoint 元信息 + 下载 URL |
| `/api/keys` | PUT/GET | wrapped MK（两份）与盐的存取 |
| `/api/devices` | GET/DELETE | 设备列表 / 注销设备 |

- op 包大小上限 1MB（客户端按上限分包）；服务端对 body 做体积与频率限速（14 号 §5）。
- server_seq 由 Postgres `BIGSERIAL` 提供单调性；同账号并发上传天然串行化。

### 6.2 服务端存储（Neon Postgres）

```sql
CREATE TABLE sync_ops (
  id         BIGSERIAL PRIMARY KEY,      -- 即 server_seq
  user_id    UUID NOT NULL,
  device_id  UUID NOT NULL,
  ciphertext BYTEA NOT NULL,             -- 含 nonce 前缀
  op_count   INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON sync_ops(user_id, id);

CREATE TABLE sync_snapshots (
  user_id            UUID NOT NULL,
  as_of_server_seq   BIGINT NOT NULL,
  ciphertext         BYTEA NOT NULL,     -- 大快照可转对象存储，Phase 1 先 BYTEA
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, as_of_server_seq)
);
-- 另有 users / devices / wrapped_keys / subscriptions 表（02 号 §5）
```

- 保留策略：存在 checkpoint 时，早于 `as_of_server_seq` 的 ops 可由定期任务（Vercel Cron）清理；仅保留最近 2 个 checkpoint。
- 明确无：账目明文列、可解密密钥、按内容检索能力。

## 7. Checkpoint 与冷启动

- 触发：未清理 ops 超过 5000 条或累计密文 > 5MB 时，由「当前最全设备」（即刚完成全量拉取合并的设备）生成：本地库业务表全量序列化 → MK 加密 → PUT /api/snapshot。
- 新设备冷启动：GET snapshot → 解密导入 → 再拉 `since=as_of_server_seq` 增量 → 正常合并。避免重放全史。
- **schema 版本兼容**：checkpoint 与 op payload 均带 `schema_version`；低版本客户端遇到高版本数据 → 停止合并并提示升级 App（禁止有损降级写入）。

## 8. 触发时机与失败处理

- 推送触发：本地写后 debounce 3s；App 进前台；手动下拉。
- 失败重试：指数退避（3 次后静默，下次触发再试）；oplog 的 `synced_at` 只有服务端 200 确认后才落。
- 半上传（客户端超时但服务端已存）：以 op_id 幂等，重传包在拉取合并时自动去重——不需要服务端去重。
- 订阅过期：同步 API 返回 402，客户端停推拉但**本地功能完全不降级**；恢复订阅后续传。

## 9. Phase 2 演进接口（预留，不实现）

- 存证：oplog 哈希链已就绪，Merkle 树构建与 anchor 见 [03-phase2-moat.md](03-phase2-moat.md) §2。
- 共享账本：op 增加可选 `author_pubkey` + `signature` 字段（schema_version 升级）；Group Key 体系复用本协议的信箱与加密原语，见 03 号 §3。
