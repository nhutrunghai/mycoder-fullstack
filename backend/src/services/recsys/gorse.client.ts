import env from '~/configs/env.config.js'

export type GorseItem = {
  ItemId: string
  IsHidden: boolean
  Categories: string[]
  Timestamp: string
  Labels?: Record<string, string>
  Comment?: string
}

export type GorseFeedback = {
  FeedbackType: string
  UserId: string
  ItemId: string
  Value: number
  Timestamp: string
}

class GorseClient {
  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), env.GORSE_TIMEOUT_MS)

    try {
      const response = await fetch(`${env.GORSE_API_URL.replace(/\/$/, '')}/api${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': env.GORSE_API_KEY,
          ...(init.headers || {})
        }
      })
      const text = await response.text()
      const payload = text ? JSON.parse(text) : null

      if (!response.ok) {
        const error = new Error(`Gorse request failed: ${response.status}`)
        Object.assign(error, { status: response.status, payload })
        throw error
      }

      return payload as T
    } finally {
      clearTimeout(timeout)
    }
  }

  private async run<T>(operation: () => Promise<T>): Promise<T | null> {
    if (!env.GORSE_ENABLED) return null

    try {
      return await operation()
    } catch (error) {
      throw error
    }
  }

  async upsertItem(item: GorseItem) {
    return this.run(() =>
      this.request('/item', {
        method: 'POST',
        body: JSON.stringify(item)
      })
    )
  }

  async putFeedback(feedback: GorseFeedback) {
    return this.run(() =>
      this.request('/feedback', {
        method: 'PUT',
        body: JSON.stringify([feedback])
      })
    )
  }

  async deleteFeedback(feedbackType: string, userId: string, itemId: string) {
    return this.run(() =>
      this.request(
        `/feedback/${encodeURIComponent(feedbackType)}/${encodeURIComponent(userId)}/${encodeURIComponent(itemId)}`,
        { method: 'DELETE' }
      )
    )
  }

  async recommend(userId: string, n: number) {
    return this.getIds(`/recommend/${encodeURIComponent(userId)}?n=${n}`)
  }

  async popular(n: number) {
    return this.getIds(`/non-personalized/popular?n=${n}`)
  }

  async latest(n: number) {
    return this.getIds(`/latest?n=${n}`)
  }

  async similar(itemId: string, n: number) {
    return this.getIds(`/item-to-item/behavior_neighbors/${encodeURIComponent(itemId)}?n=${n}`)
  }

  private async getIds(path: string): Promise<string[]> {
    const payload = await this.run(() => this.request<unknown>(path))
    if (!Array.isArray(payload)) return []

    return payload
      .map((item) =>
        typeof item === 'string' ? item : (item as { Id?: string; id?: string })?.Id || (item as { id?: string })?.id
      )
      .filter((item): item is string => Boolean(item))
  }
}

const gorseClient = new GorseClient()
export default gorseClient
