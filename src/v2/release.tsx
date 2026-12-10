import { createRoot } from 'react-dom/client'
import learning from './catalog/learning-catalog.json'
import { assessmentIds, counts } from './catalog/catalog-manifest.json'
import { StudyApp } from './StudyApp'
import { fixtureProgress, openFixtureDatabase } from './fixture-storage'
import { releaseDatabaseName } from './legacy-import'
import { canStudy, validateRelease } from './learning'
import type { Card, Catalog } from './learning'

export async function mountRelease(root: HTMLElement) {
  const cards = learning.cards as Card[]
  const byId = new Map(cards.map(card=>[card.id,card]))
  if (byId.size !== counts.learning || cards.length !== byId.size || !cards.every(card=>canStudy(card))) {
    throw new Error('Invalid learning catalog')
  }
  const assessmentCards = assessmentIds.map(id=>{
    const card = byId.get(id)
    if (!card) throw new Error('Missing approved assessment card')
    return card
  })
  const catalog: Catalog = {groups:[], cards}
  const assessmentCatalog: Catalog = {groups:[], cards:assessmentCards}
  validateRelease(assessmentCatalog)
  if (assessmentCards.length !== counts.assessment ||
      cards.filter(card=>!card.studyOnly).length !== assessmentCards.length) throw new Error('Invalid assessment scope')

  const db = await openFixtureDatabase(releaseDatabaseName)
  const saved = await fixtureProgress(db)
  createRoot(root).render(<StudyApp variant="release" db={db} saved={saved} catalog={catalog} assessmentCatalog={assessmentCatalog}
    groups={learning.groups} membership={learning.membership} startingProgress={{}} />)
}
