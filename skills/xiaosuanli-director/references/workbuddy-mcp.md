# 在 WorkBuddy 连接小算狸

启用“小算狸 AI 视频创作助手”连接器并点击连接。在 www.xiaosuanli.com 登录，核对授权范围后确认，浏览器自动返回。独立 Skill 也用同一服务 https://api.xiaosuanli.com/api/mcp/workbuddy 。不要重复添加服务、自行拼接回调或让用户粘贴凭据。撤销可在官网“我的授权”操作，已提交任务需另行取消。

## 权限与恢复

| 需求 | 所需范围或处理 |
| --- | --- |
| 工程读取、任务查询 | project:read。单工程授权仅可见该工程 |
| 选择本人工程或新建 | 账号级 project:select。新建还需 project:write |
| 查看会员和积分 | account:read。未授权时不影响已允许的工程操作 |
| 改分镜、绑定素材、核验原片 | project:write。文本与视频解析还需 director:run |
| 生图、生成视频、导出 | 对应 image:generate、video:generate、export:create。自动导演整幕还需 director:run 和 project:write |
| 无连接或 401 | 由 WorkBuddy 续期，仍失效则重新连接并核实目标。可以继续讨论草稿，不声称已保存 |
| 403 或工具不存在 | 查 status、可用工具、工程与章节范围。缺权限时说明缺少哪一项，不换入口绕过 |
| 400 | 读错误 message，按 capabilities 核对字段、类型和必填项。不要原样重复错误请求 |
| 409 | 未打开则先定位章节。已绑定另一章则新开聊天。旧轮次或无写权停止写入。版本冲突先重读用户改动 |
| 超时、断线、503 | 先按原任务查。没有任务标识且请求支持幂等时，仅按原参数、原版本、原 requestId 重放。状态仍不明时停止提交，说明未确认 |
| 积分不足、预算不足或锁定 | 保留已有结果，说明可继续的条件。不得自行调高预算、解锁或改用其它收费路径 |

MCP 工具错误可出现在成功的 HTTP 响应中。读取 isError 与文本 JSON 中的 code、message、kind。对用户只说明影响和下一步，避免展示内部标识、凭据或原始日志。
