从开发目录执行 npm ci，sh build.sh 将面板和样式构建到相邻的 PaperMap 目录。reader.js、worker.js、mark.css、manifest.json、panel.html 属于可直接编辑的扩展源码，位于 PaperMap 目录。
node regression.mjs 测试纯逻辑。
npx playwright install chromium --no-shell 之后运行 node test.mjs，使用隔离的 Chrome for Testing，拦截 chatgpt.com 请求并返回模拟 HTML。扩展内容脚本、service worker、IndexedDB 和面板均为实际代码。自动化将 panel.html 作为另一扩展标签页打开，聊天页保持活动状态，不涉及个人 Chrome 配置。
node live.mjs 额外访问提供的公开分享页，独立验证真实页面兼容性。页面结构、可用性与地区可能变化。所有浏览器测试均创建临时配置。

0.3 新增测试
node archive-test.mjs 在隔离的模拟页面验证提示词检索、剪贴板、历史版本、自动补载与会话隔离。该测试使用浏览器剪贴板，会写入模拟文本。
node archive-live.mjs 在已提供的公开分享页面验证侧栏检索，记录搜索前后滚动位置以及尝试补载的结果。
node version-test.mjs 在独立 Chrome 配置中测试版本间续接、手动分叉、刷新恢复和实际图连线。

0.9 测试：安装上述 Chromium 后，执行 sh build.sh 和 npm test。evaluate.mjs 使用 thesis-corpus.json 的 55 轮人工编写模拟对话，每个问答标注话题与标题要点。评测按最近所属分支、直接父节点和标题包含标注短语计数。persistence-test.mjs 在隔离配置中模拟写失败、重试，以及 180 条消息仅加载最后 10 条时的刷新恢复。
