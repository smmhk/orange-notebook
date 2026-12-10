import { handleReleaseCoaching } from '../server/release-coaching.ts'

export default {
  fetch(request: Request) {
    return handleReleaseCoaching(request,{
      GEMINI_API_KEY:process.env.ORANGE_V2_GEMINI_API_KEY,
      OPENAI_API_KEY:process.env.ORANGE_V2_OPENAI_API_KEY,
      ORANGE_V2_ORIGIN:process.env.ORANGE_V2_ORIGIN,
      ORANGE_V2_ACCESS_TOKEN:process.env.ORANGE_V2_ACCESS_TOKEN,
      ORANGE_V2_PROVIDER_BUDGET_CONFIRMED:process.env.ORANGE_V2_PROVIDER_BUDGET_CONFIRMED,
    })
  },
}
