// Quill HTML for read-only public descriptions. Construct a fresh tree so only
// explicitly supported elements and tag-specific attributes reach v-html.
const tags = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'SUB', 'SUP', 'BLOCKQUOTE', 'PRE', 'CODE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'OL', 'UL', 'LI', 'A', 'IMG', 'SPAN'])
const quillClass = /^(?:ql-align-(?:center|right|justify)|ql-direction-rtl|ql-indent-[1-8]|ql-size-(?:small|large|huge)|ql-font-(?:serif|monospace)|ql-syntax)$/

function safeUrl(value, image = false) {
  if (!value?.trim()) return ''
  try {
    const url = new URL(value.trim(), window.location.origin)
    const schemes = image ? ['http:', 'https:'] : ['http:', 'https:', 'mailto:', 'tel:']
    return schemes.includes(url.protocol) ? url.href : ''
  } catch { return '' }
}

export function publicRichText(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  const source = new DOMParser().parseFromString(value, 'text/html')
  const output = document.createElement('div')
  function append(node, parent) {
    if (node.nodeType === Node.TEXT_NODE) { parent.appendChild(document.createTextNode(node.textContent)); return }
    if (node.nodeType !== Node.ELEMENT_NODE || !tags.has(node.tagName)) return
    const clean = document.createElement(node.tagName.toLowerCase())
    const classes = [...node.classList].filter(name => quillClass.test(name))
    if (classes.length) clean.className = classes.join(' ')
    if (node.tagName === 'A') {
      const href = safeUrl(node.getAttribute('href'))
      if (href) {
        clean.setAttribute('href', href)
        if (/^https?:/.test(href) && new URL(href).origin !== window.location.origin) {
          clean.setAttribute('target', '_blank')
          clean.setAttribute('rel', 'noopener noreferrer')
        }
      }
      if (node.hasAttribute('title')) clean.setAttribute('title', node.getAttribute('title'))
    }
    if (node.tagName === 'IMG') {
      const src = safeUrl(node.getAttribute('src'), true)
      if (!src) return
      clean.setAttribute('src', src)
      for (const name of ['alt', 'title']) if (node.hasAttribute(name)) clean.setAttribute(name, node.getAttribute(name))
      for (const name of ['width', 'height']) {
        const size = node.getAttribute(name)
        if (/^[1-9]\d{0,3}$/.test(size || '')) clean.setAttribute(name, size)
      }
      clean.setAttribute('loading', 'lazy')
    }
    if (node.tagName === 'LI' && ['bullet', 'ordered', 'checked', 'unchecked'].includes(node.getAttribute('data-list'))) clean.setAttribute('data-list', node.getAttribute('data-list'))
    for (const child of node.childNodes) append(child, clean)
    parent.appendChild(clean)
  }
  for (const node of source.body.childNodes) append(node, output)
  return output.textContent.replace(/\u200b/g, '').trim() || output.querySelector('img') ? output.innerHTML : ''
}
