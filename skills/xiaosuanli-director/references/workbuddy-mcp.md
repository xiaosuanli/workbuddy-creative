# 在 WorkBuddy 中连接小算狸

优先在连接器中启用“小算狸 AI 视频创作助手”。独立安装 Skill 且尚无连接器时，可在 WorkBuddy 的 MCP 服务器设置中合并下列服务，保留其他服务。需要 WorkBuddy 5.0 或更高版本。已有同名服务时先核对来源，不要重复添加或覆盖。

```json
{
  "mcpServers": {
    "xiaosuanli-director": {
      "type": "stdio",
      "command": "npx",
      "args": ["--yes", "@xiaosuanli/workbuddy-creative@1.0.0"],
      "runtime": { "type": "node", "version": ">=22.14.0" },
      "timeout": 90000
    }
  }
}
```

保存并重新连接后，用 status 确认渠道是 workbuddy。使用 auth_start 返回的 https://www.xiaosuanli.com/authorize/director 授权链接，登录后确认权限，仅将一次性授权码交给当前对话。MCP 通过 https://api.xiaosuanli.com 兑换并调用正式账号服务，生成会使用该账号的积分或权益。
