// beta/serveur.mjs — Serveur local de la bêta « comptes » de la FSE (aucune dépendance).
// Prototype local : la version Supabase de la bêta se trouve dans beta/supabase/ (schéma et fonctions).
// Lance : node beta/serveur.mjs
// Variables : PORT (4310 par défaut), FSE_BETA_DB (fichier de données, beta/donnees.json par défaut).
//   Discord : voir la section « Connexion Discord (OAuth2) » plus bas (FSE_DISCORD_CLIENT_ID, FSE_DISCORD_CLIENT_SECRET...).
// Ce serveur sert le site statique + une petite API (/api/...) : comptes, sessions, rôles, annonces, lien Discord.
// Les données restent dans un fichier JSON local. Rien n'est envoyé sur GitHub ni ailleurs.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..');
const PORT = Number(process.env.PORT) || 4310;
const FICHIER_DB = process.env.FSE_BETA_DB ? path.resolve(process.env.FSE_BETA_DB) : path.join(ICI, 'donnees.json');
const NOM_COOKIE = 'fse_beta_session';
const DUREE_SESSION = 7 * 24 * 60 * 60 * 1000;
const ROLES = ['membre', 'bureau', 'depute', 'moderateur'];
// Les 10 fiches de la section « Nos Membres » de l'accueil (index.html).
// L'identifiant Discord de chaque membre est celui de l'avatar de sa fiche (adresse cdn.discordapp.com/avatars/<id>/...).
// C'est lui qui permet de relier automatiquement un compte Discord à la bonne fiche : un compte = un membre.
const MEMBRES_OFFICIELS = [
    { fiche: 'TryptoBuball', discordId: '1421101019537866762' },
    { fiche: 'Lay', discordId: '1170840004600266833' },
    { fiche: 'Clem', discordId: '1566579627848245269' },
    { fiche: 'Tom C.', discordId: '365124713623846913' },
    { fiche: 'Farès', discordId: '1317895820414029895' },
    { fiche: 'Manfoo', discordId: '327414679213441037' },
    { fiche: 'nyxy.doll', discordId: '851878644799373332' },
    { fiche: 'TheRealSpaghetti824', discordId: '1167876821208006748' },
    { fiche: 'Ur lover R.zd X0', discordId: '1017167151905378415' },
    { fiche: 'Xaltoy', discordId: '1470175498045886586' }
];
const FICHES_OFFICIELLES = MEMBRES_OFFICIELS.map(m => m.fiche);

// Noms normalisés (sans accents, sans espaces) des députés du groupe SEC (groupe.json).
// Une fiche de député SEC donne automatiquement le rôle « député » sur le site quand le compte est relié à Discord.
const nomNormalise = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const DEPUTES_GROUPE = (() => {
    try {
        const groupe = JSON.parse(fs.readFileSync(path.join(RACINE, 'groupe.json'), 'utf8'));
        return new Set((groupe.membres || []).map(m => nomNormalise(m.nom)).filter(Boolean));
    } catch (e) {
        return new Set();
    }
})();

// Membres du Bureau de la FSE (section « Bureau » de l'accueil, index.html).
// Leur fiche donne automatiquement le rôle « bureau » sur le site (droit de publier des annonces).
const BUREAU_FICHES = new Set(['TryptoBuball', 'Lay', 'Tom C.', 'Clem', 'Farès']);

// ===== Base de données : un simple fichier JSON local =====
const baseVide = () => ({ comptes: [], sessions: [], annonces: [] });

function chargerBase() {
    try {
        const d = JSON.parse(fs.readFileSync(FICHIER_DB, 'utf8'));
        return {
            comptes: Array.isArray(d.comptes) ? d.comptes : [],
            sessions: Array.isArray(d.sessions) ? d.sessions : [],
            annonces: Array.isArray(d.annonces) ? d.annonces : []
        };
    } catch (e) {
        return baseVide();
    }
}

const db = chargerBase();
db.sessions = db.sessions.filter(s => s && typeof s.expire === 'number' && s.expire > Date.now());

function sauver() {
    const tmp = FICHIER_DB + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, FICHIER_DB);
}

// ===== Mots de passe et sessions =====
const sha256 = (texte) => crypto.createHash('sha256').update(texte).digest('hex');

function hacherMotDePasse(motDePasse, sel = crypto.randomBytes(16).toString('hex')) {
    return { sel, hash: crypto.scryptSync(motDePasse, sel, 64).toString('hex') };
}

function motDePasseCorrect(motDePasse, compte) {
    const calcule = crypto.scryptSync(motDePasse, compte.sel, 64);
    const attendu = Buffer.from(compte.hash, 'hex');
    return calcule.length === attendu.length && crypto.timingSafeEqual(calcule, attendu);
}

function creerSession(compte, res, req) {
    const jeton = crypto.randomBytes(32).toString('hex');
    db.sessions.push({ hash: sha256(jeton), compteId: compte.id, cree: Date.now(), expire: Date.now() + DUREE_SESSION });
    // Cookie « Secure » seulement quand la requête arrive en HTTPS (directement ou via un proxy).
    const protocole = String((req && req.headers['x-forwarded-proto']) || '').split(',')[0].trim().toLowerCase();
    const securise = protocole === 'https' || !!(req && req.socket && req.socket.encrypted);
    res.appendHeader('Set-Cookie', `${NOM_COOKIE}=${jeton}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DUREE_SESSION / 1000}${securise ? '; Secure' : ''}`);
    sauver();
}

function lireCookies(req) {
    const cookies = {};
    String(req.headers.cookie || '').split(';').forEach(bout => {
        const i = bout.indexOf('=');
        if (i > 0) cookies[bout.slice(0, i).trim()] = bout.slice(i + 1).trim();
    });
    return cookies;
}

function sessionDe(req) {
    const jeton = lireCookies(req)[NOM_COOKIE];
    if (!jeton) return null;
    const hash = sha256(jeton);
    const session = db.sessions.find(s => s.hash === hash);
    if (!session) return null;
    if (session.expire <= Date.now()) {
        db.sessions = db.sessions.filter(s => s !== session);
        return null;
    }
    const compte = db.comptes.find(c => c.id === session.compteId) || null;
    return compte ? { compte, hashSession: hash } : null;
}

// ===== Petites aides HTTP =====
function envoyerJson(res, statut, donnees, entetes = {}) {
    const corps = Buffer.from(JSON.stringify(donnees), 'utf8');
    res.writeHead(statut, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': corps.length, 'Cache-Control': 'no-store', ...entetes });
    res.end(corps);
}

function erreur(res, statut, message) {
    return envoyerJson(res, statut, { erreur: message });
}

function lireCorps(req) {
    return new Promise((resolve, reject) => {
        let taille = 0;
        let trop = false;
        const morceaux = [];
        req.on('data', m => {
            if (trop) return; // on ignore la suite du corps sans couper la connexion
            taille += m.length;
            if (taille > 20000) {
                trop = true;
                morceaux.length = 0;
            } else {
                morceaux.push(m);
            }
        });
        req.on('end', () => {
            if (trop) return reject({ statut: 413, message: 'Message trop long.' });
            if (!morceaux.length) return resolve({});
            try {
                const valeur = JSON.parse(Buffer.concat(morceaux).toString('utf8'));
                if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) resolve(valeur);
                else reject({ statut: 400, message: 'Données invalides.' });
            } catch (e) {
                reject({ statut: 400, message: 'Données invalides.' });
            }
        });
        req.on('error', () => reject({ statut: 400, message: 'Lecture impossible.' }));
    });
}

// Refuse les modifications venant d'un autre site (protection simple contre les requêtes forgées).
// Derrière un proxy qui réécrit l'en-tête Host (aperçu Freebuff, futur hébergement),
// on peut déclarer l'adresse publique dans FSE_BETA_ORIGINES (origines séparées par des virgules).
const ORIGINES_EN_PLUS = (process.env.FSE_BETA_ORIGINES || '')
    .split(',')
    .map(x => x.trim().toLowerCase())
    .filter(Boolean);

function origineAutorisee(req) {
    const origine = req.headers.origin;
    if (!origine) return true;
    try {
        const urlOrigine = new URL(origine);
        if (ORIGINES_EN_PLUS.includes(urlOrigine.origin.toLowerCase())) return true;
        const hotes = [req.headers.host, req.headers['x-forwarded-host'], req.headers['x-original-host']]
            .filter(Boolean)
            .flatMap(h => String(h).split(',').map(x => x.trim().toLowerCase()));
        if (hotes.includes(urlOrigine.host.toLowerCase())) return true;
        console.warn('Origine refusée :', origine, '(hôte reçu :', req.headers.host + ')');
        return false;
    } catch (e) {
        return false;
    }
}

// ===== Validation des champs =====
const CARACTERES_INTERDITS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const texte = (v) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '');

function validerNom(v) {
    const nom = texte(v).replace(/\s+/g, ' ');
    if (nom.length < 2 || nom.length > 30) return { erreur: 'Le nom affiché doit faire entre 2 et 30 caractères.' };
    if (CARACTERES_INTERDITS.test(nom)) return { erreur: 'Le nom affiché contient des caractères interdits.' };
    return { valeur: nom };
}

function validerEmail(v) {
    const email = texte(v).toLowerCase();
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { erreur: 'Adresse e-mail invalide.' };
    return { valeur: email };
}

function validerBio(v) {
    if (v === undefined) return { valeur: undefined };
    if (typeof v !== 'string') return { erreur: 'La bio doit être un texte.' };
    const bio = texte(v);
    if (bio.length > 400) return { erreur: 'La bio ne doit pas dépasser 400 caractères.' };
    if (CARACTERES_INTERDITS.test(bio)) return { erreur: 'La bio contient des caractères interdits.' };
    return { valeur: bio };
}

function validerAnnonce(corps) {
    const titre = texte(corps.titre).replace(/\s+/g, ' ');
    const contenu = texte(corps.texte);
    if (titre.length < 3 || titre.length > 80) return { erreur: 'Le titre doit faire entre 3 et 80 caractères.' };
    if (contenu.length < 3 || contenu.length > 600) return { erreur: 'Le texte doit faire entre 3 et 600 caractères.' };
    if (CARACTERES_INTERDITS.test(titre) || CARACTERES_INTERDITS.test(contenu)) return { erreur: 'L’annonce contient des caractères interdits.' };
    return { valeur: { titre, texte: contenu } };
}

// ===== Vues publiques =====
const versPublic = (c) => ({ id: c.id, nom: c.nom, bio: c.bio || '', role: c.role, fiche: c.fiche || null, creeLe: c.creeLe });
const versMoi = (c) => ({
    ...versPublic(c),
    email: c.email || '',
    discordNom: c.discordNom || null,
    discordRoles: Array.isArray(c.discordRoles) ? c.discordRoles : [],
    discordRolesLus: !!c.discordRolesLus,
    roleManuel: !!c.roleManuel,
    roleDiscord: c.roleDiscord || null
});

function versAnnonce(a) {
    const auteur = db.comptes.find(c => c.id === a.auteurId);
    return {
        id: a.id,
        titre: a.titre,
        texte: a.texte,
        creeLe: a.creeLe,
        auteurId: a.auteurId,
        auteurNom: auteur ? auteur.nom : 'Compte supprimé',
        auteurRole: auteur ? auteur.role : 'membre'
    };
}

const nomDejaPris = (nom, saufId = null) => db.comptes.some(c => c.id !== saufId && c.nom.toLowerCase() === nom.toLowerCase());
const emailDejaPris = (emailNorm, saufId = null) => db.comptes.some(c => c.id !== saufId && c.emailNorm === emailNorm);
const ficheDejaPrise = (fiche, saufId = null) => db.comptes.some(c => c.id !== saufId && c.fiche === fiche);
const nbModerateurs = () => db.comptes.filter(c => c.role === 'moderateur').length;

// Limite simple des essais de connexion : 8 échecs bloquent 5 minutes (par adresse IP et e-mail)
const echecsConnexion = new Map();
function tropDEssais(cle) {
    const e = echecsConnexion.get(cle);
    return !!(e && e.bloqueJusqua > Date.now());
}
function noterEchec(cle) {
    const e = echecsConnexion.get(cle) || { n: 0, bloqueJusqua: 0 };
    if (e.bloqueJusqua && e.bloqueJusqua <= Date.now()) { e.n = 0; e.bloqueJusqua = 0; }
    e.n++;
    if (e.n >= 8) e.bloqueJusqua = Date.now() + 5 * 60 * 1000;
    echecsConnexion.set(cle, e);
}

// ===== Connexion Discord (OAuth2) et liaison compte ↔ membre =====
// Variables d'environnement (toutes facultatives ; sans identifiants, seul le mode démo peut servir) :
//   FSE_DISCORD_CLIENT_ID, FSE_DISCORD_CLIENT_SECRET : application Discord (portail développeur, OAuth2).
//   FSE_DISCORD_REDIRECT_URI : adresse de retour à déclarer dans Discord (par défaut http(s)://<hôte>/api/discord/retour).
//   FSE_DISCORD_GUILD_ID : identifiant du serveur Discord de l'Hémicycle. La personne doit être membre de ce serveur.
//       Le serveur lit alors ses rôles Discord (API Discord, scope guilds.members.read : liste d'identifiants de rôles).
//   FSE_DISCORD_ROLES_BUREAU : identifiants des rôles Discord qui donnent le rôle « bureau » sur le site (virgules).
//   FSE_DISCORD_ROLES_DEPUTE : identifiants des rôles Discord qui donnent le rôle « député » sur le site (virgules).
//   FSE_DISCORD_ROLES_MODERATEUR : identifiants des rôles Discord qui donnent le rôle « modérateur » (virgules).
//   FSE_DISCORD_ROLES_LIBELLES : rôles Discord affichés sur le compte, au format « identifiant=Libellé » séparés par « ; »
//       (ex. « 111=Secrétaire du Renouveau;222=Membre du parti »).
//   FSE_DISCORD_ADMIN_IDS : identifiants Discord des modérateurs du site (par défaut celui de la fiche « Farès »).
//   FSE_DISCORD_DEMO=1 : mode démonstration (choix d'un compte Discord de test, sans vraie connexion).
const NOM_COOKIE_OAUTH = 'fse_beta_oauth';
const listeEnv = (nom) => (process.env[nom] || '').split(',').map(x => x.trim()).filter(Boolean);
// « identifiant=Libellé » séparés par des « ; » (un libellé peut contenir des espaces et des virgules).
const analyserLibelles = (texte) => String(texte || '').split(';').map(morceau => {
    const i = morceau.indexOf('=');
    if (i < 0) return null;
    const id = morceau.slice(0, i).trim();
    const libelle = morceau.slice(i + 1).trim().slice(0, 40);
    return /^\d+$/.test(id) && libelle ? { id, libelle } : null;
}).filter(Boolean);
const DISCORD = {
    clientId: (process.env.FSE_DISCORD_CLIENT_ID || '').trim(),
    clientSecret: (process.env.FSE_DISCORD_CLIENT_SECRET || '').trim(),
    redirectUri: (process.env.FSE_DISCORD_REDIRECT_URI || '').trim(),
    guildId: (process.env.FSE_DISCORD_GUILD_ID || '').trim(),
    rolesBureau: listeEnv('FSE_DISCORD_ROLES_BUREAU'),
    rolesDepute: listeEnv('FSE_DISCORD_ROLES_DEPUTE'),
    rolesModerateur: listeEnv('FSE_DISCORD_ROLES_MODERATEUR'),
    rolesLibelles: analyserLibelles(process.env.FSE_DISCORD_ROLES_LIBELLES),
    admins: process.env.FSE_DISCORD_ADMIN_IDS !== undefined ? listeEnv('FSE_DISCORD_ADMIN_IDS') : ['1317895820414029895'],
    demo: process.env.FSE_DISCORD_DEMO === '1'
};
const ROLE_DEMO_DEPUTE = 'demo-role-depute';
const ROLE_DEMO_SECRETAIRE = 'demo-role-secretaire';
const ROLE_DEMO_MEMBRE = 'demo-role-membre';
const LIBELLES_ROLE = { membre: 'Membre', bureau: 'Bureau', depute: 'Député', moderateur: 'Modérateur' };
const discordConfigure = () => Boolean(DISCORD.clientId && DISCORD.clientSecret);
const discordDemoActif = () => DISCORD.demo && !discordConfigure();

// Rôles Discord connus : identifiant Discord → rôle du site (facultatif) et libellé affiché (facultatif).
// Discord ne transmet que des identifiants de rôles (jamais leurs noms) : les libellés viennent de FSE_DISCORD_ROLES_LIBELLES.
function construireTableRoles() {
    const table = new Map();
    const ajouter = (id, valeurs) => table.set(id, { ...(table.get(id) || {}), ...valeurs });
    DISCORD.rolesModerateur.forEach(id => ajouter(id, { role: 'moderateur', libelle: 'Modérateur' }));
    DISCORD.rolesBureau.forEach(id => ajouter(id, { role: 'bureau', libelle: 'Bureau' }));
    DISCORD.rolesDepute.forEach(id => ajouter(id, { role: 'depute', libelle: 'Député' }));
    DISCORD.rolesLibelles.forEach(({ id, libelle }) => ajouter(id, { libelle }));
    if (discordDemoActif()) {
        ajouter(ROLE_DEMO_DEPUTE, { role: 'depute', libelle: 'Député' });
        ajouter(ROLE_DEMO_SECRETAIRE, { libelle: 'Secrétaire du Renouveau' });
        ajouter(ROLE_DEMO_MEMBRE, { libelle: 'Membre du parti' });
    }
    return table;
}
const TABLE_ROLES_DISCORD = construireTableRoles();

// Comptes Discord de démonstration : mêmes identifiants que les vraies fiches, pour montrer la liaison.
const IDENTITES_DEMO = [
    { code: 'clem', id: '1566579627848245269', nom: 'Clem', username: 'clem', roles: [], titre: 'Clem — membre du bureau (relations extérieures)' },
    { code: 'fares', id: '1317895820414029895', nom: 'Farès', username: 'fares', roles: [ROLE_DEMO_DEPUTE, ROLE_DEMO_SECRETAIRE, ROLE_DEMO_MEMBRE], titre: 'Farès — secrétaire du Renouveau, député SEC' },
    { code: 'manfoo', id: '327414679213441037', nom: 'Manfoo', username: 'manfoo', roles: [ROLE_DEMO_DEPUTE], titre: 'Manfoo — député SEC' },
    { code: 'camille', id: '900000000000000001', nom: 'Camille Test', username: 'camille_test', roles: [ROLE_DEMO_DEPUTE], titre: 'Camille — députée, mais sans fiche officielle' },
    { code: 'alex', id: '900000000000000002', nom: 'Alex Membre', username: 'alex_membre', roles: [], titre: 'Alex — simple membre, sans rôle à l’Hémicycle' }
];

function ficheDuDiscord(discordId) {
    const membre = MEMBRES_OFFICIELS.find(m => m.discordId === discordId);
    return membre ? membre.fiche : null;
}

const rolesDuMembre = (infos) => new Set((infos.roles || []).map(String));
const roleDuSiteDonnePar = (roles, cherche) => [...roles].some(r => (TABLE_ROLES_DISCORD.get(r) || {}).role === cherche);

// Rôle du site d'après l'identité Discord : modérateur (admin ou rôle Discord) > bureau (rôle Discord ou fiche du Bureau)
// > député (rôle Discord ou fiche du groupe SEC) > membre.
function roleDepuisDiscord(infos, fiche) {
    if (DISCORD.admins.includes(infos.id)) return 'moderateur';
    const roles = rolesDuMembre(infos);
    if (roleDuSiteDonnePar(roles, 'moderateur')) return 'moderateur';
    if (roleDuSiteDonnePar(roles, 'bureau') || (fiche && BUREAU_FICHES.has(fiche))) return 'bureau';
    const deputeParFiche = !!fiche && DEPUTES_GROUPE.has(nomNormalise(fiche));
    return (roleDuSiteDonnePar(roles, 'depute') || deputeParFiche) ? 'depute' : 'membre';
}

// Libellés des rôles Discord du membre, dans l'ordre de la table (ex. « Député », « Secrétaire du Renouveau », « Membre du parti »).
function libellesRolesDiscord(infos) {
    const roles = rolesDuMembre(infos);
    const libelles = [];
    TABLE_ROLES_DISCORD.forEach((valeurs, id) => {
        if (valeurs.libelle && roles.has(id) && !libelles.includes(valeurs.libelle)) libelles.push(valeurs.libelle);
    });
    return libelles;
}

function nomUnique(base) {
    let nom = String(base || '').replace(CARACTERES_INTERDITS, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (nom.length < 2) nom = 'Membre Discord';
    if (!nomDejaPris(nom)) return nom;
    for (let i = 2; i < 100; i++) {
        const suffixe = ' ' + i;
        const essai = nom.slice(0, 30 - suffixe.length).trim() + suffixe;
        if (!nomDejaPris(essai)) return essai;
    }
    return 'Membre ' + crypto.randomBytes(3).toString('hex');
}

// Relie une identité Discord à un compte. Un compte = un membre (une seule fiche « Nos membres » au maximum).
// - Sans compte connecté : on retrouve le compte déjà relié à ce Discord, sinon on en crée un.
// - Avec un compte connecté (bouton « Relier mon compte Discord ») : on relie Discord à ce compte.
// - Si la fiche officielle correspondant à ce Discord appartient déjà à un autre compte, on refuse
//   (erreur « fiche_prise ») au lieu de créer un second compte pour le même membre.
function connecterDiscord(infos, compteLie) {
    const deja = db.comptes.find(c => c.discordId === infos.id) || null;
    const fiche = ficheDuDiscord(infos.id);
    let compte;
    if (compteLie) {
        if (deja && deja.id !== compteLie.id) return { erreur: 'deja_lie' };
        if (compteLie.discordId && compteLie.discordId !== infos.id) return { erreur: 'compte_lie' };
        if (fiche && !compteLie.fiche && ficheDejaPrise(fiche, compteLie.id)) return { erreur: 'fiche_prise' };
        compte = compteLie;
    } else if (deja) {
        if (fiche && !deja.fiche && ficheDejaPrise(fiche, deja.id)) return { erreur: 'fiche_prise' };
        compte = deja;
    } else {
        if (fiche && ficheDejaPrise(fiche)) return { erreur: 'fiche_prise' };
        compte = {
            id: crypto.randomUUID(),
            nom: nomUnique(fiche || infos.nom || 'Membre Discord'),
            email: '',
            emailNorm: '',
            sel: '',
            hash: '',
            bio: '',
            role: 'membre', // le rôle est fixé juste après selon l'identité Discord (admin, bureau, député...)
            fiche: fiche || null,
            discordId: infos.id,
            discordNom: infos.username || infos.nom || '',
            creeLe: new Date().toISOString()
        };
        db.comptes.push(compte);
    }
    compte.discordId = infos.id;
    compte.discordNom = infos.username || infos.nom || '';
    compte.discordRoles = libellesRolesDiscord(infos);
    compte.discordRolesLus = !!infos.rolesLus; // rôles du serveur Discord lus à cette connexion (faux si serveur non configuré ou personne hors serveur)
    // Aide au réglage : signale les rôles Discord du membre qui ne sont pas encore configurés côté serveur.
    const rolesInconnus = (infos.roles || []).map(String).filter(id => !TABLE_ROLES_DISCORD.has(id));
    if (rolesInconnus.length) {
        console.log('Discord : rôles non configurés pour @' + compte.discordNom + ' : ' + rolesInconnus.join(', ')
            + ' (à ajouter dans FSE_DISCORD_ROLES_BUREAU, FSE_DISCORD_ROLES_DEPUTE, FSE_DISCORD_ROLES_MODERATEUR ou FSE_DISCORD_ROLES_LIBELLES).');
    }
    // Liaison automatique à la fiche « Nos membres » dont l'avatar porte cet identifiant Discord (elle est libre).
    if (fiche && !compte.fiche) compte.fiche = fiche;
    // Le rôle suit Discord (membre, bureau, député, modérateur), sauf si un modérateur a fixé le rôle à la main.
    // Le dernier modérateur du site reste modérateur (et son rôle est alors figé pour ne pas bloquer la modération).
    const roleDiscord = roleDepuisDiscord(infos, compte.fiche);
    compte.roleDiscord = roleDiscord;
    if (!compte.roleManuel) {
        const dernierModerateur = compte.role === 'moderateur' && nbModerateurs() <= 1;
        if (!dernierModerateur) compte.role = roleDiscord;
        else if (roleDiscord !== 'moderateur') compte.roleManuel = true;
    }
    sauver();
    return { compte };
}

function rediriger(res, destination) {
    res.writeHead(302, { Location: destination, 'Cache-Control': 'no-store' });
    res.end();
}

function requeteHttps(req) {
    const protocole = String((req && req.headers['x-forwarded-proto']) || '').split(',')[0].trim().toLowerCase();
    return protocole === 'https' || !!(req && req.socket && req.socket.encrypted);
}

function cookieOauth(res, req, valeur, maxAge) {
    res.appendHeader('Set-Cookie', `${NOM_COOKIE_OAUTH}=${valeur}; HttpOnly; SameSite=Lax; Path=/api/discord; Max-Age=${maxAge}${requeteHttps(req) ? '; Secure' : ''}`);
}

const hoteLocal = (h) => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(h);

function originePublique(req) {
    const protocole = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || (req.socket.encrypted ? 'https' : 'http');
    const hote = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    // Derrière un proxy qui réécrit l'hôte (aperçu), on utilise l'origine publique déclarée dans FSE_BETA_ORIGINES.
    if (hoteLocal(hote) && ORIGINES_EN_PLUS.length) return ORIGINES_EN_PLUS[0];
    return `${protocole}://${hote}`;
}

// Adresse de retour à donner à Discord (doit être identique au début et à la fin de la connexion).
function adresseRetour(req) {
    return DISCORD.redirectUri || (originePublique(req) + '/api/discord/retour');
}

function demarrerDiscord(req, res, url) {
    const session = sessionDe(req);
    const lier = url.searchParams.get('lier') === '1' && !!session;
    const etat = crypto.randomBytes(24).toString('hex');
    cookieOauth(res, req, `${etat}:${lier ? '1' : '0'}`, 600);
    if (discordDemoActif()) return pageDemoDiscord(req, res, etat, lier);
    if (!discordConfigure()) return rediriger(res, '/compte/?discord=non_configure');
    const parametres = new URLSearchParams({
        client_id: DISCORD.clientId,
        redirect_uri: adresseRetour(req),
        response_type: 'code',
        scope: DISCORD.guildId ? 'identify guilds.members.read' : 'identify',
        state: etat
    });
    return rediriger(res, 'https://discord.com/oauth2/authorize?' + parametres.toString());
}

function pageDemoDiscord(req, res, etat, lier) {
    const liens = IDENTITES_DEMO.map(identite => {
        const fiche = ficheDuDiscord(identite.id);
        const role = roleDepuisDiscord(identite, fiche);
        const rolesDiscord = libellesRolesDiscord(identite);
        const details = (fiche ? 'Fiche « ' + fiche + ' »' : 'Aucune fiche officielle') + ' · rôle sur le site : ' + (LIBELLES_ROLE[role] || role)
            + (rolesDiscord.length ? ' · rôles Discord : ' + rolesDiscord.join(', ') : '');
        return '<a class="identite" href="/api/discord/retour?code=demo-' + identite.code + '&amp;state=' + etat + '">'
            + '<strong>' + identite.titre + '</strong>'
            + '<span>Compte Discord de test : @' + identite.username + '</span>'
            + '<em>' + details + '</em>'
            + '</a>';
    }).join('\n');
    const titre = lier ? 'Relier mon compte à Discord' : 'Se connecter avec Discord';
    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>${titre} — démo — FSE</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:#E2E8F0;color:#0F172A;line-height:1.5}
header{background:linear-gradient(120deg,#B30015,#E3001B 55%,#007A2E);color:#fff;padding:22px 5% 26px}
header a{color:#fff;font-weight:800;text-decoration:none;opacity:.9}
header h1{margin:10px 0 4px;font-size:1.5rem}header p{margin:0;opacity:.92;font-size:.93rem}
main{max-width:720px;margin:0 auto;padding:20px 5% 40px;display:flex;flex-direction:column;gap:10px}
.note{background:#FFF7E6;border:1px solid #F5C26B;border-radius:12px;padding:10px 13px;font-size:.86rem;margin:0 0 6px}
.identite{display:flex;flex-direction:column;gap:2px;background:#fff;border:1px solid #CBD5E1;border-left:5px solid #5865F2;border-radius:14px;padding:12px 15px;text-decoration:none;color:inherit;box-shadow:0 5px 14px rgba(15,23,42,.07);transition:transform .2s,box-shadow .2s}
.identite:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(15,23,42,.14)}
.identite strong{font-size:.98rem}.identite span{font-size:.84rem;color:#475569}.identite em{font-size:.8rem;font-style:normal;font-weight:700;color:#007A2E}
.annuler{align-self:flex-start;margin-top:6px;color:#475569;font-size:.9rem;font-weight:700}
</style>
</head>
<body>
<header>
<a href="/compte/">← Retour à mon compte</a>
<h1>${titre} <small style="font-weight:600;font-size:.6em">(mode démo)</small></h1>
<p>Choisis un compte Discord de test pour voir le lien entre Discord, la fiche « Nos membres » et le rôle sur le site.</p>
</header>
<main>
<p class="note"><strong>Mode démonstration :</strong> aucune vraie connexion à Discord n’est faite. Pour la vraie connexion, ajoute les variables <code>FSE_DISCORD_CLIENT_ID</code> et <code>FSE_DISCORD_CLIENT_SECRET</code> au serveur (voir la section « Connexion Discord » de <code>beta/serveur.mjs</code>).</p>
${liens}
<a class="annuler" href="/compte/?discord=annule">Annuler et revenir au compte</a>
</main>
</body>
</html>`;
    const corps = Buffer.from(html, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': corps.length, 'Cache-Control': 'no-store' });
    res.end(corps);
}

async function echangerCodeDiscord(code, redirectUri) {
    const corps = new URLSearchParams({
        client_id: DISCORD.clientId,
        client_secret: DISCORD.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri
    });
    const reponse = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: corps,
        signal: AbortSignal.timeout(8000)
    });
    if (!reponse.ok) throw new Error('jeton refusé (' + reponse.status + ')');
    const donnees = await reponse.json();
    if (!donnees.access_token) throw new Error('jeton absent');
    return donnees.access_token;
}

async function infosDiscord(accessToken) {
    const entetes = { Authorization: 'Bearer ' + accessToken };
    const reponse = await fetch('https://discord.com/api/users/@me', { headers: entetes, signal: AbortSignal.timeout(8000) });
    if (!reponse.ok) throw new Error('profil refusé (' + reponse.status + ')');
    const u = await reponse.json();
    const infos = {
        id: String(u.id),
        nom: String(u.global_name || u.username || 'Membre Discord').slice(0, 30),
        username: String(u.username || ''),
        roles: [],
        rolesLus: false
    };
    // Rôles du membre dans le serveur Discord de l'Hémicycle (si FSE_DISCORD_GUILD_ID est configuré).
    if (DISCORD.guildId) {
        try {
            const repMembre = await fetch('https://discord.com/api/users/@me/guilds/' + encodeURIComponent(DISCORD.guildId) + '/member', { headers: entetes, signal: AbortSignal.timeout(8000) });
            if (repMembre.ok) {
                const membre = await repMembre.json();
                if (Array.isArray(membre.roles)) {
                    infos.roles = membre.roles.map(String);
                    infos.rolesLus = true;
                }
            } else {
                console.warn('Discord : rôles du serveur illisibles (' + repMembre.status + '). Vérifie FSE_DISCORD_GUILD_ID et que la personne est membre du serveur.');
            }
        } catch (e) {
            // Réseau indisponible ou lecture des rôles impossible : on continue sans les rôles Discord.
            console.warn('Discord : lecture des rôles impossible :', e && e.message ? e.message : e);
        }
    }
    return infos;
}

async function retourDiscord(req, res, url) {
    const session = sessionDe(req);
    const brut = lireCookies(req)[NOM_COOKIE_OAUTH] || '';
    cookieOauth(res, req, '', 0); // le cookie d'état ne sert qu'une fois
    const [etatAttendu, drapeauLier] = brut.split(':');
    const etatRecu = url.searchParams.get('state') || '';
    const lier = drapeauLier === '1' && !!session;
    const etatValide = !!etatAttendu && etatAttendu.length === etatRecu.length && crypto.timingSafeEqual(Buffer.from(etatAttendu), Buffer.from(etatRecu));
    if (!etatValide) return rediriger(res, '/compte/?discord=state');
    if (url.searchParams.get('error')) return rediriger(res, '/compte/?discord=annule');
    const code = url.searchParams.get('code') || '';
    let infos = null;
    if (discordDemoActif() && code.startsWith('demo-')) {
        const identite = IDENTITES_DEMO.find(x => 'demo-' + x.code === code);
        if (!identite) return rediriger(res, '/compte/?discord=erreur');
        infos = { id: identite.id, nom: identite.nom, username: identite.username, roles: identite.roles, rolesLus: true };
    } else {
        if (!discordConfigure() || !code) return rediriger(res, '/compte/?discord=erreur');
        try {
            const jeton = await echangerCodeDiscord(code, adresseRetour(req));
            infos = await infosDiscord(jeton);
        } catch (e) {
            console.warn('Discord : connexion impossible :', e && e.message ? e.message : e);
            return rediriger(res, '/compte/?discord=erreur');
        }
    }
    const resultat = connecterDiscord(infos, lier ? session.compte : null);
    if (resultat.erreur) return rediriger(res, '/compte/?discord=' + resultat.erreur);
    if (lier) return rediriger(res, '/compte/?discord=lie');
    // Nouvelle connexion : on remplace la session en cours s'il y en avait une.
    if (session) db.sessions = db.sessions.filter(s => s.hash !== session.hashSession);
    creerSession(resultat.compte, res, req);
    return rediriger(res, '/compte/?discord=ok');
}

// ===== API =====
async function traiterApi(req, res, chemin) {
    const methode = req.method || 'GET';
    const session = sessionDe(req);
    const compte = session ? session.compte : null;
    const corps = (methode === 'POST' || methode === 'PATCH') ? await lireCorps(req) : {};

    // ----- Lecture -----
    if (methode === 'GET') {
        if (chemin === '/api/sante') {
            return envoyerJson(res, 200, { ok: true, beta: true, comptes: db.comptes.length, annonces: db.annonces.length });
        }
        if (chemin === '/api/discord/statut') {
            return envoyerJson(res, 200, { configure: discordConfigure(), demo: discordDemoActif(), guilde: !!DISCORD.guildId });
        }
        if (chemin === '/api/discord/connexion') return demarrerDiscord(req, res, new URL(req.url, 'http://localhost'));
        if (chemin === '/api/discord/retour') return await retourDiscord(req, res, new URL(req.url, 'http://localhost'));
        if (chemin === '/api/moi') {
            return envoyerJson(res, 200, { compte: compte ? versMoi(compte) : null });
        }
        if (chemin === '/api/membres') {
            return envoyerJson(res, 200, {
                comptes: db.comptes.slice().sort((a, b) => String(a.creeLe).localeCompare(String(b.creeLe))).map(versPublic)
            });
        }
        if (chemin === '/api/annonces') {
            return envoyerJson(res, 200, { annonces: db.annonces.slice().reverse().map(versAnnonce) });
        }
        if (chemin === '/api/moderation/comptes') {
            if (!compte) return erreur(res, 401, 'Connexion requise.');
            if (compte.role !== 'moderateur') return erreur(res, 403, 'Réservé au modérateur.');
            return envoyerJson(res, 200, { comptes: db.comptes.slice().sort((a, b) => String(a.creeLe).localeCompare(String(b.creeLe))).map(versMoi), fiches: FICHES_OFFICIELLES });
        }
        return erreur(res, 404, 'Route inconnue.');
    }

    // ----- Modifications : même origine obligatoire -----
    if (!origineAutorisee(req)) return erreur(res, 403, 'Origine refusée.');

    // ----- Inscription -----
    if (methode === 'POST' && chemin === '/api/inscription') {
        const nom = validerNom(corps.nom);
        if (nom.erreur) return erreur(res, 400, nom.erreur);
        const email = validerEmail(corps.email);
        if (email.erreur) return erreur(res, 400, email.erreur);
        const motDePasse = typeof corps.motDePasse === 'string' ? corps.motDePasse : '';
        if (motDePasse.length < 8 || motDePasse.length > 100) return erreur(res, 400, 'Le mot de passe doit faire entre 8 et 100 caractères.');
        if (emailDejaPris(email.valeur)) return erreur(res, 409, 'Un compte existe déjà avec cet e-mail.');
        if (nomDejaPris(nom.valeur)) return erreur(res, 409, 'Ce nom affiché est déjà pris. Choisis-en un autre.');
        const { sel, hash } = hacherMotDePasse(motDePasse);
        const nouveau = {
            id: crypto.randomUUID(),
            nom: nom.valeur,
            email: email.valeur,
            emailNorm: email.valeur,
            sel, hash,
            bio: '',
            role: nbModerateurs() === 0 ? 'moderateur' : 'membre', // tant qu'aucun modérateur n'existe, le nouveau compte e-mail devient modérateur (le fondateur)
            fiche: null,
            creeLe: new Date().toISOString()
        };
        db.comptes.push(nouveau);
        creerSession(nouveau, res, req);
        return envoyerJson(res, 201, { compte: versMoi(nouveau) });
    }

    // ----- Connexion -----
    if (methode === 'POST' && chemin === '/api/connexion') {
        const email = validerEmail(corps.email);
        const motDePasse = typeof corps.motDePasse === 'string' ? corps.motDePasse : '';
        if (email.erreur || !motDePasse) return erreur(res, 400, 'Renseigne ton e-mail et ton mot de passe.');
        const cle = `${req.socket.remoteAddress || '?'}|${email.valeur}`;
        if (tropDEssais(cle)) return erreur(res, 429, 'Trop d’essais. Réessaie dans 5 minutes.');
        const trouve = db.comptes.find(c => c.emailNorm === email.valeur);
        if (!trouve || !motDePasseCorrect(motDePasse, trouve)) {
            noterEchec(cle);
            return erreur(res, 401, 'E-mail ou mot de passe incorrect.');
        }
        echecsConnexion.delete(cle);
        creerSession(trouve, res, req);
        return envoyerJson(res, 200, { compte: versMoi(trouve) });
    }

    // ----- Déconnexion -----
    if (methode === 'POST' && chemin === '/api/deconnexion') {
        if (session) {
            db.sessions = db.sessions.filter(s => s.hash !== session.hashSession);
            sauver();
        }
        res.setHeader('Set-Cookie', `${NOM_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
        return envoyerJson(res, 200, { ok: true });
    }

    // ----- Mon profil (nom affiché + bio) : on valide tout avant de modifier quoi que ce soit -----
    if (methode === 'PATCH' && chemin === '/api/moi') {
        if (!compte) return erreur(res, 401, 'Connexion requise.');
        let nouveauNom = null;
        if (corps.nom !== undefined) {
            const nom = validerNom(corps.nom);
            if (nom.erreur) return erreur(res, 400, nom.erreur);
            if (nomDejaPris(nom.valeur, compte.id)) return erreur(res, 409, 'Ce nom affiché est déjà pris. Choisis-en un autre.');
            nouveauNom = nom.valeur;
        }
        const bio = validerBio(corps.bio);
        if (bio.erreur) return erreur(res, 400, bio.erreur);
        if (nouveauNom !== null) compte.nom = nouveauNom;
        if (bio.valeur !== undefined) compte.bio = bio.valeur;
        sauver();
        return envoyerJson(res, 200, { compte: versMoi(compte) });
    }

    // ----- Annonces : publier (bureau, député ou modérateur) -----
    if (methode === 'POST' && chemin === '/api/annonces') {
        if (!compte) return erreur(res, 401, 'Connexion requise.');
        if (!['bureau', 'depute', 'moderateur'].includes(compte.role)) {
            return erreur(res, 403, 'Seuls les membres du bureau, les députés et les modérateurs peuvent publier une annonce.');
        }
        const validation = validerAnnonce(corps);
        if (validation.erreur) return erreur(res, 400, validation.erreur);
        const annonce = {
            id: crypto.randomUUID(),
            titre: validation.valeur.titre,
            texte: validation.valeur.texte,
            auteurId: compte.id,
            creeLe: new Date().toISOString()
        };
        db.annonces.push(annonce);
        sauver();
        return envoyerJson(res, 201, { annonce: versAnnonce(annonce) });
    }

    // ----- Annonces : supprimer (auteur ou modérateur) -----
    let m = /^\/api\/annonces\/([A-Za-z0-9-]+)$/.exec(chemin);
    if (methode === 'DELETE' && m) {
        if (!compte) return erreur(res, 401, 'Connexion requise.');
        const annonce = db.annonces.find(a => a.id === m[1]);
        if (!annonce) return erreur(res, 404, 'Annonce introuvable.');
        if (annonce.auteurId !== compte.id && compte.role !== 'moderateur') {
            return erreur(res, 403, 'Tu ne peux supprimer que tes propres annonces.');
        }
        db.annonces = db.annonces.filter(a => a !== annonce);
        sauver();
        return envoyerJson(res, 200, { ok: true });
    }

    // ----- Modération : modifier un compte (rôle, fiche, bio) -----
    m = /^\/api\/moderation\/comptes\/([A-Za-z0-9-]+)$/.exec(chemin);
    if (methode === 'PATCH' && m) {
        if (!compte) return erreur(res, 401, 'Connexion requise.');
        if (compte.role !== 'moderateur') return erreur(res, 403, 'Réservé au modérateur.');
        const cible = db.comptes.find(c => c.id === m[1]);
        if (!cible) return erreur(res, 404, 'Compte introuvable.');
        // On valide rôle, fiche et bio avant toute modification : pas de changement partiel en cas d'erreur.
        let nouveauRole = null;
        let roleManuel;
        let nouvelleFiche;
        if (corps.role !== undefined) {
            if (corps.role === 'auto') {
                // Le rôle suit de nouveau Discord (ou « membre » si le compte n'a jamais utilisé Discord).
                const roleAuto = cible.roleDiscord || 'membre';
                if (cible.role === 'moderateur' && roleAuto !== 'moderateur' && nbModerateurs() <= 1) {
                    return erreur(res, 400, 'Il doit rester au moins un modérateur.');
                }
                nouveauRole = roleAuto;
                roleManuel = false;
            } else {
                if (!ROLES.includes(corps.role)) return erreur(res, 400, 'Rôle inconnu.');
                if (cible.role === 'moderateur' && corps.role !== 'moderateur' && nbModerateurs() <= 1) {
                    return erreur(res, 400, 'Il doit rester au moins un modérateur.');
                }
                // Un rôle changé à la main ne suit plus Discord, tant qu'on ne remet pas « automatique ».
                if (corps.role !== cible.role) {
                    nouveauRole = corps.role;
                    roleManuel = true;
                }
            }
        }
        if (corps.fiche !== undefined) {
            if (corps.fiche === null || corps.fiche === '') {
                nouvelleFiche = null;
            } else if (typeof corps.fiche !== 'string' || !FICHES_OFFICIELLES.includes(corps.fiche)) {
                return erreur(res, 400, 'Fiche inconnue.');
            } else if (ficheDejaPrise(corps.fiche, cible.id)) {
                return erreur(res, 409, 'Cette fiche est déjà reliée à un autre compte.');
            } else {
                nouvelleFiche = corps.fiche;
            }
        }
        const bio = validerBio(corps.bio);
        if (bio.erreur) return erreur(res, 400, bio.erreur);
        if (nouveauRole !== null) cible.role = nouveauRole;
        if (roleManuel !== undefined) cible.roleManuel = roleManuel;
        if (nouvelleFiche !== undefined) cible.fiche = nouvelleFiche;
        if (bio.valeur !== undefined) cible.bio = bio.valeur;
        sauver();
        return envoyerJson(res, 200, { compte: versMoi(cible) });
    }

    // ----- Modération : supprimer un compte -----
    if (methode === 'DELETE' && m) {
        if (!compte) return erreur(res, 401, 'Connexion requise.');
        if (compte.role !== 'moderateur') return erreur(res, 403, 'Réservé au modérateur.');
        const cible = db.comptes.find(c => c.id === m[1]);
        if (!cible) return erreur(res, 404, 'Compte introuvable.');
        if (cible.role === 'moderateur' && nbModerateurs() <= 1) {
            return erreur(res, 400, 'Il doit rester au moins un modérateur.');
        }
        db.comptes = db.comptes.filter(c => c !== cible);
        db.sessions = db.sessions.filter(s => s.compteId !== cible.id);
        sauver();
        if (cible.id === compte.id) res.setHeader('Set-Cookie', `${NOM_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
        return envoyerJson(res, 200, { ok: true });
    }

    return erreur(res, 404, 'Route inconnue.');
}

// ===== Fichiers statiques du site =====
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.gif': 'image/gif', '.avif': 'image/avif',
    '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.webm': 'audio/webm', '.mp4': 'video/mp4',
    '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8'
};
// Dossiers et fichiers de travail qui ne doivent jamais être servis publiquement.
const DOSSIERS_PRIVES = new Set(['beta', 'scripts', 'node_modules']);
const FICHIERS_PRIVES = new Set(['webhooks.js', 'package.json', 'package-lock.json']);

function page404(req, res) {
    try {
        const contenu = fs.readFileSync(path.join(RACINE, '404.html'));
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': contenu.length, 'Cache-Control': 'no-cache' });
        return req.method === 'HEAD' ? res.end() : res.end(contenu);
    } catch (e) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Introuvable');
    }
}

function servirFichier(req, res, chemin) {
    const morceaux = chemin.split('/').filter(Boolean);
    // On ne sert jamais le dossier beta (serveur, données), les dossiers de travail,
    // les fichiers cachés, ni les fichiers réservés au développement (webhooks, npm...).
    // Comparaison en minuscules : sur Windows/macOS, « BETA » désigne le même dossier que « beta ».
    const interdit = morceaux.some((x, i) =>
        x.startsWith('.') || x.includes('\\') ||
        (i === 0 && (DOSSIERS_PRIVES.has(x.toLowerCase()) || FICHIERS_PRIVES.has(x.toLowerCase())))
    );
    if (interdit) return page404(req, res);
    let cible = path.resolve(RACINE, morceaux.join('/'));
    if (cible !== RACINE && !cible.startsWith(RACINE + path.sep)) return page404(req, res);
    let stat;
    try {
        stat = fs.statSync(cible);
    } catch (e) {
        return page404(req, res);
    }
    if (stat.isDirectory()) {
        if (!chemin.endsWith('/')) {
            res.writeHead(301, { Location: chemin + '/' });
            return res.end();
        }
        cible = path.join(cible, 'index.html');
        try {
            stat = fs.statSync(cible);
        } catch (e) {
            return page404(req, res);
        }
    }
    if (!stat.isFile()) return page404(req, res);

    // Liste blanche : seuls les types de fichiers publics du site sont servis.
    const type = TYPES[path.extname(cible).toLowerCase()];
    if (!type) return page404(req, res);
    const entetes = { 'Content-Type': type, 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };

    // Support simple des plages (utile pour l'audio d'hiver)
    const plage = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (plage) {
        let debut = plage[1] === '' ? null : Number(plage[1]);
        let fin = plage[2] === '' ? null : Number(plage[2]);
        if (debut === null && fin !== null) {
            debut = Math.max(0, stat.size - fin);
            fin = stat.size - 1;
        } else {
            debut = debut === null ? 0 : debut;
            fin = fin === null ? stat.size - 1 : Math.min(fin, stat.size - 1);
        }
        if (debut > fin || debut >= stat.size) {
            res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
            return res.end();
        }
        res.writeHead(206, { ...entetes, 'Content-Range': `bytes ${debut}-${fin}/${stat.size}`, 'Content-Length': fin - debut + 1 });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(cible, { start: debut, end: fin }).pipe(res);
    }

    res.writeHead(200, { ...entetes, 'Content-Length': stat.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(cible).pipe(res);
}

// ===== Serveur =====
const serveur = http.createServer(async (req, res) => {
    try {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'same-origin');
        const url = new URL(req.url, 'http://localhost');
        let chemin;
        try {
            chemin = decodeURIComponent(url.pathname);
        } catch (e) {
            return envoyerJson(res, 400, { erreur: 'Requête invalide.' });
        }
        if (chemin === '/api' || chemin.startsWith('/api/')) return await traiterApi(req, res, chemin);
        if (req.method !== 'GET' && req.method !== 'HEAD') return envoyerJson(res, 405, { erreur: 'Méthode non autorisée.' });
        return servirFichier(req, res, chemin);
    } catch (err) {
        if (err && err.statut) {
            if (!res.headersSent) return envoyerJson(res, err.statut, { erreur: err.message || 'Requête invalide.' });
            return res.end();
        }
        console.error('Erreur serveur :', err);
        if (!res.headersSent) return envoyerJson(res, 500, { erreur: 'Erreur du serveur.' });
        res.end();
    }
});

serveur.on('error', (err) => {
    if (err.code === 'EADDRINUSE') console.error(`Le port ${PORT} est déjà utilisé. Essaie PORT=4311 node beta/serveur.mjs`);
    else console.error('Erreur du serveur :', err);
    process.exit(1);
});

serveur.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur bêta FSE : http://localhost:${PORT}`);
    console.log(`Données locales : ${FICHIER_DB} (${db.comptes.length} compte(s), ${db.annonces.length} annonce(s))`);
    if (discordConfigure()) {
        console.log('Discord : configuré' + (DISCORD.guildId ? ' (rôles du serveur lus)' : ' (sans lecture des rôles Discord : ajoute FSE_DISCORD_GUILD_ID)'));
        if (DISCORD.guildId && !DISCORD.rolesDepute.length && !DISCORD.rolesModerateur.length && !DISCORD.rolesLibelles.length) {
            console.log('Rôles Discord : aucun rôle configuré (FSE_DISCORD_ROLES_BUREAU, FSE_DISCORD_ROLES_DEPUTE, FSE_DISCORD_ROLES_MODERATEUR, FSE_DISCORD_ROLES_LIBELLES).');
        }
    }
    else if (discordDemoActif()) console.log('Discord : mode démo (FSE_DISCORD_DEMO=1), aucune vraie connexion');
    else console.log('Discord : non configuré (la connexion Discord sera désactivée)');
    if (!db.comptes.some(c => c.role === 'moderateur')) console.log('Aucun modérateur : le prochain compte créé par e-mail (ou le compte Discord admin) deviendra modérateur.');
});
