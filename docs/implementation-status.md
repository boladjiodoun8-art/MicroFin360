# État de l'implémentation — GESTmFin360

Dernière mise à jour : 2026-12-30

## Socle technique et déploiement vérifiés

- Monorepo pnpm avec API NestJS, interface Next.js et schéma Prisma/PostgreSQL.
- Validation CI du schéma Prisma, compilation API, compilation web et construction du conteneur API.
- API déployée sur Railway ; endpoint `/api/v1/health/ready` vérifié publiquement en HTTP 200 avec PostgreSQL connecté.
- Migrations Prisma appliquées et contrôlées sur la base connectée.
- Portail Vercel : l'accès de l'intégration de déploiement est actuellement refusé (403) ; la dernière version web en ligne n'est donc pas certifiée par ce contrôle.
- PR de livraison encore en brouillon ; ne pas fusionner ni déclarer la livraison finale avant les validations web et métier restantes.

## Fonctionnalités implémentées dans le dépôt

- Inscription et connexion d'une institution, comptes et rôles séparés.
- Administration plateforme `SUPER_ADMIN` avec libellé visible « ADMIN GESTmFin360 » ; administration institutionnelle séparée.
- Gestion des institutions, agences, collaborateurs, invitations et affectations à une ou plusieurs agences.
- Gestion des clients, recherche, périmètres par institution/agence et affectation à un chargé de crédit.
- Gestion des produits et dossiers de crédit : création, analyse, décision et suivi des statuts.
- Gestion de caisse, sessions de caisse, mouvements, décaissements autorisés et remboursements.
- Calculs monétaires côté serveur avec Decimal, remboursements partiels et allocation validée : frais, intérêts, puis capital.
- Parcours « Ma journée » : visites/échéances, collectes terrain, reçus, bordereaux de remise, réception caisse et suivi des écarts.
- Une remise dont le montant diffère du bordereau est mise en litige ; aucun remboursement n'est comptabilisé tant que l'écart n'est pas résolu.
- Corrections de collecte avec motif et historique conservé.
- Idempotence des collectes et de la réception des remises pour limiter les doubles écritures lors des reprises réseau.
- Premier socle PWA/offline : page de repli, bannière hors connexion, stockage local chiffré des collectes terrain en attente et synchronisation au retour du réseau.
- L'interface précise qu'une collecte hors ligne reste provisoire jusqu'à confirmation serveur.

## Limites fonctionnelles à traiter avant une exploitation complète

- Le mode hors ligne ne couvre pas encore toutes les fonctions ni un instantané complet des données de travail par rôle. Les opérations de caisse, corrections, décaissements et validations restent en ligne.
- Les collectes hors ligne sont stockées localement par utilisateur/institution ; il reste à renforcer les tests de changement d'utilisateur, perte de clé, conflit, reprise et synchronisation répétée.
- Les échéanciers et conventions de calcul doivent être formalisés par produit et validés avec chaque institution avant usage financier réel.
- Le rôle TONTINIER est défini, mais le module métier tontine (cycles, cotisations, retards, sorties, règles de répartition) n'est pas encore construit ; ces règles nécessitent validation métier.
- Les exports Excel complets et vérifiés ne sont pas encore livrés.
- L'assistant IA par rôle doit encore être testé en conditions réelles avec preuve stricte du cloisonnement des données.
- Les tests automatisés unitaires, API, parcours de bout en bout, isolation tenant A/B, isolation agence, rôles, idempotence, concurrence et synchronisation offline restent insuffisants.
- Les sessions longues, refresh tokens rotatifs, révocation et gestion avancée des appareils restent à implémenter.
- Sauvegarde/restauration testée, monitoring, alertes, procédure de rollback, audit de sécurité et pilote métier restent à valider.
- Le déploiement web Vercel et la navigation réelle sur le portail doivent être vérifiés dès que l'accès au projet est rétabli.

## Sécurité et conditions d'utilisation

L'API applique des contrôles d'authentification, de rôles et de périmètre tenant/agence sur les routes implémentées. Les contraintes relationnelles composites renforcent l'isolation. Ces éléments ne constituent pas une certification de sécurité et ne remplacent pas les tests négatifs et l'audit.

Le chiffrement IndexedDB protège les données locales au repos, mais ne protège pas contre un script malveillant exécuté dans la même origine. Les données financières en attente ne sont jamais considérées comme comptabilisées avant validation du serveur.

**Ne pas utiliser le logiciel pour des transactions réelles ni y charger des données personnelles sensibles avant la validation des parcours financiers, des tests de sécurité multi-tenant/agence, de la sauvegarde/restauration, du déploiement web et d'un pilote contrôlé avec données fictives.**
