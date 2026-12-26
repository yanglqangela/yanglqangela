# Project atlas

[Explore in 3D](https://yanglqangela.github.io/yanglqangela/) · [中文](https://yanglqangela.github.io/yanglqangela/#mode=map&focus=docqa&lang=zh) · [English](https://yanglqangela.github.io/yanglqangela/#mode=map&focus=docqa&lang=en)

Select a project to see its workflow and evidence. Open **Tech stack** to explore its tools. Select a tool to reverse the lookup. Press `/` to search by name, business area, technology or PR number. The URL records the current selection and language.

## Reading the map

- **Projects** shows selected connections. Lines between projects indicate shared business or engineering problems. Blue dots represent technologies. The full set of tools is available in **Tech stack**.
- **Tech stack** connects projects to the tools they use. Open a project's evidence links to see implementations or published case notes. A portfolio record describes the scope of that case. The linked code may cover only part of it.
- **Open source** groups submissions by upstream repository. Follow each PR for its current status. A contribution link alone does not imply that the library was used in a product.

The map is rendered with [3d-force-graph](https://github.com/vasturiano/3d-force-graph) and [Three.js](https://github.com/mrdoob/three.js). An SVG view preserves navigation and references on devices without WebGL 2. The site runs from static files and makes no requests for GitHub credentials.

## Local development

Use Node.js 22 or later. Run these commands from this directory.

```sh
npm ci
npm test
npm run build
npm run preview
```

Open [the local preview](http://127.0.0.1:4176/). Build output goes to `dist/`. The `gh-pages` branch contains the published files and their third-party license notices.

## Updating the data

Edit `data.js` to update projects, technologies, shared use cases and contribution links. Labels use a Chinese and English pair separated by `|`. Keep business descriptions grounded in public evidence. The profile and the map share the same upstream PR links, which the tests compare.
