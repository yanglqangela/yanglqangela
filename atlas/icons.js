const paths = {
  book: 'M12 6C9 4 6 3.8 2 5v14c4-1.2 7-1 10 1 3-2 6-2.2 10-1V5c-4-1.2-7-1-10 1Zm0 0v14',
  plane: 'm21 3-7 18-4-8-8-4zM10 13 21 3',
  radar: 'M20.6 9A9 9 0 1 1 15 3.5M16.8 11a5 5 0 1 1-4-4M12 12 21 3M11 12h2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  server: 'M4 3h16v7H4zM4 14h16v7H4zM7 6.5h1M7 17.5h1M13 6.5h4m-4 11h4',
  people:
    'M15 20v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-6a3 3 0 0 1 0 6m2 4q3 1 3 6',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3q-9 9 0 18 9-9 0-18Z',
  layers: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  home: 'M2 11 12 3l10 8m-17-2v12h14V9M10 21v-7h4v7',
  cap: 'm12 4 10 5-10 5L2 9ZM6 11v6q6 4 12 0v-6M22 9v7',
  paw: 'M12 11c-2 0-3.5 2-5 4s-2 5 1 5c2 0 2-1 4-1s2 1 4 1c3 0 2.5-3 1-5s-3-4-5-4ZM7 6a1.5 2.4 0 1 0 3 0 1.5 2.4 0 1 0-3 0Zm7 0a1.5 2.4 0 1 0 3 0 1.5 2.4 0 1 0-3 0ZM2 10a1.5 2 0 1 0 3 0 1.5 2 0 1 0-3 0Zm17 0a1.5 2 0 1 0 3 0 1.5 2 0 1 0-3 0Z',
  git: 'M6 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 8v8m11 5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0-5V9q0-3-3-3h-2m3-3-3 3 3 3',
  map: 'M5 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-6a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM7 11l7-4M7 13l7 4m3-9v8',
  code: 'm7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  arrow: 'M6 18 18 6M6 6h12v12',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  close: 'M6 6l12 12M6 18 18 6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  reset: 'M3 9V4h5M3 9a9 9 0 1 1 0 7',
  play: 'm7 4 13 8-13 8z',
  pause: 'M8 5v14m8-14v14',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  shrink: 'M9 4v5H4m11-5v5h5M4 15h5v5m11-5h-5v5',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  external: 'm10 14 11-11M14 3h7v7M10 4H4v16h16v-6',
  box: 'm12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5m-9 5L3 7m9 5v10',
}
export function icon(id, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id] || paths.code}"/></svg>`
}
