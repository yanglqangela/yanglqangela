import { execFileSync } from 'node:child_process';

const eligiblePipelineStates = new Set(['created', 'pending', 'running', 'success', 'waiting_for_resource', 'preparing']);

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function tokenFor(remote) {
  if (process.env.GITLAB_TOKEN) return process.env.GITLAB_TOKEN;
  const credentials = execFileSync('git', ['credential', 'fill'], {
    input: `protocol=https\nhost=${remote.host}\npath=${remote.pathname.slice(1)}\n\n`,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const token = credentials.split('\n').find(line => line.startsWith('password='))?.slice('password='.length);
  if (!token) throw new Error('GitLab 凭据不可用，请检查本机凭据助手或环境变量 GITLAB_TOKEN');
  return token;
}

function enabled(mr) {
  return mr.auto_merge_enabled === true || mr.merge_when_pipeline_succeeds === true;
}

async function run() {
  const [iid, expectedSha, extra] = process.argv.slice(2);
  if (!/^[1-9]\d*$/.test(iid ?? '') || !/^[a-f0-9]{40}$/.test(expectedSha ?? '') || extra !== undefined) {
    throw new Error('用法：node enable-auto-merge.mjs <MR编号> <已验证的40位提交SHA>');
  }

  const branch = git('branch', '--show-current');
  if (!branch || branch === 'main' || git('rev-parse', 'HEAD') !== expectedSha) {
    throw new Error('请在已验证的功能分支运行，并传入当前提交 SHA');
  }

  const remote = new URL(git('remote', 'get-url', 'gitlab'));
  if (remote.protocol !== 'https:' || remote.username || remote.password || remote.search || remote.hash) {
    throw new Error('gitlab 远端须为不含凭据的 HTTPS 地址');
  }
  // 仅在私有安装副本中恢复原指定项目的规范 HTTPS 地址（含 .git）。
  const approvedRemote = '';
  if (!approvedRemote || remote.href !== approvedRemote) {
    throw new Error('尚未核定原指定项目或远端不符，停止操作');
  }
  const projectPath = decodeURIComponent(remote.pathname.slice(1).replace(/\.git$/, ''));
  const base = `${remote.origin}/api/v4/projects/${encodeURIComponent(projectPath)}`;
  const token = tokenFor(remote);

  async function request(path, payload) {
    const headers = new Headers();
    headers.set('PRIVATE-TOKEN', token);
    if (payload) headers.set('Content-Type', 'application/json');
    const response = await fetch(base + path, {
      method: payload ? 'PUT' : 'GET',
      headers,
      body: payload && JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`GitLab HTTP ${response.status} (${path || '项目设置'})，请核对 MR 门禁和权限`);
    return response.json();
  }

  const project = await request('');
  const path = '/merge_requests/' + iid;
  const loadMatchingMr = async () => {
    const mr = await request(path);
    if (mr.source_project_id !== project.id || mr.target_project_id !== project.id
      || mr.source_branch !== branch || mr.target_branch !== 'main' || mr.sha !== expectedSha) {
      throw new Error('MR 的项目、分支或提交已变化，请重新核对');
    }
    return mr;
  };

  let mr = await loadMatchingMr();
  if (mr.state !== 'merged' && !enabled(mr)) {
    if (project.merge_method !== 'ff' || project.only_allow_merge_if_pipeline_succeeds !== true
      || project.only_allow_merge_if_all_discussions_are_resolved !== true) {
      throw new Error('项目快进合并、流水线或讨论门禁与协作规范不一致');
    }
    if (mr.state !== 'opened' || mr.detailed_merge_status === 'need_rebase'
      || !eligiblePipelineStates.has(mr.head_pipeline?.status)) {
      throw new Error(`MR 当前无法设置自动合并：${mr.detailed_merge_status}，流水线 ${mr.head_pipeline?.status ?? '尚未建立'}`);
    }
    await request(path + '/merge', { sha: expectedSha, auto_merge: true });
    mr = await loadMatchingMr();
    if (mr.state !== 'merged' && !enabled(mr)) {
      throw new Error('GitLab 尚未确认自动合并，请回查 MR 状态');
    }
  }

  const projectUrl = url => url ? remote.origin + new URL(url).pathname : null;
  console.log(JSON.stringify({
    mr: projectUrl(mr.web_url),
    state: mr.state,
    sha: mr.sha,
    autoMergeEnabled: enabled(mr),
    pipeline: mr.head_pipeline?.status ?? null,
    pipelineUrl: projectUrl(mr.head_pipeline?.web_url),
  }, null, 2));
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
