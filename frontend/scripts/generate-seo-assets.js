import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function readSiteUrl() {
  if (process.env.VITE_SITE_URL) return process.env.VITE_SITE_URL
  for (const file of ['.env.local', '.env']) {
    const filePath = path.resolve(__dirname, '..', file)
    if (!fs.existsSync(filePath)) continue
    const line = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).find((entry) => /^\s*VITE_SITE_URL\s*=/.test(entry))
    if (line) return line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '')
  }
  return ''
}

const dist = path.resolve(__dirname, '..', 'dist')
const baseRobots = 'User-agent: *\nAllow: /\nDisallow: /admin\n'
const sitemapPath = path.join(dist, 'sitemap.xml')
const configuredUrl = readSiteUrl()
if (!configuredUrl) {
  fs.writeFileSync(path.join(dist, 'robots.txt'), baseRobots)
  if (fs.existsSync(sitemapPath)) fs.unlinkSync(sitemapPath)
  console.warn('VITE_SITE_URL is not set; a production sitemap was not generated.')
  process.exit(0)
}

let site
try {
  site = new URL(configuredUrl)
  if (!['http:', 'https:'].includes(site.protocol) || site.username || site.password) throw new Error('URL must use HTTP(S) and contain no credentials')
} catch (error) {
  console.error(`Invalid VITE_SITE_URL: ${error.message}`)
  process.exit(1)
}

const base = site.origin + site.pathname.replace(/\/$/, '')
const routes = [
  '/',
  '/shop',
  '/about',
  '/size-guide',
  '/contact',
  '/policies/shipping',
  '/policies/exchanges',
  '/policies/privacy',
  '/policies/terms',
  '/policies/grievance',
]
const date = new Date().toISOString().slice(0, 10)
const urls = routes.map((route) => `  <url><loc>${base}${route}</loc><lastmod>${date}</lastmod></url>`).join('\n')
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
fs.writeFileSync(sitemapPath, sitemap)
fs.writeFileSync(path.join(dist, 'robots.txt'), `${baseRobots}Sitemap: ${base}/sitemap.xml\n`)
