import type { Metadata } from 'next';
import Link from 'next/link';
import { DocTitle, H2, P, UL } from '../_components';

export const metadata: Metadata = {
  title: 'Sécurité et réversibilité des données — Vision R+',
  description: 'Comment Vision R+ protège les dossiers comptables des cabinets et des entreprises, et comment récupérer toutes vos données.',
};

export default function SecuritePage() {
  return (
    <>
      <DocTitle version={false}>Sécurité et réversibilité de vos données</DocTitle>

      <P>
        Un cabinet qui confie les dossiers de ses clients à un logiciel en ligne doit savoir trois choses : qui peut voir les
        données, comment elles sont protégées, et comment les récupérer. Voici nos engagements.
      </P>

      <H2 id="acces">1. Qui peut voir un dossier</H2>
      <UL>
        <li>chaque dossier (entreprise) n&apos;est accessible qu&apos;à son titulaire et aux personnes qu&apos;il a invitées ;</li>
        <li>trois rôles : <b>administrateur</b> (tout, y compris inviter), <b>comptable</b> (saisie, imports, états, déclarations) et <b>lecture seule</b> (consulter et exporter, sans rien modifier) ;</li>
        <li>une invitation doit être acceptée par la personne depuis son propre compte : personne ne partage de mot de passe ;</li>
        <li>le titulaire peut retirer un accès à tout moment, dans Paramètres → Collaborateurs.</li>
      </UL>

      <H2 id="protection">2. Comment les données sont protégées</H2>
      <UL>
        <li>tous les échanges sont chiffrés (HTTPS) ;</li>
        <li>les mots de passe sont stockés avec l&apos;algorithme argon2, jamais en clair ; un mot de passe oublié se réinitialise par un lien personnel valable une heure ;</li>
        <li>les tentatives de connexion répétées sont limitées et les comptes visés sont bloqués temporairement ;</li>
        <li>l&apos;application et la base de données sont hébergées chez Railway, sur des serveurs situés en Europe de l&apos;Ouest ;</li>
        <li>vos données comptables ne sont <b>jamais revendues</b> ni utilisées pour de la publicité.</li>
      </UL>

      <H2 id="reversibilite">3. Vos données restent à vous</H2>
      <UL>
        <li><b>export complet à tout moment</b>, en un seul fichier Excel : écritures, plan comptable, tiers, immobilisations, amortissements, banque et budgets (Paramètres → Compte et données) ;</li>
        <li>exports des états (bilan, compte de résultat, analyse) en PDF et Excel, DSF SYSCOHADA en Excel, fichier des écritures comptables (FEC) pour le PCG ;</li>
        <li>en cas d&apos;arrêt du service, chaque utilisateur sera prévenu au moins 60 jours à l&apos;avance pour récupérer ses données ;</li>
        <li>vous pouvez fermer votre compte vous-même ; vos données sont alors supprimées selon notre <Link href="/legal/confidentialite" className="underline">politique de confidentialité</Link>.</li>
      </UL>

      <H2 id="contact">4. Une question</H2>
      <P>
        Écrivez-nous à <a href="mailto:contact@visionrplus.com" className="underline">contact@visionrplus.com</a>. Pour un cabinet,
        nous pouvons répondre à un questionnaire de sécurité ou en parler lors d&apos;une démonstration.
      </P>
    </>
  );
}
