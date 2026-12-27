import { contributions } from './data.js'
import { sprite } from './pixels.js'

// Repository popularity is a dated snapshot. The badges in the profile
// are per-PR live links, including when the accordion is collapsed.
export const snapshot = '2026-12-27'
const counts = {
  'infiniflow/ragflow': 95932,
  'datawhalechina/hello-agents': 91097,
  'apache/echarts': 68056,
  'volcengine/OpenViking': 44136,
  'date-fns/date-fns': 36673,
  'datawhalechina/self-llm': 33042,
  'javascript-tutorial/en.javascript.info': 25557,
  'tornadoweb/tornado': 22208,
  'trekhleb/learn-python': 18799,
  'datawhalechina/all-in-rag': 13824,
}
const key = (p) => p.repo.slice('https://github.com/'.length)
export const stars = (p) => counts[key(p)].toLocaleString('en-US')
export const ranked = [...contributions].sort((a, b) => counts[key(b)] - counts[key(a)])
export function countLabel(n) {
  return n + (n === 1 ? ' PR' : ' PRs')
}
export function pixel(id, width, count = 0) {
  return (
    '<span class="pixel" aria-hidden="true" style="width:' + width + 'px">' + sprite(id, count) + '</span>'
  )
}
export function table(t, image = pixel, selected = '') {
  const readme = !selected
  const link = readme ? '' : ' target="_blank" rel="noopener noreferrer"'
  const rows = ranked.map((p) => {
    const n = p.requests.length
    const opened = readme ? ['oss-ragflow', 'oss-self-llm'].includes(p.id) : p.id === selected
    const prs = p.requests
      .map((r) => {
        const state = readme
          ? ' <a href="' +
            r.url +
            '"><img align="absmiddle" height="16" alt="PR #' +
            r.number +
            ' status" src="https://img.shields.io/github/issues/detail/state/' +
            key(p) +
            '/' +
            r.number +
            '?label=&amp;style=flat"></a>'
          : ''
        return '<a href="' + r.url + '"' + link + '>#' + r.number + '</a> ' + t(r.label) + state
      })
      .join('<br>\n')
    return (
      '<tr>\n' +
      '<td><a href="' +
      p.repo +
      '"' +
      link +
      '>' +
      image(p.id, 30) +
      '&nbsp;<strong>' +
      p.title +
      '</strong></a></td>\n' +
      '<td align="right">' +
      image('star', 17) +
      '&nbsp;<strong>' +
      stars(p) +
      '</strong></td>\n' +
      '<td><details' +
      (opened ? ' open' : '') +
      '><summary><strong>' +
      countLabel(n) +
      '</strong> ' +
      image(p.id, 10 + 15 * n, n) +
      '</summary>\n' +
      prs +
      '\n</details></td>\n</tr>'
    )
  })
  return (
    '<table>\n<thead><tr><th align="left" width="210">' +
    t('项目|Project') +
    '</th><th align="right" width="124">' +
    t('星标|Stars') +
    '</th><th align="left" width="600">' +
    t('拉取请求|Pull requests') +
    '</th></tr></thead>\n<tbody>\n' +
    rows.join('\n') +
    '\n</tbody>\n</table>'
  )
}
