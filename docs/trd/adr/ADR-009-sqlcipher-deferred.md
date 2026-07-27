# ADR-009：Phase 0 MVP 暂缓 SQLCipher

状态：Accepted  
日期：2026-07-27  
关联：[14-security-threat-model.md](../14-security-threat-model.md) · [01-phase0-domestic.md](../01-phase0-domestic.md)

## 背景

TRD-14 要求本地库第一天启用 SQLCipher，以应对「设备丢失 / 被 root」时账目明文被拖走。Expo managed + `expo-sqlite` 的 SQLCipher config plugin 在开工时点需独立验证，且可能迫使离开 Expo Go、改用 development build。

## 决策

**Phase 0 MVP 暂缓 SQLCipher**，继续使用 `expo-sqlite` 明文库（系统沙箱保护）。在进入 TestFlight / 正式内测前必须落地 SQLCipher（或经评审的等价方案，如 op-sqlite + SQLCipher），并撤销本 ADR 的例外。

## 理由

- MVP 优先验证记账主路径与留存指标，不阻塞在原生加密插件联调上。
- Expo Go 迭代速度对当前单人开发关键；SQLCipher 通常需要 custom dev client。
- 威胁模型中「失机」风险在内测小样本下可接受为临时例外，但必须显式记录。

## 被否方案

- 第一天强上 SQLCipher 再开发 UI：风险是 W1 卡在原生链路，延误产品验证。
- 永久不做本地加密：与「隐私事故零容忍」品牌承诺冲突，否决。

## 后果

- 当前 `apps/mobile/lib/db.ts` 为明文 SQLite；设备越狱/备份提取可读账本。
- README / 威胁模型需标注「MVP 例外」。
- Phase 0 W5–W6 内测包前的验收清单增加：「SQLCipher 启用 + 密钥存 SecureStore」。
- Code review checklist：关闭本例外前不得宣称「本地加密已完成」。
