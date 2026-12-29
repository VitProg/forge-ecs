import type { HeadConfig, TransformContext } from 'vitepress'

const primaryOrigin = 'https://forge-ecs.vikbite.eu'
const siteName = 'ForgeECS'
const defaultDescription: Record<'en' | 'es' | 'ru', string> = {
  en: 'ForgeECS is a typed entity-component-system library for building game and simulation logic in TypeScript.',
  es: 'ForgeECS es una biblioteca ECS tipada para crear lógica de juegos y simulaciones en TypeScript.',
  ru: 'ForgeECS — типизированная ECS-библиотека для игровой логики и симуляций на TypeScript.',
}

function plainText(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function descriptionFor(context: TransformContext, language: 'en' | 'es' | 'ru'): string {
  const fromPageData = plainText(context.pageData.description || '')
  const fromFirstParagraph = plainText(context.content.match(/<p\b[^>]*>[\s\S]*?<\/p>/i)?.[0] ?? '')
  const candidate = fromPageData || fromFirstParagraph
  if (candidate && !/^(back to|volver a|назад к|contents|índice|оглавление)/i.test(candidate)) {
    return candidate.length > 170 ? `${candidate.slice(0, 167).trimEnd()}…` : candidate
  }
  return defaultDescription[language]
}

function routeFor(context: TransformContext): { language: 'en' | 'es' | 'ru'; routes: Record<'en' | 'es' | 'ru', string> } {
  const source = (context.pageData.relativePath || context.page || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.md$/i, '')
  const language = source.startsWith('es/') ? 'es' : source.startsWith('ru/') ? 'ru' : 'en'
  const localSource = language === 'en' && source.startsWith('en/') ? source.slice(3) :
    language === 'es' ? source.slice(3) : language === 'ru' ? source.slice(3) : source
  const pagePath = localSource === 'index' || localSource === '' ? '' : localSource.replace(/\/index$/, '')
  return {
    language,
    routes: {
      en: pagePath ? `/${pagePath}` : '/',
      es: pagePath ? `/es/${pagePath}` : '/es/',
      ru: pagePath ? `/ru/${pagePath}` : '/ru/',
    },
  }
}

const link = (attributes: Record<string, string>): HeadConfig => ['link', attributes]
const meta = (attributes: Record<string, string>): HeadConfig => ['meta', attributes]

export function brandSeoHead(context: TransformContext): HeadConfig[] {
  const { language, routes } = routeFor(context)
  const title = context.pageData.title || context.title || siteName
  const description = descriptionFor(context, language)
  const canonical = `${primaryOrigin}${routes[language]}`
  const image = `${primaryOrigin}/brand/og-image.png`
  const base = context.siteConfig.site.base.endsWith('/')
    ? context.siteConfig.site.base
    : `${context.siteConfig.site.base}/`
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareSourceCode',
    name: siteName,
    description,
    programmingLanguage: 'TypeScript',
    codeRepository: 'https://github.com/VitProg/forge-ecs',
    license: 'https://opensource.org/licenses/MIT',
    author: { '@type': 'Person', name: 'VitProg', url: 'https://github.com/VitProg' },
    url: canonical,
  }
  const tags: HeadConfig[] = [
    link({ rel: 'canonical', href: canonical }),
    link({ rel: 'icon', type: 'image/svg+xml', href: `${base}brand/favicon.svg` }),
    link({ rel: 'icon', type: 'image/png', sizes: '32x32', href: `${base}brand/favicon-32.png` }),
    link({ rel: 'shortcut icon', href: `${base}brand/favicon.ico` }),
    link({ rel: 'apple-touch-icon', sizes: '180x180', href: `${base}brand/apple-touch-icon.png` }),
    link({ rel: 'manifest', href: `${base}site.webmanifest` }),
    meta({ name: 'author', content: 'VitProg' }),
    meta({ name: 'theme-color', content: '#00382D' }),
    meta({ property: 'og:site_name', content: siteName }),
    meta({ property: 'og:type', content: 'website' }),
    meta({ property: 'og:title', content: title }),
    meta({ property: 'og:description', content: description }),
    meta({ property: 'og:url', content: canonical }),
    meta({ property: 'og:image', content: image }),
    meta({ property: 'og:image:width', content: '1200' }),
    meta({ property: 'og:image:height', content: '630' }),
    meta({ property: 'og:image:alt', content: `${siteName} icon on a dark green background` }),
    meta({ name: 'twitter:card', content: 'summary_large_image' }),
    meta({ name: 'twitter:title', content: title }),
    meta({ name: 'twitter:description', content: description }),
    meta({ name: 'twitter:image', content: image }),
    meta({ name: 'twitter:image:alt', content: `${siteName} icon on a dark green background` }),
    ['script', { type: 'application/ld+json' }, JSON.stringify(schema)],
  ]
  for (const locale of ['en', 'es', 'ru'] as const) {
    tags.push(link({ rel: 'alternate', hreflang: locale, href: `${primaryOrigin}${routes[locale]}` }))
  }
  tags.push(link({ rel: 'alternate', hreflang: 'x-default', href: `${primaryOrigin}${routes.en}` }))
  return tags
}
