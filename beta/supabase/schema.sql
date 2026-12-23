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

-- 3) Partie privée du compte : rôle sur le site, lien Discord, rôles Discord lus.
--    Rôles possibles : membre (membre lambda), bureau (Bureau de la FSE), depute (député SEC), moderateur (gère le site).
--    Aucune écriture directe depuis le site : seuls les modérateurs (fonctions serveur)
--    et les Edge Functions (clé secrète) modifient ces valeurs.
create table if not exists public.roles_site (
    user_id           uuid primary key references auth.users(id) on delete cascade,
    role              text not null default 'membre' check (role in ('membre', 'bureau', 'depute', 'moderateur')),
    role_manuel       boolean not null default false,
    role_discord      text check (role_discord in ('membre', 'bureau', 'depute', 'moderateur')),
    discord_id        text unique,
    discord_nom       text,
    discord_roles     text[] not null default '{}',
    discord_roles_lus boolean not null default false,
    maj_le            timestamptz not null default now()
);

-- Met à jour la règle des rôles si la table existait déjà (ajout du rôle « bureau »).
alter table public.roles_site drop constraint if exists roles_site_role_check;
alter table public.roles_site add constraint roles_site_role_check
    check (role in ('membre', 'bureau', 'depute', 'moderateur'));
alter table public.roles_site drop constraint if exists roles_site_role_discord_check;
alter table public.roles_site add constraint roles_site_role_discord_check
    check (role_discord in ('membre', 'bureau', 'depute', 'moderateur'));

-- 4) Annonces du groupe (publiées par les membres du bureau, les députés et les modérateurs).
create table if not exists public.annonces (
    id        uuid primary key default gen_random_uuid(),
    auteur_id uuid references auth.users(id) on delete set null,
    titre     text not null check (char_length(titre) between 3 and 80),
    texte     text not null check (char_length(texte) between 3 and 600),
    cree_le   timestamptz not null default now()
);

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

create or replace function prive.est_moderateur()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.mon_role() = 'moderateur';
$$;

-- Membres du bureau, députés et modérateurs : les seuls comptes qui peuvent publier une annonce.
create or replace function prive.peut_publier()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select prive.mon_role() in ('bureau', 'depute', 'moderateur');
$$;

revoke all on function prive.mon_role() from public, anon;
revoke all on function prive.est_moderateur() from public, anon;
revoke all on function prive.peut_publier() from public, anon;
grant execute on function prive.mon_role() to authenticated, service_role;
grant execute on function prive.est_moderateur() to authenticated, service_role;
grant execute on function prive.peut_publier() to authenticated, service_role;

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

-- Par défaut, on retire tous les droits aux visiteurs et aux comptes connectés.
-- Ensuite, on rend seulement ce qui est utile. Le service_role (côté serveur) garde tout.
revoke all on public.fiches_officielles from anon, authenticated;
revoke all on public.profils            from anon, authenticated;
revoke all on public.roles_site         from anon, authenticated;
revoke all on public.annonces           from anon, authenticated;
revoke all on public.journal_moderation from anon, authenticated;

-- Les Edge Functions (clé secrète, rôle service_role) gardent tous les droits sur les tables.
grant all on public.fiches_officielles, public.profils, public.roles_site, public.annonces, public.journal_moderation to service_role;
grant select on public.profils_publics to service_role;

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

-- Annonces : lecture publique ; publication par un membre du bureau, un député ou un modérateur ;
-- suppression par l'auteur ou par un modérateur. Aucune modification.
grant select on public.annonces to anon, authenticated;
grant insert, delete on public.annonces to authenticated;
drop policy if exists "annonces lecture publique" on public.annonces;
create policy "annonces lecture publique" on public.annonces
    for select to anon, authenticated using (true);
drop policy if exists "annonce publier (depute ou moderateur)" on public.annonces;
drop policy if exists "annonce publier (bureau, depute ou moderateur)" on public.annonces;
create policy "annonce publier (bureau, depute ou moderateur)" on public.annonces
    for insert to authenticated
    with check (auteur_id = (select auth.uid()) and (select prive.peut_publier()));
drop policy if exists "annonce supprimer (auteur ou moderateur)" on public.annonces;
create policy "annonce supprimer (auteur ou moderateur)" on public.annonces
    for delete to authenticated
    using (auteur_id = (select auth.uid()) or (select prive.est_moderateur()));

-- Journal de modération : visible par le modérateur seulement. Aucune écriture directe.
grant select on public.journal_moderation to authenticated;
drop policy if exists "journal visible par le moderateur" on public.journal_moderation;
create policy "journal visible par le moderateur" on public.journal_moderation
    for select to authenticated using ((select prive.est_moderateur()));

-- ============================================================================
-- Vue publique des profils : ce que voit l'accueil (profil + rôle du site).
-- Elle n'expose ni le lien Discord ni les autres infos privées.
-- ============================================================================
create or replace view public.profils_publics
with (security_barrier = true) as
select p.id, p.nom, p.bio, p.fiche, p.cree_le, coalesce(r.role, 'membre') as role
from public.profils p
left join public.roles_site r on r.user_id = p.id;

revoke all on public.profils_publics from anon, authenticated;
grant select on public.profils_publics to anon, authenticated;
