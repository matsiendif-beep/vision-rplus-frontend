'use client';

import { Analytics } from '@vercel/analytics/next';

// Mesure d'audience Vercel (sans cookie). On retire la query string avant
// l'envoi : elle peut contenir des jetons (réinitialisation de mot de passe,
// vérification d'e-mail) qui n'ont rien à faire dans les statistiques.
export function VisitAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => ({ ...event, url: event.url.split('?')[0] })}
    />
  );
}
