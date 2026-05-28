# 玄机阁 · 五行运势 - 云函数（DeepSeek 流式）

腾讯云 **SCF Web 函数**（Web Function）模式，使用 Express 调用 DeepSeek
`/chat/completions` 流式接口，并以 **SSE（Server-Sent Events）** 形式透传给微信小程序。

## 目录结构
```
cloudfunction/
├── app.js            # Express 主程序：接收小程序参数 → 调用 DeepSeek → SSE 透传
├── scf_bootstrap     # SCF Web 函数启动脚本（必须，权限 755）
├── package.json
└── README.md
```

## 本地调试
```bash
cd cloudfunction
npm install
node app.js
# 默认监听 9000 端口
curl -N -X POST http://127.0.0.1:9000/fortune \
  -H 'content-type: application/json' \
  -d '{"name":"张三","gender":"male","calendar":"solar","birthDate":"1995-08-12","shichen":"午时（11:00-13:00）","topics":[{"key":"career","label":"事业"},{"key":"wealth","label":"财运"}]}'
```
能看到 `data: {...}` 一段段流式输出即成功。

## 部署到腾讯云 SCF

> 必须使用 **Web 函数（Web Function）**，普通事件函数不支持流式响应。

1. 进入 [腾讯云 SCF 控制台](https://console.cloud.tencent.com/scf)。
2. 新建函数 → 选择 **Web 函数 / 自定义模板（Node.js）**。
3. 运行环境选 `Nodejs 16` 及以上。
4. 把整个 `cloudfunction/` 目录打成 zip 上传，或用 [Serverless Framework](https://www.serverless.com/) / [TCF](https://cloud.tencent.com/document/product/583) CLI 部署。
5. 入口启动文件：`scf_bootstrap`（已设置 `chmod +x`，监听 `9000`）。
6. 环境变量（推荐配置而不是写死在代码里）：
   - `DEEPSEEK_API_KEY`：你的 DeepSeek key
   - `DEEPSEEK_MODEL`：默认 `deepseek-v4-pro`
7. 部署完成后获取访问路径，例：
   `https://service-xxxxxxx-1300000000.gz.apigw.tencentcs.com/release/`

## 关键点：流式响应

- SCF Web 函数已支持响应流式输出（`Connection: keep-alive` + `Transfer-Encoding: chunked`）。
- 本服务设置了 `Content-Type: text/event-stream`。
- DeepSeek 上游已是 SSE 协议（`data: {...}\n\n`），代码直接 **管道透传**。
- 客户端需在 `wx.request` 中设置 `enableChunked: true`，并通过 `RequestTask.onChunkReceived` 监听分片。

## 把云函数地址写入小程序

打开 `miniprogram/app.js`，把：
```js
apiBase: 'https://your-scf-domain.example.com/fortune'
```
改成你部署后的实际访问地址（带路径），并在小程序后台 **服务器域名 - request 合法域名** 中加入该域名。

## 注意

- 演示 key 已硬编码在代码中，**生产请务必通过环境变量注入**，避免外泄。
- 微信小程序 `wx.request` 在 chunk 模式下，单次连接最长依赖底层 TCP keep-alive；
  超长生成任务建议拆段或加心跳。
- 若 DeepSeek 接口字段（如 `reasoning_content`）有调整，小程序端 `_handleEvent` 已做兼容处理。
