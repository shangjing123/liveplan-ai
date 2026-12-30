# 本地投流服务

从 LivePlan 仓库根目录运行 `./start.sh`，工作台在 `http://localhost:8765/app.html#live` 打开。只启动调控台时，可运行 `node live/local-backend/server.js`。

| 入口 | 用途 |
| --- | --- |
| [调控台](http://127.0.0.1:8788/preview.html) | 查看指标、SOP 和动作队列 |
| `GET /api/dashboard.php` | 获取面板状态 |
| `POST /api/snapshot.php` | 接收扩展提交的快照 |
| `/api/learning-log.php` | 读取或记录反馈 |

扩展先把页面数据保存在 `chrome.storage.local`，后台服务再接收快照。默认动作模式为 `review`。环境变量 `ACTION_MODE=armed` 影响新状态的默认模式。已有的本地设置可能覆盖默认值，操作前核对账户、审批模式与 `executorDryRun`。

## 离线回归

从仓库根目录运行下面的命令。测试使用模拟响应，不要求广告账户、浏览器调试端口或模型密钥。

```sh
cd live/local-backend
node --test test/*.test.js executor/*.test.js
node scripts/check-boost-ratio-consistency.js
node scripts/check-collection-integrity.js
node scripts/check-dingtalk.js
node scripts/check-engineering-health-summary.js
node scripts/check-single-flight.js
```

`scripts/check-live-context-recovery.js` 和 `scripts/check-qianchuan-init-url.js` 另需包含大屏与计划详情地址的 `data/state.json`。二者读取本机运行态，输出可能含账户信息。

排查页面字段时先查 [采集路线表](../ARCHITECTURE.md)，再检查相应的页面脚本、采集器和状态合并逻辑。
