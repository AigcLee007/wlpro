# 生图目录升级与回滚

本次升级包含 5 个模型和 25 条积分线路。另保留 3 条用户 Key 直连线路。视频、账号和历史记录不参与数据迁移。建议先在预发布环境用数据库副本验证。

| 模型 | 线路数 | 默认线路 | 默认 2K 单张积分 |
| --- | ---: | --- | ---: |
| Nano Banana Pro | 6 | 特价线路 | 4 |
| Nano Banana 3 | 3 | DirectAPI | 6 |
| GPT-image-2 | 5 | 原生4K | 3.5 |
| GPT-image-2.5 Sunburst | 7 | 原生4K | 3.5 |
| GPT-Image-2.6-Sunburst | 4 | 原生线路 | 4.5 |

Nano Banana 3 分层输出需要参考图，8K 不可分层。DirectAPI 分层每次按请求张数每张加 3 分，返回的图层数不会重复计费。RouteK 与官转分层不加价。

2.6 动态图片仅支持 1K PNG 或 GIF，每张 2 分。GIF 默认 9 帧、每帧 200 毫秒。Mouxihub 稳定线路的 1K、2K、4K 依次为 4、4、6 分。4K 的生成、编辑、任务查询均需使用独立环境变量 `GPT-image-2.6-sunburst_mouxihub_4k`。

## 配置与预检

1. 归档当前应用版本、环境文件和数据库备份。按 `.env.example` 末尾清单在服务端设置 24 个非空变量，保留名称中的大小写、点和连字符。现有 compose 通过 `env_file` 读取它们。不要把真实密钥写进 JSON、源码或示例文件。
2. 在新版本运行环境的项目根目录执行 `node scripts/migrate-image-catalog.cjs --check`。该命令只检查目录和环境变量，不连接上游，不校验密钥有效性。确认 missing 为空。文件模式使用 config/imageRoutes.json，无须执行数据库命令。
3. MySQL 部署先暂停新提交，等未完成图片任务结算后停止旧实例。在同一环境的 **新版本** 临时容器中执行 `node scripts/migrate-image-catalog.cjs --apply`，再启动新实例。已有非空目录不会在重启时自动覆盖。脚本为两张目录表添加所需列，保留旧直连记录，停用 6 条旧积分线路，按 ID 更新 5 个模型并写入新线路。自建的其他 ID 不作处理。检查同名自建线路、已有数据库密钥及自定义默认项是否需要调整。
4. 在后台核对启用状态、默认线路、尺寸价格与质量选项。逐线路试跑生成和编辑，重点验证 8K、透明图、分层、GIF 原图下载、稳定线路 4K 计费及异步查询、失败退款、历史记录和直连。真实上游测试可能产生费用。

## 回滚

在暂停新提交、等待任务结算、停止应用后，使用新版本执行 `node scripts/migrate-image-catalog.cjs --rollback`，然后还原旧应用及环境。文件模式直接还原应用和配置。数据库回滚只恢复此次目录涉及的 ID，保留新增列。迁移会在同一数据库保留 image_models_before_nb3 和 image_routes_before_nb3 快照，可能含有数据库配置的密钥，请按生产数据限制访问。回滚后如需再次迁移，先单独归档并移走旧快照表，避免覆盖备份。

## 本地验证

- `npm test`
- `node scripts/test-image-catalog.cjs` 使用模拟上游和账务接口，无需真实密钥。
- `npx tsc --noEmit`
- `npm run build`
