-- ============================================================================
-- FSE — Comptes du site : base de données Supabase
-- À exécuter dans Supabase : menu de gauche « SQL Editor » → « New query » →
-- coller tout ce fichier → bouton « Run ».
-- Le script peut être relancé sans danger (il ne recrée pas ce qui existe déjà).
--
-- Connexion Discord : le site utilise le fournisseur OIDC personnalisé de Supabase Auth
-- « custom:discord » (émetteur https://discord.com, droits « openid », « identify » et
-- « guilds.members.read » seulement, sans droit « email », email_optional activé),
-- créé avec POST /auth/v1/admin/custom-providers.
-- Un compte créé avec Discord n'a donc pas d'adresse e-mail au départ : la personne ajoute
-- la sienne dans « Mon compte » (Edge Function moderation, action « ajouter_email »).
-- ============================================================================

-- 1) Les fiches officielles « Nos membres » et leur identifiant Discord.
--    Un identifiant Discord = une fiche (un compte = un membre).
--    L'identifiant Discord peut rester vide (null) tant que la fiche n'est pas reliée à un compte Discord.
create table if not exists public.fiches_officielles (
    fiche      text primary key,
    discord_id text unique
);
alter table public.fiches_officielles alter column discord_id drop not null;

insert into public.fiches_officielles (fiche, discord_id) values
    ('TryptoBuball',        '1421101019537866762'),
    ('Lay',                 '1170840004600266833'),
    ('Tom C.',              '365124713623846913'),
    ('Farès',               '1317895820414029895'),
    ('Manfoo',              '327414679213441037'),
    ('nyxy.doll',           '851878644799373332'),
    ('TheRealSpaghetti824', '1167876821208006748'),
    ('Ur lover R.zd X0',    '1017167151905378415'),
    ('Xaltoy',              '1470175498045886586'),
    ('Farmer',              null)
on conflict (fiche) do update set discord_id = coalesce(excluded.discord_id, fiches_officielles.discord_id);

-- Nettoyage ponctuel sur une base existante : Clem a quitté le Bureau et la FSE, sa fiche est retirée
-- (le profil relié est détaché automatiquement). À exécuter une fois dans le SQL Editor :
-- delete from public.fiches_officielles where fiche = 'Clem' and discord_id = '1566579627848245269';

-- 2) Profil public : une ligne par compte, créée automatiquement à l'inscription.
create table if not exists public.profils (
    id      uuid primary key references auth.users(id) on delete cascade,
    nom     text not null check (char_length(nom) between 2 and 30),
    bio     text not null default '' check (char_length(bio) <= 400),
    fiche   text unique references public.fiches_officielles(fiche) on delete set null,
    cree_le timestamptz not null default now()
);

-- Mêmes limites que le site, côté base : même un appel direct à l'API ne peut pas les dépasser.
alter table public.profils drop constraint if exists profils_nom_longueur;
alter table public.profils add constraint profils_nom_longueur check (char_length(nom) between 2 and 30);
alter table public.profils drop constraint if exists profils_bio_longueur;
alter table public.profils add constraint profils_bio_longueur check (char_length(bio) <= 400);

-- Photo de profil : adresse publique de l'image dans le bucket Storage « avatars » (section 18), ou null.
-- Seules les adresses https sont acceptées.
alter table public.profils add column if not exists avatar_url text;
alter table public.profils drop constraint if exists profils_avatar_url_valide;
alter table public.profils add constraint profils_avatar_url_valide
    check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 500));

-- 3) Partie privée du compte : rôle sur le site, permissions en plus, lien Discord, rôles Discord lus.
--    Rôles possibles : visiteur (compte sans rôle du parti : visiteurs et sympathisants), membre (membre
--    lambda du parti), bureau (Bureau de la FSE), depute (député SEC),
--    president (président du groupe SEC : droits d'un député, plus l'agenda et les sondages),
--    moderateur (gère le site).
--    Permissions possibles (colonne permissions, cochées à la main par le modérateur en plus du rôle) :
--    agenda (gérer l'agenda), sondages (gérer les sondages), annonces (publier et épingler des annonces),
--    moderation (pouvoirs du modérateur : comptes, journal, modération des annonces).
--    role_discord ne contient que les rôles donnés par Discord (visiteur, membre, bureau, depute, moderateur) :
--    le rôle « president » et les permissions sont choisis à la main par le modérateur.
--    Un nouveau compte est « visiteur » par défaut ; il devient « membre » (ou plus) quand Discord
--    lui donne un des rôles du parti configurés dans l'Edge Function sync-discord.
--    Aucune écriture directe depuis le site : seuls les modérateurs (fonctions serveur)
--    et les Edge Functions (clé secrète) modifient ces valeurs.
create table if not exists public.roles_site (
    user_id           uuid primary key references auth.users(id) on delete cascade,
    role              text not null default 'visiteur' check (role in ('visiteur', 'membre', 'bureau', 'depute', 'president', 'moderateur')),
    permissions       text[] not null default '{}' check (permissions <@ array['agenda', 'sondages', 'annonces', 'moderation']::text[]),
    role_manuel       boolean not null default false,
    role_discord      text check (role_discord in ('visiteur', 'membre', 'bureau', 'depute', 'moderateur')),
    discord_id        text unique,
    discord_nom       text,
    discord_roles     text[] not null default '{}',
    discord_roles_lus boolean not null default false,
    maj_le            timestamptz not null default now()
);

-- Met à jour la règle des rôles si la table existait déjà (ajout des rôles « visiteur », « bureau » et « president »).
alter table public.roles_site alter column role set default 'visiteur';
alter table public.roles_site drop constraint if exists roles_site_role_check;
alter table public.roles_site add constraint roles_site_role_check
    check (role in ('visiteur', 'membre', 'bureau', 'depute', 'president', 'moderateur'));
alter table public.roles_site drop constraint if exists roles_site_role_discord_check;
alter table public.roles_site add constraint roles_site_role_discord_check
    check (role_discord in ('visiteur', 'membre', 'bureau', 'depute', 'moderateur'));
-- Permissions accordées à la main par le modérateur, en plus des droits du rôle.
alter table public.roles_site add column if not exists permissions text[] not null default '{}';
alter table public.roles_site drop constraint if exists roles_site_permissions_check;
alter table public.roles_site add constraint roles_site_permissions_check
    check (permissions <@ array['agenda', 'sondages', 'annonces', 'moderation']::text[]);

-- 4) Annonces du groupe (publiées par les membres du bureau, les députés, le président du groupe SEC,
--    les modérateurs et les comptes avec la permission « annonces » ; épinglables par eux pour rester en haut de la liste).
--    brouillon = true : visible seulement par son auteur et les modérateurs.
--    archivee = true : retirée de la liste principale de l'accueil, rangée dans les archives.
create table if not exists public.annonces (
    id        uuid primary key default gen_random_uuid(),
    auteur_id uuid references auth.users(id) on delete set null,
    titre     text not null check (char_length(titre) between 3 and 80),
    texte     text not null check (char_length(texte) between 3 and 600),
    epingle   boolean not null default false,
    brouillon boolean not null default false,
    archivee  boolean not null default false,
    cree_le   timestamptz not null default now()
);

-- Ajout des colonnes pour les bases déjà créées.
alter table public.annonces add column if not exists epingle boolean not null default false;
alter table public.annonces add column if not exists brouillon boolean not null default false;
alter table public.annonces add column if not exists archivee boolean not null default false;

-- Mêmes limites que le formulaire d'annonce, côté base.
alter table public.annonces drop constraint if exists annonces_titre_longueur;
alter table public.annonces add constraint annonces_titre_longueur check (char_length(titre) between 3 and 80);
alter table public.annonces drop constraint if exists annonces_texte_longueur;
alter table public.annonces add constraint annonces_texte_longueur check (char_length(texte) between 3 and 600);

-- 5) Journal des actions de modération (qui a changé quoi, quand).
create table if not exists public.journal_moderation (
    id            uuid primary key default gen_random_uuid(),
    moderateur_id uuid references auth.users(id) on delete set null,
    action        text not null,
    cible         text,
    details       jsonb,
    cree_le       timestamptz not null default now()
);

-- 6) Agenda : dates affichées sur l'accueil et la page /agenda/.
--    Lecture publique ; ajout, modification et suppression réservés aux membres du bureau,
--    au président du groupe SEC (rôle « president ») et au modérateur — voir prive.peut_gerer_agenda().
create table if not exists public.evenements (
    id          uuid primary key default gen_random_uuid(),
    date        date not null,
    titre       text not null,
    lieu        text,
    description text not null default '',
    liens       jsonb not null default '[]'::jsonb,
    cree_le     timestamptz not null default now(),
    maj_le      timestamptz not null default now()
);

-- Mêmes limites que le formulaire de l'agenda, côté base.
alter table public.evenements drop constraint if exists evenements_titre_longueur;
alter table public.evenements add constraint evenements_titre_longueur
    check (char_length(titre) between 3 and 120);
alter table public.evenements drop constraint if exists evenements_lieu_longueur;
alter table public.evenements add constraint evenements_lieu_longueur
    check (lieu is null or char_length(lieu) <= 120);
alter table public.evenements drop constraint if exists evenements_description_longueur;
alter table public.evenements add constraint evenements_description_longueur
    check (char_length(description) <= 600);
alter table public.evenements drop constraint if exists evenements_liens_format;
alter table public.evenements add constraint evenements_liens_format
    check (jsonb_typeof(liens) = 'array' and jsonb_array_length(liens) <= 8);

-- Dates de départ : ajoutées seulement si la table est vide (elles restent modifiables et supprimables).
insert into public.evenements (id, date, titre, lieu, description, liens)
select v.id, v.date, v.titre, v.lieu, v.description, v.liens
from (values
    ('6f0c7a11-2b1e-4c5d-9a01-202612270001'::uuid, '2026-12-27'::date,
     'Séance plénière : proposition de loi N°2026-46', 'L’Hémicycle (Discord)',
     'Notre texte sur l’impôt plancher sur le patrimoine des foyers les plus fortunés a été rejeté : 10 voix pour, 15 contre et 1 abstention.',
     '[{"texte":"Voir la séance sur L’Hémicycle","href":"https://assemblee.hemicycle.org/seances/2026-12-27"},{"texte":"Lire le texte","href":"#textes"}]'::jsonb),
    ('6f0c7a12-2b1e-4c5d-9a02-202701030002'::uuid, '2027-01-03'::date,
     'Élections directoriales du parti', null,
     'Les membres de la FSE élisent leur direction.',
     '[]'::jsonb),
    ('6f0c7a13-2b1e-4c5d-9a03-202701310003'::uuid, '2027-01-31'::date,
     'Élections législatives', null,
     'Prochaines élections législatives de L’Hémicycle : renouvellement de l’Assemblée.',
     '[]'::jsonb),
    ('6f0c7a14-2b1e-4c5d-9a04-202612050004'::uuid, '2026-12-05'::date,
     'Dépôt de la proposition de loi N°2026-46', 'Bureau de l’Assemblée',
     'Texte déposé par Farès et cosigné par cinq députés du groupe SEC : un impôt plancher de 2 % pour les patrimoines de plus de 100 millions d’euros.',
     '[]'::jsonb)
) as v(id, date, titre, lieu, description, liens)
where not exists (select 1 from public.evenements);

-- 7) Réactions aux annonces : une réaction par compte et par annonce.
--    Les compteurs sont publics (vue annonces_reactions) ; chaque compte ne voit et ne gère que la sienne.
create table if not exists public.reactions_annonces (
    annonce_id uuid not null references public.annonces(id) on delete cascade,
    user_id    uuid not null references auth.users(id) on delete cascade,
    reaction   text not null check (reaction in ('ok', 'bravo', 'soutien', 'question')),
    cree_le    timestamptz not null default now(),
    primary key (annonce_id, user_id)
);

-- 8) Sondages internes : créés et gérés par le bureau, le président du groupe SEC, le modérateur
--    et les comptes avec la permission « sondages » — voir prive.peut_participer_sondages().
--    roles_vote : rôles autorisés à voir le sondage et à voter.
--    cloture_le : date de clôture automatique (facultative) ; clos : clôture à la main.
--    resultats_avant_cloture = false : résultats visibles seulement une fois le sondage clôturé.
create table if not exists public.sondages (
    id                      uuid primary key default gen_random_uuid(),
    question                text not null check (char_length(question) between 5 and 200),
    clos                    boolean not null default false,
    cloture_le              timestamptz,
    roles_vote              text[] not null default '{bureau,president,moderateur}',
    resultats_avant_cloture boolean not null default true,
    cree_par                uuid references auth.users(id) on delete set null,
    cree_le                 timestamptz not null default now()
);
-- Ajout des colonnes pour les bases déjà créées.
alter table public.sondages add column if not exists cloture_le timestamptz;
alter table public.sondages add column if not exists roles_vote text[] not null default '{bureau,president,moderateur}';
alter table public.sondages add column if not exists resultats_avant_cloture boolean not null default true;
alter table public.sondages drop constraint if exists sondages_roles_vote_check;
alter table public.sondages add constraint sondages_roles_vote_check
    check (cardinality(roles_vote) >= 1 and roles_vote <@ array['membre', 'bureau', 'depute', 'president', 'moderateur']::text[]);

create table if not exists public.sondage_options (
    id         uuid primary key default gen_random_uuid(),
    sondage_id uuid not null references public.sondages(id) on delete cascade,
    texte      text not null check (char_length(texte) between 1 and 120),
    ordre      smallint not null default 0,
    unique (id, sondage_id)
);

-- Un vote par compte et par sondage ; l'option doit appartenir au sondage (clé étrangère composée).
create table if not exists public.sondage_votes (
    sondage_id uuid not null references public.sondages(id) on delete cascade,
    option_id  uuid,
    user_id    uuid not null references auth.users(id) on delete cascade,
    cree_le    timestamptz not null default now(),
    primary key (sondage_id, user_id),
    foreign key (option_id, sondage_id) references public.sondage_options (id, sondage_id) on delete cascade
);

-- ============================================================================
-- Fonctions internes (schéma « prive », jamais exposé à l'API du site)
-- ============================================================================
create schema if not exists prive;
revoke all on schema prive from public;
grant usage on schema prive to authenticated, service_role;

-- Rôle du site de la personne connectée ('anonyme' si personne n'est connecté).
create or replace function prive.mon_role()
returns text
language sql stable security definer set search_path = ''
as $$
    select coalesce((select r.role from public.roles_site r where r.user_id = auth.uid()), 'anonyme');
$$;

-- Permissions : droits du rôle + droits accordés à la main par le modérateur (colonne permissions).
-- « moderation » donne les pouvoirs du modérateur (gestion des comptes, journal, modération des annonces).
create or replace function prive.a_permission(perm text)
returns boolean
language sql stable security definer set search_path = ''
as $$
    select case
        when prive.mon_role() = 'moderateur' then true
        when perm = 'agenda' then prive.mon_role() in ('bureau', 'president')
        when perm = 'sondages' then prive.mon_role() in ('bureau', 'president')
        when perm = 'annonces' then prive.mon_role() in ('bureau', 'depute', 'president')
        else false
    end
    or perm = any (coalesce((select r.permissions from public.roles_site r where r.user_id = auth.uid()), '{}'::text[]));
$$;

create or replace function prive.est_moderateur()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.a_permission('moderation');
$$;

-- Membres du bureau, députés, président du groupe SEC, modérateurs, et comptes avec la permission « annonces » :
-- les seuls comptes qui peuvent publier une annonce.
create or replace function prive.peut_publier()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.a_permission('annonces');
$$;

-- Membres du bureau, président du groupe SEC, modérateur, et comptes avec la permission « agenda » :
-- les seuls comptes qui peuvent ajouter, modifier ou supprimer une date de l'agenda.
create or replace function prive.peut_gerer_agenda()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.a_permission('agenda');
$$;

-- Membres du bureau, président du groupe SEC, modérateur, et comptes avec la permission « sondages » :
-- les seuls comptes qui peuvent lancer, gérer et supprimer les sondages internes.
create or replace function prive.peut_participer_sondages()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.a_permission('sondages');
$$;

-- Sondages : un sondage est visible (et ouvert au vote) pour les comptes qui peuvent gérer les sondages
-- et pour les rôles choisis dans roles_vote.
create or replace function prive.peut_participer_sondage(p_sondage uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.peut_participer_sondages()
        or exists (
            select 1 from public.sondages s
            where s.id = p_sondage and prive.mon_role() = any (s.roles_vote)
        );
$$;

-- Sondage encore ouvert : ni clôturé à la main, ni arrivé à sa date de clôture automatique.
create or replace function prive.sondage_ouvert(p_sondage uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
    select exists (
        select 1 from public.sondages s
        where s.id = p_sondage
          and not s.clos
          and (s.cloture_le is null or s.cloture_le > now())
    );
$$;

-- Résultats visibles : le sondage doit être visible, et soit les résultats sont montrés avant la clôture,
-- soit le sondage est clôturé (à la main ou par sa date de clôture).
create or replace function prive.resultats_sondage_visibles(p_sondage uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
    select exists (
        select 1 from public.sondages s
        where s.id = p_sondage
          and prive.peut_participer_sondage(s.id)
          and (s.resultats_avant_cloture or s.clos or (s.cloture_le is not null and s.cloture_le <= now()))
    );
$$;

revoke all on function prive.mon_role() from public, anon;
revoke all on function prive.a_permission(text) from public, anon;
revoke all on function prive.est_moderateur() from public, anon;
revoke all on function prive.peut_publier() from public, anon;
revoke all on function prive.peut_gerer_agenda() from public, anon;
revoke all on function prive.peut_participer_sondages() from public, anon;
revoke all on function prive.peut_participer_sondage(uuid) from public, anon;
revoke all on function prive.sondage_ouvert(uuid) from public, anon;
revoke all on function prive.resultats_sondage_visibles(uuid) from public, anon;
grant execute on function prive.mon_role() to authenticated, service_role;
grant execute on function prive.a_permission(text) to authenticated, service_role;
grant execute on function prive.est_moderateur() to authenticated, service_role;
grant execute on function prive.peut_publier() to authenticated, service_role;
grant execute on function prive.peut_gerer_agenda() to authenticated, service_role;
grant execute on function prive.peut_participer_sondages() to authenticated, service_role;
grant execute on function prive.peut_participer_sondage(uuid) to authenticated, service_role;
grant execute on function prive.sondage_ouvert(uuid) to authenticated, service_role;
grant execute on function prive.resultats_sondage_visibles(uuid) to authenticated, service_role;

-- À chaque nouveau compte (e-mail ou Discord), créer son profil et sa ligne de rôle.
create or replace function prive.creer_compte()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    nom_propose text;
begin
    nom_propose := coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'nom'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'preferred_username'), ''),
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        'Membre'
    );
    nom_propose := left(nom_propose, 30);
    if length(nom_propose) < 2 then
        nom_propose := 'Membre';
    end if;
    insert into public.profils (id, nom) values (new.id, nom_propose);
    insert into public.roles_site (user_id) values (new.id);
    return new;
end;
$$;
revoke all on function prive.creer_compte() from public, anon, authenticated;

drop trigger if exists creer_compte on auth.users;
create trigger creer_compte
    after insert on auth.users
    for each row execute function prive.creer_compte();

-- ============================================================================
-- Sécurité par ligne (RLS) : qui a le droit de lire et d'écrire quoi
-- ============================================================================

-- On active la sécurité sur toutes les tables.
alter table public.fiches_officielles enable row level security;
alter table public.profils            enable row level security;
alter table public.roles_site         enable row level security;
alter table public.annonces           enable row level security;
alter table public.journal_moderation enable row level security;
alter table public.evenements         enable row level security;
alter table public.reactions_annonces enable row level security;
alter table public.sondages          enable row level security;
alter table public.sondage_options   enable row level security;
alter table public.sondage_votes     enable row level security;

-- Par défaut, on retire tous les droits aux visiteurs et aux comptes connectés.
-- Ensuite, on rend seulement ce qui est utile. Le service_role (côté serveur) garde tout.
revoke all on public.fiches_officielles from anon, authenticated;
revoke all on public.profils            from anon, authenticated;
revoke all on public.roles_site         from anon, authenticated;
revoke all on public.annonces           from anon, authenticated;
revoke all on public.journal_moderation from anon, authenticated;
revoke all on public.evenements        from anon, authenticated;
revoke all on public.reactions_annonces from anon, authenticated;
revoke all on public.sondages          from anon, authenticated;
revoke all on public.sondage_options   from anon, authenticated;
revoke all on public.sondage_votes     from anon, authenticated;

-- Les Edge Functions (clé secrète, rôle service_role) gardent tous les droits sur les tables.
grant all on public.fiches_officielles, public.profils, public.roles_site, public.annonces, public.journal_moderation, public.evenements, public.reactions_annonces, public.sondages, public.sondage_options, public.sondage_votes to service_role;

-- Fiches officielles : lecture publique seulement.
grant select on public.fiches_officielles to anon, authenticated;
drop policy if exists "fiches lecture publique" on public.fiches_officielles;
create policy "fiches lecture publique" on public.fiches_officielles
    for select to anon, authenticated using (true);

-- Profils : lecture publique ; chacun modifie seulement son nom, sa bio et sa photo de profil.
grant select on public.profils to anon, authenticated;
grant update (nom, bio, avatar_url) on public.profils to authenticated;
drop policy if exists "profils lecture publique" on public.profils;
create policy "profils lecture publique" on public.profils
    for select to anon, authenticated using (true);
drop policy if exists "profil modifier le sien" on public.profils;
create policy "profil modifier le sien" on public.profils
    for update to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

-- Rôles : chacun voit le sien, le modérateur voit tout. Aucune écriture directe.
grant select on public.roles_site to authenticated;
drop policy if exists "roles voir le sien ou tout (moderateur)" on public.roles_site;
create policy "roles voir le sien ou tout (moderateur)" on public.roles_site
    for select to authenticated
    using (user_id = (select auth.uid()) or (select prive.est_moderateur()));

-- Annonces : lecture publique (les brouillons restent privés : auteur et modérateurs seulement) ;
-- publication par un membre du bureau, un député, le président du groupe SEC, un modérateur ou un compte
-- avec la permission « annonces » ; l'auteur modifie lui-même son titre, son texte, le brouillon ou l'archive ;
-- épinglage et archivage par les fonctions serveur (epingler_annonce, archiver_annonce) ;
-- suppression par l'auteur ou par un modérateur.
grant select on public.annonces to anon, authenticated;
grant insert, delete on public.annonces to authenticated;
drop policy if exists "annonces lecture publique" on public.annonces;
create policy "annonces lecture publique" on public.annonces
    for select to anon using (not brouillon);
drop policy if exists "annonces voir (connecte)" on public.annonces;
create policy "annonces voir (connecte)" on public.annonces
    for select to authenticated
    using (not brouillon or auteur_id = (select auth.uid()) or (select prive.est_moderateur()));
drop policy if exists "annonce publier (depute ou moderateur)" on public.annonces;
drop policy if exists "annonce publier (bureau, depute ou moderateur)" on public.annonces;
create policy "annonce publier (bureau, depute ou moderateur)" on public.annonces
    for insert to authenticated
    with check (auteur_id = (select auth.uid()) and (select prive.peut_publier()));
drop policy if exists "annonce supprimer (auteur ou moderateur)" on public.annonces;
create policy "annonce supprimer (auteur ou moderateur)" on public.annonces
    for delete to authenticated
    using (auteur_id = (select auth.uid()) or (select prive.est_moderateur()));
-- L'auteur modifie lui-même le texte, le titre, le brouillon ou l'archive de son annonce.
revoke update on public.annonces from authenticated;
grant update (titre, texte, brouillon, archivee) on public.annonces to authenticated;
drop policy if exists "annonce epingler (bureau, depute ou moderateur)" on public.annonces;
drop policy if exists "annonce modifier la sienne" on public.annonces;
create policy "annonce modifier la sienne" on public.annonces
    for update to authenticated
    using (auteur_id = (select auth.uid()) and (select prive.peut_publier()))
    with check (auteur_id = (select auth.uid()) and (select prive.peut_publier()));

-- Épingle et archive : fonctions serveur (ces colonnes ne sont pas modifiables directement par l'API).
-- Épingle : une annonce publiée (jamais un brouillon), par les comptes qui peuvent publier.
create or replace function public.epingler_annonce(p_annonce uuid, p_epingle boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
    if not prive.peut_publier() then
        raise exception 'Action réservée aux comptes qui peuvent publier une annonce.' using errcode = '42501';
    end if;
    update public.annonces set epingle = coalesce(p_epingle, false) where id = p_annonce and not brouillon;
    if not found then
        raise exception 'Annonce introuvable.' using errcode = 'P0002';
    end if;
end;
$$;

create or replace function public.archiver_annonce(p_annonce uuid, p_archivee boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
    v_auteur uuid;
begin
    select a.auteur_id into v_auteur from public.annonces a where a.id = p_annonce;
    if not found then
        raise exception 'Annonce introuvable.' using errcode = 'P0002';
    end if;
    if not (prive.est_moderateur() or coalesce(v_auteur = auth.uid() and prive.peut_publier(), false)) then
        raise exception 'Action réservée à l’auteur de l’annonce ou au modérateur.' using errcode = '42501';
    end if;
    update public.annonces set archivee = coalesce(p_archivee, false) where id = p_annonce;
end;
$$;
revoke all on function public.epingler_annonce(uuid, boolean) from public, anon;
revoke all on function public.archiver_annonce(uuid, boolean) from public, anon;
grant execute on function public.epingler_annonce(uuid, boolean) to authenticated, service_role;
grant execute on function public.archiver_annonce(uuid, boolean) to authenticated, service_role;

-- Journal de modération : visible par le modérateur seulement. Aucune écriture directe.
grant select on public.journal_moderation to authenticated;
drop policy if exists "journal visible par le moderateur" on public.journal_moderation;
create policy "journal visible par le moderateur" on public.journal_moderation
    for select to authenticated using ((select prive.est_moderateur()));

-- Agenda : lecture publique ; ajout, modification et suppression par les membres du bureau,
-- le modérateur et le président du groupe SEC (même règle que prive.peut_gerer_agenda()).
grant select on public.evenements to anon, authenticated;
grant insert, delete on public.evenements to authenticated;
grant update (date, titre, lieu, description, liens, maj_le) on public.evenements to authenticated;
drop policy if exists "evenements lecture publique" on public.evenements;
create policy "evenements lecture publique" on public.evenements
    for select to anon, authenticated using (true);
drop policy if exists "evenement ajouter (bureau, moderateur, president du groupe)" on public.evenements;
create policy "evenement ajouter (bureau, moderateur, president du groupe)" on public.evenements
    for insert to authenticated with check ((select prive.peut_gerer_agenda()));
drop policy if exists "evenement modifier (bureau, moderateur, president du groupe)" on public.evenements;
create policy "evenement modifier (bureau, moderateur, president du groupe)" on public.evenements
    for update to authenticated
    using ((select prive.peut_gerer_agenda()))
    with check ((select prive.peut_gerer_agenda()));
drop policy if exists "evenement supprimer (bureau, moderateur, president du groupe)" on public.evenements;
create policy "evenement supprimer (bureau, moderateur, president du groupe)" on public.evenements
    for delete to authenticated using ((select prive.peut_gerer_agenda()));

-- Réactions aux annonces : chaque compte connecté gère la sienne ; les compteurs publics sont dans la vue annonces_reactions.
grant select on public.reactions_annonces to authenticated;
grant insert, update, delete on public.reactions_annonces to authenticated;
drop policy if exists "reaction voir la sienne" on public.reactions_annonces;
create policy "reaction voir la sienne" on public.reactions_annonces
    for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "reaction ajouter la sienne" on public.reactions_annonces;
create policy "reaction ajouter la sienne" on public.reactions_annonces
    for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "reaction modifier la sienne" on public.reactions_annonces;
create policy "reaction modifier la sienne" on public.reactions_annonces
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
drop policy if exists "reaction supprimer la sienne" on public.reactions_annonces;
create policy "reaction supprimer la sienne" on public.reactions_annonces
    for delete to authenticated using (user_id = (select auth.uid()));

-- Sondages internes : la gestion (créer, clôturer, supprimer) est réservée au bureau, au président du groupe SEC,
-- au modérateur et aux comptes avec la permission « sondages » (prive.peut_participer_sondages()).
-- Chaque sondage choisit les rôles autorisés à le voir et à voter (roles_vote).
-- Les résultats ne sont visibles, selon le choix du lanceur, qu'à la clôture (prive.resultats_sondage_visibles()).
grant select, insert, delete on public.sondages to authenticated;
grant update (question, clos, cloture_le, roles_vote, resultats_avant_cloture) on public.sondages to authenticated;
drop policy if exists "sondages voir (direction)" on public.sondages;
drop policy if exists "sondages voir (autorises)" on public.sondages;
create policy "sondages voir (autorises)" on public.sondages
    for select to authenticated using ((select prive.peut_participer_sondage(id)));
drop policy if exists "sondage lancer (direction)" on public.sondages;
create policy "sondage lancer (direction)" on public.sondages
    for insert to authenticated
    with check (cree_par = (select auth.uid()) and (select prive.peut_participer_sondages()));
drop policy if exists "sondage modifier (direction)" on public.sondages;
create policy "sondage modifier (direction)" on public.sondages
    for update to authenticated
    using ((select prive.peut_participer_sondages()))
    with check ((select prive.peut_participer_sondages()));
drop policy if exists "sondage supprimer (direction)" on public.sondages;
create policy "sondage supprimer (direction)" on public.sondages
    for delete to authenticated using ((select prive.peut_participer_sondages()));

grant select, insert on public.sondage_options to authenticated;
drop policy if exists "options de sondage voir (direction)" on public.sondage_options;
drop policy if exists "options de sondage voir (autorises)" on public.sondage_options;
create policy "options de sondage voir (autorises)" on public.sondage_options
    for select to authenticated using ((select prive.peut_participer_sondage(sondage_id)));
drop policy if exists "options de sondage ajouter (direction)" on public.sondage_options;
create policy "options de sondage ajouter (direction)" on public.sondage_options
    for insert to authenticated with check ((select prive.peut_participer_sondages()));

-- Votes : chacun ne voit que le sien ; un seul vote par sondage ; voter ou changer son vote seulement
-- si le sondage est visible par son rôle et encore ouvert (non clôturé, avant la date de clôture).
grant select, insert, update on public.sondage_votes to authenticated;
drop policy if exists "vote voir le sien (direction)" on public.sondage_votes;
drop policy if exists "vote voir le sien (autorises)" on public.sondage_votes;
create policy "vote voir le sien (autorises)" on public.sondage_votes
    for select to authenticated
    using (user_id = (select auth.uid()) and (select prive.peut_participer_sondage(sondage_id)));
drop policy if exists "vote ajouter le sien (direction, sondage ouvert)" on public.sondage_votes;
drop policy if exists "vote ajouter le sien (autorises, sondage ouvert)" on public.sondage_votes;
create policy "vote ajouter le sien (autorises, sondage ouvert)" on public.sondage_votes
    for insert to authenticated
    with check (user_id = (select auth.uid())
        and (select prive.peut_participer_sondage(sondage_id))
        and (select prive.sondage_ouvert(sondage_id)));
drop policy if exists "vote modifier le sien (direction, sondage ouvert)" on public.sondage_votes;
drop policy if exists "vote modifier le sien (autorises, sondage ouvert)" on public.sondage_votes;
create policy "vote modifier le sien (autorises, sondage ouvert)" on public.sondage_votes
    for update to authenticated
    using (user_id = (select auth.uid())
        and (select prive.peut_participer_sondage(sondage_id))
        and (select prive.sondage_ouvert(sondage_id)))
    with check (user_id = (select auth.uid())
        and (select prive.peut_participer_sondage(sondage_id))
        and (select prive.sondage_ouvert(sondage_id)));

-- ============================================================================
-- Vues publiques (accueil) : profils, réactions aux annonces, résultats des sondages.
-- ============================================================================
create or replace view public.profils_publics
with (security_barrier = true) as
select p.id, p.nom, p.bio, p.fiche, p.cree_le, coalesce(r.role, 'visiteur') as role,
       coalesce(r.discord_roles, '{}'::text[]) as roles_discord, p.avatar_url
from public.profils p
left join public.roles_site r on r.user_id = p.id;

revoke all on public.profils_publics from anon, authenticated;
grant select on public.profils_publics to anon, authenticated;

-- Réactions : nombre de réactions par annonce et par type, sans les auteurs.
create or replace view public.annonces_reactions
with (security_barrier = true) as
select annonce_id, reaction, count(*)::int as nb
from public.reactions_annonces
group by annonce_id, reaction;

revoke all on public.annonces_reactions from anon, authenticated;
grant select on public.annonces_reactions to anon, authenticated;

-- Sondages : nombre de voix par option, lisible seulement par les comptes qui voient le sondage,
-- et seulement quand les résultats sont visibles (avant la clôture si le lanceur l'a choisi, sinon à la clôture).
create or replace view public.sondages_resultats
with (security_barrier = true) as
select v.sondage_id, v.option_id, count(*)::int as nb_votes
from public.sondage_votes v
where v.option_id is not null and prive.resultats_sondage_visibles(v.sondage_id)
group by v.sondage_id, v.option_id;

revoke all on public.sondages_resultats from anon, authenticated;
grant select on public.sondages_resultats to authenticated;

-- Les Edge Functions (clé secrète) peuvent lire les vues.
grant select on public.profils_publics, public.annonces_reactions, public.sondages_resultats to service_role;

-- ============================================================================
-- ÉCOSYSTÈME DES COMPTES
-- Réponses aux annonces, notifications, demandes de rôle ou de fiche,
-- présence aux événements, abstention aux sondages et annuaire des membres.
-- Le script peut être relancé sans danger.
-- ============================================================================

-- 9) Réponses courtes sous les annonces : lecture publique (annonces publiées),
--    écriture et suppression de sa propre réponse par un compte connecté,
--    suppression de n'importe quelle réponse par un modérateur.
create table if not exists public.annonce_reponses (
    id         uuid primary key default gen_random_uuid(),
    annonce_id uuid not null references public.annonces(id) on delete cascade,
    auteur_id  uuid references auth.users(id) on delete set null,
    texte      text not null check (char_length(texte) between 1 and 300),
    cree_le    timestamptz not null default now()
);
create index if not exists annonce_reponses_annonce_idx on public.annonce_reponses (annonce_id, cree_le);

-- 10) Notifications internes : une ligne par personne prévenue.
--     Personne ne peut en créer par l'API : seuls les déclencheurs ci-dessous (et le serveur) en ajoutent.
--     Chacun ne lit et ne marque comme lues que les siennes.
create table if not exists public.notifications (
    id      uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    type    text not null check (type in ('annonce', 'sondage', 'role', 'reaction', 'reponse', 'mention', 'demande', 'agenda', 'systeme')),
    titre   text not null,
    texte   text not null default '',
    lien    text,
    lu      boolean not null default false,
    cree_le timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, lu, cree_le desc);

-- 11) Demandes de rôle ou de fiche « Nos membres » envoyées au modérateur.
create table if not exists public.demandes_roles (
    id        uuid primary key default gen_random_uuid(),
    user_id   uuid not null references auth.users(id) on delete cascade,
    type      text not null check (type in ('role', 'fiche')),
    valeur    text not null check (char_length(valeur) between 2 and 80),
    message   text not null default '' check (char_length(message) <= 400),
    statut    text not null default 'en_attente' check (statut in ('en_attente', 'acceptee', 'refusee')),
    reponse   text,
    traite_par uuid references auth.users(id) on delete set null,
    traite_le timestamptz,
    cree_le   timestamptz not null default now()
);
create index if not exists demandes_roles_statut_idx on public.demandes_roles (statut, cree_le desc);

-- 12) Présence aux événements de l'agenda : une réponse par compte et par événement.
create table if not exists public.evenements_presence (
    evenement_id uuid not null references public.evenements(id) on delete cascade,
    user_id      uuid not null references auth.users(id) on delete cascade,
    reponse      text not null check (reponse in ('participe', 'peut_etre', 'absent')),
    maj_le       timestamptz not null default now(),
    primary key (evenement_id, user_id)
);

-- 13) Sondages : abstention possible (« Je m'abstiens »), en plus du vote pour une option.
--     Option nulle + abstention = true, ou option choisie + abstention = false.
alter table public.sondage_votes add column if not exists abstention boolean not null default false;
alter table public.sondage_votes alter column option_id drop not null;
-- Un vote ou une abstention disparaît avec son sondage, même quand option_id est nul.
alter table public.sondage_votes drop constraint if exists sondage_votes_sondage_id_fkey;
alter table public.sondage_votes add constraint sondage_votes_sondage_id_fkey
    foreign key (sondage_id) references public.sondages(id) on delete cascade;
alter table public.sondage_votes drop constraint if exists sondage_votes_coherent;
alter table public.sondage_votes add constraint sondage_votes_coherent
    check ((abstention and option_id is null) or (not abstention and option_id is not null));

-- 14) Fonction : qui a réagi à une annonce (nom et type de réaction), lisible seulement par
--     l'auteur de l'annonce et les modérateurs.
create or replace function public.reacteurs_annonce(p_annonce uuid)
returns table (reaction text, nom text, cree_le timestamptz)
language sql stable security definer set search_path = ''
as $$
    select r.reaction, coalesce(nullif(trim(p.nom), ''), 'Compte supprimé'), r.cree_le
    from public.reactions_annonces r
    left join public.profils p on p.id = r.user_id
    where r.annonce_id = p_annonce
      and exists (
          select 1 from public.annonces a
          where a.id = p_annonce and (a.auteur_id = auth.uid() or prive.est_moderateur())
      )
    order by r.cree_le asc;
$$;
revoke all on function public.reacteurs_annonce(uuid) from public, anon;
grant execute on function public.reacteurs_annonce(uuid) to authenticated, service_role;

-- 15) Vues : participation aux sondages (par rôle) et compteurs de présence aux événements.
create or replace view public.sondages_participation
with (security_barrier = true) as
select s.id as sondage_id, r.role,
       count(*)::int as eligibles,
       count(v.user_id)::int as votants,
       count(v.user_id) filter (where v.abstention)::int as abstentions
from public.sondages s
join public.roles_site r
  on (r.role = any (s.roles_vote) or r.role in ('bureau', 'president', 'moderateur') or 'sondages' = any (r.permissions))
left join public.sondage_votes v on v.sondage_id = s.id and v.user_id = r.user_id
where prive.peut_participer_sondage(s.id)
group by s.id, r.role;
revoke all on public.sondages_participation from anon, authenticated;
grant select on public.sondages_participation to authenticated;
grant select on public.sondages_participation to service_role;

create or replace view public.evenements_presence_compteurs
with (security_barrier = true) as
select evenement_id, reponse, count(*)::int as nb
from public.evenements_presence
group by evenement_id, reponse;
revoke all on public.evenements_presence_compteurs from anon, authenticated;
grant select on public.evenements_presence_compteurs to anon, authenticated, service_role;

--     Texte comparable pour les mentions : minuscules, sans accents simples ni ligatures (œ, æ).
create or replace function prive.sans_accents(p_texte text)
returns text
language sql immutable set search_path = ''
as $$
    select lower(translate(
        replace(replace(replace(replace(coalesce(p_texte, ''),
            'Œ', 'oe'), 'œ', 'oe'), 'Æ', 'ae'), 'æ', 'ae'),
        'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿ',
        'AAAAAACEEEEIIIINOOOOOUUUUYaaaaaaceeeeiiiinooooouuuuyy'));
$$;
revoke all on function prive.sans_accents(text) from public, anon, authenticated;

--     Mentions « @Nom » d'un texte : renvoie les comptes dont le nom est mentionné en entier.
--     - La casse, les accents simples et les ligatures (œ, æ) ne comptent pas.
--     - Le nom doit être précédé d'un « @ » (lui-même pas collé à une lettre ou un chiffre) et suivi
--       de la fin du texte ou d'un caractère qui n'est ni une lettre, ni un chiffre, ni « _ », « - »,
--       « ' » ou « ’ » : « @Layla », « @Lay_2 » et « test@lay.fr » ne préviennent pas « Lay ».
--     - Si plusieurs noms existent au même endroit, le plus long gagne : « @Tom C. » prévient
--       « Tom C. » et pas « Tom ». « @Lay-Marie » prévient « Lay-Marie » et pas « Lay ».
create or replace function prive.mentionnes(p_texte text)
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
    c_interdit constant text := '[[:alnum:]_''’-]';
    v_texte text := prive.sans_accents(p_texte);
    v_pos int := 1;
    v_i int;
    v_avant text;
    v_apres text;
    v_max int;
    v_ids uuid[];
    v_id uuid;
    r record;
begin
    if position('@' in v_texte) = 0 then
        return;
    end if;
    loop
        v_i := position('@' in substr(v_texte, v_pos));
        exit when v_i = 0;
        v_i := v_pos + v_i - 1;
        v_avant := case when v_i > 1 then substr(v_texte, v_i - 1, 1) else '' end;
        if v_avant = '' or v_avant !~ '[[:alnum:]_]' then
            v_max := 0;
            v_ids := '{}';
            for r in
                select x.id, x.nom, char_length(x.nom) as longueur
                from (select p.id, prive.sans_accents(trim(p.nom)) as nom from public.profils p) x
                order by longueur desc
            loop
                exit when v_max > 0 and r.longueur < v_max;
                if r.longueur >= 2
                   and substr(v_texte, v_i, r.longueur + 1) = '@' || r.nom then
                    v_apres := substr(v_texte, v_i + 1 + r.longueur, 1);
                    if v_apres = '' or v_apres !~ c_interdit then
                        v_max := r.longueur;
                        v_ids := array_append(v_ids, r.id);
                    end if;
                end if;
            end loop;
            foreach v_id in array v_ids loop
                return next v_id;
            end loop;
        end if;
        v_pos := v_i + 1;
    end loop;
    return;
end;
$$;
revoke all on function prive.mentionnes(text) from public, anon, authenticated;

-- 16) Déclencheurs : ils créent les notifications automatiquement.
--     Nouvelle annonce publiée + mentions « @Nom » dans le titre ou le texte.
create or replace function prive.notifier_annonce()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    v_auteur text;
    v_publication boolean;
    v_mentions uuid[];
begin
    v_publication := (tg_op = 'INSERT' and not new.brouillon)
        or (tg_op = 'UPDATE' and old.brouillon and not new.brouillon);
    if not v_publication then
        return new;
    end if;
    select coalesce(nullif(trim(p.nom), ''), 'Un membre') into v_auteur from public.profils p where p.id = new.auteur_id;
    v_auteur := coalesce(v_auteur, 'Un membre');
    v_mentions := array(select prive.mentionnes(new.titre || ' ' || new.texte));
    insert into public.notifications (user_id, type, titre, texte, lien)
    select p.id, 'mention', 'Tu es mentionné dans une annonce',
           v_auteur || ' t’a mentionné : « ' || new.titre || ' »',
           '/#annonce-' || new.id
    from public.profils p
    where p.id is distinct from new.auteur_id
      and p.id = any (v_mentions);
    insert into public.notifications (user_id, type, titre, texte, lien)
    select p.id, 'annonce', 'Nouvelle annonce',
           v_auteur || ' : « ' || new.titre || ' »',
           '/#annonce-' || new.id
    from public.profils p
    where p.id is distinct from new.auteur_id
      and not (p.id = any (v_mentions));
    return new;
end;
$$;
revoke all on function prive.notifier_annonce() from public, anon, authenticated;
drop trigger if exists notifier_annonce on public.annonces;
create trigger notifier_annonce after insert or update of brouillon, titre, texte on public.annonces
    for each row execute function prive.notifier_annonce();

--     Nouvelle réaction à une annonce : prévenir l'auteur (et lui seul).
create or replace function prive.notifier_reaction()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    v_auteur uuid;
    v_titre text;
    v_nom text;
    v_libelle text;
begin
    select a.auteur_id, a.titre into v_auteur, v_titre from public.annonces a where a.id = new.annonce_id;
    if v_auteur is null or v_auteur = new.user_id then
        return new;
    end if;
    select coalesce(nullif(trim(p.nom), ''), 'Un membre') into v_nom from public.profils p where p.id = new.user_id;
    v_libelle := case new.reaction
        when 'ok' then '✅ D’accord'
        when 'bravo' then '👏 Bravo'
        when 'soutien' then '❤️ Soutien'
        when 'question' then '❓ Question'
        else new.reaction end;
    insert into public.notifications (user_id, type, titre, texte, lien)
    values (v_auteur, 'reaction', 'Nouvelle réaction à ton annonce',
            coalesce(v_nom, 'Un membre') || ' a réagi (' || v_libelle || ') à « ' || coalesce(v_titre, 'ton annonce') || ' »',
            '/compte/#contenus');
    return new;
end;
$$;
revoke all on function prive.notifier_reaction() from public, anon, authenticated;
drop trigger if exists notifier_reaction on public.reactions_annonces;
create trigger notifier_reaction after insert on public.reactions_annonces
    for each row execute function prive.notifier_reaction();

--     Nouvelle réponse à une annonce : prévenir l'auteur de l'annonce et les personnes mentionnées.
create or replace function prive.notifier_reponse()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    v_auteur_annonce uuid;
    v_titre text;
    v_nom text;
    v_mentions uuid[];
begin
    select a.auteur_id, a.titre into v_auteur_annonce, v_titre from public.annonces a where a.id = new.annonce_id;
    select coalesce(nullif(trim(p.nom), ''), 'Un membre') into v_nom from public.profils p where p.id = new.auteur_id;
    v_nom := coalesce(v_nom, 'Un membre');
    v_mentions := array(select prive.mentionnes(new.texte));
    if v_auteur_annonce is not null and v_auteur_annonce <> new.auteur_id then
        insert into public.notifications (user_id, type, titre, texte, lien)
        values (v_auteur_annonce, 'reponse', 'Nouvelle réponse à ton annonce',
                v_nom || ' a répondu à « ' || coalesce(v_titre, 'ton annonce') || ' »',
                '/#annonce-' || new.annonce_id);
    end if;
    insert into public.notifications (user_id, type, titre, texte, lien)
    select p.id, 'mention', 'Tu es mentionné dans une réponse',
           v_nom || ' t’a mentionné : « ' || left(new.texte, 80) || ' »',
           '/#annonce-' || new.annonce_id
    from public.profils p
    where p.id is distinct from new.auteur_id
      and p.id is distinct from coalesce(v_auteur_annonce, '00000000-0000-0000-0000-000000000000'::uuid)
      and p.id = any (v_mentions);
    return new;
end;
$$;
revoke all on function prive.notifier_reponse() from public, anon, authenticated;
drop trigger if exists notifier_reponse on public.annonce_reponses;
create trigger notifier_reponse after insert on public.annonce_reponses
    for each row execute function prive.notifier_reponse();

--     Nouveau sondage : prévenir les rôles autorisés à voter et les comptes qui gèrent les sondages.
create or replace function prive.notifier_sondage()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    insert into public.notifications (user_id, type, titre, texte, lien)
    select r.user_id, 'sondage', 'Nouveau sondage',
           '« ' || new.question || ' »',
           '/#sondages'
    from public.roles_site r
    where r.user_id is distinct from new.cree_par
      and (r.role = any (new.roles_vote) or r.role in ('bureau', 'president', 'moderateur') or 'sondages' = any (r.permissions));
    return new;
end;
$$;
revoke all on function prive.notifier_sondage() from public, anon, authenticated;
drop trigger if exists notifier_sondage on public.sondages;
create trigger notifier_sondage after insert on public.sondages
    for each row execute function prive.notifier_sondage();

--     Demande de rôle ou de fiche traitée (acceptée ou refusée) : prévenir la personne.
create or replace function prive.notifier_demande()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    if new.statut is distinct from old.statut and new.statut in ('acceptee', 'refusee') then
        insert into public.notifications (user_id, type, titre, texte, lien)
        values (new.user_id, 'demande', 'Ta demande a été traitée',
                case when new.statut = 'acceptee' then 'Ta demande a été acceptée.' else 'Ta demande a été refusée.' end
                || coalesce(' ' || nullif(new.reponse, ''), ''),
                '/compte/#profil');
    end if;
    return new;
end;
$$;
revoke all on function prive.notifier_demande() from public, anon, authenticated;
drop trigger if exists notifier_demande on public.demandes_roles;
create trigger notifier_demande after update on public.demandes_roles
    for each row execute function prive.notifier_demande();

--     Rôle ou permissions changés (changement à la main, Discord ou fonction serveur) : prévenir la personne.
create or replace function prive.notifier_role()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    v_libelle text;
    v_texte text := '';
begin
    if new.role is distinct from old.role then
        v_libelle := case new.role
            when 'visiteur' then 'Visiteur'
            when 'membre' then 'Membre'
            when 'bureau' then 'Bureau'
            when 'depute' then 'Député'
            when 'president' then 'Président du groupe SEC'
            when 'moderateur' then 'Modérateur'
            else new.role end;
        v_texte := 'Ton rôle sur le site est maintenant : ' || v_libelle || '.';
    elsif new.permissions is distinct from old.permissions then
        v_texte := 'Tes droits en plus du rôle ont été mis à jour.';
    end if;
    if v_texte <> '' then
        insert into public.notifications (user_id, type, titre, texte, lien)
        values (new.user_id, 'role', 'Ton rôle a changé', v_texte, '/compte/#profil');
    end if;
    return new;
end;
$$;
revoke all on function prive.notifier_role() from public, anon, authenticated;
drop trigger if exists notifier_role on public.roles_site;
create trigger notifier_role after update on public.roles_site
    for each row execute function prive.notifier_role();

--     Fiche « Nos membres » reliée ou détachée : prévenir la personne.
create or replace function prive.notifier_fiche()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    if new.fiche is distinct from old.fiche then
        if new.fiche is not null then
            insert into public.notifications (user_id, type, titre, texte, lien)
            values (new.id, 'role', 'Ta fiche « Nos membres » est reliée', 'Fiche : ' || new.fiche || '.', '/compte/#profil');
        else
            insert into public.notifications (user_id, type, titre, texte, lien)
            values (new.id, 'role', 'Ta fiche « Nos membres » a été détachée', 'Ton compte reste un membre du site.', '/compte/#profil');
        end if;
    end if;
    return new;
end;
$$;
revoke all on function prive.notifier_fiche() from public, anon, authenticated;
drop trigger if exists notifier_fiche on public.profils;
create trigger notifier_fiche after update of fiche on public.profils
    for each row execute function prive.notifier_fiche();

-- Ancienne fonction de mention (remplacée par prive.mentionnes).
drop function if exists prive.mentionne(text, text);

-- 17) Sécurité par ligne (RLS) des nouvelles tables.
alter table public.annonce_reponses   enable row level security;
alter table public.notifications     enable row level security;
alter table public.demandes_roles    enable row level security;
alter table public.evenements_presence enable row level security;

-- Réponses aux annonces
revoke all on public.annonce_reponses from anon, authenticated;
grant select on public.annonce_reponses to anon, authenticated;
grant insert (annonce_id, auteur_id, texte), delete on public.annonce_reponses to authenticated;
grant all on public.annonce_reponses to service_role;
drop policy if exists "reponses lecture publique" on public.annonce_reponses;
create policy "reponses lecture publique" on public.annonce_reponses
    for select to anon
    using (exists (select 1 from public.annonces a where a.id = annonce_id and not a.brouillon));
drop policy if exists "reponses lecture (connecte)" on public.annonce_reponses;
create policy "reponses lecture (connecte)" on public.annonce_reponses
    for select to authenticated
    using (exists (select 1 from public.annonces a where a.id = annonce_id and (not a.brouillon or a.auteur_id = (select auth.uid()) or (select prive.est_moderateur()))));
drop policy if exists "reponse ajouter la sienne" on public.annonce_reponses;
create policy "reponse ajouter la sienne" on public.annonce_reponses
    for insert to authenticated
    with check (auteur_id = (select auth.uid()) and exists (select 1 from public.annonces a where a.id = annonce_id and not a.brouillon));
drop policy if exists "reponse supprimer (auteur ou moderateur)" on public.annonce_reponses;
create policy "reponse supprimer (auteur ou moderateur)" on public.annonce_reponses
    for delete to authenticated
    using (auteur_id = (select auth.uid()) or (select prive.est_moderateur()));

-- Notifications
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (lu) on public.notifications to authenticated;
grant all on public.notifications to service_role;
drop policy if exists "notifications voir les miennes" on public.notifications;
create policy "notifications voir les miennes" on public.notifications
    for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "notifications marquer les miennes" on public.notifications;
create policy "notifications marquer les miennes" on public.notifications
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

-- Demandes de rôle ou de fiche
revoke all on public.demandes_roles from anon, authenticated;
grant select on public.demandes_roles to authenticated;
grant insert (user_id, type, valeur, message) on public.demandes_roles to authenticated;
grant update (statut, reponse, traite_par, traite_le) on public.demandes_roles to authenticated;
grant all on public.demandes_roles to service_role;
drop policy if exists "demandes voir les miennes ou tout (moderateur)" on public.demandes_roles;
create policy "demandes voir les miennes ou tout (moderateur)" on public.demandes_roles
    for select to authenticated
    using (user_id = (select auth.uid()) or (select prive.est_moderateur()));
drop policy if exists "demande creer la mienne" on public.demandes_roles;
create policy "demande creer la mienne" on public.demandes_roles
    for insert to authenticated
    with check (user_id = (select auth.uid()));
drop policy if exists "demande traiter (moderateur)" on public.demandes_roles;
create policy "demande traiter (moderateur)" on public.demandes_roles
    for update to authenticated
    using ((select prive.est_moderateur()))
    with check ((select prive.est_moderateur()));

-- Présence aux événements
revoke all on public.evenements_presence from anon, authenticated;
grant select, insert, update, delete on public.evenements_presence to authenticated;
grant all on public.evenements_presence to service_role;
drop policy if exists "presence voir la mienne" on public.evenements_presence;
create policy "presence voir la mienne" on public.evenements_presence
    for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "presence ajouter la mienne" on public.evenements_presence;
create policy "presence ajouter la mienne" on public.evenements_presence
    for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "presence modifier la mienne" on public.evenements_presence;
create policy "presence modifier la mienne" on public.evenements_presence
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
drop policy if exists "presence supprimer la mienne" on public.evenements_presence;
create policy "presence supprimer la mienne" on public.evenements_presence
    for delete to authenticated using (user_id = (select auth.uid()));

-- Sondages : le vote peut désormais être une abstention (option_id nul, abstention vraie).
-- Les règles existantes (vote visible par le rôle, sondage ouvert, un seul vote par compte) s'appliquent déjà.
grant select (sondage_id, user_id, option_id, abstention, cree_le) on public.sondage_votes to authenticated;

-- 18) Photos de profil : bucket public « avatars » dans Supabase Storage (2 Mo maximum, images seulement).
-- Chaque compte range sa photo dans son dossier <identifiant>/ ; il peut ajouter, remplacer ou supprimer
-- seulement les fichiers de son dossier. Tout le monde peut lire les photos (bucket public).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars lecture publique" on storage.objects;
create policy "avatars lecture publique" on storage.objects
    for select to anon, authenticated using (bucket_id = 'avatars');
drop policy if exists "avatar ajouter le sien" on storage.objects;
create policy "avatar ajouter le sien" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatar modifier le sien" on storage.objects;
create policy "avatar modifier le sien" on storage.objects
    for update to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatar supprimer le sien" on storage.objects;
create policy "avatar supprimer le sien" on storage.objects
    for delete to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ============================================================================
-- 19) Bureau, membres officiels et contenus éditables depuis « Mon compte → Modération ».
--     - membres_officiels : cartes du Bureau et de « Nos membres » sur l'accueil (ajout, retrait, masquage).
--     - contenus : questions fréquentes (FAQ) et textes simples de l'accueil (accroche, présentation,
--       Groupe SEC, citation du Manifeste). Un brouillon reste caché sur le site.
--     Lecture publique ; aucune écriture directe : seules les fonctions serveur (Edge Function moderation,
--     avec le rôle service_role) modifient ces tables.
-- ============================================================================

create table if not exists public.membres_officiels (
    id          uuid primary key default gen_random_uuid(),
    nom         text not null check (char_length(nom) between 1 and 40),
    fiche       text unique references public.fiches_officielles(fiche) on delete set null,
    badge       text not null default 'Membre' check (char_length(badge) between 1 and 30),
    titre       text not null default '' check (char_length(titre) <= 80),
    description text not null default '' check (char_length(description) <= 400),
    style       text not null default 'normal' check (style in ('normal', 'bureau', 'president')),
    photo_url   text,
    est_bureau  boolean not null default false,
    depuis      text not null default '' check (char_length(depuis) <= 30),
    actif       boolean not null default true,
    ordre       integer not null default 0,
    cree_le     timestamptz not null default now(),
    maj_le      timestamptz not null default now()
);

-- Photo : adresse https seulement (même règle que la photo de profil d'un compte).
alter table public.membres_officiels drop constraint if exists membres_officiels_photo_url_valide;
alter table public.membres_officiels add constraint membres_officiels_photo_url_valide
    check (photo_url is null or (photo_url ~ '^https://' and char_length(photo_url) <= 500));

create table if not exists public.contenus (
    id        uuid primary key default gen_random_uuid(),
    type      text not null default 'texte' check (type in ('faq', 'texte')),
    cle       text check (cle is null or cle ~ '^[a-z0-9_]{1,40}$'),
    titre     text not null check (char_length(titre) between 1 and 200),
    texte     text not null default '' check (char_length(texte) <= 4000),
    icone     text not null default '' check (char_length(icone) <= 12),
    ordre     integer not null default 0,
    brouillon boolean not null default false,
    cree_le   timestamptz not null default now(),
    maj_le    timestamptz not null default now()
);
create unique index if not exists contenus_cle_unique on public.contenus (cle) where cle is not null;

-- Cartes affichées au départ (Bureau + membres FSE, dont Farmer, membre de la FSE hors groupe SEC).
-- Insérées seulement si la table est vide : les modifications faites depuis le site ne sont jamais écrasées.
insert into public.membres_officiels (nom, fiche, badge, titre, description, style, photo_url, est_bureau, depuis, ordre)
select * from (values
    ('TryptoBuball', 'TryptoBuball', 'Directeur', 'Directeur de la Fédération Socialiste et Écologiste', 'Chef de file de la FSE, définit la ligne politique du parti et coordonne l’ensemble des instances.', 'bureau', 'https://cdn.discordapp.com/avatars/1421101019537866762/d46e84b0c450143bd86380e5ff98c309.webp?size=256', true, '1er nov. 2026', 1),
    ('Lay', 'Lay', '1er Sec. Adjoint', 'Premier Secrétaire Adjoint', 'Second du Bureau de la FSE, assiste le Directeur et assure la continuité de la direction.', 'bureau', 'https://cdn.discordapp.com/avatars/1170840004600266833/1a79ad86c08defd2fa8b6aff5f8eb2ff.webp?size=256', true, '4 nov. 2026', 2),
    ('Tom C.', 'Tom C.', 'Sec. Général', 'Secrétaire Général', 'Garant du fonctionnement interne du parti et de l’organisation de la FSE.', 'bureau', 'https://cdn.discordapp.com/avatars/365124713623846913/9eaa755b127971f03bdb789a5d123469.webp?size=256', true, '4 nov. 2026', 3),
    ('Farès', 'Farès', 'Prés. groupe SEC', 'Président du groupe SEC et Secrétaire du Renouveau', 'Préside le groupe Socialistes, Écologistes et Communalistes (SEC) à l’Hémicycle. Chargé du renouveau militant, de l’accueil des nouveaux membres et du renouvellement des idées au sein de la FSE.', 'president', 'https://cdn.discordapp.com/avatars/1317895820414029895/a9d6b928208b756366610a19e406f3ad.webp?size=256', true, '4 nov. 2026', 4),
    ('Manfoo', 'Manfoo', 'Député', 'Député', 'Membre du groupe SEC.', 'normal', 'https://cdn.discordapp.com/avatars/327414679213441037/fd630e7f36ad15c644091de3f840e957.webp?size=256', false, '', 5),
    ('nyxy.doll', 'nyxy.doll', 'Député', 'Député', 'Membre du groupe SEC.', 'normal', 'https://cdn.discordapp.com/avatars/851878644799373332/1b68a1f28633fb882235747592cac60b.webp?size=256', false, '', 6),
    ('TheRealSpaghetti824', 'TheRealSpaghetti824', 'Député', 'Député', 'Membre du groupe SEC.', 'normal', 'https://cdn.discordapp.com/avatars/1167876821208006748/73d22794fba115ddb7841ed168920350.webp?size=256', false, '', 7),
    ('Ur lover R.zd X0', 'Ur lover R.zd X0', 'Député', 'Député', 'Membre du groupe SEC.', 'normal', 'https://cdn.discordapp.com/avatars/1017167151905378415/7a8d27ea2a15a95e09683350a2fc1138.webp?size=256', false, '', 8),
    ('Xaltoy', 'Xaltoy', 'Député', 'Député', 'Membre du groupe SEC.', 'normal', 'https://cdn.discordapp.com/avatars/1470175498045886586/c412e394a5abbe2220f312bad693cd81.webp?size=256', false, '', 9),
    ('Farmer', 'Farmer', 'Membre', 'Membre', 'Membre de la FSE.', 'normal', null, false, '', 10)
) as v(nom, fiche, badge, titre, description, style, photo_url, est_bureau, depuis, ordre)
where not exists (select 1 from public.membres_officiels);

-- Contenus affichés au départ : questions fréquentes, puis textes courts de l'accueil (plus bas).
-- FAQ : insérées seulement si la table est vide (une FAQ supprimée depuis le site ne revient pas).
insert into public.contenus (type, cle, titre, texte, icone, ordre, brouillon)
select * from (values
    ('faq', null, 'C’est quoi la FSE ?', 'La Fédération Socialiste et Écologiste réunit socialisme et écologie politique : rendre aux travailleurs la maîtrise de ce qu’ils produisent, sur une planète aux ressources limitées.

Nous portons un projet de rupture avec le capitalisme.', '🌹', 1, false),
    ('faq', null, 'C’est quoi le groupe SEC ?', 'Socialistes, Écologistes et Communalistes : la force parlementaire de la FSE à l’Hémicycle.

Il compte 6 députés.', '🏛️', 2, false),
    ('faq', null, 'Que propose le Manifeste ?', 'Huit axes : une économie pour une planète finie, le travail libéré et protégé, des services publics et un patrimoine commun, une justice qui répare, la démocratie partout, une Constitution pour le peuple souverain, l’égalité, et l’humanité pour horizon.

Le détail est dans la section Manifeste.', '📜', 3, false),
    ('faq', null, 'Qui dirige la FSE ?', 'Le Directeur est TryptoBuball. Le Bureau compte aussi Lay (1er Secrétaire adjoint), Tom C. (Secrétaire général) et Farès (Renouveau), président du groupe SEC.

Retrouve-les dans les sections Bureau et Membres.', '👥', 4, false),
    ('faq', null, 'Comment rejoindre la FSE ?', 'Tout se passe sur le serveur Discord de la simulation parlementaire L’Hémicycle.

Rejoindre le Discord : https://discord.gg/Z5XBs6MRvn', '💬', 5, false)
) as v(type, cle, titre, texte, icone, ordre, brouillon)
where not exists (select 1 from public.contenus);

-- Textes courts de l'accueil (accroche, titres et sous-titres de sections, badges, libellés des chiffres clés,
-- liens et bas de page) : chaque clé absente est ajoutée. Un texte déjà présent, même modifié ou en brouillon,
-- n'est jamais écrasé. Les clés correspondent aux attributs data-contenu de index.html.
-- Dans un titre de section, le mot entre deux astérisques (*Bureau*) est mis en couleur sur le site.
insert into public.contenus (type, cle, titre, texte, icone, ordre, brouillon)
select 'texte', v.cle, v.titre, v.texte, '', v.ordre, false
from (values
    ('hero', 'Accroche de l’accueil', 'Pour une République socialiste, écologique et universelle. Reprendre en commun la maîtrise de nos vies.', 1),
    ('presentation', 'Présentation — Qui sommes-nous ?', 'La FSE réunit socialisme et écologie politique : rendre aux travailleurs la maîtrise de ce qu’ils produisent sur une planète aux ressources limitées. Nous portons un projet de rupture avec le capitalisme.', 2),
    ('groupe_sec', 'Présentation — Le Groupe SEC', 'Socialistes, Écologistes et Communalistes — force parlementaire de la FSE à l’Hémicycle. 6 députés engagés pour porter nos textes et défendre nos convictions.', 3),
    ('manifeste_citation', 'Citation du Manifeste', '« Les crises que nous traversons sont les effets d’un même système, le capitalisme. Abolir ce système ouvre la voie à une vie plus large, plus libre, plus sûre et plus belle. »', 4),
    ('hero_tag_1', 'Accueil — badge 1', 'Anticapitalisme', 10),
    ('hero_tag_2', 'Accueil — badge 2', 'Bifurcation Écologique', 11),
    ('hero_tag_3', 'Accueil — badge 3', 'Démocratie Réelle', 12),
    ('about_titre', 'Présentation — titre « Qui sommes-nous ? »', 'Qui sommes-nous ?', 13),
    ('stat_1_label', 'Chiffres clés — libellé 1', 'Limites dépassées', 14),
    ('stat_2_label', 'Chiffres clés — libellé 2', 'Patrimoine hérité', 15),
    ('stat_3_label', 'Chiffres clés — libellé 3', 'Députés SEC', 16),
    ('stat_4_label', 'Chiffres clés — libellé 4', 'Adhérents', 17),
    ('stat_5_label', 'Chiffres clés — libellé 5', 'Rupture', 18),
    ('groupe_sec_titre', 'Présentation — titre « Le Groupe SEC »', 'Le Groupe SEC', 19),
    ('groupe_sec_badge', 'Présentation — badge « Directeur FSE »', 'Directeur FSE : TryptoBuball', 20),
    ('bureau_kicker', 'Bureau — petit titre', 'Direction', 21),
    ('bureau_sous_titre', 'Bureau — sous-titre', 'Cliquez sur un membre du Bureau pour découvrir son rôle et sa mission.', 22),
    ('assemblee_kicker', 'Assemblée — petit titre', 'IIIe Législature', 23),
    ('assemblee_sous_titre', 'Assemblée — sous-titre', '49 députés, 7 groupes parlementaires.', 24),
    ('textes_kicker', 'Textes déposés — petit titre', 'Initiative parlementaire', 25),
    ('textes_sous_titre', 'Textes déposés — sous-titre', 'Les propositions de loi portées par notre groupe à l’Hémicycle.', 26),
    ('votes_kicker', 'Votes — petit titre', 'Scrutins publics', 27),
    ('votes_sous_titre', 'Votes — sous-titre', 'Les derniers scrutins à l’Hémicycle et le vote du groupe SEC.', 28),
    ('agenda_kicker', 'Agenda — petit titre', 'Agenda', 29),
    ('agenda_sous_titre', 'Agenda — sous-titre', 'Les séances et les temps forts de la FSE et du groupe SEC.', 30),
    ('manifeste_kicker', 'Manifeste — petit titre', 'Programme 2026', 31),
    ('manifeste_sous_titre', 'Manifeste — sous-titre', 'Pour une République socialiste, écologique et universelle.', 32),
    ('faq_kicker', 'FAQ — petit titre', 'Pour comprendre', 33),
    ('faq_sous_titre', 'FAQ — sous-titre', 'Les réponses essentielles en quelques lignes.', 34),
    ('membres_kicker', 'Membres — petit titre', 'Équipe', 35),
    ('membres_sous_titre', 'Membres — sous-titre', 'Cliquez sur un membre pour découvrir sa fiche et son profil.', 36),
    ('presse_kicker', 'Presse — petit titre', 'Dans les journaux', 37),
    ('presse_sous_titre', 'Presse — sous-titre', 'Les journaux de gauche de l’Hémicycle, à lire sur Hémicycle Presse.', 38),
    ('votes_lien', 'Votes — texte du lien', 'Voir tous les votes →', 39),
    ('agenda_lien', 'Agenda — texte du lien', 'Voir tout l’agenda →', 40),
    ('cta_titre', 'Bas de page — titre', 'Prêt à faire entendre votre voix ?', 41),
    ('cta_texte', 'Bas de page — texte', 'Rejoignez la simulation parlementaire L’Hémicycle avec la FSE et le groupe SEC.', 42),
    ('annonces_titre', 'Annonces — titre de section', 'Annonces', 43),
    ('sondages_titre', 'Sondages — titre de section', 'Sondages', 44),
    ('bureau_titre', 'Bureau — titre', 'Le *Bureau* de la FSE', 45),
    ('assemblee_titre', 'Assemblée — titre', 'Assemblée *& Groupe SEC*', 46),
    ('textes_titre', 'Textes déposés — titre', 'Textes *déposés* par la SEC', 47),
    ('votes_titre', 'Votes — titre', 'Derniers *votes*', 48),
    ('agenda_titre', 'Agenda — titre', 'Prochains *rendez-vous*', 49),
    ('manifeste_titre', 'Manifeste — titre', 'Le *Manifeste*', 50),
    ('faq_titre', 'FAQ — titre', 'Questions *fréquentes*', 51),
    ('membres_titre', 'Membres — titre', 'Nos *Membres*', 52),
    ('presse_titre', 'Presse — titre', 'La *Presse*', 53)
) as v(cle, titre, texte, ordre)
where not exists (select 1 from public.contenus c where c.cle = v.cle);

-- Sécurité par ligne : lecture publique seulement (membres visibles, contenus publiés).
alter table public.membres_officiels enable row level security;
alter table public.contenus           enable row level security;
revoke all on public.membres_officiels from anon, authenticated;
revoke all on public.contenus          from anon, authenticated;
grant all on public.membres_officiels, public.contenus to service_role;

grant select on public.membres_officiels to anon, authenticated;
drop policy if exists "membres officiels lecture publique" on public.membres_officiels;
create policy "membres officiels lecture publique" on public.membres_officiels
    for select to anon, authenticated using (actif);

grant select on public.contenus to anon, authenticated;
drop policy if exists "contenus lecture publique" on public.contenus;
create policy "contenus lecture publique" on public.contenus
    for select to anon, authenticated using (not brouillon);

-- ============================================================================
-- 20) Boîte à idées : propositions des membres, lues et traitées par les modérateurs.
--     - Chaque compte propose une idée (10 à 1000 caractères) et ne voit que les siennes.
--     - Les modérateurs voient toutes les idées, changent leur statut et répondent.
--     - Une idée peut être retirée par son auteur ou par un modérateur.
--     Le script peut être relancé sans danger.
-- ============================================================================
create table if not exists public.idees (
    id         uuid primary key default gen_random_uuid(),
    auteur_id  uuid not null references auth.users(id) on delete cascade,
    texte      text not null check (char_length(texte) between 10 and 1000),
    statut     text not null default 'nouvelle' check (statut in ('nouvelle', 'etudiee', 'acceptee', 'refusee')),
    reponse    text check (reponse is null or char_length(reponse) <= 600),
    traite_par uuid references auth.users(id) on delete set null,
    traite_le  timestamptz,
    cree_le    timestamptz not null default now()
);
create index if not exists idees_cree_le_idx on public.idees (cree_le desc);

alter table public.idees enable row level security;
revoke all on public.idees from anon, authenticated;
grant select, delete on public.idees to authenticated;
grant insert (auteur_id, texte) on public.idees to authenticated;
grant update (statut, reponse, traite_par, traite_le) on public.idees to authenticated;
grant all on public.idees to service_role;
drop policy if exists "idees voir les miennes ou tout (moderateur)" on public.idees;
create policy "idees voir les miennes ou tout (moderateur)" on public.idees
    for select to authenticated
    using (auteur_id = (select auth.uid()) or (select prive.est_moderateur()));
drop policy if exists "idee creer la mienne" on public.idees;
create policy "idee creer la mienne" on public.idees
    for insert to authenticated
    with check (auteur_id = (select auth.uid()));
drop policy if exists "idee traiter (moderateur)" on public.idees;
create policy "idee traiter (moderateur)" on public.idees
    for update to authenticated
    using ((select prive.est_moderateur()))
    with check ((select prive.est_moderateur()));
drop policy if exists "idee supprimer (auteur ou moderateur)" on public.idees;
create policy "idee supprimer (auteur ou moderateur)" on public.idees
    for delete to authenticated
    using (auteur_id = (select auth.uid()) or (select prive.est_moderateur()));

-- ============================================================================
-- 21) Notifications sur le téléphone (Web Push).
--     - Chaque appareil qui active les notifications range ici son abonnement (une ligne par compte et par appareil).
--     - Chacun ne lit, n'ajoute et ne supprime que ses propres abonnements.
--     - L'Edge Function « push » (clé secrète) lit les abonnements pour envoyer les notifications.
--     - La colonne notifications.push_envoye_le évite d'envoyer deux fois la même notification sur le téléphone.
--     Le script peut être relancé sans danger.
-- ============================================================================
create table if not exists public.push_abonnements (
    id       uuid primary key default gen_random_uuid(),
    user_id  uuid not null references auth.users(id) on delete cascade,
    endpoint text not null,
    p256dh   text not null,
    auth     text not null,
    appareil text not null default '' check (char_length(appareil) <= 200),
    cree_le  timestamptz not null default now(),
    maj_le   timestamptz not null default now(),
    unique (user_id, endpoint)
);
create index if not exists push_abonnements_user_idx on public.push_abonnements (user_id);

alter table public.push_abonnements enable row level security;
revoke all on public.push_abonnements from anon, authenticated;
grant select, delete on public.push_abonnements to authenticated;
grant insert (user_id, endpoint, p256dh, auth, appareil) on public.push_abonnements to authenticated;
grant update (p256dh, auth, appareil, maj_le) on public.push_abonnements to authenticated;
grant all on public.push_abonnements to service_role;
drop policy if exists "push voir les miens" on public.push_abonnements;
create policy "push voir les miens" on public.push_abonnements
    for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "push ajouter les miens" on public.push_abonnements;
create policy "push ajouter les miens" on public.push_abonnements
    for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "push modifier les miens" on public.push_abonnements;
create policy "push modifier les miens" on public.push_abonnements
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
drop policy if exists "push supprimer les miens" on public.push_abonnements;
create policy "push supprimer les miens" on public.push_abonnements
    for delete to authenticated using (user_id = (select auth.uid()));

alter table public.notifications add column if not exists push_envoye_le timestamptz;

-- Déclencheur : à chaque notification créée, on prévient l'Edge Function « push » (en arrière-plan, sans bloquer).
-- Sans l'extension pg_net ou sans la fonction déployée, l'appel est simplement ignoré : le site continue de marcher.
-- La passerelle Supabase demande l'en-tête « apikey » (clé publiable) en plus de « Authorization ».
create extension if not exists pg_net with schema "extensions";
create or replace function prive.notifier_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    begin
        perform net.http_post(
            url := 'https://rpfohfimibbgxnjnksut.supabase.co/functions/v1/push',
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'apikey', 'sb_publishable_CdnBjF22-cvLW3qQR_QeOA_ECsevyNP',
                'Authorization', 'Bearer sb_publishable_CdnBjF22-cvLW3qQR_QeOA_ECsevyNP'
            ),
            body := jsonb_build_object('action', 'notifier', 'notification_id', new.id),
            timeout_milliseconds := 5000
        );
    exception when others then
        null;
    end;
    return new;
end;
$$;
revoke all on function prive.notifier_push() from public, anon, authenticated;
drop trigger if exists notifier_push on public.notifications;
create trigger notifier_push
    after insert on public.notifications
    for each row execute function prive.notifier_push();

-- ============================================================================
-- 22) Améliorations : un appareil pour un seul compte, préférences de notifications sur le téléphone,
--     notifications des idées, rappels d'agenda, rappels et résultats des sondages.
--     Le script peut être relancé sans danger.
-- ============================================================================

-- 22.1) Un appareil (un navigateur) abonné n'appartient qu'à un seul compte.
--       Quand un compte enregistre son abonnement, les lignes des autres comptes pour le même appareil
--       sont retirées : sur un navigateur partagé, personne ne reçoit les notifications d'un autre compte.
create or replace function prive.appareil_un_seul_compte()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    delete from public.push_abonnements a
    where a.endpoint = new.endpoint
      and a.user_id <> new.user_id;
    return new;
end;
$$;
revoke all on function prive.appareil_un_seul_compte() from public, anon, authenticated;
drop trigger if exists appareil_un_seul_compte on public.push_abonnements;
create trigger appareil_un_seul_compte
    after insert or update on public.push_abonnements
    for each row execute function prive.appareil_un_seul_compte();

-- Nettoyage des doublons déjà présents : on garde la ligne la plus récente pour chaque appareil.
delete from public.push_abonnements a
using public.push_abonnements b
where a.endpoint = b.endpoint
  and a.user_id <> b.user_id
  and (a.maj_le, a.id) < (b.maj_le, b.id);

-- 22.2) Préférences par compte pour les notifications sur le téléphone.
--       « types_desactives » liste les types que la personne ne veut pas recevoir sur son téléphone.
--       Sans ligne ou liste vide : tout est envoyé. Les notifications du site restent toujours visibles.
create table if not exists public.push_preferences (
    user_id          uuid primary key references auth.users(id) on delete cascade,
    types_desactives text[] not null default '{}',
    maj_le           timestamptz not null default now(),
    constraint push_preferences_types_check
        check (types_desactives <@ array['annonce', 'sondage', 'reponse', 'mention', 'reaction', 'role', 'demande', 'idee', 'agenda', 'systeme']::text[])
);
alter table public.push_preferences enable row level security;
revoke all on public.push_preferences from anon, authenticated;
grant select, delete on public.push_preferences to authenticated;
grant insert (user_id, types_desactives, maj_le) on public.push_preferences to authenticated;
grant update (types_desactives, maj_le) on public.push_preferences to authenticated;
grant all on public.push_preferences to service_role;
drop policy if exists "preferences push voir les miennes" on public.push_preferences;
create policy "preferences push voir les miennes" on public.push_preferences
    for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "preferences push creer les miennes" on public.push_preferences;
create policy "preferences push creer les miennes" on public.push_preferences
    for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "preferences push modifier les miennes" on public.push_preferences;
create policy "preferences push modifier les miennes" on public.push_preferences
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
drop policy if exists "preferences push supprimer les miennes" on public.push_preferences;
create policy "preferences push supprimer les miennes" on public.push_preferences
    for delete to authenticated using (user_id = (select auth.uid()));

-- 22.3) Nouveau type de notification « idee » : l'auteur est prévenu quand son idée avance
--       (statut changé ou réponse ajoutée par un modérateur).
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
    check (type in ('annonce', 'sondage', 'role', 'reaction', 'reponse', 'mention', 'demande', 'agenda', 'systeme', 'idee'));

create or replace function prive.notifier_idee()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    v_reponse text := coalesce(nullif(trim(new.reponse), ''), '');
    v_titre text;
    v_texte text;
begin
    if new.auteur_id is null or (select auth.uid()) = new.auteur_id then
        return new;
    end if;
    if new.statut is distinct from old.statut then
        v_titre := case new.statut
            when 'etudiee' then 'Ton idée est à l’étude'
            when 'acceptee' then 'Ton idée a été acceptée'
            when 'refusee' then 'Ton idée a été refusée'
            else 'Ton idée a changé de statut' end;
        v_texte := 'Ton idée « ' || left(new.texte, 120) || ' » : ' ||
            case new.statut
                when 'etudiee' then 'elle est maintenant à l’étude.'
                when 'acceptee' then 'elle a été acceptée.'
                when 'refusee' then 'elle a été refusée.'
                else 'son statut a changé.' end;
        if v_reponse <> '' then
            v_texte := v_texte || ' Réponse : ' || left(v_reponse, 300);
        end if;
        insert into public.notifications (user_id, type, titre, texte, lien)
        values (new.auteur_id, 'idee', v_titre, v_texte, '/compte/#carte-idees');
    elsif new.reponse is distinct from old.reponse and v_reponse <> '' then
        insert into public.notifications (user_id, type, titre, texte, lien)
        values (new.auteur_id, 'idee', 'Réponse à ton idée',
                'Ton idée « ' || left(new.texte, 120) || ' » : ' || left(v_reponse, 300),
                '/compte/#carte-idees');
    end if;
    return new;
end;
$$;
revoke all on function prive.notifier_idee() from public, anon, authenticated;
drop trigger if exists notifier_idee on public.idees;
create trigger notifier_idee
    after update of statut, reponse on public.idees
    for each row execute function prive.notifier_idee();

-- 22.4) Rappels d'agenda : le soir de la veille et le matin même, les personnes qui ont répondu
--       « Je participe » ou « Peut-être » reçoivent une notification (site + téléphone).
alter table public.evenements add column if not exists rappel_envoye_le timestamptz;

-- Si la date d'un événement change, le rappel pourra repartir pour la nouvelle date.
create or replace function prive.reinitialiser_rappel_evenement()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    if new.date is distinct from old.date then
        new.rappel_envoye_le := null;
    end if;
    return new;
end;
$$;
revoke all on function prive.reinitialiser_rappel_evenement() from public, anon, authenticated;
drop trigger if exists reinitialiser_rappel_evenement on public.evenements;
create trigger reinitialiser_rappel_evenement
    before update on public.evenements
    for each row execute function prive.reinitialiser_rappel_evenement();

-- Envoie les rappels d'agenda dus. Appelée par la planification (pg_cron), jamais par le site.
-- Avant midi (heure de Paris) : événements d'aujourd'hui. Après midi : événements de demain.
create or replace function prive.envoyer_rappels_agenda()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
    v_today date := (now() at time zone 'Europe/Paris')::date;
    v_matin boolean := extract(hour from now() at time zone 'Europe/Paris') < 12;
    v_evt record;
    v_quand text;
    v_nb integer := 0;
begin
    for v_evt in
        select e.id, e.date, e.titre, e.lieu
        from public.evenements e
        where e.rappel_envoye_le is null
          and e.date = case when v_matin then v_today else v_today + 1 end
    loop
        v_quand := case when v_matin then 'aujourd’hui' else 'demain' end;
        insert into public.notifications (user_id, type, titre, texte, lien)
        select p.user_id, 'agenda',
               'Rappel : ' || left(v_evt.titre, 90),
               'C’est ' || v_quand || ' (' || to_char(v_evt.date, 'DD/MM/YYYY') || ') : « ' || v_evt.titre || ' »'
                   || coalesce(' — ' || v_evt.lieu, '')
                   || '. Tu as répondu « ' || case p.reponse when 'participe' then 'Je participe' else 'Peut-être' end || ' ».',
               '/agenda/'
        from public.evenements_presence p
        where p.evenement_id = v_evt.id
          and p.reponse in ('participe', 'peut_etre');
        update public.evenements set rappel_envoye_le = now() where id = v_evt.id;
        v_nb := v_nb + 1;
    end loop;
    return v_nb;
end;
$$;
revoke all on function prive.envoyer_rappels_agenda() from public, anon, authenticated;

-- 22.5) Sondages : rappel la veille de la clôture aux personnes qui n'ont pas voté,
--       et notification des résultats à la clôture (à la main ou à la date de clôture).
alter table public.sondages add column if not exists rappel_envoye_le timestamptz;
alter table public.sondages add column if not exists resultats_envoyes_le timestamptz;

-- Personnes qui peuvent voter à un sondage : rôles autorisés, bureau, président, modérateur ou permission « sondages ».
create or replace function prive.eligibles_sondage(p_sondage uuid)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
    select r.user_id
    from public.roles_site r
    join public.sondages s on s.id = p_sondage
    where r.role = any (s.roles_vote)
       or r.role in ('bureau', 'president', 'moderateur')
       or 'sondages' = any (r.permissions);
$$;
revoke all on function prive.eligibles_sondage(uuid) from public, anon, authenticated;

create or replace function prive.envoyer_rappels_sondages()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
    v_heure integer := extract(hour from now() at time zone 'Europe/Paris');
    v_s record;
    v_nb integer := 0;
begin
    -- Pas de notification la nuit (heure de Paris : 8 h à 21 h).
    if v_heure < 8 or v_heure >= 21 then
        return 0;
    end if;

    -- 1) Rappel avant la clôture : sondages ouverts qui se terminent dans moins de 24 h.
    for v_s in
        select s.id, s.question, s.roles_vote
        from public.sondages s
        where s.rappel_envoye_le is null
          and not s.clos
          and s.cloture_le is not null
          and s.cloture_le > now()
          and s.cloture_le <= now() + interval '24 hours'
    loop
        insert into public.notifications (user_id, type, titre, texte, lien)
        select e.uid, 'sondage', 'Dernier jour pour voter',
               'Le sondage « ' || v_s.question || ' » se termine bientôt et tu n’as pas encore voté.',
               '/sondages/'
        from prive.eligibles_sondage(v_s.id) as e(uid)
        where not exists (
            select 1 from public.sondage_votes v
            where v.sondage_id = v_s.id and v.user_id = e.uid
        );
        update public.sondages set rappel_envoye_le = now() where id = v_s.id;
        v_nb := v_nb + 1;
    end loop;

    -- 2) Résultats à la clôture.
    for v_s in
        select s.id, s.question, s.roles_vote, s.resultats_avant_cloture
        from public.sondages s
        where s.resultats_envoyes_le is null
          and (s.clos or (s.cloture_le is not null and s.cloture_le <= now()))
    loop
        insert into public.notifications (user_id, type, titre, texte, lien)
        select e.uid, 'sondage', 'Sondage clôturé',
               'Le sondage « ' || v_s.question || ' » est clôturé.'
                   || case when v_s.resultats_avant_cloture then '' else ' Les résultats sont maintenant visibles.' end,
               '/sondages/'
        from prive.eligibles_sondage(v_s.id) as e(uid);
        update public.sondages set resultats_envoyes_le = now() where id = v_s.id;
        v_nb := v_nb + 1;
    end loop;

    return v_nb;
end;
$$;
revoke all on function prive.envoyer_rappels_sondages() from public, anon, authenticated;

-- 22.6) Planification des envois (pg_cron, heure UTC : 6 h = 7-8 h à Paris, 17 h = 18-19 h à Paris).
--       Si pg_cron n'est pas activée, l'activer dans Supabase (Database → Extensions → pg_cron)
--       puis relancer ce bloc.
do $$
begin
    begin
        create extension if not exists pg_cron with schema extensions;
    exception when others then
        raise notice 'pg_cron : %', sqlerrm;
    end;

    if not exists (select 1 from pg_extension where extname = 'pg_cron') then
        raise notice 'pg_cron absente : les rappels ne partiront pas tant que l''extension n''est pas activée.';
        return;
    end if;

    begin
        perform cron.unschedule(jobid) from cron.job
        where jobname in ('fse-rappels-agenda-matin', 'fse-rappels-agenda-soir', 'fse-rappels-sondages');
        perform cron.schedule('fse-rappels-agenda-matin', '0 6 * * *', $c$ select prive.envoyer_rappels_agenda(); $c$);
        perform cron.schedule('fse-rappels-agenda-soir', '0 17 * * *', $c$ select prive.envoyer_rappels_agenda(); $c$);
        perform cron.schedule('fse-rappels-sondages', '20 * * * *', $c$ select prive.envoyer_rappels_sondages(); $c$);
        raise notice 'Rappels planifiés (pg_cron).';
    exception when others then
        raise notice 'Planification impossible : %', sqlerrm;
    end;
end;
$$;

-- ============================================================================
-- 23) Activité publique des profils (/profil/).
--     - Votes aux sondages PUBLICS seulement : un sondage est public quand tous les rôles peuvent y voter
--       (roles_vote contient membre, bureau, depute, president et moderateur). Les sondages réservés à
--       certains rôles restent privés et n'apparaissent jamais.
--       Le vote n'est publié que si les résultats du sondage sont visibles (résultats montrés avant la
--       clôture, ou sondage clôturé à la main ou par sa date).
--     - Présence annoncée aux événements à venir (date du jour ou plus tard) : seulement « participe »
--       et « peut_etre » (jamais « absent »).
--     Le script peut être relancé sans danger.
-- ============================================================================
create or replace view public.profils_votes_publics
with (security_barrier = true) as
select v.user_id,
       v.sondage_id,
       s.question,
       s.cree_le as sondage_cree_le,
       v.abstention,
       o.texte as option_texte
from public.sondage_votes v
join public.sondages s on s.id = v.sondage_id
left join public.sondage_options o on o.id = v.option_id and o.sondage_id = v.sondage_id
where s.roles_vote @> array['membre', 'bureau', 'depute', 'president', 'moderateur']::text[]
  and (s.resultats_avant_cloture or s.clos or (s.cloture_le is not null and s.cloture_le <= now()));
revoke all on public.profils_votes_publics from anon, authenticated;
grant select on public.profils_votes_publics to anon, authenticated, service_role;

create or replace view public.profils_presence_publique
with (security_barrier = true) as
select p.user_id,
       p.evenement_id,
       e.date,
       e.titre,
       e.lieu,
       p.reponse
from public.evenements_presence p
join public.evenements e on e.id = p.evenement_id
where p.reponse in ('participe', 'peut_etre')
  and e.date >= current_date;
revoke all on public.profils_presence_publique from anon, authenticated;
grant select on public.profils_presence_publique to anon, authenticated, service_role;
