import { fileURLToPath, URL } from 'node:url'
import { copyFileSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer, defineConfig, type Plugin, type ViteDevServer } from 'vite'
import { renderFooter, renderNav, renderPageIndex, sitemapXml } from './src/data/sitemap'
import type * as RenderModule from './src/render/pages'
import type * as Render2Module from './src/render/pages2'
import type * as ProjectsModule from './src/data/projects'

const root = fileURLToPath(new URL('.', import.meta.url))

/**
 * Every .html at the repo root is an entry point, and every work's page
 * under works/.
 * The legal pages are linked from the LUNAI app, so their URLs are frozen:
 * discovering them instead of listing them means a new page can never be
 * forgotten, and an existing one can never silently stop being built.
 */
const htmlEntries = Object.fromEntries([
  ...readdirSync(root)
    .filter((f) => f.endsWith('.html'))
    .map((f) => [f.replace(/\.html$/, ''), resolve(root, f)]),
  // Each work's own page (works/<id>.html).
  ...readdirSync(resolve(root, 'works'))
    .filter((f) => f.endsWith('.html'))
    .map((f) => [`works/${f.replace(/\.html$/, '')}`, resolve(root, 'works', f)]),
])

/** The works' ids, from their pages: the sitemap lists exactly what is built. */
const workIdsAll = readdirSync(resolve(root, 'works')).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''))
/** Pages that only the 2.0 edition has (11-28: CODETTA joined the main works). */
const V2_ONLY = new Set(['works/codetta'])
const isV2Build = (): boolean => process.env['EG_V2'] === '1'
const workIds = (): string[] => workIdsAll.filter((id) => isV2Build() || !V2_ONLY.has(`works/${id}`))
const entries = (): Record<string, string> => Object.fromEntries(Object.entries(htmlEntries).filter(([k]) => isV2Build() || !V2_ONLY.has(k))) as Record<string, string>

const escAttr = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const STATE_KO: Record<string, string> = { concept: '구상 중', inDevelopment: '개발 중', comingSoon: '출시 준비 중', testing: '테스트 중', available: '이용 가능', released: '출시됨' }
/**
 * EUNGARAGE 2.0 (11-28): a work's page says what the work is NOW in its title, its
 * description, its link preview and its opening lines too — the pages' own markup was
 * written for the first edition's records (src/data/projects.ts), and stays theirs.
 */
function v2WorkHead(html: string, p: ProjectsModule.ProjectLike): string {
  const t = `${p.title} — EUNGARAGE`
  const ko = `${p.taglineKo} ${p.genre} · ${p.platforms.join(' · ')} · ${STATE_KO[p.releaseState] ?? ''}. EUNGARAGE가 만들고 있는 작품.`
  const en = `${p.tagline} ${p.title}, a work EUNGARAGE is making.`
  const img = `https://eungarage.com/assets/images/social/v2/${p.id}.jpg`
  const meta = (key: string, value: string) => (h: string): string => h.replace(new RegExp(`(<meta (?:name|property)="${key}" content=")[^"]*(")`), (_m, a: string, b: string) => `${a}${escAttr(value)}${b}`)
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escAttr(t)}</title>`)
  for (const f of [meta('title-en', t), meta('description-en', en), meta('description', ko), meta('og:title', t), meta('og:description', ko), meta('twitter:title', t), meta('twitter:description', ko),
    meta('og:image', img), meta('twitter:image', img), meta('og:image:alt', `${p.title} 공식 키 비주얼`), meta('twitter:image:alt', `${p.title} 공식 키 비주얼`)]) out = f(out)
  out = out.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_m, a: string, body: string, c: string) => {
    const j = JSON.parse(body) as Record<string, unknown>
    Object.assign(j, { name: p.title, description: p.taglineKo, genre: p.genre, image: `https://eungarage.com${p.keyArt ?? ''}` })
    if ('gamePlatform' in j) j['gamePlatform'] = p.platforms
    return `${a}${JSON.stringify(j)}${c}`
  })
  return out
    .replace(/<h1 class="work-hero__title">[^<]*<\/h1>/, () => `<h1 class="work-hero__title">${escAttr(p.title)}</h1>`)
    .replace(/<p class="work-hero__ko"[^>]*>[^<]*<\/p>/, () => `<p class="work-hero__ko" data-en="${escAttr(p.tagline)}">${escAttr(p.taglineKo)}</p>`)
    .replace(/<p class="work-hero__en" lang="en">[^<]*<\/p>/, () => `<p class="work-hero__en" lang="en">${escAttr(p.tagline)}</p>`)
}

/**
 * The site's shell, from one table (src/data/sitemap.ts): each page's
 * `<!--@nav-->`, `<!--@footer-->` and `<!--@pages-->` markers are filled as
 * plain HTML, and the sitemap is written from the same routes. A page that
 * still carries a marker after this has a typo, and the build says so.
 */
/** 2.0: the public archive is part of the album page now, so it is not a page of its own in the map. */
const siteMap = (): string => (isV2Build() ? sitemapXml(workIds()).replace(/<url><loc>[^<]*\/archive\.html<\/loc><\/url>\n/, '') : sitemapXml(workIds()))

function siteShell(): Plugin {
  return {
    name: 'eungarage-site-shell',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const out = html
          .replace('<!--@nav-->', renderNav(ctx.path))
          .replace('<!--@footer-->', renderFooter(ctx.path))
          .replace('<!--@pages-->', renderPageIndex())
        if (/<!--@\w+-->/.test(out)) throw new Error(`${ctx.path}: unknown site-shell marker`)
        return out
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: siteMap() })
    },
    configureServer(server) {
      server.middlewares.use('/sitemap.xml', (_req, res) => {
        res.setHeader('content-type', 'application/xml')
        res.end(siteMap())
      })
    },
  }
}

/** What src/render/pages.ts and the works' record export, as the prerender uses them. */
type Render = typeof RenderModule & typeof Render2Module
type Projects = typeof ProjectsModule

/**
 * PHASE J: the content each page's script builds is written into the page at
 * build time too, from the same functions (src/render/pages.ts), so a page
 * read without running it — a search crawler, a link preview, the first
 * moments on a slow phone — has the whole page, not a title. The host gets
 * `data-prerendered`, and the script then only wires it up.
 *
 * The render module reads the site's records through the `@/` alias, which
 * this config file cannot resolve itself; Vite's own module loader does.
 */
function prerender(): Plugin {
  let dev: ViteDevServer | undefined
  let mods: Promise<{ r: Render; d: Projects }> | undefined
  const load = (server?: ViteDevServer): Promise<{ r: Render; d: Projects }> => {
    if (server) return Promise.all([server.ssrLoadModule('/src/render/pages.ts'), server.ssrLoadModule('/src/render/pages2.ts'), server.ssrLoadModule('/src/data/projects.ts')]).then(([r, r2, d]) => ({ r: { ...r, ...r2 } as Render, d: d as Projects }))
    mods ??= (async () => {
      const s = await createServer({ configFile: false, root, appType: 'custom', logLevel: 'error',
        server: { middlewareMode: true, hmr: false, watch: null },
        // Two modules to load, not an app to serve: no dependency scan of every page.
        optimizeDeps: { noDiscovery: true, include: [] },
        resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } } })
      try {
        const [r, r2, d] = await Promise.all([s.ssrLoadModule('/src/render/pages.ts'), s.ssrLoadModule('/src/render/pages2.ts'), s.ssrLoadModule('/src/data/projects.ts')])
        return { r: { ...r, ...r2 } as Render, d: d as Projects }
      } finally { await s.close() }
    })()
    return mods
  }
  /** Fill an empty host element, marked by `attr`, and mark it prerendered. */
  const fill = (html: string, attr: string, inner: string): string => {
    const re = new RegExp(`(<[a-z]+[^>]*\\s${attr}(?:="[^"]*")?)([^>]*>)(</[a-z]+>)`)
    if (!re.test(html)) throw new Error(`prerender: no empty ${attr} host`)
    return html.replace(re, (_m, open: string, rest: string, close: string) => `${open} data-prerendered${rest}${inner}${close}`)
  }
  return {
    name: 'eungarage-prerender',
    configureServer(server) { dev = server },
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        const hosts = ['data-crew', 'data-diary', 'data-arcade', 'data-radio', 'data-records', 'data-fallback-studio', 'data-press', 'data-records-index', 'data-records-shelves', 'data-works-detail']
        if (!hosts.some((h) => html.includes(` ${h}`))) return html
        const { r, d } = await load(dev)
        let out = html
        if (/\sdata-records[\s>]/.test(out)) out = fill(out, 'data-records', r.worksIndexHtml())
        if (out.includes(' data-fallback-studio')) out = fill(out, 'data-fallback-studio', r.studioHtml())
        if (/\sdata-crew[\s>]/.test(out)) out = fill(out, 'data-crew', r.crewHtml())
        if (/\sdata-diary[\s>]/.test(out)) out = fill(out, 'data-diary', r.diaryHtml())
        if (/\sdata-arcade[\s>]/.test(out)) out = fill(out, 'data-arcade', r.arcadeHtml())
        if (/\sdata-radio[\s>]/.test(out)) out = fill(out, 'data-radio', r.radioHtml())
        if (out.includes(' data-press>')) out = fill(out, 'data-press', r.pressHtml())
        if (out.includes(' data-records-index')) out = fill(out, 'data-records-index', r.recordsIndexHtml())
        if (out.includes(' data-records-shelves')) out = fill(out, 'data-records-shelves', r.recordsShelvesHtml())
        const work = /data-works-detail="([^"]+)"/.exec(out)?.[1]
        if (work) {
          const p = d.getProject(work)
          if (!p) throw new Error(`prerender: no work ${work}`)
          if (isV2Build() && !p.minor) out = v2WorkHead(out, p)
          const h = r.workHeroHtml(p)
          // The same four places the script puts them (src/ui/works.ts renderWork).
          // Functions, not replacement strings: a `$` in the content stays a `$`.
          out = out
            .replace(/<main[^>]*data-works-detail="[^"]+"/, (m) => `${m} data-prerendered`)
            .replace('<header class="work-hero" data-work-hero>', (m) => `${m}${h.figure}`)
            .replace('<div class="work-hero__text">', (m) => `${m}${h.kicker}`)
            .replace(/<h1 class="work-hero__title">[^<]*<\/h1>/, (m) => `${m}${h.line}`)
            .replace(/<\/div>(\s*<\/header>)/, (m) => `${h.tail}${m}`)
          if (!out.includes('<div data-work-body></div>') || !out.includes(' data-prerendered')) throw new Error(`prerender: ${work} hosts`)
          out = out.replace('<div data-work-body></div>', () => `<div data-work-body>${r.workBodyHtml(p)}</div>`)
        }
        return out
      },
    },
  }
}

/**
 * PHASE K: the garage, the alley, the playground and the games are a chunk of
 * their own (src/app/boot.ts imports src/app/world.ts on demand), so a works,
 * archive or info page does not download or run them. The home page needs it
 * at once: it gets the chunk as a modulepreload beside the main script, so it
 * arrives in parallel rather than one round trip later.
 */
function preloadWorld(): Plugin {
  return {
    name: 'eungarage-preload-world',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!html.includes('data-alley')) return html
        const chunk = Object.values(ctx.bundle ?? {}).find((c) => c.type === 'chunk' && c.name === 'world')
        if (!chunk) throw new Error('preload: no world chunk in the bundle')
        return { html, tags: [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${chunk.fileName}` }, injectTo: 'head' }] }
      },
    },
  }
}

/**
 * EUNGARAGE 2.0 development build (`--mode v2`): every page is marked as 2.0
 * in the markup itself (`<html data-v2 data-minihompy="on" data-entrance="v2">`)
 * and gets the 2.0 theme as a stylesheet in its head, so the first paint is
 * already the new design — no flash of the old pages while scripts load.
 * The default mode (production) is untouched.
 */
const ARCHIVE_MOVED = `<!doctype html><html lang="ko"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=/photo.html">
<link rel="canonical" href="https://eungarage.com/photo.html">
<title>사진첩 · 기록실 — EUNGARAGE</title>
</head><body>
<p><a href="/photo.html">사진첩 · 기록실로 이동합니다 · Go to the album &amp; archive</a></p>
</body></html>`

function v2Shell(on: boolean): Plugin {
  return {
    name: 'eungarage-v2-shell',
    transformIndexHtml: {
      order: 'pre',
      handler(html: string, ctx) {
        if (!on) return html
        // 11-28: the album and the public archive are one page (/photo.html). The old address
        // still answers, and sends its visitor there.
        if (ctx.path === '/archive.html') return ARCHIVE_MOVED
        if (ctx.path === '/press.html') html = html.replaceAll('공개된 다섯 작품의', '네 작품의').replaceAll('for the five works shown so far', 'for the four works')
        if (ctx.path === '/photo.html') html = html
          .replace(/<title>[^<]*<\/title>/, '<title>사진첩 · 기록실 — EUNGARAGE</title>')
          .replace('<h1 data-en="Photo album">사진첩</h1>', '<h1 data-en="Album &amp; archive">사진첩 · 기록실</h1>')
          .replace(/<p class="intro" data-en="[^"]*">[^<]*<\/p>/, '<p class="intro" data-en-html="Official posters, real game screens, the crew, garage life, the making of things and concept art — the album and the public archive in one place. Tap a picture to see it big. The songs are on the &lt;a href=&quot;/radio.html&quot;&gt;radio&lt;/a&gt;.">공식 포스터, 실제 게임 화면, 크루, 차고의 일상, 제작 과정과 콘셉트 아트 — 사진첩과 공식 기록실을 한곳에 모았어요. 누르면 크게 볼 수 있어요. 곡은 <a href="/radio.html">라디오</a>에서 들을 수 있어요.</p>')
        // One brand everywhere: the 2.0 logo on the tab, the home screen, the
        // app icon and the link preview — never the old one beside the new.
        const V = '/assets/images/brand/v3'  // 11-27: the user's REVEN-on-the-garage icon + board 06 wordmark
        return html
          .replace(/<html([^>]*)>/, (_m, a: string) => `<html${a} data-v2 data-minihompy="on" data-entrance="v2">`)
          .replace(/<link rel="icon"[^>]*>\n?/g, '')
          .replace('<link rel="apple-touch-icon" href="/apple-touch-icon.png">', `<link rel="icon" href="${V}/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="32x32" href="${V}/icon-32.png">\n<link rel="icon" type="image/png" sizes="192x192" href="${V}/icon-192.png">\n<link rel="apple-touch-icon" href="${V}/apple-touch-icon-180.png">`)
          .replace('href="/manifest.webmanifest"', 'href="/manifest-v2.webmanifest"')
          .replace(/<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#fff8ee">')
          .replace(/(<meta (?:property="og:image"|name="twitter:image") content=")(?![^"]*\/social\/v2\/)[^"]*(")/g, `$1https://eungarage.com${V}/og-image-v3.jpg$2`)
          .replace(/<meta property="og:image:alt" content="(?![^"]*공식 키 비주얼)[^"]*">/, '<meta property="og:image:alt" content="EUNGARAGE — 밤의 차고 앞에 모인 크루 여섯, 가운데 모모">')
          // the album page is the archive too (11-28): no separate Archive link
          .replace(/\s*<a href="\/archive\.html"[^>]*>Archive<\/a>/g, '')
          // The bar's and the footer's logo, in the markup (no swap after paint).
          .replace(/src="\/assets\/images\/brand\/eungarage_logo_nav(?:_light)?\.webp" width="671" height="128"/g, `src="${V}/lockup.svg" width="422" height="128"`)
          .replace(/src="\/assets\/images\/brand\/eungarage_logo_lockup_light_sm\.webp" width="686" height="132"/g, `src="${V}/wordmark.svg" width="544" height="236"`)
          // The approved entrance's layers, in the markup, so the old alley is
          // never fetched or painted first (src/app/boot.ts useEntrance2 keeps
          // doing the same for ?entrance2=on on a default build).
          .replace(/\/assets\/images\/alley\/alley_base_desktop\.webp/g, '/assets/images/entrance/base_desktop.webp')
          .replace(/\/assets\/images\/alley\/alley_base_mobile\.webp/g, '/assets/images/entrance/base_mobile.webp')
          .replace(/\/assets\/images\/alley\/alley_shutter\.webp/g, '/assets/images/entrance/shutter.webp')
          .replace(/\/assets\/images\/alley\/alley_sign\.webp/g, '/assets/images/entrance/sign.webp')
          // The first entrance's props (parcels, shopping) are not part of the 2.0 entrance:
          // out of the markup, so they are not even fetched (they were only hidden by CSS).
          .replace(/\s*<img class="alley__cutout alley__prop"[^>]*>/g, '')
          // …and nothing in the markup still names a first-edition picture (the secret storage's door, the old crew).
          .replace(/\s*<img class="archive__doorArt"[^>]*>/g, '')
          .replace(/\s*data-crew-v1="[^"]*"/g, '').replace(/\s*data-crew-v2="[^"]*"/g, '')
          // The loading screen: the 2.0 mark on cream until the page is in
          // (body.loading, cleared on load or after 4 s by src/app/boot.ts).
          .replace(/<body class="loading([^"]*)">/, (_m, rest: string) => `<body class="loading${rest}">\n<div class="v2-loading" aria-hidden="true"><picture class="v2-loading__art"><source media="(orientation: portrait)" srcset="/assets/images/crew-art/mobile_sm.webp 820w, /assets/images/crew-art/mobile.webp 941w, /assets/images/crew-art/mobile_xl.webp 1620w" sizes="100vw"><img src="/assets/images/crew-art/loading_sm.webp" srcset="/assets/images/crew-art/loading_sm.webp 820w, /assets/images/crew-art/loading.webp 1672w, /assets/images/crew-art/loading_xl.webp 3200w" sizes="100vw" alt=""></picture><span class="v2-loading__bar"><i></i></span></div>`)
          // the search engines' logo for the studio (JSON-LD, index.html)
          .replace('"logo": "https://eungarage.com/assets/images/brand/eungarage_logo_lockup.png"', `"logo": "https://eungarage.com${V}/icon-512.png"`)
          .replace('<script type="module" src="/src/main.ts"></script>', (m) => `${m}\n<link rel="stylesheet" href="/src/styles/v2/theme.css">`)
      },
    },
  }
}

/**
 * EUNGARAGE 2.0 ships without the first edition's pictures (11-28): the first
 * garage and its furniture, the first entrance, the first crews, the old worlds
 * and the old marks are removed from the 2.0 output, so none of them can turn up
 * by accident (a stale link, a fallback, a script). Addresses the outside world
 * already has (the home-screen icon, the manifest, the old link-preview picture)
 * stay where they are and carry the v3 look. The files remain in `public/` for
 * the first edition's build and in the repository's history.
 */
function pruneLegacy(on: boolean): Plugin {
  let out = ''
  return {
    name: 'eungarage-prune-legacy',
    apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir) },
    closeBundle() {
      if (!on || !out) return
      const img = resolve(out, 'assets/images')
      for (const d of ['garage', 'alley', 'dokkaebi', 'dokkaebi-v2', 'dokka', 'playground', 'wip', 'archive']) rmSync(resolve(img, d), { recursive: true, force: true })
      // 11-28: the summer pictures of the three main works that have changed since (LUNAI's animal rooms,
      // LIMINAL's 2D prototype, WORM UP!'s worm's-life story and its mobile runner), the first crews'
      // sheets and the old marks: 2.0 shows the works as they are now (works2/, artwork/*-poster-*).
      for (const d of ['works/lunai', 'works/liminal', 'works/wormup', 'public-archive']) rmSync(resolve(img, d), { recursive: true, force: true })
      for (const f of ['lunai-keyart.webp', 'liminal-keyart.webp', 'wormup-steam-keyart.webp']) rmSync(resolve(img, f), { force: true })
      for (const f of existsSync(resolve(img, 'artwork')) ? readdirSync(resolve(img, 'artwork')) : []) if (/^(lunai|liminal|wormup)-keyart-/.test(f)) rmSync(resolve(img, 'artwork', f), { force: true })
      for (const f of existsSync(resolve(img, 'brand')) ? readdirSync(resolve(img, 'brand')) : []) if (f.startsWith('eungarage_logo_')) rmSync(resolve(img, 'brand', f), { force: true })
      for (const f of existsSync(resolve(img, 'brand/v2')) ? readdirSync(resolve(img, 'brand/v2')) : []) if (f !== 'ribbon.svg') rmSync(resolve(img, 'brand/v2', f), { force: true })
      const v3 = resolve(img, 'brand/v3')
      const same: [string, string][] = [
        ['apple-touch-icon.png', 'apple-touch-icon-180.png'], ['assets/images/og-image.jpg', 'og-image-v3.jpg'],
        ['assets/images/favicon-48.png', 'icon-48.png'], ['assets/images/favicon.png', 'icon-512.png'],
        ['assets/images/icon-192.png', 'pwa-192.png'], ['assets/images/icon-512.png', 'pwa-512.png'], ['assets/images/icon-maskable-512.png', 'pwa-maskable-512.png'],
      ]
      for (const [to, from] of same) if (existsSync(resolve(out, to)) && existsSync(resolve(v3, from))) copyFileSync(resolve(v3, from), resolve(out, to))
      if (existsSync(resolve(out, 'manifest-v2.webmanifest'))) copyFileSync(resolve(out, 'manifest-v2.webmanifest'), resolve(out, 'manifest.webmanifest'))
    },
  }
}

export default defineConfig(({ mode }) => {
  // read by src/render/pages.ts while prerendering (the press page's logo files)
  process.env['EG_V2'] = mode === 'v2' ? '1' : ''
  return {
  appType: 'mpa',
  plugins: [siteShell(), prerender(), preloadWorld(), v2Shell(mode === 'v2'), pruneLegacy(mode === 'v2')],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    cssTarget: 'safari16',
    assetsInlineLimit: 2048,
    rollupOptions: { input: entries() },
    reportCompressedSize: true,
  },
  server: {
    port: 5173,
    // The local Supabase stand-in (supabase/local/server.mjs, `npm run db:local`)
    // on the dev server's own origin: .env.v2 points the site at /__supabase,
    // so a phone on the same Wi-Fi reaches it through the dev server too.
    // Production builds never use this (src/systems/backend.ts).
    proxy: {
      '/__supabase': {
        target: process.env['EG_LOCAL_SUPABASE'] ?? 'http://127.0.0.1:54330',
        xfwd: true,
        rewrite: (p) => p.replace(/^\/__supabase/, ''),
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if (!('writeHead' in res) || res.headersSent) return
            res.writeHead(503, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ code: 'offline', message: 'the local Supabase stand-in is not running (npm run db:local)' }))
          })
        },
      },
    },
  },
}
})
