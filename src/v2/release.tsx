import { createRoot } from 'react-dom/client'
import approvedQuiz from '../../docs/onv2-02/quiz-approved.json'
import browsing from '../../docs/onv2-02/release-groups.json'
import { StudyApp } from './StudyApp'
import { fixtureProgress, openFixtureDatabase } from './fixture-storage'
import { releaseDatabaseName } from './legacy-import'
import { validateRelease } from './learning'
import type { Catalog } from './learning'

export async function mountRelease(root: HTMLElement) {
  const catalog: Catalog = { groups:[], cards:approvedQuiz.filter(c=>c.approvedForQuiz)
    .map(card=>({...card,approval:'approved'})) }
  validateRelease(catalog)
  const db = await openFixtureDatabase(releaseDatabaseName)
  const saved = await fixtureProgress(db)
  // Runtime receives only the explicitly approved service cards.
  createRoot(root).render(<StudyApp variant="release" db={db} saved={saved} catalog={catalog}
    groups={browsing.groups} membership={browsing.membership} startingProgress={{}} />)
}
