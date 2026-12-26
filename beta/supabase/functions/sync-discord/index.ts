// Edge Function « sync-discord » — relie le compte du site à l'identité Discord
// et met à jour le rôle du site (visiteur, membre, bureau, député, modérateur). Le rôle « president »
// (président du groupe SEC) est choisi à la main par le modérateur : Discord ne le change pas.
//
// Rôle « visiteur » : compte sans rôle Discord du parti ni fiche qui donne un autre rôle. Les rôles
// Discord connus sont ceux des secrets FSE_DISCORD_ROLES_*, le rôle « Député » (ROLE_DISCORD_DEPUTE)
// et la liste ROLES_PARTI_DISCORD ; un seul d'entre eux donne au moins « membre ».
//
// Appelée par le site juste après une connexion Discord (ou une liaison de compte),
// avec le jeton Discord de la session (provider_token).
// Le site utilise le fournisseur OIDC personnalisé Supabase « custom:discord » (droits openid,
// identify et guilds.members.read seulement, sans adresse e-mail). Le fournisseur intégré « discord » reste accepté.
// Entrée (POST JSON) : { providerToken: "<jeton Discord>" }
// Sortie : { ok: true, role, fiche, ... } ou { erreur: "<code>", message }
//
// La fonction vérifie elle-même que le jeton Discord appartient bien au compte connecté
// (identité Discord du compte Supabase), puis lit les rôles Discord du membre.
// Seule cette fonction (clé secrète côté serveur) peut modifier le rôle du site.
//
// Réglages (secrets de la fonction, dans Supabase → Edge Functions → Secrets) :
//   FSE_DISCORD_GUILD_ID            identifiant du serveur Discord de l'Hémicycle, nécessaire pour lire les rôles du membre.
//                                   Sans lui, le compte garde son rôle Discord déjà connu (ou devient « visiteur »).
//   FSE_DISCORD_ROLES_MODERATEUR    identifiants Discord des rôles qui donnent « modérateur » (séparés par des virgules).
//   FSE_DISCORD_ROLES_BUREAU        identifiants Discord des rôles qui donnent « bureau ».
//   FSE_DISCORD_ROLES_DEPUTE        identifiants Discord des rôles qui donnent « député ».
//   FSE_DISCORD_ROLES_LIBELLES      libellés affichés : « identifiant=Libellé;identifiant=Libellé ».
//   FSE_DISCORD_ADMIN_IDS           identifiants Discord des modérateurs du site (Farès par défaut).

import { withSupabase } from 'npm:@supabase/server@1';

// ===== Réglages lus dans l'environnement de la fonction =====
const listeEnv = (nom: string): string[] =>
  (Deno.env.get(nom) || '').split(',').map((x) => x.trim()).filter(Boolean);

// « identifiant=Libellé » séparés par des « ; » (un libellé peut contenir des espaces et des virgules).
const analyserLibelles = (texte: string | undefined): { id: string; libelle: string }[] =>
  String(texte || '').split(';').map((morceau) => {
    const i = morceau.indexOf('=');
    if (i < 0) return null;
    const id = morceau.slice(0, i).trim();
    const libelle = morceau.slice(i + 1).trim().slice(0, 40);
    return /^\d+$/.test(id) && libelle ? { id, libelle } : null;
  }).filter((x): x is { id: string; libelle: string } => x !== null);

const DISCORD = {
  guildId: (Deno.env.get('FSE_DISCORD_GUILD_ID') || '').trim(),
  rolesBureau: listeEnv('FSE_DISCORD_ROLES_BUREAU'),
  rolesDepute: listeEnv('FSE_DISCORD_ROLES_DEPUTE'),
  rolesModerateur: listeEnv('FSE_DISCORD_ROLES_MODERATEUR'),
  rolesLibelles: analyserLibelles(Deno.env.get('FSE_DISCORD_ROLES_LIBELLES')),
  admins: Deno.env.get('FSE_DISCORD_ADMIN_IDS') !== undefined
    ? listeEnv('FSE_DISCORD_ADMIN_IDS')
    : ['1317895820414029895'], // Farès (administrateur du site)
};

// Rôles Discord du parti donnés par le responsable du site : ils donnent au moins « membre », même si
// FSE_DISCORD_ROLES_LIBELLES ne les contient pas encore. Ce sont : 1er Secrétaire Adjoint, Secrétaire Générale,
// Relations extérieures, Renouveau et Membre du parti. Le rôle « Député » est traité juste après.
const ROLES_PARTI_DISCORD = new Set([
  '1571223355825062189', '1571223997692256336', '1571224237216243873',
  '1571224372889526362', '1430082966654029920',
]);

// Le rôle Discord « Député » donne « député » sur le site, même si FSE_DISCORD_ROLES_DEPUTE ne contient pas son identifiant.
const ROLE_DISCORD_DEPUTE = '1430082966654029921';

// Les 5 membres du Bureau de la FSE (section « Bureau » de l'accueil) : leur fiche donne le rôle « bureau ».
const BUREAU_FICHES = new Set(['TryptoBuball', 'Lay', 'Tom C.', 'Clem', 'Farès']);

// Députés du groupe SEC (groupe.json) : leur fiche donne le rôle « député ».
const nomNormalise = (s: string): string =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// (« Ur lover R.zd X0 » est le nom de sa fiche sur le site ; « ✗0 » est l'orthographe de groupe.json.)
const DEPUTES_GROUPE = new Set([
  'Farmer', 'Farès', 'Manfoo', 'nyxy.doll', 'TheRealSpaghetti824', 'Ur lover R.zd X0', 'Ur lover R.zd ✗0', 'Xaltoy',
].map(nomNormalise));

// Rôles du site acceptés dans roles_site.role : « president » ne vient jamais de Discord,
// il est choisi à la main par le modérateur (role_manuel = true) et gardé tel quel ici.
const ROLES = ['visiteur', 'membre', 'bureau', 'depute', 'president', 'moderateur'];
type Role = 'visiteur' | 'membre' | 'bureau' | 'depute' | 'moderateur';
type RoleSite = Role | 'president';

// Rôles Discord connus : identifiant Discord → rôle du site (facultatif) et libellé affiché (facultatif).
// Discord ne transmet que des identifiants de rôles (jamais leurs noms) : les libellés viennent de FSE_DISCORD_ROLES_LIBELLES.
function construireTableRoles(): Map<string, { role?: Role; libelle?: string }> {
  const table = new Map<string, { role?: Role; libelle?: string }>();
  const ajouter = (id: string, valeurs: { role?: Role; libelle?: string }) =>
    table.set(id, { ...(table.get(id) || {}), ...valeurs });
  DISCORD.rolesModerateur.forEach((id) => ajouter(id, { role: 'moderateur', libelle: 'Modérateur' }));
  DISCORD.rolesBureau.forEach((id) => ajouter(id, { role: 'bureau', libelle: 'Bureau' }));
  DISCORD.rolesDepute.forEach((id) => ajouter(id, { role: 'depute', libelle: 'Député' }));
  // Toujours « député » pour ce rôle du parti, même si FSE_DISCORD_ROLES_DEPUTE ne le liste pas
  // (un libellé de FSE_DISCORD_ROLES_LIBELLES reste appliqué ensuite).
  ajouter(ROLE_DISCORD_DEPUTE, { role: 'depute', libelle: 'Député' });
  DISCORD.rolesLibelles.forEach(({ id, libelle }) => ajouter(id, { libelle }));
  return table;
}
const TABLE_ROLES_DISCORD = construireTableRoles();

// Rôle du site d'après l'identité Discord, du plus fort au plus faible : modérateur (admin ou rôle Discord),
// bureau (rôle Discord ou fiche du Bureau), député (rôle Discord ou fiche du groupe SEC), membre (un rôle
// Discord du parti), visiteur (aucun rôle Discord du parti).
function roleDepuisDiscord(infos: InfosDiscord, fiche: string | null): Role {
  if (DISCORD.admins.includes(infos.id)) return 'moderateur';
  const roles = infos.roles;
  const aRole = (cherche: Role) => roles.some((r) => TABLE_ROLES_DISCORD.get(r)?.role === cherche);
  if (aRole('moderateur')) return 'moderateur';
  if (aRole('bureau') || (fiche !== null && BUREAU_FICHES.has(fiche))) return 'bureau';
  if (aRole('depute') || (fiche !== null && DEPUTES_GROUPE.has(nomNormalise(fiche)))) return 'depute';
  // Un rôle Discord du parti (identifiant donné au site) ou tout rôle configuré prouve l'appartenance au parti.
  return roles.some((r) => ROLES_PARTI_DISCORD.has(r) || TABLE_ROLES_DISCORD.has(r)) ? 'membre' : 'visiteur';
}

// Libellés des rôles Discord du membre, dans l'ordre de la table
// (ex. « Député », « Secrétaire du Renouveau », « Membre du parti »).
function libellesRolesDiscord(roles: string[]): string[] {
  const presents = new Set(roles.map(String));
  const libelles: string[] = [];
  TABLE_ROLES_DISCORD.forEach((valeurs, id) => {
    if (valeurs.libelle && presents.has(id) && !libelles.includes(valeurs.libelle)) libelles.push(valeurs.libelle);
  });
  return libelles;
}

type InfosDiscord = {
  id: string;
  nom: string;
  username: string;
  roles: string[];
  rolesLus: boolean;
  // Vrai si les rôles du serveur n'ont pas pu être lus (réseau, 429, 5xx… ou FSE_DISCORD_GUILD_ID manquant),
  // par opposition à « pas membre du serveur » (404), qui est normal.
  rolesEchec: boolean;
};

// Appel à l'API Discord avec le jeton du membre (limité à 8 secondes).
async function appelDiscord(chemin: string, jeton: string): Promise<Record<string, unknown>> {
  const reponse = await fetch('https://discord.com/api' + chemin, {
    headers: { Authorization: 'Bearer ' + jeton },
    signal: AbortSignal.timeout(8000),
  });
  if (!reponse.ok) throw new Error('Discord ' + chemin + ' → HTTP ' + reponse.status);
  return await reponse.json();
}

// Profil Discord du membre + rôles dans le serveur de l'Hémicycle (si FSE_DISCORD_GUILD_ID est configuré).
async function infosDiscord(jeton: string): Promise<InfosDiscord> {
  const u = await appelDiscord('/users/@me', jeton);
  const infos: InfosDiscord = {
    id: String(u.id || ''),
    nom: String(u.global_name || u.username || 'Membre Discord').slice(0, 30),
    username: String(u.username || ''),
    roles: [],
    rolesLus: false,
    rolesEchec: false,
  };
  if (!infos.id) throw new Error('profil Discord sans identifiant');
  if (DISCORD.guildId) {
    try {
      const reponse = await fetch(
        'https://discord.com/api/users/@me/guilds/' + encodeURIComponent(DISCORD.guildId) + '/member',
        { headers: { Authorization: 'Bearer ' + jeton }, signal: AbortSignal.timeout(8000) },
      );
      if (reponse.ok) {
        const membre = await reponse.json();
        if (Array.isArray(membre.roles)) {
          infos.roles = membre.roles.map(String);
          infos.rolesLus = true; // rôles du serveur Discord lus à cette connexion
        } else {
          infos.rolesEchec = true;
        }
      } else {
        // 404 = la personne n'est pas membre du serveur de l'Hémicycle (normal, pas un incident).
        if (reponse.status !== 404) infos.rolesEchec = true;
        console.warn('Discord : rôles du serveur illisibles (' + reponse.status + '). Vérifie FSE_DISCORD_GUILD_ID et que la personne est membre du serveur.');
      }
    } catch (e) {
      // Réseau indisponible ou lecture des rôles impossible : on continue sans les rôles Discord.
      infos.rolesEchec = true;
      console.warn('Discord : lecture des rôles impossible :', e instanceof Error ? e.message : e);
    }
  } else {
    // Sans identifiant de serveur, les rôles Discord ne peuvent pas être lus : même traitement qu'un échec,
    // pour ne pas rétrograder un compte qui a déjà un rôle Discord connu.
    infos.rolesEchec = true;
    console.warn('Discord : FSE_DISCORD_GUILD_ID manquant : rôles du serveur non lus.');
  }
  return infos;
}

// Même calcul que le déclencheur SQL « creer_compte » : nom affiché proposé à l'inscription.
function nomParDefaut(utilisateur: { email?: string | null; user_metadata?: Record<string, unknown> | null }): string {
  const meta = utilisateur.user_metadata || {};
  const texte = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const prefixeEmail = String(utilisateur.email || '').split('@')[0].trim();
  let nom = texte(meta.nom) || texte(meta.full_name) || texte(meta.name) || texte(meta.preferred_username) || prefixeEmail || 'Membre';
  nom = nom.slice(0, 30);
  if (nom.length < 2) nom = 'Membre';
  return nom;
}

type Profil = { nom: string; fiche: string | null };
type LigneRole = {
  role: RoleSite;
  role_manuel: boolean;
  role_discord: Role | null;
  discord_id: string | null;
  discord_roles: string[] | null;
  discord_roles_lus: boolean;
};

const json = (corps: unknown, statut = 200) => Response.json(corps, { status: statut });
const erreur = (statut: number, code: string, message: string) => json({ erreur: code, message }, statut);

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return erreur(405, 'methode', 'Méthode non autorisée.');
    const userId = ctx.userClaims?.id;
    if (!userId) return erreur(401, 'connexion_requise', 'Connexion requise.');

    let corps: { providerToken?: unknown };
    try {
      corps = await req.json();
    } catch {
      return erreur(400, 'donnees_invalides', 'Données invalides.');
    }
    const jeton = typeof corps.providerToken === 'string' ? corps.providerToken.trim() : '';
    if (!jeton || jeton.length > 2000) return erreur(400, 'jeton_absent', 'Jeton Discord absent.');

    const admin = ctx.supabaseAdmin;

    // 1) Lire le profil Discord du membre (et ses rôles dans le serveur de l'Hémicycle).
    let infos: InfosDiscord;
    try {
      infos = await infosDiscord(jeton);
    } catch (e) {
      console.warn('Discord : connexion impossible :', e instanceof Error ? e.message : e);
      return erreur(502, 'discord_erreur', 'Discord n’a pas répondu correctement. Réessaie dans un instant.');
    }

    // 2) Vérifier que ce jeton Discord est bien celui du compte connecté.
    const { data: authData, error: errUser } = await admin.auth.admin.getUserById(userId);
    const utilisateur = authData?.user;
    if (errUser || !utilisateur) {
      console.error('sync-discord : compte introuvable :', errUser?.message || '');
      return erreur(404, 'compte_introuvable', 'Compte introuvable.');
    }
    // Identité Discord : fournisseur personnalisé « custom:discord » (connexion actuelle) ou « discord » (ancienne connexion).
    const identite = (utilisateur.identities || []).find((i) => i.provider === 'custom:discord' || i.provider === 'discord');
    if (!identite) return erreur(400, 'pas_discord', 'Ce compte n’est pas relié à Discord.');
    // L'identifiant Discord du membre est dans l'identité (champ « id » ou « identity_data.provider_id » selon la version).
    const donneesIdentite = (identite.identity_data || {}) as Record<string, unknown>;
    const identifiantsDiscord = [identite.id, donneesIdentite.provider_id, donneesIdentite.sub, donneesIdentite.id]
      .map((v) => (typeof v === 'string' ? v : ''))
      .filter(Boolean);
    if (!identifiantsDiscord.includes(infos.id)) {
      return erreur(403, 'jeton_invalide', 'Ce jeton Discord n’appartient pas à ce compte.');
    }

    // 3) Lire le profil et la ligne de rôle du compte (on les crée s'ils manquent).
    let profil: Profil | null = null;
    let roleLigne: LigneRole | null = null;
    const lire = async () => {
      const [p, r] = await Promise.all([
        admin.from('profils').select('nom, fiche').eq('id', userId).maybeSingle(),
        admin.from('roles_site').select('role, role_manuel, role_discord, discord_id, discord_roles, discord_roles_lus').eq('user_id', userId).maybeSingle(),
      ]);
      profil = (p.data as Profil | null) ?? null;
      roleLigne = (r.data as LigneRole | null) ?? null;
      return p.error || r.error || null;
    };
    let errLecture = await lire();
    if (errLecture) { console.error('sync-discord : lecture impossible :', errLecture.message); return erreur(500, 'serveur', 'Lecture du compte impossible.'); }
    if (!profil || !roleLigne) {
      if (!profil) {
        await admin.from('profils').upsert(
          { id: userId, nom: nomParDefaut(utilisateur) },
          { onConflict: 'id', ignoreDuplicates: true },
        );
      }
      if (!roleLigne) {
        await admin.from('roles_site').upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true });
      }
      errLecture = await lire();
      if (errLecture || !profil || !roleLigne) { console.error('sync-discord : lecture impossible :', errLecture?.message || 'ligne absente'); return erreur(500, 'serveur', 'Lecture du compte impossible.'); }
    }
    const profilActuel: Profil = profil;
    const roleActuel: LigneRole = roleLigne;

    // 4) Contrôles avant toute modification (un compte = un membre, un Discord = un compte).
    if (roleActuel.discord_id && String(roleActuel.discord_id) !== infos.id) {
      return erreur(409, 'compte_lie', 'Ce compte est déjà relié à un autre compte Discord.');
    }
    const { data: dejaLie } = await admin.from('roles_site').select('user_id').eq('discord_id', infos.id).maybeSingle();
    if (dejaLie && dejaLie.user_id !== userId) {
      return erreur(409, 'deja_lie', 'Ce compte Discord est déjà relié à un autre compte du site.');
    }

    // Fiche officielle « Nos membres » dont l'avatar porte cet identifiant Discord.
    const { data: ficheDiscord } = await admin.from('fiches_officielles').select('fiche').eq('discord_id', infos.id).maybeSingle();
    const fiche = ficheDiscord?.fiche ? String(ficheDiscord.fiche) : null;
    let nouvelleFiche: string | null = profilActuel.fiche ?? null;
    const ficheNouvelle = !nouvelleFiche && fiche !== null;
    if (fiche !== null && !nouvelleFiche) {
      const { data: prise } = await admin.from('profils').select('id').eq('fiche', fiche).maybeSingle();
      if (prise && prise.id !== userId) {
        return erreur(409, 'fiche_prise', 'Ta fiche « ' + fiche + ' » est déjà reliée à un autre compte. Contacte un modérateur.');
      }
      nouvelleFiche = fiche;
    }

    // 5) Calculer le rôle et les libellés Discord.
    // Si les rôles du serveur n'ont pas pu être lus (réseau, 429, 5xx… ou FSE_DISCORD_GUILD_ID manquant) et
    // que le compte a déjà un rôle Discord connu, on le garde au lieu de le rétrograder.
    const garderRoles = infos.rolesEchec && roleActuel.role_discord !== null;
    const libelles = garderRoles ? (Array.isArray(roleActuel.discord_roles) ? roleActuel.discord_roles : []) : libellesRolesDiscord(infos.roles);
    const rolesLus = garderRoles ? !!roleActuel.discord_roles_lus : infos.rolesLus;
    const roleDiscord: Role = garderRoles ? (roleActuel.role_discord as Role) : roleDepuisDiscord(infos, nouvelleFiche);
    // Aide au réglage : signale les rôles Discord qui ne sont pas encore configurés côté fonction.
    const inconnus = infos.roles.filter((id) => !TABLE_ROLES_DISCORD.has(id) && !ROLES_PARTI_DISCORD.has(id));
    if (inconnus.length) {
      console.log('Discord : rôles non configurés pour @' + infos.username + ' : ' + inconnus.join(', ')
        + ' (à ajouter dans FSE_DISCORD_ROLES_BUREAU, FSE_DISCORD_ROLES_DEPUTE, FSE_DISCORD_ROLES_MODERATEUR ou FSE_DISCORD_ROLES_LIBELLES).');
    }

    // Le rôle suit Discord, sauf si un modérateur a fixé le rôle à la main.
    // Le dernier modérateur du site reste modérateur (et son rôle est alors figé pour ne pas bloquer la modération).
    let nouveauRole: RoleSite = roleActuel.role;
    let roleManuel = !!roleActuel.role_manuel;
    if (!roleManuel) {
      const dernierModerateur = roleActuel.role === 'moderateur';
      if (dernierModerateur) {
        const { count } = await admin.from('roles_site').select('user_id', { count: 'exact', head: true }).eq('role', 'moderateur');
        if ((count ?? 0) <= 1) {
          if (roleDiscord !== 'moderateur') roleManuel = true; // rôle figé
        } else {
          nouveauRole = roleDiscord;
        }
      } else {
        nouveauRole = roleDiscord;
      }
    }
    if (!ROLES.includes(nouveauRole)) nouveauRole = 'visiteur';

    // Le nom affiché par défaut est remplacé par le nom de la fiche (ex. « Clem »).
    const nomDefaut = nomParDefaut(utilisateur);
    const nouveauNom = (ficheNouvelle && profilActuel.nom === nomDefaut) ? String(fiche).slice(0, 30) : profilActuel.nom;

    // 6) Enregistrer la liaison Discord et le rôle.
    const { error: errProfil } = await admin.from('profils').update({ fiche: nouvelleFiche, nom: nouveauNom }).eq('id', userId);
    if (errProfil) {
      if (errProfil.code === '23505') return erreur(409, 'fiche_prise', 'Cette fiche est déjà reliée à un autre compte.');
      console.error('sync-discord : mise à jour du profil impossible :', errProfil.message);
      return erreur(500, 'serveur', 'Enregistrement impossible.');
    }
    const { error: errRole } = await admin.from('roles_site').update({
      discord_id: infos.id,
      discord_nom: String(infos.username || infos.nom || '').slice(0, 60),
      discord_roles: libelles,
      discord_roles_lus: rolesLus,
      role_discord: roleDiscord,
      role: nouveauRole,
      role_manuel: roleManuel,
      maj_le: new Date().toISOString(),
    }).eq('user_id', userId);
    if (errRole) {
      if (errRole.code === '23505') return erreur(409, 'deja_lie', 'Ce compte Discord est déjà relié à un autre compte du site.');
      console.error('sync-discord : mise à jour du rôle impossible :', errRole.message);
      return erreur(500, 'serveur', 'Enregistrement impossible.');
    }

    return json({
      ok: true,
      role: nouveauRole,
      role_discord: roleDiscord,
      role_manuel: roleManuel,
      fiche: nouvelleFiche,
      discord_roles: libelles,
      discord_roles_lus: rolesLus,
    });
  }),
};
