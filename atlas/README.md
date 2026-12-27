# Project atlas

[Explore in 3D](https://yanglqangela.github.io/yanglqangela/) · [中文](https://yanglqangela.github.io/yanglqangela/#mode=map&focus=dohx&lang=zh) · [English](https://yanglqangela.github.io/yanglqangela/#mode=map&focus=dohx&lang=en)

Select a project to see its workflow and evidence. Open **Tech stack** to explore its tools. Select a tool to reverse the lookup. Press `/` to search by name, business area, technology or PR number. The URL records the current selection and language.

Drag the sky to orbit, scroll or pinch to zoom, and drag individual nodes to move them temporarily. **Expand map** hides the details pane. Press **Esc** or choose **Details** to bring it back. The opening camera move, cloud rotation and moving highlights respect reduced-motion preferences.

## Reading the map

- **Projects** keeps DOHX at the center of the overview. Select any planet to highlight its connections and read its workflow. Blue crystals represent technologies. A lock marks projects whose source is private.
- **[Lab](https://yanglqangela.github.io/yanglqangela/#group=lab)** collects learning projects and smaller repositories. Their planets are smaller in the overview and grow when selected. Use the arrows to browse a group or search to reach a project outside the current view.
- **Tech stack** connects projects to the tools they use. Open a project's evidence links to see implementations or published case notes. A portfolio record describes the scope of that case. The linked code may cover only part of it.
- **Open source** groups contributions by upstream repository. Open the [PR list](https://yanglqangela.github.io/yanglqangela/#mode=open&focus=oss-ragflow&list=1) to filter by status or find workflows waiting for approval. Each gem represents one PR. The list includes open PRs, drafts and merges. The CI filter counts each PR once, even when several workflows need approval. Follow a PR number for the latest checks and reviews.

The map is rendered with [3d-force-graph](https://github.com/vasturiano/3d-force-graph) and [Three.js](https://github.com/mrdoob/three.js). An SVG view preserves navigation and references on devices without WebGL 2. The site runs from static files and makes no requests for GitHub credentials.

The map starts with a curated composition. Coordinates in `data.js` define the opening projection and each project's depth. `layout.js` converts these into 3D anchors. During rotation it separates overlapping silhouettes in the camera plane while preserving their depth. The overview limits the number of new planets on screen so the labels stay readable.

## Local development

Use Node.js 22 or later. Run these commands from this directory.

```sh
npm ci
npm test
npm run build
npm run preview
```

Open [the local preview](http://127.0.0.1:4176/). Build output goes to `dist/`. The `gh-pages` branch contains the published files and their third-party license notices.

## Automatic refresh

The site renders the bundled graph immediately. On each visit it reads seven files from public `main` branches using ordinary HTTPS GET requests. No scheduled job, user token or custom GitHub Actions workflow is needed. The browser and GitHub can cache these files for several minutes. Expand **Public sources** below the technology chips to see which files loaded.

| Source | Content used by the atlas |
| --- | --- |
| [job-radar/content/portfolio.json](https://github.com/yanglqangela/job-radar/blob/main/content/portfolio.json) | Each selected project's `slug`, Chinese `pitch`, optional `pitchEn`, `role` and `stack`. The built-in English description stays in use when no translation is supplied. |
| [kb-agent/requirements.txt](https://github.com/yanglqangela/kb-agent/blob/main/requirements.txt) | DocQA Python requirements |
| [agent/agent/requirements.txt](https://github.com/yanglqangela/agent/blob/main/agent/requirements.txt) and [agent/backend/pom.xml](https://github.com/yanglqangela/agent/blob/main/backend/pom.xml) | OfferPilot Python requirements and Java artifacts |
| [job-radar/requirements.txt](https://github.com/yanglqangela/job-radar/blob/main/requirements.txt) and [web/package.json](https://github.com/yanglqangela/job-radar/blob/main/web/package.json) | Job Radar Python, frontend and development dependencies |
| [pawlog/manifest.webmanifest](https://github.com/yanglqangela/pawlog/blob/main/manifest.webmanifest) | PawLog description |

Only recognized technologies can create links. When all sources for a project load, the graph combines current declarations with hand-verified details such as the local BM25 index. If a source fails validation or times out, the graph preserves the bundled links and adds any verified matches. A complete outage leaves the built-in graph available. Open a fresh page to check again.

## Public repository discovery

On each visit, `discovery.js` checks the public repository list for this account. It verifies the owner, skips forks, mirrors, templates, archived, disabled and empty repositories, and avoids duplicating projects already in the catalog. Add the `atlas-hide` GitHub topic to exclude a repository from automatic discovery.

The atlas checks the README for a clear purpose and usage instructions. It looks for implementation files and supporting evidence such as tests, dependency declarations, documentation and deployment files. Projects with enough evidence appear at regular size. Learning exercises and repositories with limited evidence appear in **Lab**. A later push triggers a new assessment when GitHub reports the change.

Each visit checks up to ten uncached repositories, starting with the most recently pushed. The browser can reuse a result for 24 hours while the repository name, ID and update times stay the same. Incomplete checks expire after five minutes. If GitHub cannot supply a list, the bundled projects and three published Lab examples remain available.

### Private projects

[DOHX](https://yanglqangela.github.io/yanglqangela/#focus=dohx) describes the Java implementation. Its 13-module Spring Boot backend serves the web and mobile applications. The atlas keeps this implementation separate from the earlier portfolio prototype.

DOHX and DO&SH use a reviewed snapshot of their dependencies. The website shows their workflows and technology links without requesting private files or publishing private repository URLs. Updates to private code need a new source review and a refresh of the bundled summary.

[Job Radar's portfolio](https://github.com/yanglqangela/job-radar/blob/main/content/portfolio.json) includes the [DO&SH case study](https://yanglqangela.github.io/job-radar/#/project/dosh-global). The two planets link to each other through that record. The [DO&SH planet](https://yanglqangela.github.io/yanglqangela/#focus=dosh) gains a source link once the account has a matching public repository with code. Names such as `dosh-global` and `DO-SH` work automatically. For a different name, add the `atlas-dosh` topic to the source repository. An ambiguous match leaves the case study in place without guessing a source link.

## Editorial changes

The profile and 3D view share curated descriptions in `pr-catalog.js`, dated status and star counts in `progress.json`, and pixel icons in `pixels.js`. The atlas starts with bundled data, reads the published snapshot from `main` and checks GitHub for newer public PRs on each visit. It verifies the author and PR links, groups new submissions by upstream repository and keeps personal PRs separate. Missing results and network errors preserve the last verified data. Closing an unmerged PR removes it from the table, totals, search and map. Reopening it restores its entry.

[Sync PRs and profile](https://github.com/yanglqangela/yanglqangela/actions/workflows/sync-prs.yml) runs on GitHub Actions every two hours at minute 17 UTC. Use **Run workflow** on `main` to refresh on demand. The workflow uses the built-in `GITHUB_TOKEN` to discover public PRs, read current checks, workflow approvals and reviews, and update the two contribution sections. It refreshes star counts daily and when new upstreams appear. Dates reflect changes to the data.

The workflow runs tests and builds the atlas before committing any changes. It can publish the README, the public snapshot and contribution icons. It never checks out PR code or publishes review text. No personal access token or local scheduler is needed. Changes to the site code still require a Pages release. PR updates are picked up on the next visit once GitHub's caches refresh.

For local development, use `npm run sync` to check public PR states or `npm run profile` to regenerate the tables from the bundled snapshot. Run `npm test` and `npm run build` before publishing the profile and static site.

To give a project a custom description or business connections, add it to `data.js`, map its sources in `live.js`, and check desktop and mobile positions in `model.js`. The six featured profile cards are selected independently of repository and PR discovery. The evidence links in the bundled data point to specific revisions so a visitor can still inspect the original examples. Labels in the bundled catalog use a Chinese and English pair separated by `|`. The tests compare the profile and the atlas contribution links.

Build and publish the app to `gh-pages` after changing its code or bundled catalog. Publishing a repository or editing the public input files above requires no atlas build.
