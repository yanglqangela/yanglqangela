// Keep the full set of monitored URLs so reopened PRs can be rediscovered.
const gh = 'https://github.com/'
const submitted = [
  [
    'infiniflow/ragflow',
    'RAGFlow',
    [
      [23926, '复制回答时保留引用来源|Keep citations in copied answers'],
      [23927, '控制聊天响应中的提示词|Control prompt visibility in chat responses'],
      [23928, '通过 Python SDK 查找模型|Discover models from the Python SDK'],
    ],
  ],
  [
    'bytedance/deer-flow',
    'DeerFlow',
    [
      [9936, 'InfoQuest 拒绝访问时提示可替换的服务|Suggest alternatives when InfoQuest denies access'],
      [9910, '修复 Windows 下 pnpm 版本输出解码异常导致的安装中断|Keep Windows setup running when pnpm version output cannot be decoded'],
      [9909, '说明模型如何读取聊天附件和查看图片|Explain how the model reads attachments and views images'],
    ],
  ],
  [
    'react/react-native',
    'React Native',
    [[61361, 'Android 应用回到前台时显示等待中的弹窗|Show pending alerts when an Android app returns to the foreground']],
  ],
  [
    'ant-design/ant-design',
    'Ant Design',
    [[60426, '在表格筛选子菜单中保持父选项高亮|Keep the parent filter highlighted while navigating a table submenu']],
  ],
  [
    'apache/echarts',
    'Apache ECharts',
    [[22084, '修复断轴柱状图重叠|Prevent bar overlap across an axis break']],
  ],
  ['volcengine/OpenViking', 'OpenViking', [[9928, '支持命令行短路径|Support CLI path shorthand']]],
  ['date-fns/date-fns', 'date-fns', [[4712, '兼容德语时段缩写|Support German day-period abbreviations']]],
  ['tornadoweb/tornado', 'Tornado', [[4012, '补充子域名路由测试示例|Demonstrate subdomain testing']]],
  [
    'datawhalechina/hello-agents',
    'Hello Agents',
    [
      [1123, '处理工具参数缺失|Handle missing tool arguments'],
      [1124, '避免重复发送对话|Avoid duplicate NPC messages'],
    ],
  ],
  [
    'datawhalechina/self-llm',
    'Self-LLM',
    [
      [548, '更新 Qwen3 部署示例|Update Qwen3 deployment'],
      [549, '修正 BGE-M3 训练数据格式|Correct BGE-M3 training input'],
    ],
  ],
  [
    'datawhalechina/all-in-rag',
    'All-in-RAG',
    [[173, '在本地预览检索样例中的图片|Preview images in retrieval examples']],
  ],
  ['trekhleb/learn-python', 'Learn Python', [[117, '补充数值边界测试|Add numeric edge cases']]],
  [
    'javascript-tutorial/en.javascript.info',
    'JavaScript.info',
    [[4014, '修正 IndexedDB 初始化示例|Fix the IndexedDB example']],
  ],
  [
    'stablyai/orca',
    'Orca',
    [[86191, '分离项目移除和工作区删除操作|Keep project removal separate from workspace deletion']],
  ],
  [
    'farion1231/cc-switch',
    'CC Switch',
    [[11050, '在聚合设置中复制已发布的模型 ID|Copy published model IDs from aggregation settings']],
  ],
  [
    '2dust/v2rayN',
    'v2rayN',
    [
      [10986, '预览 Windows 系统代理例外并导入选中项|Preview Windows proxy exceptions and import the selected entries'],
      [10977, '保存配置时备份外部修改|Back up external config edits before saving'],
      [10976, '按原始下载速度排序，仅显示时取整|Sort by full download speed and round only for display'],
    ],
  ],
  [
    'CherryHQ/cherry-studio',
    'Cherry Studio',
    [
      [30645, '将原生智能体遇到的 403 配额错误归为服务商错误|Classify 403 quota errors from native agents as provider failures'],
      [30471, '在聊天端点传递 AiHubMix GPT 推理选项|Pass AiHubMix reasoning options to the chat endpoint'],
    ],
  ],
  [
    'assafelovic/gpt-researcher',
    'GPT Researcher',
    [
      [2670, 'SearXNG 搜索超时后自动重试一次|Retry a timed-out SearXNG search once'],
      [2647, '支持在源码目录直接运行服务商诊断|Run provider diagnostics directly from a checkout'],
    ],
  ],
  [
    'DIYgod/RSSHub',
    'RSSHub',
    [[24358, '为世界气象组织全球季节气候报告添加订阅源|Add a feed for WMO seasonal climate reports']],
  ],
]
export const catalog = submitted.map(([repo, title, prs]) => ({
  id: 'oss-' + repo.split('/')[1],
  title,
  kind: 'oss',
  group: 'oss',
  repo: gh + repo,
  requests: prs.map(([number, label]) => ({ number, label, url: gh + repo + '/pull/' + number })),
}))

// Validate repository names before using them in links, filenames or markup.
export function parsePull(url) {
  const hit = /^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([\w.-]+)\/pull\/([1-9][0-9]*)$/.exec(url)
  if (!hit || /^\.+$/.test(hit[2]) || !Number.isSafeInteger(Number(hit[3]))) return
  const [, owner, repo, n] = hit
  return {
    owner,
    repo,
    number: Number(n),
    own: owner.toLowerCase() === 'yanglqangela',
    base: gh + owner + '/' + repo,
  }
}
export function safeTitle(title) {
  return typeof title === 'string'
    ? title
        .replace(/[^\p{L}\p{M}\p{N} .,:+!?/'’()#_-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 135)
    : ''
}
export function visibleProjects(requests, source = catalog) {
  const groups = new Map()
  const curated = new Set()
  for (const p of source) {
    groups.set(p.repo, { ...p, requests: [] })
    for (const r of p.requests) {
      curated.add(r.url)
      if (['open', 'draft', 'merged'].includes(requests[r.url]?.state)) groups.get(p.repo).requests.push(r)
    }
  }
  for (const [url, status] of Object.entries(requests)) {
    if (curated.has(url) || !['open', 'draft', 'merged'].includes(status.state)) continue
    const parsed = parsePull(url)
    if (!parsed || parsed.own) continue
    const { base, number, owner, repo } = parsed
    // Include the owner in IDs so two upstreams with the same name stay distinct.
    if (!groups.has(base))
      groups.set(base, {
        id: 'oss-auto-' + owner + '.' + repo,
        title: repo,
        kind: 'oss',
        group: 'oss',
        repo: base,
        requests: [],
      })
    groups.get(base).requests.push({ number, url, label: safeTitle(status.title) || 'PR #' + number })
  }
  return [...groups.values()].filter((p) => p.requests.length)
}
