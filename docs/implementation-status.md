# État de l'implémentation

Dernière mise à jour : 2026-12-29

## Réalisé dans cette branche
- Monorepo pnpm, API NestJS, PostgreSQL/Redis via Docker Compose et package Prisma.
- Endpoints de santé API et de disponibilité de la base.
- Modèle de données initial : institutions, utilisateurs, agences, clients, produits de crédit, crédits, échéances, paiements, audit, notifications et outbox.
- Inscription d'une institution avec création atomique de son premier compte ADMIN.
- Connexion par e-mail/mot de passe avec hachage bcrypt et jeton JWT d'accès de 15 minutes.
- Route protégée de consultation du compte connecté.
- API clients : création, liste paginée/recherche et consultation individuelle.
- API agences : création, liste, consultation, modification et désactivation contrôlée ; accès réservé aux ADMIN/DIRECTOR.
- API utilisateurs : création avec mot de passe haché, liste, consultation, modification du rôle/statut/agence ; accès réservé aux ADMIN.
- API produits de crédit : création, liste, consultation et modification des paramètres (montants, taux annuel, durées, fréquence et méthode de calcul) ; désactivation contrôlée si des dossiers sont en cours.
- Première API de dossiers de crédit : création en brouillon, liste paginée, consultation avec échéancier/paiements, soumission, mise en analyse, approbation, refus et annulation motivée.
- Première interface Next.js responsive : connexion et inscription d'une institution via cookie HttpOnly, tableau de bord et liste des dossiers récents.
- CI étendue : validation Prisma, build API et build frontend ; vérification de la séparation du créateur de dossier et de l'approbateur lorsqu'un créateur est renseigné.
- Validation métier des plages de montants et de durées ; codes produits uniques par institution.
- Contrôle de rôles centralisé et exclusion du rôle SUPER_ADMIN des créations/modifications faites par une institution.
- Cloisonnement des clients par agence pour les profils non ADMIN/DIRECTOR ; le tenant et le rôle sont issus du compte vérifié en base.
- Le tenant des opérations clients provient du JWT vérifié ; le tenant envoyé par le navigateur n'est pas utilisé comme autorité.
- Chaque requête protégée revérifie en base que l'utilisateur et son institution sont toujours actifs ; la désactivation prend donc effet même avant l'expiration du JWT.
- Validation globale des DTO avec rejet des propriétés non autorisées.

## À construire ensuite
- Gestion des sessions longues, refresh tokens rotatifs et révocation.
- Tests automatisés unitaires, API et surtout tests d'isolation entre tenants A/B.
- Migrations Prisma vérifiées et contraintes relationnelles composites pour renforcer l'intégrité inter-tenant.
- Permissions/RBAC avancées et tests automatisés d'isolation tenant/agence.
- Moteur de calcul financier formalisé par produit, génération d'échéanciers, décaissement, remboursements, caisse et recouvrement.
- Compléter le frontend Next.js/PWA (écrans métiers et UX), worker BullMQ, stockage objet, notifications et facturation SaaS.
- Monitoring, sauvegardes, restauration, audit de sécurité et déploiement.

## Limites et sécurité
L'authentification, les contrôles de rôles et le filtrage tenant/agence sur l'API clients constituent une première tranche, pas une certification de sécurité. Le périmètre agence doit encore être étendu et testé sur tous les futurs modules ; les permissions métier fines et la séparation complète des fonctions restent à appliquer. Le jeton d'accès n'est pas accompagné d'un mécanisme de renouvellement/révocation.

**Ne pas utiliser ce logiciel avec des données personnelles réelles ni pour exécuter des transactions financières à ce stade.** Les migrations, le build, les tests multi-tenant et les contrôles de sécurité doivent être validés avant un pilote réel.
