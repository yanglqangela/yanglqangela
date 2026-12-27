# Project atlas

[Explore in 3D](https://yanglqangela.github.io/yanglqangela/) · [中文](https://yanglqangela.github.io/yanglqangela/#mode=map&focus=docqa&lang=zh) · [English](https://yanglqangela.github.io/yanglqangela/#mode=map&focus=docqa&lang=en)

Select a project to see its workflow and evidence. Open **Tech stack** to explore its tools. Select a tool to reverse the lookup. Press `/` to search by name, business area, technology or PR number. The URL records the current selection and language.

Drag the sky to orbit, scroll or pinch to zoom, and drag individual nodes to move them temporarily. **Expand map** hides the details pane. Press **Esc** or choose **Details** to bring it back. The opening camera move, cloud rotation and moving highlights respect reduced-motion preferences.

## Reading the map

- **Projects** shows selected connections. Planets represent projects and blue crystals represent technologies. Curves between projects indicate shared business or engineering problems. Select a project to bring it to the central slot and highlight its connections. The full set of tools is available in **Tech stack**.
- **Tech stack** connects projects to the tools they use. Open a project's evidence links to see implementations or published case notes. A portfolio record describes the scope of that case. The linked code may cover only part of it.
- **Open source** groups submissions by upstream repository. Follow each PR for its current status. A contribution link alone does not imply that the library was used in a product.

The map is rendered with [3d-force-graph](https://github.com/vasturiano/3d-force-graph) and [Three.js](https://github.com/mrdoob/three.js). An SVG view preserves navigation and references on devices without WebGL 2. The site runs from static files and makes no requests for GitHub credentials.

The map starts with a curated composition. Coordinates in `data.js` define the opening projection and each project's depth. `layout.js` converts these into 3D anchors. During rotation it separates overlapping silhouettes in the camera plane while preserving their depth. Positions and sizes are for readability. They do not measure project importance or dependency strength.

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

## Editorial changes

Select new projects and tools in `data.js`, map their sources in `live.js`, and check desktop and mobile positions in `model.js`. New repositories, shared business relationships, featured profile images and PR selections stay curated. The evidence links in the bundled data point to specific revisions so a visitor can still inspect the original examples. Labels in the bundled catalog use a Chinese and English pair separated by `|`. The tests compare the profile and the atlas contribution links.

Build and publish the app to `gh-pages` after changing its code or catalog. Editing the public input files above requires no atlas build.
