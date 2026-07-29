# ADR-009：Phase 0 MVP 暂缓 SQLCipher

状态：**Superseded**  
日期：2026-07-27 · 关闭：2026-07-29  
关联：[14-security-threat-model.md](../14-security-threat-model.md) · [01-phase0-domestic.md](../01-phase0-domestic.md)

## 背景

TRD-14 要求本地库第一天启用 SQLCipher，以应对「设备丢失 / 被 root」时账目明文被拖走。Expo managed + `expo-sqlite` 的 SQLCipher config plugin 在开工时点需独立验证，且可能迫使离开 Expo Go、改用 development build。

## 原决策（已撤销）

**Phase 0 MVP 暂缓 SQLCipher**，继续使用 `expo-sqlite` 明文库（系统沙箱保护）。在进入 TestFlight / 正式内测前必须落地 SQLCipher。

## 关闭说明

本例外已关闭。本地库现已启用 SQLCipher：

- Config plugin：`apps/mobile/app.json` → `expo-sqlite` + `useSQLCipher: true`
- 打开路径：[`apps/mobile/lib/db.ts`](../../../apps/mobile/lib/db.ts)（`PRAGMA key`；开发期明文库直接删除）
- 密钥：[`apps/mobile/lib/db-key.ts`](../../../apps/mobile/lib/db-key.ts)（随机 32B → `expo-secure-store`）

**运行时要求**：须使用 development / EAS build（`expo prebuild` + `expo run:*` 或 `eas build --profile development`）。Expo Go **不支持** SQLCipher。

Web 构建仍为明文 SQLite（平台无 SQLCipher）。

## 原理由（归档）

- MVP 优先验证记账主路径与留存指标，不阻塞在原生加密插件联调上。
- Expo Go 迭代速度对当时单人开发关键；SQLCipher 通常需要 custom dev client。

## 被否方案（仍有效）

- 永久不做本地加密：与「隐私事故零容忍」品牌承诺冲突，否决。
- op-sqlite + SQLCipher：性能逃生舱备选，非默认路径。
