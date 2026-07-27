# ADR-004 双版本剥离：Metro 解析替换 + chain-stub + 独立包名 + CI 符号扫描

状态：已接受 · 日期：2026-07-27 · 详细设计：[../00-overview.md](../00-overview.md) §5

## 背景

国内监管下，CN 版必须**编译层不存在**任何链上代码与依赖（运行时隐藏不满足过审与合规要求），同时 CN/Global 复用 ~80% 代码，单人团队不可承受双仓库。

## 决策

四层机制：①链上能力全部收敛于 `@blocktally/chain` 包；②Metro `resolveRequest` 在 `EXPO_PUBLIC_EDITION=cn` 时把该包解析到同接口空实现 `@blocktally/chain-stub`；③`app.config.ts` 按 edition 输出独立包名/名称/权限清单，EAS 四 profile；④CI 对 CN 产物做链上符号黑名单扫描，命中即 fail（15 号 §5），并反向冒烟 Global 产物确认 chain 真实打包。

## 理由

构建期解析替换是「依赖不进 bundle」的硬保证（不依赖 tree-shaking 的尽力而为）；产物扫描让剥离**可被 CI 证明**，审核与合规都可出示证据。

## 被否方案

| 方案 | 否决原因 |
|---|---|
| 运行时 feature flag | 代码仍在包内，可被反编译发现；审核风险不可控 |
| 双仓库 / 双 app 工程 | 80% 代码重复维护，单人团队不可承受 |

## 后果

- `chain` 与 `chain-stub` 接口由同一份类型定义约束，接口演进需双侧同步（CI typecheck 保证）。
- 禁止包间深路径导入（否则 stub 替换不完备），dependency-cruiser 强制。
- UI 资源按 edition 分目录，CN 目录零链上资源。
