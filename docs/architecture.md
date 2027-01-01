# MicroFin360 — Architecture et feuille de route

## Positionnement
**Promesse :** moins de tâches manuelles, moins d'erreurs, plus de contrôle sur le portefeuille.
Cycle : prospection → inscription → demande → analyse → validation → décaissement → échéancier → remboursement → relance → clôture.

## Rôles
- `SUPER_ADMIN` : administration de la plateforme ; accès aux données d'une institution uniquement avec droits explicites.
- `ADMIN` : configuration de l'institution, utilisateurs, agences, produits, notifications et rapports.
- `DIRECTOR` : pilotage global et validations autorisées.
- `BRANCH_MANAGER` : gestion de son agence selon son périmètre.
- `CREDIT_AGENT` : clients, demandes, analyse et recouvrement attribué ; pas d'auto-approbation.
- `CASHIER` : caisse, encaissements, décaissements autorisés, dépenses, ouverture et clôture.

## Modules cibles
Authentification et sessions ; institutions/tenants ; utilisateurs, rôles et permissions ; agences ; clients et documents ; produits de crédit ; crédits ; échéanciers ; remboursements ; caisse ; impayés ; recouvrement et tâches ; notifications et automatisations ; rapports et analytics ; paramètres ; audit ; facturation SaaS ; supervision.

## Règles financières
- Un crédit ne peut être décaissé que s'il est approuvé.
- Un échéancier valide doit exister avant le décaissement lorsque le produit l'exige.
- Calculs côté serveur avec arithmétique décimale.
- Un paiement partiel conserve le solde restant.
- Pas de dépassement du solde autorisé sauf règle explicite et paramétrée.
- Un retard est déterminé par une échéance dépassée avec un solde dû.
- Les opérations critiques sont atomiques et auditées.
- Les paiements acceptent une clé d'idempotence ; les écritures concurrentes sont contrôlées.
- Les règles d'affectation des paiements et de calcul des intérêts doivent être formalisées par produit et validées avant usage réel.

## Multi-tenant
PostgreSQL partagé avec identifiant tenant sur les données opérationnelles. Le tenant doit être résolu depuis une identité authentifiée et une appartenance vérifiée, jamais accepté comme vérité depuis le corps de requête. Les requêtes, contraintes, jobs, exports, fichiers et caches doivent respecter ce périmètre. Ajouter des tests négatifs inter-tenant et envisager Row-Level Security en défense complémentaire.

## Architecture cible
```
apps/
  web/       Next.js
  api/       NestJS REST
  worker/    BullMQ
packages/
  database/  Prisma schema + migrations
  auth/
  permissions/
  business-rules/
  notifications/
  shared/
  ui/
docs/
docker/
tests/
```

## API
Préfixe : `/api/v1`. Groupes prévus : `auth`, `tenants`, `users`, `branches`, `clients`, `credit-products`, `credits`, `installments`, `payments`, `cash`, `overdues`, `collections`, `notifications`, `automation`, `analytics`, `reports`, `settings`, `billing`, `audit`.

## Séquence de livraison
1. Fondations, base, authentification, tenant, rôles.
2. Agences et clients.
3. Produits et workflow crédit.
4. Échéanciers, remboursements et idempotence.
5. Caisse, sessions et clôture.
6. Impayés, recouvrement et tâches.
7. Tableau de bord, rapports et analytics.
8. Notifications, automatisations et outbox.
9. Paramètres et permissions avancées.
10. Facturation SaaS et administration.
11. Tests de sécurité, performance, sauvegarde/restauration et observabilité.
12. Pilote réel contrôlé, corrections et préparation production.

## Tests bloquants avant production
Isolation tenant A/B ; authentification, sessions, RBAC et séparation des fonctions ; calculs Decimal, génération d'échéancier, paiements partiels/complets ; annulation/correction, idempotence et concurrence ; caisse et écarts, détection des impayés ; parcours crédit de bout en bout ; sauvegarde/restauration ; contrôle d'accès aux documents et exports.

## Afrique francophone multi-pays
Ne pas coder une devise ou un pays en dur. Prévoir devise ISO 4217 par institution, fuseau horaire, formats de dates et numéros, langues et paramètres de reçus. Taux, taxes, règles de crédit, KYC/AML, conservation des données et obligations réglementaires doivent être configurables après validation pays par pays. Aucun paramétrage générique ne vaut conformité réglementaire.

## Mise en production
CI/CD, migrations contrôlées, secrets hors dépôt, TLS, sauvegardes vérifiées, monitoring API/DB/worker, journalisation structurée, alertes, gestion d'incident, rollback, documentation d'exploitation et pilote métier signé. Aucun environnement de production ne doit recevoir des données personnelles réelles avant validation de la sécurité et des obligations applicables.
