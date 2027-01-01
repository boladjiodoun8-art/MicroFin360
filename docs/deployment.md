# Déploiement GESTmFin360

## Architecture

- **Portail web** : Next.js sur Vercel, répertoire racine `apps/web`.
- **API** : NestJS dans un conteneur Docker sur Railway. Construire depuis la racine du dépôt avec `docker build -f apps/api/Dockerfile -t gestmfin360-api .`.
- **Base** : PostgreSQL managé, migrations Prisma versionnées.
- **Mode hors connexion** : PWA ; seules les collectes terrain sont prévues en saisie différée, avec chiffrement local et synchronisation idempotente.

## Variables d'environnement

### Portail web (Vercel)

- `API_INTERNAL_URL` : URL HTTPS de l'API NestJS.
- Ne jamais exposer de secret avec le préfixe `NEXT_PUBLIC_`.

### API (Railway)

- `DATABASE_URL` : chaîne de connexion PostgreSQL.
- `JWT_SECRET` : secret aléatoire d'au moins 32 caractères.
- `JWT_EXPIRES_IN` : durée du jeton d'accès.
- `NODE_ENV=production`
- `PORT` : port fourni par l'hébergeur.
- `PLATFORM_ADMIN_EMAIL` et `PLATFORM_ADMIN_PASSWORD_HASH` : configuration sécurisée du compte propriétaire de plateforme, si utilisée.

Ne jamais committer les secrets ni copier les valeurs de développement en production.

## Fonctionnalités présentes dans la branche de développement

- Authentification, invitations, rôles et périmètres institution/agence.
- Console de plateforme et gestion des institutions, agences et collaborateurs.
- Clients, produits de crédit et dossiers de crédit.
- Sessions de caisse, mouvements, décaissements autorisés et remboursements.
- Collectes terrain, reçus, remises en caisse, litiges et corrections auditées.
- Idempotence sur les écritures de paiement et de collecte terrain.
- Assistant IA avec contexte limité au rôle.
- PWA et file locale chiffrée pour les collectes terrain ; une collecte hors connexion reste provisoire jusqu'à confirmation du serveur.
- Export de synthèse compatible Excel au format SpreadsheetML (ce n'est pas encore un fichier natif XLSX).

## Vérifications déjà effectuées

- Une exécution antérieure de la CI GitHub a réussi : validation Prisma, compilation API/web et construction de l'image API.
- Les tests API couvrent notamment les autorisations, l'isolation institution/portefeuille, l'idempotence, les remboursements partiels, le refus des dépassements, les écarts de remise et les corrections auditées.
- Le script de tests API est relié au workflow CI. Le commit `f8635a85e031c33bc917496b9abd5b012ca92da7` a été validé par les exécutions GitHub Actions `53175775960` (push) et `53175780219` (pull request). Le job `validate` a réussi, notamment les étapes de validation Prisma, compilation API, tests API de sécurité, build web et construction du conteneur API.
- API Railway : déploiement réussi sur le commit de la branche.
- Contrôle public de disponibilité : `GET /api/v1/health/ready` répond HTTP 200 et confirme PostgreSQL connecté.
- Contrôle d'accès : `GET /api/v1/auth/me` sans session répond HTTP 401.

Ces contrôles prouvent la disponibilité de l'API et deux comportements précis. Ils ne remplacent pas une recette fonctionnelle de tous les parcours.

## Points restant à valider avant exploitation financière

1. Déployer et vérifier le portail web Vercel sur le commit de livraison.
2. Exécuter les parcours complets avec des comptes de test pour chaque rôle et plusieurs institutions.
3. Tester les paiements, décaissements, remises, clôtures de caisse, corrections et conflits concurrents avec une base de test.
4. Finaliser les conventions de calcul et le moteur d'échéancier par produit : taux, base de jours, fréquence, dates, arrondis, frais et différés.
5. Définir les règles métier de la tontine avec l'institution avant de développer ses cycles, cotisations et distributions.
6. Finaliser le cycle d'abonnement SaaS et son moyen de paiement avant d'activer la facturation.
7. Tester le mode hors connexion sur appareil partagé, changement d'utilisateur, perte de clé, doublons et conflits.
8. Configurer et tester sauvegardes/restauration, alertes, surveillance, gestion d'incident et rollback.
9. Faire valider les processus et la conformité applicables dans chaque pays avant toute donnée financière réelle.

## Déploiement progressif

1. Vérifier les variables d'environnement et appliquer les migrations validées.
2. Déployer l'API et contrôler `/api/v1/health` ainsi que `/api/v1/health/ready`.
3. Déployer le portail web avec `API_INTERNAL_URL` correctement configurée.
4. Recetter inscription, connexion, invitations, rôles, agences, clients, crédits et opérations de caisse avec des données fictives.
5. Réaliser les tests de sécurité, sauvegarde/restauration et synchronisation hors connexion.
6. N'autoriser un pilote financier qu'après validation écrite des contrôles techniques et métier.

**Statut :** fondation SaaS avancée et API déployée ; livraison du portail web et recette de production encore nécessaires. Ne pas utiliser cette version pour tenir une comptabilité réglementaire ou gérer des fonds réels avant validation complète.
