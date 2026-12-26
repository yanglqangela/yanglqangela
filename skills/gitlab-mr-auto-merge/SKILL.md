---
name: gitlab-mr-auto-merge
description: 为原指定 GitLab 项目提交或更新 GitLab MR，上传验收 HTML 附件并核对 CI。用户明确授权自动合并时设置和复核自动合并。
---

# GitLab MR 与自动合并

仅适用于原指定项目。先从项目方可信的私有规范独立核实唯一获准的 GitLab 主机和完整项目路径，与实际仓库逐项比对。不能仅凭当前远端认定授权。无法确认或不一致时停止。

在目标项目的工作树根目录执行，先读当前 AGENTS.md 和 docs/01-项目规范/协同开发流程规范.md。按本次授权分别处理推送、提审、关闭 Issue、合并和发布。只要求推分支时不创建 MR。调用技能或提审本身不授予合并权限。

导出脚本默认拒绝执行合并。核实后仅在私有安装副本中填写 approvedRemote，详见导出包 README。

1. 用 git remote -v 确认 gitlab 指向 本项目的 GitLab 仓库，检查分支、工作树及范围。执行 git fetch gitlab main，用 git merge-base --is-ancestor gitlab/main HEAD 核对基线。落后时按项目规范 rebase 并复验，记录完整 SHA。保护本地改动，不强推主线或共享分支。
2. 获准提审后推送已验证的功能分支。按源分支和 main 查找现有 MR，避免重复。描述中列明范围、Issue、已验和未验项、部署影响与回退。部分解决仅关联，完整解决按用户要求关闭或使用 Closes。回查 MR 源、目标、SHA 和草稿状态。
3. 有验收 HTML 时按项目 .agents/skills/ui-acceptance-report/SKILL.md 核对版本、截图和覆盖范围。用 POST /api/v4/projects/:id/uploads 上传 multipart 字段 file，把返回的 Markdown 写入 MR 描述。按描述里的 /uploads/:secret/:filename 从项目 API 下载，对比原件。附件不进业务仓库。
4. 仅对本次已明确授权自动合并的 MR，确认已可提审，核对最新流水线、讨论、AI Review、快进及 squash 规则。存在阻塞时说明并处理，禁止绕过检查。使用代理的环境可加 Node 的 --use-env-proxy 参数。
5. 在功能分支根目录运行下方脚本，先将 MR_IID 和 VERIFIED_SHA 分别设为 MR 编号与已验证的完整提交 SHA。若 GitLab 未建立流水线，等到建立后重新核对同一 SHA。若需变基，完成同步、复验、更新后使用新 SHA。回查 GitLab，分别报告已开启、已合入、CI 及 Issue 状态，附 MR 和验收链接。不得输出令牌。

```bash
node ".agents/skills/gitlab-mr-auto-merge/scripts/enable-auto-merge.mjs" "$MR_IID" "$VERIFIED_SHA"
```
