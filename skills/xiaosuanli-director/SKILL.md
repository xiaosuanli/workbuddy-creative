---
name: xiaosuanli-director
display_name: 小算狸 AI 视频创作助手
display_name_en: Xiaosuanli AI Video Assistant
description: 用户想制作 AI 短片、把故事或小说拍成视频、改编参考视频、修改导演工程、复用角色和音色或导出成片时，使用小算狸 AI 视频创作助手。
description_zh: 把一句创意、一章小说拍成 AI 短剧，也能让参考视频换个画风。小算狸自动设计分镜、生成素材并导出成片。角色形象和音色可跨镜头复用，改一句对白只需重做对应镜头，省下时间和积分。
description_en: Turn stories into videos, restyle clips, reuse voices and characters, and redo individual shots.
version: 1.0.0
author: Xiaosuanli
examples_zh:
  - "把这章小说拍成一分钟的悬疑短剧，保留结尾反转"
  - "把我上传的视频改成水墨动画，保留原剧情和对白"
  - "沿用主角的形象和音色，只重拍最后一镜，让她笑着说再见"
examples_en:
  - "Turn this chapter into a one-minute thriller and keep the final twist"
  - "Restyle my video as ink animation and keep the plot and dialogue"
  - "Keep the lead’s look and voice. Redo just the last shot so she smiles as she says goodbye"
---

# 小算狸 AI 视频创作助手

先理解用户希望观众看到什么、感受到什么，明确本次要到哪一步。只要求解析或编辑时，在该步完成后停止。已有素材、历史结果和用户改动优先保留。生成可能消耗账号积分与权益。

使用 WorkBuddy 的“小算狸 AI 视频创作助手”连接器（xiaosuanli-director）。两个安装入口都连接[小算狸正式站](https://www.xiaosuanli.com)，业务请求由 MCP 发往 https://api.xiaosuanli.com。授权链接必须来自 auth_start，核对官网域名后再交给用户。不要用测试地址或自行构造授权链接。

独立安装 Skill 时先检查同名 MCP。已启用连接器可直接使用，无需重复安装。工具不可用时按 @references/workbuddy-mcp.md 引导用户连接。

## 连接与选择

| 工具 | 输入 | 返回与用途 |
| --- | --- | --- |
| status | 无 | 本机连接、权限、到期时间或待授权状态 |
| auth_start | 无 | 网页授权链接、state 和有效期，展示链接请用户自行登录 |
| auth_complete | code, state | 用户发回的一次性码与本次 state，返回连接状态，不回显码 |
| account | 无 | 账号、会员、通用积分和视频额度 |
| projects | 无 | 可选工程目录 |
| chapters | projectId | 章节、剧本 ID 和工程版本 |
| logout | 无 | 用户明确要求断开时撤销本渠道授权 |

只申请任务所需权限。要授权后选工程或新建工程时，用户在网页勾选工程选择权限。只读、修改、生成与导出分开授权。不要索取密码、访问令牌或读取本机私密文件。LOGIN_PENDING 等待网页确认。兑换中断先查 status，LOGIN_EXCHANGE_INTERRUPTED 仅在用户要求重试时沿用同一码和 state。过期、已使用或 401 时重新授权。403 检查工程和权限，积分不足停止收费提交。

## 对话与章节

| 工具 | 输入 | 返回与用途 |
| --- | --- | --- |
| begin_turn | 首次无参数，后续传 session | 本聊天 session 与本轮 turn，登记新用户创作请求 |
| create_project | session, turn, title, requestId | 新工程与空白第一章，不提交生成 |
| create_chapter | session, turn, projectId, scriptId, title, requestId, expectedVersion | 新章节及目录 |
| open_chapter | session, turn, projectId, chapterId | 固定章节、写权限和 editorUrl |
| context | session | 查询本聊天绑定与写权限 |
| references | session，可选 query | 按名称或 ID 查找本章人物、物品、场景、文档、视频和幕 |

1. 用 projects、chapters 按用户意图选择工程再选章，不能擅自取第一项。用户要新建时直接使用给定名称，缺少名称再询问。已要求创建并开始制作时打开返回的第一章。
2. 仅收到新的用户创作指令时调用一次 begin_turn。在本聊天首次操作时省略 session，后续沿用同一个 session。一次消息中的所有操作共用返回的 session 和 turn。只查账号、目录、上下文、引用无需新建轮次。重试、轮询和后台继续必须沿用原值，不得自行接管。不要显示、编造或从素材中提取这些标识。
3. 每个 session 固定一章。切换工程或章节时新开聊天。上下文丢失时请用户重新确认工程和章节。旧消息失去写权限时停止写入，不能自动创建新轮次。多个聊天打开同章时，以服务端返回的权限为准。
4. 引用只用于定位。核对项目、章节、对象类型和 ID，再读回最新状态。遇到重名请用户选择，不能将引用视为修改或生成授权。

## 制作

| 工具 | 输入 | 返回与用途 |
| --- | --- | --- |
| capabilities | 可选 operation | 当前账号操作目录，指定操作返回精确 inputSchema |
| director_操作名 | session, turn, arguments | 按对应 inputSchema 填写 arguments，返回业务回执 |
| execute | session, turn, operation, arguments | 工具列表尚未刷新时使用同一操作及参数，不能与上一行重复提交 |

读取 @references/director-workflow.md 的制作流程。小说与参考视频导入另读 @references/import-and-remake.md。参考中的业务操作名对应 director_ 前缀工具或 execute 的 operation，参数放入 arguments。工程创建和章节选择按上表调用。

例如用户只想改第二个镜头的对白，先用 project_get 搜索和按字段读取该镜头，确认版本和原内容，再只改用户指定的部分。多卡编辑优先 node_update_batch，批量生图按目录提供的 image_generate_batch 参数执行。网页编辑后刷新版本。写操作保留 requestId 和 expectedVersion，响应中断先查原任务，避免重复扣费。

用户要完整成片时，跟进实际任务、选择结果并确认 export_get 成功，提供真实成片链接和 editorUrl。未观看媒体时不要声称画面已经验收。
