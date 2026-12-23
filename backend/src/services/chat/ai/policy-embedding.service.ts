import settings from '~/services/admin/system-setting.service.js'
import { generateOpenAiEmbedding } from './embedding.service.js'

export async function generatePolicyEmbedding(text: string) {
  return generateOpenAiEmbedding(text, undefined, await settings.getOpenAiApiKey())
}
