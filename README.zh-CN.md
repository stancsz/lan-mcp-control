# LAN MCP Control

[English](README.md) | **简体中文** · [配置说明](README.md#configuration) · [访问控制](README.md#access-control)

**一个 MCP 连接，就能用桌面、Chrome 和终端。**

比如排查网页显示问题时，可以在同一个客户端里检查 Chrome 页面、查看桌面窗口，再运行项目测试。网关会启动你配置的适配器，通过 Streamable HTTP 提供工具。

> **启动前请注意**：默认监听所有网络接口且不要求身份验证。能连上网关的人都能以你的身份运行命令。建议先在本机试用，切勿直接暴露到公网。

## 本机试用

准备 Node.js 22.12 或更新版本、npm、uv 和 Chrome。先核对[系统依赖和桌面权限](README.md#setup)，再进入仓库目录。首次运行可能下载适配器。

macOS：

```sh
npm ci
HOST=127.0.0.1 npm start
```

Windows PowerShell：

```powershell
npm ci
$env:HOST = "127.0.0.1"
npm start
```

客户端连接 `http://127.0.0.1:8765/mcp`，调用 `gateway_status` 并列出工具。桌面和浏览器工具分别以 `desktop__` 和 `chrome__` 开头。若要跨设备使用，先阅读[访问控制](README.md#access-control)。

## 一起测试

`npm test` 在本机用模拟服务验证转发和访问限制。真实桌面权限、Chrome 和跨设备连接需要单独验证。[反馈适配器问题](https://github.com/stancsz/lan-mcp-control/issues/new?labels=adapters)或[分享兼容性结果](https://github.com/stancsz/lan-mcp-control/issues/new?labels=compatibility)时，请提供系统、客户端、适配器版本和可重复的操作，删去令牌、地址和屏幕隐私信息。
