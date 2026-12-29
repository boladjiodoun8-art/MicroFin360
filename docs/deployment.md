# Déploiement MicroFin360

## Architecture de production

- **Web** : Next.js sur Vercel. Configurer le répertoire racine du projet Vercel sur `apps/web` et utiliser le gestionnaire pnpm du monorepo.
- **API** : NestJS dans un conteneur Docker sur un service Node persistant. Le Dockerfile est `apps/api/Dockerfile` et doit être construit depuis la racine du dépôt : `docker build -f apps/api/Dockerfile -t microfin360-api .`. Le conteneur écoute sur le port fourni par `PORT`, s'exécute avec l'utilisateur non privilégié `node` et expose un contrôle de vie sur `/api/v1/health`. L'API ne doit pas être déployée comme une fonction frontend Vercel.
- **Base** : PostgreSQL managé, sauvegardes automatiques et accès réseau restreint.
- **Redis / worker** : Redis managé et worker séparé lorsque les files BullMQ seront implémentées.
- **Fichiers** : stockage objet S3 compatible lorsque le module documents sera prêt.

## Variables d'environnement

### Vercel — application web

- `API_INTERNAL_URL` : URL HTTPS publique de l'API NestJS. Le nom est historique : les routes Next.js appellent l'API côté serveur.
- Ne pas exposer de secret avec le préfixe `NEXT_PUBLIC_`.

### API

- `DATABASE_URL` : chaîne de connexion PostgreSQL de production.
- `JWT_SECRET` : secret aléatoire long (au moins 32 caractères).
- `JWT_EXPIRES_IN` : durée du jeton d'accès.
- `NODE_ENV=production`
- `PORT` : port fourni par l'hébergeur.
- `CORS_ORIGIN` : origine(s) web autorisée(s) si des appels navigateur directs sont ajoutés.

Ne jamais copier les valeurs de développement dans la production ni committer les secrets.

## Conditions bloquantes avant toute donnée réelle

1. Formaliser et valider par institution les conventions de calcul : unité du taux annuel, base de jours, fréquence, dates d'échéance, arrondis, frais, différés et méthode d'amortissement.
2. Implémenter et tester décaissement, échéancier, allocation des paiements, annulation/correction, caisse et rapprochement.
3. Ajouter des migrations Prisma versionnées et vérifier une migration depuis une base vide puis une base contenant des données de test.
4. Ajouter les tests d'intégration et de sécurité : tenant A/B, périmètre agence, rôles, séparation des tâches, idempotence, concurrence et transactions atomiques.
5. Mettre en place les sauvegardes, la restauration testée, le monitoring, les alertes, les journaux et une procédure de rollback.
6. Réaliser un pilote avec des données fictives et faire valider les processus par une institution partenaire avant les données réelles.

## Déploiement progressif

1. Déployer la base PostgreSQL et appliquer les migrations validées.
2. Construire et déployer l'image API avec le Dockerfile fourni ; vérifier `/api/v1/health` (liveness) et `/api/v1/health/ready` (connexion réelle à PostgreSQL, HTTP 503 si la base est indisponible).
3. Configurer `API_INTERNAL_URL` dans Vercel puis déployer le frontend.
4. Tester inscription, connexion, création d'agence, clients et dossiers avec des comptes de test.
5. Déployer Redis et le worker quand les traitements asynchrones seront livrés.
6. Basculer en production seulement après validation des conditions bloquantes ci-dessus.

**État actuel :** la fondation API et le premier portail web compilent en CI. Un Dockerfile API et une vérification CI de l'image sont ajoutés. Les opérations financières complètes, les migrations de production et le worker ne sont pas encore livrés. Le projet ne doit pas encore recevoir de données financières réelles.
