# Windows 本地部署说明

## 环境要求

- Windows 10 / 11（x64）
- Node.js **20.9 或更高版本**（LTS 即可）：<https://nodejs.org/zh-cn/download>
- 首次运行需要联网下载依赖，建议预留约 500MB 磁盘空间
- 不需要单独安装 pnpm：脚本会先用 Node 自带的 corepack 启用 pnpm 10.12.4，失败时再用 npm 全局安装

## 三步启动

1. 把 `songcoach-deploy.zip` 解压到任意目录，例如 `E:\Practice`，会得到 `E:\Practice\songcoach\`
2. 进入 `songcoach` 文件夹，双击 **`start-windows.bat`**
3. 等待脚本自动完成「安装依赖 → 构建 → 启动」，浏览器会自动打开 <http://localhost:3000>

首次启动约 1–3 分钟（取决于网络与机器），之后再启动会跳过安装与构建，几秒内可用。
关闭命令行窗口（或按 `Ctrl+C`）即停止服务。

## 常用操作

| 目的 | 操作 |
| --- | --- |
| 重新构建 | 在本目录打开命令行，运行 `start-windows.bat rebuild` |
| 换端口 | 命令行执行 `set PORT=8080` 后运行 `pnpm start` |
| 开发模式（改代码热更新） | `pnpm dev` |
| 停止服务 | 关闭窗口，或 `Ctrl+C` |
| 端口被占用 | 用 `netstat -ano` 找到 3000 端口的 PID，再 `taskkill /PID <PID> /F` |

## 常见问题

- **提示未检测到 Node.js**：安装完成后需要重新打开窗口（PATH 才会生效）；若仍不行，重新登录 Windows。
- **pnpm 安装失败**：以管理员身份打开「命令提示符」，执行 `npm install -g pnpm@10.12.4`，再双击脚本。
- **依赖下载很慢**：执行 `pnpm config set registry https://registry.npmmirror.com`，删除 `node_modules` 文件夹后重新运行脚本。
- **页面打开了但没声音**：必须点一下页面底部的播放按钮（浏览器要求用户手势才允许播放音频），并检查系统输出设备。
- **防火墙弹窗**：选择「允许访问专用网络」即可，服务只监听本机。

## 说明

- 页面上的简谱与音频均为 **DEMO**（自写示例旋律 + 本地合成音源），不是原曲。
  替换成真实谱面与授权音源的方法见 `README.md` 的「替换成完整谱面与真实音源」。
- 本包不包含 `node_modules` 与 `.next`，都由脚本在首次运行时生成。
