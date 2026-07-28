# Maestro E2E flows

必测清单实现（TRD-15 §2）。每个 flow 开头 `clearState`，所以互相独立，可单独跑。

## 本地运行

```bash
# 一次性安装 Maestro
curl -Ls "https://get.maestro.mobile.dev" | bash
```

### iOS

用 Release 构建：JS bundle 内嵌，不依赖 Metro，测的也更接近 CI 产物。

```bash
cd apps/mobile
EXPO_PUBLIC_EDITION=cn npx expo prebuild --platform ios
EXPO_PUBLIC_EDITION=cn npx pod-install
EXPO_PUBLIC_EDITION=cn npx expo run:ios --configuration Release --device "iPhone 16 Pro"

maestro test --device <simulator-udid> .maestro -e APP_ID=com.blocktally.cn
```

首次运行时 Maestro 要编译安装 XCUITest runner，默认超时不够：

```bash
export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000
```

若报 `Timed out while loading Accessibility`，关掉多余模拟器（`xcrun simctl shutdown all`）
只留目标机再跑——多个模拟器同时运行会让 runner 初始化超时。

### Android

```bash
cd apps/mobile
EXPO_PUBLIC_EDITION=cn npx expo prebuild --platform android
cd android && ANDROID_HOME=$HOME/Library/Android/sdk ./gradlew assembleRelease

adb install -r app/build/outputs/apk/release/app-release.apk
maestro test --device emulator-5554 .maestro -e APP_ID=com.blocktally.cn
```

`APP_ID` 由参数传入而不是写死，因为两个 edition 是不同包名（ADR-004 §3）。

## 已验证环境

| 环境 | 结果 |
|---|---|
| iOS 18.6 模拟器（iPhone 16 Pro，Release） | 4/4 通过 |
| Android 16 / API 36 模拟器（Release APK） | 4/4 通过，**flow 无需任何平台特定改动** |
| Android 13 真机（小米 M2012K11G） | 被 MIUI 拦住，见下 |

### 小米 / MIUI 真机跑不起来

Maestro 的 `launchApp` 会在几十毫秒内报 COMPLETED，但 app 根本没启动，
表现为后续断言全部失败（`tab-add` 或首启告知找不到）。

原因是 MIUI 拦截后台 `startActivity`——Maestro 通过 instrumentation 在后台
拉起 app 时被系统挡下；手动 `adb shell am start` 走的是 shell 权限，不受限，
所以「手动能开、Maestro 不能」不是 flow 的问题。

`appops`（含 MIUI 私有 op `10021`）授权无效，只能在设备上手动开：

> 安全中心 → 应用管理 → 块账 → 权限管理 → **后台弹出界面** → 允许

CI 用的是标准 emulator，没有这层限制。

### 排查时的一个陷阱

单独跑一条 flow 时若 app 恰好已在前台，`launchApp` 的失败会被掩盖，
看起来像通过。判断启动问题前先 `adb shell am force-stop <pkg>`。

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
