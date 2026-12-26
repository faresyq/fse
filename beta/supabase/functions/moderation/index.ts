// Edge Function « moderation » — gestion des comptes du site.
//
// Le site ne peut pas modifier les rôles, les fiches des autres comptes, ni supprimer un compte
// (la sécurité par ligne de la base l'interdit). Ces actions passent par cette fonction,
// qui vérifie que la personne connectée est bien modératrice avant d'agir.
// Deux exceptions, sans vérification du rôle de modérateur :
//   - « supprimer_moi » : chaque membre connecté peut supprimer SON PROPRE compte, avec son mot de passe ;
//   - « ajouter_email » : une personne dont le compte a été créé avec Discord (donc sans adresse e-mail,
//     car la connexion Discord ne transmet que le profil et les rôles) ajoute la sienne depuis « Mon compte ».
//
// Entrée (POST JSON, avec le jeton de session) :
//   { action: 'maj', userId, role?, permissions?, fiche?, bio? } → modifie le rôle (ou « auto »), les permissions,
//                                                        la fiche et la bio d'un compte (modérateur)
//     permissions : liste parmi ['agenda', 'sondages', 'annonces', 'moderation'], en plus des droits du rôle.
//   { action: 'supprimer', userId }                  → supprime un compte (profil, rôle, annonces détachées) (modérateur)
//   { action: 'mot_de_passe', userId }               → donne un mot de passe temporaire au compte (renvoyé au modérateur)
//   { action: 'supprimer_moi', motDePasse }          → supprime son propre compte (tout compte connecté, mot de passe vérifié)
//   { action: 'ajouter_email', email }               → ajoute une adresse e-mail à un compte qui n'en a pas (tout compte connecté)
// Sortie : { ok: true } ou { erreur: "<code>", message } (et { ok: true, motDePasse } pour 'mot_de_passe')
// Les actions de modération sont notées dans le journal de modération (table journal_moderation), jamais avec un mot de passe.

import { withSupabase } from 'npm:@supabase/server@1';

const ROLES = ['visiteur', 'membre', 'bureau', 'depute', 'president', 'moderateur'];
const PERMISSIONS = ['agenda', 'sondages', 'annonces', 'moderation'];
const CARACTERES_INTERDITS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const texte = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '');

function validerBio(v: unknown): { valeur?: string; erreur?: string } {
  if (v === undefined) return {};
  if (typeof v !== 'string') return { erreur: 'La bio doit être un texte.' };
  const bio = texte(v);
  if (bio.length > 400) return { erreur: 'La bio ne doit pas dépasser 400 caractères.' };
  if (CARACTERES_INTERDITS.test(bio)) return { erreur: 'La bio contient des caractères interdits.' };
  return { valeur: bio };
}

const json = (corps: unknown, statut = 200) => Response.json(corps, { status: statut });
const erreur = (statut: number, code: string, message: string) => json({ erreur: code, message }, statut);
const estUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// Mot de passe temporaire facile à lire et à dicter : 12 lettres/chiffres en 3 groupes.
// Alphabet sans caractères qui se confondent (I, l, O, o, 0, 1).
const ALPHABET_MDP = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function motDePasseTemporaire(): string {
  const alea = crypto.getRandomValues(new Uint32Array(12));
  let brut = '';
  for (const n of alea) brut += ALPHABET_MDP[n % ALPHABET_MDP.length];
  return `${brut.slice(0, 4)}-${brut.slice(4, 8)}-${brut.slice(8, 12)}`;
}

type LigneRole = { role: string; permissions: string[] | null; role_manuel: boolean; role_discord: string | null; discord_id: string | null };
type LigneProfil = { nom: string; bio: string; fiche: string | null };

// Un compte peut modérer avec le rôle « moderateur » ou avec la permission « moderation ».
const aPouvoirModeration = (role: unknown, permissions: unknown): boolean =>
  role === 'moderateur' || (Array.isArray(permissions) && permissions.includes('moderation'));

// Efface la photo de profil d'un compte dans le bucket Storage « avatars » (dossier <identifiant>/).
// Sans effet si le bucket n'existe pas encore ou si le dossier est vide.
async function supprimerAvatar(admin: any, userId: string): Promise<void> {
  try {
    const { data: fichiers, error } = await admin.storage.from('avatars').list(userId);
    if (error || !Array.isArray(fichiers) || !fichiers.length) return;
    const chemins = fichiers
      .filter((f: { name?: string }) => f && f.name)
      .map((f: { name: string }) => `${userId}/${f.name}`);
    if (!chemins.length) return;
    const { error: errSuppr } = await admin.storage.from('avatars').remove(chemins);
    if (errSuppr) console.warn('moderation : suppression de la photo impossible :', errSuppr.message);
  } catch (e) {
    console.warn('moderation : suppression de la photo impossible :', e instanceof Error ? e.message : e);
  }
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return erreur(405, 'methode', 'Méthode non autorisée.');
    const userId = ctx.userClaims?.id;
    if (!userId) return erreur(401, 'connexion_requise', 'Connexion requise.');
    const admin = ctx.supabaseAdmin;

    // Comptes qui peuvent modérer : rôle « moderateur » ou permission « moderation ».
    // Avec « sauf », on ne compte que les autres comptes (pour la règle du dernier modérateur).
    const nbModerateurs = async (sauf?: string): Promise<number> => {
      let req = admin.from('roles_site').select('user_id', { count: 'exact', head: true })
        .or('role.eq.moderateur,permissions.cs.{moderation}');
      if (sauf) req = req.neq('user_id', sauf);
      const { count } = await req;
      return count ?? 0;
    };

    let corps: Record<string, unknown>;
    try {
      const lu = await req.json();
      if (!lu || typeof lu !== 'object' || Array.isArray(lu)) throw new Error('données');
      corps = lu as Record<string, unknown>;
    } catch {
      return erreur(400, 'donnees_invalides', 'Données invalides.');
    }

    // ----- Supprimer son propre compte (tout membre connecté, avec son mot de passe) -----
    // Utilisé par le bouton « Supprimer mon compte » du bloc « Mot de passe » (page /compte/).
    if (corps.action === 'supprimer_moi') {
      const motDePasse = typeof corps.motDePasse === 'string' ? corps.motDePasse : '';
      if (!motDePasse || motDePasse.length > 200) return erreur(400, 'mot_de_passe_requis', 'Entre ton mot de passe pour confirmer.');
      const { data: authData, error: errUser } = await admin.auth.admin.getUserById(userId);
      const utilisateur = authData?.user;
      if (errUser || !utilisateur) {
        console.error('moderation : compte introuvable (supprimer_moi) :', errUser?.message || '');
        return erreur(404, 'compte_introuvable', 'Compte introuvable.');
      }
      // Sans adresse e-mail (compte créé avec Discord qui n'en a pas encore ajouté), le mot de passe ne peut pas être vérifié par la connexion.
      if (!utilisateur.email) {
        return erreur(400, 'sans_email', 'Ton compte n’a pas encore d’adresse e-mail : ajoute-la dans « Mon compte » avant de supprimer ton compte.');
      }
      // On vérifie le mot de passe auprès du service de connexion (Supabase Auth), comme à la connexion.
      let statutAuth = 0;
      try {
        const rep = await fetch((Deno.env.get('SUPABASE_URL') || '') + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY') || '', 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: utilisateur.email, password: motDePasse }),
          signal: AbortSignal.timeout(8000),
        });
        statutAuth = rep.status;
      } catch (e) {
        console.warn('moderation : vérification du mot de passe impossible :', e instanceof Error ? e.message : e);
        return erreur(502, 'serveur', 'Vérification impossible. Réessaie dans un instant.');
      }
      if (statutAuth === 429) return erreur(429, 'trop_de_tentatives', 'Trop de tentatives. Réessaie dans quelques minutes.');
      if (statutAuth !== 200) return erreur(403, 'mot_de_passe_incorrect', 'Mot de passe incorrect.');

      const [resMonRole, resMonProfil] = await Promise.all([
        admin.from('roles_site').select('role, permissions').eq('user_id', userId).maybeSingle(),
        admin.from('profils').select('nom, fiche').eq('id', userId).maybeSingle(),
      ]);
      if (resMonRole.error) { console.error('moderation : lecture impossible :', resMonRole.error.message); return erreur(500, 'serveur', 'Vérification impossible.'); }
      const monRole = resMonRole.data?.role ?? 'visiteur';
      const mesPermissions = Array.isArray(resMonRole.data?.permissions) ? resMonRole.data.permissions : [];
      // Le dernier compte qui peut modérer ne peut pas partir : sinon plus personne ne gère le site.
      if (aPouvoirModeration(monRole, mesPermissions) && (await nbModerateurs(userId)) === 0) {
        return erreur(400, 'dernier_moderateur', 'Tu es le seul modérateur : le site a besoin d’au moins un modérateur.');
      }
      const { error: errJournal } = await admin.from('journal_moderation').insert({
        moderateur_id: userId,
        action: 'compte_supprime',
        cible: userId,
        details: { nom: resMonProfil.data?.nom ?? '', role: monRole, fiche: resMonProfil.data?.fiche ?? null, par: 'soi-meme' },
      });
      if (errJournal) console.error('moderation : journal impossible :', errJournal.message);
      await supprimerAvatar(admin, userId);
      const { error: errSuppr } = await admin.auth.admin.deleteUser(userId);
      if (errSuppr) {
        // Compte de connexion déjà absent : on efface les lignes restantes.
        const [a, b] = await Promise.all([
          admin.from('profils').delete().eq('id', userId),
          admin.from('roles_site').delete().eq('user_id', userId),
        ]);
        if (a.error || b.error) {
          console.error('moderation : suppression impossible :', errSuppr.message);
          return erreur(500, 'suppression_impossible', 'Suppression impossible.');
        }
      }
      return json({ ok: true });
    }

    // ----- Ajouter une adresse e-mail à un compte créé avec Discord -----
    // La connexion Discord ne transmet pas l'adresse e-mail : la personne la saisit dans « Mon compte ».
    // Enregistrée confirmée (comme à l'inscription), elle permet ensuite la connexion par mot de passe,
    // la suppression du compte soi-même et la réinitialisation par le modérateur.
    if (corps.action === 'ajouter_email') {
      const email = typeof corps.email === 'string' ? corps.email.trim() : '';
      if (!email || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return erreur(400, 'email_invalide', 'Adresse e-mail invalide.');
      }
      const { data: authData, error: errUser } = await admin.auth.admin.getUserById(userId);
      const utilisateur = authData?.user;
      if (errUser || !utilisateur) {
        console.error('moderation : compte introuvable (ajouter_email) :', errUser?.message || '');
        return erreur(404, 'compte_introuvable', 'Compte introuvable.');
      }
      // Seulement pour un compte qui n'a pas encore d'adresse e-mail (un compte créé avec Discord).
      if (utilisateur.email) return erreur(409, 'email_deja_present', 'Ton compte a déjà une adresse e-mail.');
      // Un e-mail ne peut servir qu'à un seul compte. Supabase renvoie une erreur 500 générique
      // en cas de doublon : on vérifie donc la liste des comptes avant, puis de nouveau après l'échec.
      const emailUtilise = async (): Promise<boolean> => {
        const cherche = email.toLowerCase();
        for (let page = 1; page <= 100; page++) {
          const { data: pageUsers, error: errUsers } = await admin.auth.admin.listUsers({ page, perPage: 500 });
          if (errUsers) throw new Error(errUsers.message || 'lecture des comptes impossible');
          const users = pageUsers?.users ?? [];
          if (users.some((u) => (u.email || '').toLowerCase() === cherche)) return true;
          if (users.length < 500) break;
        }
        return false;
      };
      try {
        if (await emailUtilise()) return erreur(409, 'email_pris', 'Un compte existe déjà avec cet e-mail.');
      } catch (e) {
        console.error('moderation : lecture des comptes impossible (ajouter_email) :', e instanceof Error ? e.message : e);
        return erreur(500, 'serveur', 'Enregistrement impossible.');
      }
      const { error: errEmail } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
      if (errEmail) {
        const code = (errEmail as { code?: string }).code || '';
        const message = errEmail.message || '';
        if (code === '23505' || code === 'email_exists' || /duplicate key|already been registered|already exists/i.test(message)) {
          return erreur(409, 'email_pris', 'Un compte existe déjà avec cet e-mail.');
        }
        if (code === 'email_address_invalid' || /invalid email|unable to validate email/i.test(message)) {
          return erreur(400, 'email_invalide', 'Adresse e-mail invalide.');
        }
        // Course entre deux ajouts simultanés : l'e-mail vient peut-être d'être pris par un autre compte.
        try {
          if (await emailUtilise()) return erreur(409, 'email_pris', 'Un compte existe déjà avec cet e-mail.');
        } catch { /* on garde l'erreur générique ci-dessous */ }
        console.error('moderation : ajout de l’adresse e-mail impossible :', code, message);
        return erreur(500, 'serveur', 'Enregistrement impossible.');
      }
      return json({ ok: true, email });
    }

    // 1) Pour toutes les autres actions, la personne connectée doit être modératrice.
    const { data: moi, error: errMoi } = await admin.from('roles_site').select('role, permissions').eq('user_id', userId).maybeSingle();
    if (errMoi) { console.error('moderation : vérification impossible :', errMoi.message); return erreur(500, 'serveur', 'Vérification impossible.'); }
    if (!moi || !aPouvoirModeration(moi.role, moi.permissions)) return erreur(403, 'interdit', 'Réservé au modérateur.');
    // ----- Lister les comptes (page Modération) -----
    if (corps.action === 'liste') {
      const [resProfils, resRoles, resFiches] = await Promise.all([
        admin.from('profils').select('id, nom, bio, fiche, cree_le'),
        admin.from('roles_site').select('user_id, role, permissions, role_manuel, role_discord, discord_nom, discord_roles, discord_roles_lus'),
        admin.from('fiches_officielles').select('fiche').order('fiche'),
      ]);
      if (resProfils.error || resRoles.error || resFiches.error) {
        console.error('moderation : lecture des comptes impossible :', resProfils.error?.message || resRoles.error?.message || resFiches.error?.message);
        return erreur(500, 'serveur', 'Lecture des comptes impossible.');
      }
      // Les adresses e-mail sont dans auth.users (réservé au serveur) : on les lit par pages.
      const emails = new Map<string, string>();
      for (let page = 1; page <= 100; page++) {
        const { data: pageUsers, error: errUsers } = await admin.auth.admin.listUsers({ page, perPage: 500 });
        if (errUsers) return erreur(500, 'serveur', 'Lecture des comptes impossible.');
        const users = pageUsers?.users ?? [];
        for (const u of users) if (u.email) emails.set(u.id, u.email);
        if (users.length < 500) break;
      }
      const rolesParId = new Map((resRoles.data ?? []).map((r) => [r.user_id, r]));
      const comptes = (resProfils.data ?? []).map((p) => {
        const r = rolesParId.get(p.id);
        return {
          id: p.id,
          nom: p.nom,
          bio: p.bio ?? '',
          fiche: p.fiche ?? null,
          creeLe: p.cree_le,
          email: emails.get(p.id) ?? '',
          role: r?.role ?? 'visiteur',
          permissions: Array.isArray(r?.permissions) ? r.permissions : [],
          roleManuel: !!r?.role_manuel,
          roleDiscord: r?.role_discord ?? null,
          discordNom: r?.discord_nom ?? null,
          discordRoles: r?.discord_roles ?? [],
          discordRolesLus: !!r?.discord_roles_lus,
        };
      }).sort((a, b) => String(a.creeLe).localeCompare(String(b.creeLe)));
      return json({ comptes, fiches: (resFiches.data ?? []).map((f) => f.fiche) });
    }

    const cibleId = corps.userId;
    if (!estUuid(cibleId)) return erreur(400, 'donnees_invalides', 'Compte inconnu.');

    const [resRole, resProfil] = await Promise.all([
      admin.from('roles_site').select('role, permissions, role_manuel, role_discord, discord_id').eq('user_id', cibleId).maybeSingle(),
      admin.from('profils').select('nom, bio, fiche').eq('id', cibleId).maybeSingle(),
    ]);
    if (resRole.error || resProfil.error) { console.error('moderation : lecture impossible :', resRole.error?.message || resProfil.error?.message); return erreur(500, 'serveur', 'Lecture du compte impossible.'); }
    const roleCible = (resRole.data as LigneRole | null) ?? null;
    const profilCible = (resProfil.data as LigneProfil | null) ?? null;
    if (!roleCible || !profilCible) return erreur(404, 'introuvable', 'Compte introuvable.');

    // ----- Modifier un compte : rôle, permissions, fiche, bio -----
    if (corps.action === 'maj') {
      // On valide rôle, permissions, fiche et bio avant toute modification : pas de changement partiel en cas d'erreur.
      const champsRole: Record<string, unknown> = {};
      const champsProfil: Record<string, unknown> = {};
      const details: Record<string, Record<string, unknown>> = {};
      const permsCible = Array.isArray(roleCible.permissions) ? roleCible.permissions : [];
      let roleFinal = roleCible.role;
      let permsFinales = permsCible;

      if (corps.role !== undefined) {
        if (corps.role === 'auto') {
          // Le rôle suit de nouveau Discord (ou « visiteur » si le compte n'a jamais utilisé Discord).
          const roleAuto = roleCible.role_discord || 'visiteur';
          roleFinal = roleAuto;
          champsRole.role = roleAuto;
          champsRole.role_manuel = false;
          details.role = { avant: roleCible.role, apres: roleAuto };
        } else {
          if (typeof corps.role !== 'string' || !ROLES.includes(corps.role)) {
            return erreur(400, 'role_inconnu', 'Rôle inconnu.');
          }
          roleFinal = corps.role;
          // Un rôle changé à la main ne suit plus Discord, tant qu'on ne remet pas « automatique ».
          if (corps.role !== roleCible.role) {
            champsRole.role = corps.role;
            champsRole.role_manuel = true;
            details.role = { avant: roleCible.role, apres: corps.role };
          }
        }
      }

      if (corps.permissions !== undefined) {
        if (!Array.isArray(corps.permissions) || corps.permissions.some((p) => typeof p !== 'string' || !PERMISSIONS.includes(p))) {
          return erreur(400, 'permission_inconnue', 'Permission inconnue.');
        }
        const demandees = new Set(corps.permissions as string[]);
        const propres = PERMISSIONS.filter((p) => demandees.has(p));
        permsFinales = propres;
        if (propres.length !== permsCible.length || propres.some((p) => !permsCible.includes(p))) {
          champsRole.permissions = propres;
          details.permissions = { avant: permsCible, apres: propres };
        }
      }

      // Le dernier compte qui peut modérer (rôle « moderateur » ou permission « moderation ») doit rester.
      if (aPouvoirModeration(roleCible.role, permsCible) && !aPouvoirModeration(roleFinal, permsFinales) && (await nbModerateurs(cibleId)) === 0) {
        return erreur(400, 'dernier_moderateur', 'Il doit rester au moins un modérateur.');
      }

      if (corps.fiche !== undefined) {
        let nouvelleFiche: string | null;
        if (corps.fiche === null || corps.fiche === '') {
          nouvelleFiche = null;
        } else {
          if (typeof corps.fiche !== 'string') return erreur(400, 'fiche_inconnue', 'Fiche inconnue.');
          const { data: ficheOk, error: errFiche } = await admin.from('fiches_officielles').select('fiche').eq('fiche', corps.fiche).maybeSingle();
          if (errFiche) return erreur(500, 'serveur', 'Vérification de la fiche impossible.');
          if (!ficheOk) return erreur(400, 'fiche_inconnue', 'Fiche inconnue.');
          const { data: prise } = await admin.from('profils').select('id').eq('fiche', corps.fiche).maybeSingle();
          if (prise && prise.id !== cibleId) {
            return erreur(409, 'fiche_prise', 'Cette fiche est déjà reliée à un autre compte.');
          }
          nouvelleFiche = corps.fiche;
        }
        champsProfil.fiche = nouvelleFiche;
        details.fiche = { avant: profilCible.fiche, apres: nouvelleFiche };
      }

      const bio = validerBio(corps.bio);
      if (bio.erreur) return erreur(400, 'bio_invalide', bio.erreur);
      if (bio.valeur !== undefined) {
        champsProfil.bio = bio.valeur;
        details.bio = { avant: profilCible.bio, apres: bio.valeur };
      }

      if (Object.keys(champsProfil).length) {
        const { error } = await admin.from('profils').update(champsProfil).eq('id', cibleId);
        if (error) {
          if (error.code === '23505') return erreur(409, 'fiche_prise', 'Cette fiche est déjà reliée à un autre compte.');
          console.error('moderation : mise à jour du profil impossible :', error.message);
          return erreur(500, 'serveur', 'Enregistrement impossible.');
        }
      }
      if (Object.keys(champsRole).length) {
        const { error } = await admin.from('roles_site').update({ ...champsRole, maj_le: new Date().toISOString() }).eq('user_id', cibleId);
        if (error) {
          console.error('moderation : mise à jour du rôle impossible :', error.message);
          return erreur(500, 'serveur', 'Enregistrement impossible.');
        }
      }
      const { error: errJournal } = await admin.from('journal_moderation').insert({
        moderateur_id: userId,
        action: 'compte_modifie',
        cible: cibleId,
        details,
      });
      if (errJournal) console.error('moderation : journal impossible :', errJournal.message);
      return json({ ok: true });
    }

    // ----- Supprimer un compte -----
    if (corps.action === 'supprimer') {
      if (aPouvoirModeration(roleCible.role, roleCible.permissions) && (await nbModerateurs(cibleId)) === 0) {
        return erreur(400, 'dernier_moderateur', 'Il doit rester au moins un modérateur.');
      }
      const { error: errJournal } = await admin.from('journal_moderation').insert({
        moderateur_id: userId,
        action: 'compte_supprime',
        cible: cibleId,
        details: { nom: profilCible.nom, role: roleCible.role, permissions: roleCible.permissions ?? [], fiche: profilCible.fiche },
      });
      if (errJournal) console.error('moderation : journal impossible :', errJournal.message);
      await supprimerAvatar(admin, cibleId);

      // La suppression du compte de connexion efface aussi le profil et la ligne de rôle (ON DELETE CASCADE).
      const { error: errSuppr } = await admin.auth.admin.deleteUser(cibleId);
      if (errSuppr) {
        // Compte de connexion déjà absent : on efface les lignes restantes.
        const [a, b] = await Promise.all([
          admin.from('profils').delete().eq('id', cibleId),
          admin.from('roles_site').delete().eq('user_id', cibleId),
        ]);
        if (a.error || b.error) {
          console.error('moderation : suppression impossible :', errSuppr.message);
          return erreur(500, 'suppression_impossible', 'Suppression impossible.');
        }
      }
      return json({ ok: true, soi_meme: cibleId === userId });
    }

    // ----- Réinitialiser le mot de passe d'un compte -----
    // Le modérateur reçoit un mot de passe temporaire et le transmet à la personne (avec son e-mail).
    // Le mot de passe lui-même n'est jamais noté dans le journal.
    if (corps.action === 'mot_de_passe') {
      // Sans adresse e-mail (compte créé avec Discord qui n'en a pas encore ajouté), aucun mot de passe ne permet de se connecter.
      const { data: cibleAuth, error: errCibleAuth } = await admin.auth.admin.getUserById(cibleId);
      if (errCibleAuth || !cibleAuth?.user) {
        console.error('moderation : compte de connexion introuvable (mot_de_passe) :', errCibleAuth?.message || '');
        return erreur(404, 'introuvable', 'Compte introuvable.');
      }
      if (!cibleAuth.user.email) {
        return erreur(400, 'sans_email', 'Ce compte n’a pas encore d’adresse e-mail : la personne doit d’abord l’ajouter dans « Mon compte ».');
      }
      const motDePasse = motDePasseTemporaire();
      const { error: errMdp } = await admin.auth.admin.updateUserById(cibleId, { password: motDePasse });
      if (errMdp) {
        console.error('moderation : réinitialisation du mot de passe impossible :', errMdp.message);
        return erreur(500, 'reinitialisation_impossible', 'Réinitialisation impossible.');
      }
      const { error: errJournal } = await admin.from('journal_moderation').insert({
        moderateur_id: userId,
        action: 'compte_modifie',
        cible: cibleId,
        details: { mot_de_passe: 'reinitialise' },
      });
      if (errJournal) console.error('moderation : journal impossible :', errJournal.message);
      return json({ ok: true, motDePasse });
    }

    return erreur(400, 'action_inconnue', 'Action inconnue.');
  }),
};
