// Aussi haut que l'écran : sinon le bas de page s'affiche dessous, puis saute quand la page arrive (0,27 mesuré par Google, « mauvais » dès 0,25).
export default function Loading() { return <main className="container section" aria-busy="true" style={{ minHeight: '100vh' }}><div className="skeleton" style={{ height: 420 }}/></main>; }
