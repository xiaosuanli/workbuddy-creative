# 章节工具速查

下表按操作名列出用途、业务参数和返回。每行都带已打开章的 `projectId`。标“写”的行另带稳定的 `requestId` 和最新 `expectedVersion`。`?` 为可选，动作相关字段、枚举及类型以 `capabilities` 返回的 `inputSchema` 为准。没有“写”标记的取消、恢复、调整预算也会改变状态，必须有对应授权。

## 从用户请求到工具

用户说“只看看本章生成进度”。已绑定章节时，使用本次真实消息登记得到的 session、turn 以及绑定的两个 ID。以下为工具调用结构示意，所有尖括号占位符须用回执值替换。直接工具可用时只调用这一项。

```json
{"name":"director_generation_list","arguments":{"session":"<session>","turn":"<turn>","arguments":{"projectId":"<projectId>","chapterId":"<chapterId>"}}}
```

如果独立工具未列出，先调 `capabilities` ，传 `{"operation":"generation_list"}` 核实已授权，再用下列形式。结果按实际返回的已完成、在途、剩余镜头数报告，不凭空估算完成时间。

```json
{"name":"execute","arguments":{"session":"<session>","turn":"<turn>","operation":"generation_list","arguments":{"projectId":"<projectId>","chapterId":"<chapterId>"}}}
```

## 剧本和解析

| 操作 | 另需参数 | 用途与回执 |
| --- | --- | --- |
| project_get | scope?, query?, kind?, nodes?, fields?, includeConnections? | 目录、搜索 matches、局部字段、版本或整章 document |
| context_select | 写，scriptId, chapterId | 只允许当前绑定章，返回版本。不能用来切章 |
| chapter_prepare | 写，chapterId, title, text, targetDurationSeconds | 保存空章正文与时长，核对版本 |
| import_estimate | text | 返回该文本导入成本预估 |
| text_import | 写，chapterId, title, text, targetDurationSeconds, resolution? | 计费解析，返回导入任务 |
| episode_inspect | assetId（正整数） | 核实上传视频时长与解析费用 |
| episode_import | 写，chapterId, assetId, title, expectedParseCredits?, stylePrompt?, adaptationPrompt? | 解析视频，返回导入任务 |
| import_get | taskId, scope? | 查解析进度与复核信息 |
| import_steps | taskId, before? | 读解析步骤和失败原因 |
| import_budget | taskId, llmSpendLimitCents | 只用用户明确金额，返回调整结果，单位分 |
| import_retry_speech | taskId | 重试原片语音识别，返回任务状态 |
| import_cancel | taskId | 暂停导入，核对原任务状态 |
| import_resume | taskId | 恢复已暂停或失败的导入，读回进度 |
| review_acknowledge | 写，taskId, issueIds | 标记已人工复核的问题，保留其余问题 |
| story_reparse | 写，nodeId, sourceText, durationSeconds | 付费重解析单镜，读回描述和时长 |
| novel_import | 写，title, text, imageModel | 多章小说导入任务，仅在网页操作 |
| import_select_chapters | taskId, chapterIds | 小说章节选择结果，仅在网页操作 |

## 画布和素材

| 操作 | 另需参数 | 用途与回执 |
| --- | --- | --- |
| node_create | 写，kind, parentId, title | 新建幕或镜头，返回节点标识及版本 |
| node_update | 写，kind, nodeId, 目标字段 | 只改指定字段，核对版本与变更 |
| node_update_batch | 写，updates 或 append | 批量编辑，核对各节点变化 |
| canvas_edit | 写，action, kind, nodeId, 动作参数 | 调序、复制、锁定或删除，核对变更范围 |
| canvas_history | 无 | 读取近期版本 |
| canvas_restore | 写，version | 还原指定版本，读回当前状态，不撤销消费 |
| audio_edit | 写，action, nodeId, durationSeconds? | 调整原曲片段，核对同步后的视频时长 |
| video_configure | 写，nodeId, mode, 首尾帧资源参数可选 | 保存视频模式与引用，返回变更 |
| video_transition | 写，fromNodeId, toNodeId, transition | 修改同幕相邻镜头衔接，核对连线 |
| resource_create | 写，chapterId, kind, name, description | 创建资源，返回卡片标识 |
| resource_import | 写，chapterId, assetId, kind, nodeId? | 从已上传素材创建卡片，可连到镜头 |
| resource_update | 写，resourceId, 目标字段 | 修改设定、提示词或声线描述，核对变更 |
| resource_bind | 写，resourceId, nodeId, targetKind? | 绑定资源，核对目标与连线 |
| library_list | chapterId, scope? | 查共享卡及引用章节 |
| library_manage | 写，action, chapterId, 动作参数 | 共享卡导入、替换或维护，读回引用 |
| media_edit | 写，chapterId, kind, nodeId, action, field, assetId?, referenceIndex? | 修改素材图、音色或首尾帧，核对绑定 |
| media_preview | kind, nodeId, resultId?, referenceIndex? | 取现有媒体的 artifacts 和临时链接 |
| image_inspect | assetId、nodeId、taskId 三选一 | 取已有图片引用，不能当作视觉验收 |
| image_models | 无 | 读取模型、价格与 toolParameters |
| image_generate | 写，resourceId, model, prompt? | 提交单图，返回图片任务 |
| image_generate_batch | 写，model, items | 同模型多卡生图，逐项核对任务与失败项 |
| image_status | taskId, scope? | 查原图任务与绑定状态，可能自动绑定 |
| image_bind | 写，taskId, resourceId | 绑定原图，读回素材卡 |

## 视频与导出

| 操作 | 另需参数 | 用途与回执 |
| --- | --- | --- |
| generation_list | chapterId | 读本章逐镜进度和素材情况 |
| video_generate | 写，nodeId, resolution?, aspectRatio?, incremental? | 提交指定镜头，返回视频任务 |
| generation_start | 写，scope, targetId?, incremental? | 按指定范围生成，返回视频任务 |
| task_get | taskId, scope? | 读实际执行阶段、候选结果与产物 |
| task_retry | 写，taskId, resolution? | 重试失败镜头，返回任务信息 |
| task_cancel | taskId | 请求取消指定视频任务，读回状态 |
| queue_cancel | chapterId | 仅清理本章未提交队列，核对剩余任务 |
| generation_cancel_node | taskId, nodeId | 取消指定镜头及尚未提交的后续任务，核对影响 |
| director_start | 写，actId, prompt, imageModel?, resolution? | 提交整幕导演，返回导演任务 |
| director_get | taskId, scope? | 读导演阶段和进度 |
| director_retry | 写，taskId, fromStage, prompt? | 从指定阶段重跑，核对任务 |
| director_resume | taskId, resolution? | 恢复导演任务，读回进度 |
| director_cancel | taskId | 请求取消并核对已保留成果 |
| result_select | 写，nodeId, resultId, kind? | 选用成功候选，核对已选结果 |
| export_start | 写，scope=chapter, resolution, aspectRatio | 导出本章，返回导出任务 |
| export_get | taskId, scope? | 查导出状态，成功后取 artifacts 中的成片链接 |
