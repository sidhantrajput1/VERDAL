import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function SEO({ title, description, image, structuredData }) {
  const location = useLocation()
  const siteUrl = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '')
  const canonical = `${siteUrl}${location.pathname}`

  useEffect(() => {
    document.title = title
    const setMeta = (selector, attribute, value) => {
      if (!value) return
      let element = document.head.querySelector(selector)
      if (!element) {
        element = document.createElement('meta')
        document.head.appendChild(element)
      }
      element.setAttribute(attribute, value)
    }
    setMeta('meta[name="description"]', 'content', description)
    setMeta('meta[property="og:title"]', 'content', title)
    setMeta('meta[property="og:description"]', 'content', description)
    setMeta('meta[property="og:url"]', 'content', canonical)
    setMeta('meta[property="og:image"]', 'content', image)
    let canonicalLink = document.head.querySelector('link[rel="canonical"]')
    if (!canonicalLink) {
      canonicalLink = document.createElement('link')
      canonicalLink.rel = 'canonical'
      document.head.appendChild(canonicalLink)
    }
    canonicalLink.href = canonical
    let jsonLd = document.head.querySelector('#verdel-json-ld')
    if (structuredData) {
      if (!jsonLd) {
        jsonLd = document.createElement('script')
        jsonLd.id = 'verdel-json-ld'
        jsonLd.type = 'application/ld+json'
        document.head.appendChild(jsonLd)
      }
      jsonLd.textContent = JSON.stringify(structuredData)
    } else {
      jsonLd?.remove()
    }
    return () => {
      document.head.querySelector('#verdel-json-ld')?.remove()
    }
  }, [title, description, image, canonical, structuredData])

  return null
}
