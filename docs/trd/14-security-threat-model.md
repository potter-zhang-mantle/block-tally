# TRD-14 安全与威胁模型

版本：v0.1 · 日期：2026-07-27
关联：[11-sync-protocol.md](11-sync-protocol.md) §5 · [12-ai-pipeline.md](12-ai-pipeline.md) §6 · [00-overview.md](00-overview.md) §6

---

## 1. 资产清单

| 资产 | 敏感度 | 所在位置 |
|---|---|---|
| 账目明文（金额/商户/备注/时间） | 最高 | 仅用户设备 SQLite |
| MK（数据主密钥） | 最高 | 设备 Keychain/Keystore；wrapped 形式在服务端 |
| 口令 / 恢复码 | 最高 | 仅用户记忆/抄写；不存任何系统 |
| 钱包地址 ↔ 用户身份关联 | 高 | 设备本地；代理请求瞬时（不落盘） |
| 邮箱与订阅状态 | 中 | Neon（服务端业务必需） |
| LLM 请求内容（脱敏后） | 中 | 瞬时经代理与模型供应商 |
| 匿名埋点 | 低 | 服务端 |

## 2. STRIDE × 对策矩阵（按攻击面）

### 2.1 设备本地

| 威胁 | 场景 | 对策 |
|---|---|---|
| Information Disclosure | 手机丢失/被 root，SQLite 文件被拖走 | **SQLCipher 全库加密**（见 §3）+ 库密钥存 Keychain/Keystore（硬件背书）；App 可选生物锁 |
| Tampering | 恶意进程改库 | oplog 哈希链断裂可检测（11 号 §3）；Phase 2 锚定后可证明 |
| Spoofing | 他人拿到解锁手机 | 可选 App 级生物识别/PIN（默认关，设置开启） |

### 2.2 同步链路与服务端

| 威胁 | 场景 | 对策 |
|---|---|---|
| Information Disclosure | 服务端被攻破/内部人员/Neon 泄露 | **零知识**：只有密文与 wrapped MK；无口令无解密可能 |
| Information Disclosure（metadata） | op 频率/体积/时间可推行为模式 | **显式接受项**：写入隐私政策；打包上传（≥N 条或 3s debounce）降低粒度 |
| Spoofing | 偷 session 冒充用户 | 短期 access token + 旋转 refresh；设备列表可远程注销（11 号 §6.1） |
| Tampering | 服务端篡改/丢弃密文 | AEAD 完整性校验（改=解密失败）；op_id 幂等 + server_seq 连续性检查发现丢块 |
| DoS / 滥用 | 免费凭证灌垃圾密文 | 体积/频率限速（每用户每日上传上限）；未订阅用户仅保留 30 天密文 |
| Repudiation | — | 单用户场景不适用；共享账本场景见 03 号（签名 op） |

### 2.3 AI 链路

| 威胁 | 场景 | 对策 |
|---|---|---|
| Information Disclosure | prompt 含敏感信息进入供应商 | 脱敏边界表（12 号 §6）：身份/账户名代号化、地址不出端；代理不落盘正文；用户可整体关闭 AI |
| Elevation via prompt injection | CSV 商户名含注入文本操纵分类 | 输出 zod schema + 分类 slug 白名单硬校验——注入最多导致分类错误（用户确认页可改），无执行面 |
| 供应商侧留存 | 模型方留存训练 | 选择可签「不训练」条款的档位；协议写明 |

### 2.4 链上数据链路（Global）

| 威胁 | 场景 | 对策 |
|---|---|---|
| Information Disclosure | 「地址 ↔ 身份」在我方服务端沉淀 | 代理透传不落盘地址查询日志（仅计数）；文档化承诺 |
| Spoofing（数据源） | provider 返回伪造交易 | watch-only 只影响展示不动资金；多 provider 交叉仅在用户质疑时提供「在浏览器中查看」核对链接 |

## 3. 本地库加密决策

**已启用：expo-sqlite + SQLCipher（config plugin）。** 实现见 `apps/mobile/lib/db.ts` / `lib/db-key.ts`；[ADR-009](adr/ADR-009-sqlcipher-deferred.md) 暂缓例外已关闭。
库密钥：随机 32B，`expo-secure-store` 存放（iOS Keychain / Android Keystore，硬件级）。
一句话理由：隐私事故零容忍，成本仅一次配置；「设备落入他人之手」必须在防线内。
被否：不加密（root/越狱下系统沙箱失效，与品牌承诺冲突）；op-sqlite + SQLCipher（性能更强但偏离 Expo managed 生态，列为性能逃生舱备选）。
注意：SQLCipher 密钥 ≠ MK——前者保护本地文件，后者保护同步密文；互不派生。须 development / EAS build（Expo Go 不支持）。

## 4. 导出安全

- 明文导出是数据主权承诺（永远免费），风险归用户——导出前一次性提示「文件为明文，请妥善保管」。
- 可选加密导出：zip + 用户临时口令（libsodium secretstream），供备份到网盘场景。
- 导出走系统分享 sheet，不落 App 外可预测路径。

## 5. 服务端与供应链

- apps/sync 输入边界全部 zod 校验；统一错误响应不泄内部细节；安全响应头基线（HSTS、nosniff、frame DENY）。
- 速率限制：登录链接发送（每邮箱 5/小时）、AI 配额、同步体积（§2.2）；Vercel Firewall 兜底。
- 依赖：pnpm lockfile 锁定；CI `pnpm audit` + Dependabot；`packages/crypto` 只封装 libsodium，**禁止自研加密原语**（review checklist 项）。
- 密钥/凭证：全部 Vercel env（`vercel env`），仓库零硬编码；泄露即轮换预案（Zerion/Alchemy/LLM key 均可热换，代理层集中）。

## 6. 安全测试挂钩（详见 15 号）

- 单测：crypto 封装的加解密/派生/wrap 往返；篡改密文必失败（AEAD）。
- 集成：服务端「密文不可读」断言——上传已知明文加密包，扫描 DB 转储确认无明文特征串。
- 符号扫描：CN 产物链上黑名单（15 号 §5）双向守卫也覆盖「密钥常量误入包」类检查（熵扫描列入 backlog）。
