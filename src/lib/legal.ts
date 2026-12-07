// ============================================================
//  VISION R+ — Informations juridiques (source unique)
//  Toutes les pages /legal/* lisent ces valeurs.
//  ⚠️ Si vous modifiez le CONTENU des conditions (pas seulement
//  l'identité), changez LEGAL_VERSION ici ET dans le backend
//  (src/legal/legal-version.ts) : les utilisateurs devront
//  accepter la nouvelle version.
// ============================================================

export const LEGAL_VERSION      = '2026-11-25';
export const LEGAL_VERSION_LABEL = '25 novembre 2026';

export const PUBLISHER = {
  name:      'Arnaud Frédéric MOUSSOUNDA MATSIENDI',
  // Nom légal : la mention « EI » doit suivre le nom sur tous les documents (loi du 14 février 2022)
  legalName: 'Arnaud Frédéric MOUSSOUNDA MATSIENDI EI',
  status:    'Entrepreneur individuel',
  regime:    'micro-entreprise',
  siren:     '133 640 391',
  // SIRET : à indiquer une fois confirmé par l'avis de situation INSEE (ex. '133 640 391 00016')
  siret:     null as string | null,
  ape:       '5829C (édition de logiciels applicatifs)',
  // Registre : à indiquer une fois l'inscription confirmée par le greffe (ex. 'RCS Toulouse 133 640 391')
  registry:  null as string | null,
  address:   '11 rue des Fauvettes, 31700 Beauzelle, France',
  phone:     '07 46 43 57 82',
  phoneIntl: '+33746435782',
  email:     'contact@visionrplus.com',
  site:      'https://www.visionrplus.com',
  // Tribunaux compétents (domicile de l'éditeur : Haute-Garonne)
  court:     'tribunaux du ressort de la cour d\'appel de Toulouse',
};

export const siretLabel = () =>
  [
    PUBLISHER.siret ? `SIRET ${PUBLISHER.siret}` : `SIREN ${PUBLISHER.siren}`,
    `code APE ${PUBLISHER.ape}`,
    PUBLISHER.registry ?? 'inscription au Registre national des entreprises en cours',
  ].join(' — ');

export const PLANS = {
  free:    { name: 'Gratuit', eur: 0,  xaf: 0,      companies: 1,  entries: 10 },
  pro:     { name: 'Pro',     eur: 29, xaf: 19_000, companies: 3,  entries: Infinity },
  cabinet: { name: 'Cabinet', eur: 79, xaf: 52_000, companies: 10, entries: Infinity },
  cabinetExtra: { eur: 5, xaf: 3_000 },
  trialDays: 14,
  dataExportDays: 90,
};

// Phase de lancement : les paiements ne sont pas encore ouverts. Les prix sont
// masqués sur le site et dans l'application, et chaque compte Gratuit a les
// limites de la formule Pro jusqu'à la date de fin (même date côté serveur :
// DEFAULT_FOUNDER_ACCESS_UNTIL dans common/plan/plan-limits.service.ts).
// Passer founderAccess à false réaffiche les prix et les boutons de paiement.
export const LAUNCH = {
  founderAccess: new Date() < new Date('2027-04-01T00:00:00Z'),
  untilLabel:    '31 mars 2027',
};

export const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;
