import { readFileSync, writeFileSync } from 'node:fs'

// Vite builds a single JS and CSS entry. Embed both for direct file:// play.
const read = path => readFileSync('dist/' + path, 'utf8')
const page = read('index.html')
  .replace(/<script [^>]*src="([^"]+)"><\/script>/, (_, path) => {
    const script = read(path).replaceAll('</script>', '<\\/script>')
    return `<script type="module">${script}</script>`
  })
  .replace(/<link rel="stylesheet" [^>]*href="([^"]+)">/, (_, path) => {
    const css = read(path).replace(/url\(["']?(?:\.\.\/|\/)([\w-]+\.webp)["']?\)/g, (_, file) => {
      const image = readFileSync('dist/' + file)
      return `url(data:image/webp;base64,${image.toString('base64')})`
    })
    return `<style>${css}</style>`
  })

if (!page.includes('<style>') || !page.includes('<script type="module">') || /url\((?!data:)/.test(page)) {
  throw new Error('Could not embed all FreeCell assets')
}
writeFileSync('dist/FreeCell.html', page)
