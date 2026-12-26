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

## Updating the data

Edit `data.js` to update projects, technologies, shared use cases and contribution links. Labels use a Chinese and English pair separated by `|`. Keep business descriptions grounded in public evidence. The profile and the map share the same upstream PR links, which the tests compare.
