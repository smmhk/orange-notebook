import type { Rating } from './learning'

const ratings = ['good', 'polish', 'retry'] as const
const text = { type: 'string' }
const score = { type: 'string', enum: ratings }
export const scenarioSchema = { type: 'object', properties: { scenario: text }, required: ['scenario'] }
export const coachingSchema = {
  type: 'object',
  properties: {
    meaning: score, naturalness: score, target: score, feedback: text, korean: text,
    alternative: text, uncertain: { type: 'boolean' },
  },
  required: ['meaning', 'naturalness', 'target', 'feedback', 'korean', 'alternative', 'uncertain'],
}

export type Coaching = {
  meaning: Rating
  naturalness: Rating
  target: Rating
  feedback: string
  korean: string
  alternative: string
  uncertain: boolean
}

export function isCoaching(value: unknown): value is Coaching {
  if (!value || typeof value !== 'object') return false
  const r = value as Record<string, unknown>
  return [r.meaning, r.naturalness, r.target].every(s => ratings.includes(s as Rating)) &&
    [r.feedback, r.korean, r.alternative].every(s => typeof s === 'string' && !!s.trim() && s.length <= 2000) &&
    typeof r.uncertain === 'boolean'
}

export function fallbackScenario(meaning: string) {
  return '친구와 일상 대화를 나눈다고 생각하고 다음 뜻을 영어로 전달해 보세요. ' + meaning
}
