# État de l'implémentation

Dernière mise à jour : 2026-12-29

## Réalisé dans cette branche
- Architecture fonctionnelle et technique, rôles, modules, règles et roadmap documentés.
- Monorepo pnpm et premier service API NestJS.
- Endpoint de santé API et endpoint de readiness qui vérifie PostgreSQL.
- Package Prisma et premier modèle de données : institutions, utilisateurs, agences, clients, produits de crédit, crédits, échéances, paiements, audit, notifications et outbox.
- PostgreSQL et Redis locaux via Docker Compose.
- Workflow GitHub Actions initial : validation Prisma et compilation API.

## À construire ensuite
- Migrations Prisma vérifiées et tests d'intégrité des relations tenant.
- Authentification, gestion des sessions et révocation.
- Guards tenant et RBAC côté API.
- Agences et clients : endpoints, DTO, validations, pagination et tests.
- Workflow crédit, échéanciers, paiements, caisse, impayés et recouvrement.
- Frontend Next.js/PWA, worker BullMQ, stockage objet, notifications et facturation SaaS.
- Tests automatisés approfondis, audit de sécurité et déploiement.

## Limites et sécurité
Le schéma initial est une base de travail, pas une preuve d'isolation multi-tenant. Les services devront appliquer le tenant issu de l'identité authentifiée, les tests A/B devront démontrer l'absence de fuite, et des contraintes de base de données complémentaires devront être évaluées.

**Le logiciel n'est pas prêt pour des données personnelles réelles ni des transactions financières.** Aucun calcul de crédit ou paiement réel n'est implémenté à ce stade. Les migrations, le build et les tests doivent réussir avant de poursuivre l'intégration métier.
