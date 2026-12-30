# MicroFin360
La gestion complète de votre microfinance, au même endroit.

# GESTmFin360

GESTmFin360 est un SaaS multi-institutions destiné aux institutions de microfinance d'Afrique francophone. Il centralise la gestion des institutions, agences, utilisateurs, clients, crédits, caisse et activités de recouvrement.

> **État du projet :** version de développement avancée. Les compilations API/web, la validation Prisma et la construction du conteneur API passent sur la branche de développement. L'API déployée répond au contrôle de disponibilité et signale la base connectée. Cela ne vaut pas encore certification des parcours financiers réels ni validation complète du mode hors connexion. Ne pas utiliser pour tenir une comptabilité réglementaire ou effectuer un pilote financier sans recette métier et contrôle de sécurité.

## Architecture
- Frontend : Next.js
- API : NestJS REST sous `/api/v1`
- Données : PostgreSQL et Prisma
- Contrôles : authentification, rôles, séparation par institution et agence
- Mode hors connexion : PWA, collectes provisoires chiffrées localement et synchronisation idempotente à la reconnexion

## Principes de sécurité et de gestion
1. Isolation des données par institution, contrôlée côté serveur.
2. Montants financiers traités en Decimal/NUMERIC.
3. Aucune suppression silencieuse d'une opération financière : toute correction doit être tracée.
4. Transactions atomiques et clés d'idempotence pour les écritures financières prises en charge.
5. Permissions vérifiées par l'API, pas uniquement par l'interface.
6. Une collecte saisie hors connexion reste provisoire jusqu'à confirmation du serveur.
7. Les fonctionnalités non validées en conditions réelles ne doivent pas être considérées comme prêtes pour la production.

Voir [Architecture et feuille de route](docs/architecture.md) et [le guide de déploiement](docs/deployment.md).
