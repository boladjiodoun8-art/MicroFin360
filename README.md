# MicroFin360

**La gestion complète de votre microfinance, au même endroit.**

MicroFin360 est un SaaS multi-institutions destiné aux institutions de microfinance d'Afrique francophone. Il vise à unifier le cycle opérationnel : clients, crédits, échéanciers, remboursements, caisse, impayés, recouvrement, rapports et administration.

> **État du dépôt :** fondation technique en construction. Ce dépôt ne constitue pas encore un logiciel prêt pour des opérations financières réelles. Les modules métier, contrôles de sécurité, tests et intégrations doivent être implémentés et validés avant un pilote.

## Architecture cible
- Frontend : Next.js, React, Tailwind CSS
- API : NestJS REST, versionnée sous `/api/v1`
- Données : PostgreSQL et Prisma
- Traitements asynchrones : Redis et BullMQ
- Documents : stockage objet S3-compatible
- Traçabilité : audit et Transactional Outbox

Voir [Architecture et feuille de route](docs/architecture.md) et [le guide de déploiement](docs/deployment.md). Le frontend de développement se lance avec `pnpm dev:web` ; configurer `API_INTERNAL_URL` pour relier le serveur Next.js à l'API.

## Principes non négociables
1. Isolation stricte des données par institution, imposée côté serveur.
2. Montants en Decimal/NUMERIC, jamais en flottants.
3. Aucune suppression silencieuse d'une opération financière : correction/annulation tracée.
4. Transactions atomiques, idempotence et protection contre les écritures concurrentes.
5. Séparation des fonctions selon les droits.
6. Permissions vérifiées par l'API, pas seulement par l'interface.
7. Environnements et secrets de production séparés.

Le produit est conçu pour plusieurs pays d'Afrique francophone : devise, fuseau horaire, formats, paramètres et règles doivent être configurables par institution. Les obligations réglementaires locales doivent être validées pays par pays avant commercialisation.
