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
create table if not exists public.fiches_officielles (
    fiche      text primary key,
    discord_id text not null unique
);

insert into public.fiches_officielles (fiche, discord_id) values
    ('TryptoBuball',        '1421101019537866762'),
    ('Farmer',              '1383886410724933766'),
    ('Lay',                 '1170840004600266833'),
    ('Clem',                '1566579627848245269'),
    ('Tom C.',              '365124713623846913'),
    ('Farès',               '1317895820414029895'),
    ('Manfoo',              '327414679213441037'),
    ('nyxy.doll',           '851878644799373332'),
    ('TheRealSpaghetti824', '1167876821208006748'),
    ('Ur lover R.zd X0',    '1017167151905378415'),
    ('Xaltoy',              '1470175498045886586')
on conflict (fiche) do update set discord_id = excluded.discord_id;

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

-- 3) Partie privée du compte : rôle sur le site, permissions en plus, lien Discord, rôles Discord lus.
--    Rôles possibles : membre (membre lambda), bureau (Bureau de la FSE), depute (député SEC),
--    president (président du groupe SEC : droits d'un député, plus l'agenda et les sondages),
--    moderateur (gère le site).
--    Permissions possibles (colonne permissions, cochées à la main par le modérateur en plus du rôle) :
--    agenda (gérer l'agenda), sondages (gérer les sondages), annonces (publier et épingler des annonces),
--    moderation (pouvoirs du modérateur : comptes, journal, modération des annonces).
--    role_discord ne contient que les rôles donnés par Discord (membre, bureau, depute, moderateur) :
--    le rôle « president » et les permissions sont choisis à la main par le modérateur.
--    Aucune écriture directe depuis le site : seuls les modérateurs (fonctions serveur)
--    et les Edge Functions (clé secrète) modifient ces valeurs.
create table if not exists public.roles_site (
    user_id           uuid primary key references auth.users(id) on delete cascade,
    role              text not null default 'membre' check (role in ('membre', 'bureau', 'depute', 'president', 'moderateur')),
    permissions       text[] not null default '{}' check (permissions <@ array['agenda', 'sondages', 'annonces', 'moderation']::text[]),
    role_manuel       boolean not null default false,
    role_discord      text check (role_discord in ('membre', 'bureau', 'depute', 'moderateur')),
    discord_id        text unique,
    discord_nom       text,
    discord_roles     text[] not null default '{}',
    discord_roles_lus boolean not null default false,
    maj_le            timestamptz not null default now()
);

-- Met à jour la règle des rôles si la table existait déjà (ajout des rôles « bureau » et « president »).
alter table public.roles_site drop constraint if exists roles_site_role_check;
alter table public.roles_site add constraint roles_site_role_check
    check (role in ('membre', 'bureau', 'depute', 'president', 'moderateur'));
alter table public.roles_site drop constraint if exists roles_site_role_discord_check;
alter table public.roles_site add constraint roles_site_role_discord_check
    check (role_discord in ('membre', 'bureau', 'depute', 'moderateur'));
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
     'Notre texte sur l’impôt plancher sur le patrimoine des foyers les plus fortunés est inscrit à l’ordre du jour.',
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
    sondage_id uuid not null,
    option_id  uuid not null,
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

-- Profils : lecture publique ; chacun modifie seulement son nom et sa bio.
grant select on public.profils to anon, authenticated;
grant update (nom, bio) on public.profils to authenticated;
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
select p.id, p.nom, p.bio, p.fiche, p.cree_le, coalesce(r.role, 'membre') as role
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
where prive.resultats_sondage_visibles(v.sondage_id)
group by v.sondage_id, v.option_id;

revoke all on public.sondages_resultats from anon, authenticated;
grant select on public.sondages_resultats to authenticated;

-- Les Edge Functions (clé secrète) peuvent lire les vues.
grant select on public.profils_publics, public.annonces_reactions, public.sondages_resultats to service_role;
