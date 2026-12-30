# 巡检界面的两个发布入口

扩展只能直接加载扩展目录内的资源。独立巡检页由工作台的静态文件列表提供，也需要在直接打开 HTML 时正常工作。

巡检表单与记录格式以 [扩展目录](../../chrome-extension/dashboard/) 内的 `app.js`、`schema.js` 为准。扩展入口设置 `data-source="extension"`，按页面拉取快照，并缓存小时成交额。独立入口只读 `lastExtract`。两边都沿用 `inspection_records` 存储结构。

修改共享代码后，从仓库根目录运行以下两条命令。第一条更新独立巡检页的发布副本，第二条检查两个入口、历史记录和扩展资源。日常启动无需构建。

```sh
node live/tools/sync-inspection.js
node --test live/local-backend/test/inspection.test.js
```
