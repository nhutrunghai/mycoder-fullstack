const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

// Profile validators escape plain text before storage. Decode one level for React text nodes and inputs.
export function profileText(value) {
  return String(value ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => entities[entity])
}
