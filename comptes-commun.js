// ===== Aides communes aux pages « comptes » (accueil + /compte/) =====
// Partagées par comptes.js et compte.js. Les comptes, les rôles et les annonces sont stockés sur Supabase
// (voir config-supabase.js). La clé utilisée ici est la clé publiable : elle ne donne que les droits
// permis par la sécurité par ligne de la base (RLS). La clé secrète reste côté serveur (Edge Functions).
// Sans configuration ou sans la bibliothèque Supabase, sb() renvoie null et les scripts ne changent rien à la page.
window.FSEComptes = (function () {
    const LIBELLE_ROLE = { visiteur: 'Visiteur', membre: 'Membre', bureau: 'Bureau', depute: 'Député', president: 'Président du groupe SEC', moderateur: 'Modérateur' };
    // Les 4 réactions possibles à une annonce (même liste que la contrainte de la base).
    const REACTIONS = [
        { cle: 'ok', emoji: '✅', libelle: 'D’accord' },
        { cle: 'bravo', emoji: '👏', libelle: 'Bravo' },
        { cle: 'soutien', emoji: '❤️', libelle: 'Soutien' },
        { cle: 'question', emoji: '❓', libelle: 'Question' }
    ];

    function el(tag, cls, txt) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined && txt !== null && txt !== '') e.textContent = txt;
        return e;
    }

    function dateFr(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d)) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
        } catch (e) {
            return d.toLocaleDateString('fr-FR');
        }
    }

    function dateHeureFr(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d)) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
        } catch (e) {
            return d.toLocaleString('fr-FR');
        }
    }

    function initiales(nom) {
        return String(nom || '').trim().split(/\s+/).map(m => m[0]).join('').slice(0, 2).toUpperCase() || '?';
    }

    // Adresse de la page de profil public d'un membre (/profil/?id=…).
    function adresseProfil(id) {
        return '/profil/?id=' + encodeURIComponent(id);
    }

    // Vrai si l'adresse est une adresse https acceptée pour une photo de profil (même règle que la base).
    function estUrlAvatar(url) {
        return typeof url === 'string' && /^https:\/\//.test(url) && url.length <= 500;
    }

    // Remplit un élément avatar avec la photo de profil, ou les initiales s'il n'y en a pas (ou si l'image ne charge pas).
    function remplirAvatar(cible, nom, url) {
        if (!cible) return;
        cible.textContent = '';
        if (estUrlAvatar(url)) {
            const img = document.createElement('img');
            img.alt = '';
            img.decoding = 'async';
            img.src = url;
            img.addEventListener('error', () => {
                cible.textContent = initiales(nom);
                cible.classList.add('avatar-init');
            }, { once: true });
            cible.classList.remove('avatar-init');
            cible.append(img);
        } else {
            cible.textContent = initiales(nom);
            cible.classList.add('avatar-init');
        }
    }

    // Copie un texte dans le presse-papiers (API moderne, puis repli textarea). Renvoie true si copié.
    async function copierTexte(texte) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(texte);
                return true;
            }
        } catch (e) {}
        try {
            const champ = document.createElement('textarea');
            champ.value = texte;
            champ.setAttribute('readonly', '');
            champ.style.position = 'fixed';
            champ.style.opacity = '0';
            document.body.append(champ);
            champ.select();
            const ok = document.execCommand('copy');
            champ.remove();
            return ok;
        } catch (e) {
            return false;
        }
    }

    // Nom d'un auteur avec un lien vers son profil public (/profil/?id=…).
    // Sans identifiant (compte supprimé), le nom reste un texte simple.
    function nomAuteur(id, nom) {
        const texte = nom || 'Compte supprimé';
        if (!id || texte === 'Compte supprimé') return el('strong', '', texte);
        const strong = el('strong', '');
        const lien = el('a', 'auteur-lien', texte);
        lien.href = adresseProfil(id);
        lien.title = 'Voir le profil de ' + texte;
        strong.append(lien);
        return strong;
    }

    // Découpe un texte en paragraphes : une ligne vide sépare deux paragraphes ; un retour à la ligne simple reste dans le paragraphe.
    function paragraphesTexte(texte) {
        return String(texte || '').split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    }

    // Remplit un élément avec un texte où les adresses http(s) deviennent des liens cliquables.
    // Le reste du texte est inséré comme texte simple (jamais de HTML).
    function remplirTexteAvecLiens(conteneur, texte) {
        const brut = String(texte || '');
        const motif = /https?:\/\/[^\s<>"'`]+/gi;
        let debut = 0;
        let trouve;
        while ((trouve = motif.exec(brut)) !== null) {
            let url = trouve[0];
            // Retire la ponctuation de fin de phrase qui ne fait pas partie du lien.
            let fin = url.length;
            while (fin > 0 && /[.,;:!?]/.test(url[fin - 1])) fin--;
            while (fin > 0 && url[fin - 1] === ')'
                && (url.slice(0, fin).match(/\(/g) || []).length < (url.slice(0, fin).match(/\)/g) || []).length) fin--;
            url = url.slice(0, fin);
            if (!url) continue;
            if (trouve.index > debut) conteneur.append(document.createTextNode(brut.slice(debut, trouve.index)));
            const lien = document.createElement('a');
            lien.className = 'annonce-lien';
            lien.href = url;
            lien.target = '_blank';
            lien.rel = 'noopener noreferrer';
            lien.textContent = url;
            lien.append(el('span', 'sr-only', ' (nouvelle fenêtre)'));
            conteneur.append(lien);
            debut = trouve.index + fin;
            motif.lastIndex = debut;
            if (debut >= brut.length) break;
        }
        if (debut < brut.length) conteneur.append(document.createTextNode(brut.slice(debut)));
    }

    // ===== Client Supabase (un seul pour toute la page) =====
    let client = null;
    function sb() {
        if (client) return client;
        const cfg = window.FSE_SUPABASE;
        if (!window.supabase || !cfg || !cfg.url || !cfg.key) return null;
        try {
            client = window.supabase.createClient(cfg.url, cfg.key, {
                auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
            });
        } catch (e) {
            client = null;
        }
        return client;
    }

    // Appelle une Edge Function (sync-discord, moderation) avec la session en cours.
    // Renvoie { ok, statut, donnees } ; donnees = { erreur, message } en cas de refus.
    async function appelFonction(nom, corps) {
        const c = sb();
        if (!c) return { ok: false, statut: 0, donnees: null };
        try {
            const { data, error } = await c.functions.invoke(nom, { body: corps });
            if (error) {
                let donnees = null;
                try { donnees = await error.context.json(); } catch (e) {}
                return { ok: false, statut: (error.context && error.context.status) || 0, donnees };
            }
            return { ok: true, statut: 200, donnees: data };
        } catch (e) {
            return { ok: false, statut: 0, donnees: null };
        }
    }

    // ===== Lectures publiques =====
    // Profil public : id, nom, bio, avatarUrl, role, fiche, creeLe (vue profils_publics).
    const versPublic = (l) => ({ id: l.id, nom: l.nom, bio: l.bio || '', avatarUrl: l.avatar_url || '', role: l.role || 'visiteur', fiche: l.fiche || null, creeLe: l.cree_le });

    // Tous les membres du site (une ligne par compte). Renvoie null si le service est indisponible.
    async function chargerMembres() {
        const c = sb();
        if (!c) return null;
        let r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role, avatar_url').order('cree_le', { ascending: true });
        if (r.error) {
            // Base pas encore mise à jour : la colonne avatar_url n'existe pas encore.
            r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role').order('cree_le', { ascending: true });
        }
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(versPublic);
    }

    // Annonces : les épinglées d'abord, puis de la plus récente à la plus ancienne,
    // avec le nom et le rôle de l'auteur. Les brouillons des autres et des archives restent cachés par la base
    // (un compte ne reçoit que les annonces publiées, ses propres brouillons, et tout s'il est modérateur).
    async function chargerAnnonces() {
        const c = sb();
        if (!c) return null;
        const [rA, rP] = await Promise.all([
            c.from('annonces').select('id, titre, texte, auteur_id, cree_le, epingle, brouillon, archivee').order('epingle', { ascending: false }).order('cree_le', { ascending: false }),
            c.from('profils_publics').select('id, nom, role')
        ]);
        if (rA.error || rP.error || !Array.isArray(rA.data)) return null;
        const auteurs = new Map((rP.data || []).map(p => [p.id, p]));
        return rA.data.map(a => {
            const auteur = a.auteur_id ? auteurs.get(a.auteur_id) : null;
            return {
                id: a.id,
                titre: a.titre,
                texte: a.texte,
                creeLe: a.cree_le,
                epingle: !!a.epingle,
                brouillon: !!a.brouillon,
                archivee: !!a.archivee,
                auteurId: a.auteur_id,
                auteurNom: auteur ? auteur.nom : 'Compte supprimé',
                auteurRole: auteur ? (auteur.role || 'visiteur') : 'visiteur'
            };
        });
    }

    // Réactions aux annonces : compteurs publics (compte[annonceId][reaction] = nombre) et,
    // si une personne est connectée, sa propre réaction (miennes[annonceId] = reaction).
    async function chargerReactions() {
        const c = sb();
        if (!c) return null;
        let connecte = false;
        try {
            const s = await c.auth.getSession();
            connecte = !!(s && s.data && s.data.session && s.data.session.user);
        } catch (e) { connecte = false; }
        const [rCompte, rMoi] = await Promise.all([
            c.from('annonces_reactions').select('annonce_id, reaction, nb'),
            connecte ? c.from('reactions_annonces').select('annonce_id, reaction') : Promise.resolve({ data: [], error: null })
        ]);
        if (rCompte.error || rMoi.error || !Array.isArray(rCompte.data)) return null;
        const compte = {};
        rCompte.data.forEach(r => {
            if (!compte[r.annonce_id]) compte[r.annonce_id] = {};
            compte[r.annonce_id][r.reaction] = Number(r.nb) || 0;
        });
        const miennes = {};
        (rMoi.data || []).forEach(r => { miennes[r.annonce_id] = r.reaction; });
        return { compte, miennes };
    }

    // Sondages : questions, options, nombre de voix et son propre vote.
    // La base ne renvoie que les sondages visibles par le rôle du compte (roles_vote) ou gérables par lui.
    // Les voix ne sont comptées que si les résultats sont visibles (montrés avant la clôture, ou sondage clôturé).
    // Renvoie null si la lecture échoue.
    async function chargerSondages() {
        const c = sb();
        if (!c) return null;
        const [rS, rO, rR, rV] = await Promise.all([
            c.from('sondages').select('id, question, clos, cloture_le, roles_vote, resultats_avant_cloture, cree_par').order('cree_le', { ascending: false }),
            c.from('sondage_options').select('id, sondage_id, texte, ordre').order('ordre', { ascending: true }),
            c.from('sondages_resultats').select('sondage_id, option_id, nb_votes'),
            c.from('sondage_votes').select('sondage_id, option_id, abstention')
        ]);
        let votes = rV;
        if (rV.error) {
            // Base pas encore mise à jour : la colonne « abstention » n'existe pas encore.
            votes = await c.from('sondage_votes').select('sondage_id, option_id');
        }
        if (rS.error || rO.error || rR.error || votes.error || !Array.isArray(rS.data)) return null;
        const optionsParSondage = new Map();
        (rO.data || []).forEach(o => {
            if (!optionsParSondage.has(o.sondage_id)) optionsParSondage.set(o.sondage_id, []);
            optionsParSondage.get(o.sondage_id).push(o);
        });
        const voixParOption = new Map();
        (rR.data || []).forEach(r => { voixParOption.set(r.option_id, Number(r.nb_votes) || 0); });
        const monVote = new Map();
        const monAbstention = new Map();
        (votes.data || []).forEach(v => {
            if (v.abstention) monAbstention.set(v.sondage_id, true);
            else if (v.option_id) monVote.set(v.sondage_id, v.option_id);
        });
        return rS.data.map(s => {
            const cloturePassee = !!(s.cloture_le && new Date(s.cloture_le).getTime() <= Date.now());
            const clos = !!s.clos || cloturePassee;
            const resultatsVisibles = !!s.resultats_avant_cloture || clos;
            const options = (optionsParSondage.get(s.id) || [])
                .slice()
                .sort((a, b) => Number(a.ordre) - Number(b.ordre))
                .map(o => ({ id: o.id, texte: o.texte, voix: resultatsVisibles ? (voixParOption.get(o.id) || 0) : 0 }));
            return {
                id: s.id,
                question: s.question,
                clos,
                clotureLe: s.cloture_le || null,
                cloturePassee,
                creePar: s.cree_par || null,
                rolesVote: Array.isArray(s.roles_vote) ? s.roles_vote : [],
                resultatsVisibles,
                options,
                total: resultatsVisibles ? options.reduce((n, o) => n + o.voix, 0) : 0,
                monChoix: monVote.get(s.id) || null,
                monAbstention: !!monAbstention.get(s.id)
            };
        });
    }

    // Agenda : dates publiées, de la plus ancienne à la plus récente. Renvoie null si le service est indisponible.
    async function chargerEvenements() {
        const c = sb();
        if (!c) return null;
        const { data, error } = await c.from('evenements').select('id, date, titre, lieu, description, liens').order('date', { ascending: true });
        if (error || !Array.isArray(data)) return null;
        return data.map(e => ({
            id: e.id,
            date: e.date,
            titre: e.titre,
            lieu: e.lieu || '',
            description: e.description || '',
            liens: (Array.isArray(e.liens) ? e.liens : []).filter(l => l && typeof l.href === 'string')
        }));
    }

    // ===== Permissions =====
    // Droits du rôle, plus les permissions cochées à la main par le modérateur (compte.permissions).
    // La base de données applique exactement les mêmes règles.
    const PERMISSIONS = [
        { cle: 'agenda', libelle: 'Agenda (gérer les dates)' },
        { cle: 'sondages', libelle: 'Sondages (créer et gérer les sondages)' },
        { cle: 'annonces', libelle: 'Annonces (publier et épingler)' },
        { cle: 'moderation', libelle: 'Modération (gérer les comptes et les annonces)' }
    ];

    // Peut modérer le site : rôle « moderateur » ou permission « moderation ».
    function estModerateur(compte) {
        if (!compte) return false;
        return compte.role === 'moderateur' || (Array.isArray(compte.permissions) && compte.permissions.includes('moderation'));
    }

    // Un rôle donne déjà certains droits ; les permissions en ajoutent d'autres.
    function aPermission(compte, perm) {
        if (!compte) return false;
        if (compte.role === 'moderateur') return true;
        if (Array.isArray(compte.permissions) && compte.permissions.includes(perm)) return true;
        if (perm === 'agenda' || perm === 'sondages') return compte.role === 'bureau' || compte.role === 'president';
        if (perm === 'annonces') return compte.role === 'bureau' || compte.role === 'depute' || compte.role === 'president';
        return false;
    }

    // Agenda : bureau, président du groupe SEC, modérateurs, permission « agenda ».
    function peutGererAgenda(compte) { return aPermission(compte, 'agenda'); }

    // Sondages (créer, gérer, voir tous les sondages) : bureau, président du groupe SEC,
    // modérateurs, permission « sondages ». Les autres rôles votent seulement aux sondages qui les autorisent.
    function peutParticiperSondages(compte) { return aPermission(compte, 'sondages'); }

    // Annonces (publier, épingler) : bureau, députés, président du groupe SEC, modérateurs, permission « annonces ».
    function peutPublierAnnonces(compte) { return aPermission(compte, 'annonces'); }

    // ===== Formulaire « publier une annonce » =====
    // Un seul exemplaire de la logique, partagé par l'accueil (comptes.js) et /compte/ (compte.js) :
    // libellé du bouton pour les brouillons, contrôles du titre et du texte, envoi dans la table « annonces »,
    // message de refus quand le rôle ne permet pas de publier. Chaque page garde ses éléments, ses messages et sa mise à jour.
    // options :
    //   ids      : { form, titre, texte, brouillon, bouton, erreur, succes } (succes facultatif)
    //   compte   : () => compte connecté ou null (sert d'auteur_id)
    //   autorise : () => booléen ; si faux, le clic ne fait rien (facultatif)
    //   pendant  : { brouillon, publie } texte du bouton pendant l'envoi (facultatif ; sinon le bouton est seulement désactivé)
    //   echec    : async (erreur) => void ; envoi refusé pour une autre raison qu'un droit (facultatif ; par défaut, messages.impossible)
    //   succes   : async ({ brouillon, message }) => void ; envoi réussi (le formulaire est déjà vidé)
    //   messages : { impossible, brouillon, publie }
    function brancherFormulaireAnnonce(options) {
        const form = document.getElementById(options.ids.form);
        if (!form) return;
        const champTitre = document.getElementById(options.ids.titre);
        const champTexte = document.getElementById(options.ids.texte);
        const caseBrouillon = document.getElementById(options.ids.brouillon);
        const bouton = document.getElementById(options.ids.bouton);
        const zoneErreur = document.getElementById(options.ids.erreur);
        const zoneSucces = options.ids.succes ? document.getElementById(options.ids.succes) : null;

        function viderZone(zone) {
            if (!zone) return;
            zone.hidden = true;
            zone.textContent = '';
        }
        function afficherErreur(texte) {
            if (!zoneErreur) return;
            zoneErreur.textContent = texte;
            zoneErreur.hidden = false;
        }

        // Le bouton dit « Enregistrer le brouillon » quand la case brouillon est cochée.
        function majLibelle() {
            if (caseBrouillon && bouton) bouton.textContent = caseBrouillon.checked ? 'Enregistrer le brouillon' : 'Publier l’annonce';
        }
        if (caseBrouillon) caseBrouillon.addEventListener('change', majLibelle);

        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (options.autorise && !options.autorise()) return;
            viderZone(zoneErreur);
            viderZone(zoneSucces);
            const titre = champTitre.value.trim();
            const texte = champTexte.value.trim();
            if (titre.length < 3 || titre.length > 80) return afficherErreur('Le titre doit faire entre 3 et 80 caractères.');
            if (texte.length < 3 || texte.length > 600) return afficherErreur('Le texte doit faire entre 3 et 600 caractères.');
            const brouillon = !!(caseBrouillon && caseBrouillon.checked);
            const compte = options.compte ? options.compte() : null;
            const c = compte ? sb() : null;

            // Pendant l'envoi : bouton désactivé, et texte « Enregistrement… » / « Publication… » s'il est fourni.
            const texteAvant = bouton ? bouton.textContent : '';
            if (bouton) bouton.disabled = true;
            if (bouton && options.pendant) bouton.textContent = brouillon ? options.pendant.brouillon : options.pendant.publie;
            try {
                if (!c) return afficherErreur(options.messages.impossible);
                let resultat;
                try {
                    resultat = await c.from('annonces').insert({ auteur_id: compte.id, titre, texte, brouillon });
                } catch (err) {
                    resultat = { error: err || true };
                }
                const erreur = resultat && resultat.error;
                if (erreur) {
                    const refus = erreur.code === '42501' || /row-level security|permission denied/i.test(erreur.message || '');
                    if (refus) return afficherErreur('Ton rôle ne permet pas de publier une annonce.');
                    if (options.echec) return await options.echec(erreur);
                    return afficherErreur(options.messages.impossible);
                }
                form.reset();
                await options.succes({ brouillon, message: brouillon ? options.messages.brouillon : options.messages.publie });
            } finally {
                if (bouton) {
                    bouton.textContent = texteAvant;
                    bouton.disabled = false;
                }
                // Après la remise du texte d'avant l'envoi : le libellé suit la case (décochée après reset()).
                majLibelle();
            }
        });
    }

    // ===== Mon compte =====
    // etat : 'indisponible' (pas de configuration / bibliothèque), 'anonyme' (pas connecté) ou 'connecte'.
    async function chargerMoi() {
        const c = sb();
        if (!c) return { etat: 'indisponible', compte: null, session: null };
        let session = null;
        try {
            session = (await c.auth.getSession()).data.session || null;
        } catch (e) {
            session = null;
        }
        if (!session || !session.user) return { etat: 'anonyme', compte: null, session: null };
        const uid = session.user.id;
        const [rP, r] = await Promise.all([
            c.from('profils').select('id, nom, bio, fiche, cree_le, avatar_url').eq('id', uid).maybeSingle(),
            c.from('roles_site').select('role, permissions, role_manuel, role_discord, discord_nom, discord_roles, discord_roles_lus').eq('user_id', uid).maybeSingle()
        ]);
        let p = rP;
        if (p.error) {
            // Base pas encore mise à jour : la colonne avatar_url n'existe pas encore.
            p = await c.from('profils').select('id, nom, bio, fiche, cree_le').eq('id', uid).maybeSingle();
        }
        if (p.error || !p.data) return { etat: 'anonyme', compte: null, session: null };
        const roleLigne = r.data || {};
        return {
            etat: 'connecte',
            session,
            compte: {
                id: p.data.id,
                nom: p.data.nom,
                bio: p.data.bio || '',
                avatarUrl: p.data.avatar_url || '',
                fiche: p.data.fiche || null,
                creeLe: p.data.cree_le,
                role: roleLigne.role || 'visiteur',
                permissions: Array.isArray(roleLigne.permissions) ? roleLigne.permissions : [],
                roleManuel: !!roleLigne.role_manuel,
                roleDiscord: roleLigne.role_discord || null,
                email: session.user.email || '',
                discordNom: roleLigne.discord_nom || null,
                discordRoles: Array.isArray(roleLigne.discord_roles) ? roleLigne.discord_roles : [],
                discordRolesLus: !!roleLigne.discord_roles_lus
            }
        };
    }

    // ===== Écosystème des comptes (notifications, réponses, demandes, présence, annuaire) =====
    // Vrai si la table (ou la vue) existe dans la base. Sert à cacher proprement les nouveautés
    // tant que le script SQL n'a pas encore été relancé dans Supabase.
    const dispoTables = {};
    async function tableDisponible(nom) {
        if (nom in dispoTables) return dispoTables[nom];
        const c = sb();
        if (!c) return false;
        let ok = false;
        try {
            const { error } = await c.from(nom).select('*').limit(0);
            ok = !error;
        } catch (e) { ok = false; }
        dispoTables[nom] = ok;
        return ok;
    }

    // Profil public d'un membre (vue profils_publics). Renvoie { etat: 'ok' | 'introuvable' | 'indisponible', profil }.
    function versProfilPublic(d) {
        return {
            id: d.id, nom: d.nom, bio: d.bio || '', avatarUrl: d.avatar_url || '', fiche: d.fiche || null, creeLe: d.cree_le,
            role: d.role || 'visiteur', rolesDiscord: Array.isArray(d.roles_discord) ? d.roles_discord : []
        };
    }

    async function chargerProfilPublic(id) {
        const c = sb();
        if (!c) return { etat: 'indisponible', profil: null };
        let r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role, roles_discord, avatar_url').eq('id', id).maybeSingle();
        if (r.error) {
            // Base pas encore mise à jour : la colonne avatar_url n'existe pas encore.
            r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role, roles_discord').eq('id', id).maybeSingle();
        }
        if (r.error) {
            // Base pas encore mise à jour : la colonne roles_discord n'existe pas encore.
            r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role').eq('id', id).maybeSingle();
        }
        if (r.error) return { etat: 'indisponible', profil: null };
        if (!r.data) return { etat: 'introuvable', profil: null };
        return { etat: 'ok', profil: versProfilPublic(r.data) };
    }

    // Profil public d'un membre par son nom affiché (/profil/<nom> ou /profil/?nom=…).
    async function chargerProfilPublicParNom(nom) {
        const c = sb();
        if (!c) return { etat: 'indisponible', profil: null };
        const cherche = String(nom || '').trim();
        if (!cherche) return { etat: 'introuvable', profil: null };
        const motif = cherche.replace(/[\\%_]/g, '\\$&');
        let r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role, roles_discord, avatar_url').ilike('nom', motif);
        if (r.error) {
            r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role, roles_discord').ilike('nom', motif);
        }
        if (r.error) {
            r = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role').ilike('nom', motif);
        }
        if (r.error || !Array.isArray(r.data)) return { etat: 'indisponible', profil: null };
        const cible = r.data.find(x => String(x.nom || '').toLowerCase() === cherche.toLowerCase());
        if (!cible) return { etat: 'introuvable', profil: null };
        return { etat: 'ok', profil: versProfilPublic(cible) };
    }

    // Réponses aux annonces, rangées par annonce. Renvoie null si la table n'existe pas encore.
    async function chargerReponsesAnnonces() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('annonce_reponses').select('id, annonce_id, auteur_id, texte, cree_le').order('cree_le', { ascending: true });
        if (r.error || !Array.isArray(r.data)) return null;
        const profils = await c.from('profils_publics').select('id, nom, role');
        const auteurs = new Map((!profils.error && Array.isArray(profils.data) ? profils.data : []).map(p => [p.id, p]));
        const parAnnonce = {};
        r.data.forEach(rep => {
            const auteur = rep.auteur_id ? auteurs.get(rep.auteur_id) : null;
            if (!parAnnonce[rep.annonce_id]) parAnnonce[rep.annonce_id] = [];
            parAnnonce[rep.annonce_id].push({
                id: rep.id, annonceId: rep.annonce_id, auteurId: rep.auteur_id,
                auteurNom: auteur ? auteur.nom : 'Compte supprimé',
                auteurRole: auteur ? (auteur.role || 'visiteur') : 'visiteur',
                texte: rep.texte, creeLe: rep.cree_le
            });
        });
        return parAnnonce;
    }

    // Bloc « Réponses » d'une annonce, partagé par l'accueil, /compte/ et /profil/.
    // options : annonceId, reponses (liste), connecte, peutSupprimer(reponse) (facultatif),
    //           onEnvoyer(texte) async -> bool, onSupprimer(reponse) async -> bool, limite (2 par défaut)
    function zoneReponsesAnnonce(options) {
        const zone = el('div', 'annonce-reponses');
        const liste = Array.isArray(options.reponses) ? options.reponses : [];
        const limite = options.limite === undefined ? 2 : options.limite;
        if (liste.length) {
            zone.append(el('p', 'annonce-reponses-titre', 'Réponses (' + liste.length + ')'));
            const blocListe = el('div', 'annonce-reponses-liste');
            const ul = el('ul', 'annonce-reponses-ul');
            let affichees = liste.length > limite ? limite : liste.length;
            const btnPlus = el('button', 'annonce-reponses-plus');
            btnPlus.type = 'button';
            function rendreListe() {
                ul.textContent = '';
                liste.slice(0, affichees).forEach(rep => {
                    const li = el('li', 'annonce-reponse');
                    const tete = el('div', 'annonce-reponse-tete');
                    tete.append(
                        nomAuteur(rep.auteurId, rep.auteurNom),
                        el('span', 'badge-compte role-' + (rep.auteurRole || 'visiteur'), LIBELLE_ROLE[rep.auteurRole] || 'Visiteur'),
                        el('time', 'annonce-date', dateFr(rep.creeLe))
                    );
                    if (options.peutSupprimer && options.peutSupprimer(rep)) {
                        const btn = el('button', 'annonce-reponse-suppr', 'Supprimer');
                        btn.type = 'button';
                        btn.title = 'Supprimer cette réponse';
                        btn.setAttribute('aria-label', 'Supprimer la réponse de ' + (rep.auteurNom || 'ce membre'));
                        btn.addEventListener('click', async () => {
                            if (!window.confirm('Supprimer cette réponse ?')) return;
                            btn.disabled = true;
                            const ok = await options.onSupprimer(rep);
                            if (!ok) btn.disabled = false;
                        });
                        tete.append(btn);
                    }
                    const texte = el('p', 'annonce-reponse-texte');
                    remplirTexteAvecLiens(texte, rep.texte);
                    li.append(tete, texte);
                    ul.append(li);
                });
                if (liste.length > limite) {
                    btnPlus.hidden = false;
                    btnPlus.textContent = affichees >= liste.length ? 'Réduire les réponses' : 'Voir toutes les réponses (' + liste.length + ')';
                } else {
                    btnPlus.hidden = true;
                }
            }
            btnPlus.addEventListener('click', () => {
                affichees = affichees >= liste.length ? limite : liste.length;
                rendreListe();
            });
            rendreListe();
            blocListe.append(ul, btnPlus);
            zone.append(blocListe);
        }
        if (options.connecte) {
            const form = el('form', 'annonce-reponse-form');
            form.noValidate = true;
            const champ = el('textarea', 'annonce-reponse-champ');
            champ.rows = 2;
            champ.maxLength = 300;
            champ.required = true;
            champ.placeholder = 'Répondre à cette annonce… (@Nom pour mentionner un membre)';
            champ.setAttribute('aria-label', 'Ta réponse');
            const erreur = el('p', 'compte-erreur');
            erreur.hidden = true;
            erreur.setAttribute('role', 'alert');
            const pied = el('div', 'annonce-reponse-pied');
            const btn = el('button', 'compte-btn discret', 'Répondre');
            btn.type = 'submit';
            pied.append(btn);
            form.append(champ, pied, erreur);
            form.addEventListener('submit', async e => {
                e.preventDefault();
                const texte = champ.value.replace(/\r\n/g, '\n').trim();
                erreur.hidden = true;
                if (texte.length < 1 || texte.length > 300) {
                    erreur.textContent = 'La réponse doit faire entre 1 et 300 caractères.';
                    erreur.hidden = false;
                    return;
                }
                btn.disabled = true;
                btn.textContent = 'Envoi…';
                let ok = false;
                try { ok = !!(await options.onEnvoyer(texte)); } catch (err) { ok = false; }
                btn.disabled = false;
                btn.textContent = 'Répondre';
                if (!ok) {
                    erreur.textContent = 'Réponse impossible. Réessaie dans un instant.';
                    erreur.hidden = false;
                    return;
                }
                champ.value = '';
            });
            zone.append(form);
        } else if (liste.length) {
            const note = el('p', 'annonce-reponses-note');
            note.append(document.createTextNode('Connecte-toi pour répondre. '));
            const lien = el('a', '', 'Mon compte');
            lien.href = '/compte/';
            note.append(lien);
            zone.append(note);
        }
        return zone;
    }

    // Notifications du compte connecté (60 plus récentes par défaut). Renvoie null si la table n'existe pas encore.
    async function chargerNotifications(limite) {
        const c = sb();
        if (!c) return null;
        const r = await c.from('notifications').select('id, type, titre, texte, lien, lu, cree_le').order('cree_le', { ascending: false }).limit(limite || 60);
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(n => ({ id: n.id, type: n.type, titre: n.titre, texte: n.texte || '', lien: n.lien || null, lu: !!n.lu, creeLe: n.cree_le }));
    }

    // Demandes de rôle ou de fiche : les siennes (ou toutes pour un modérateur, la base filtre).
    async function chargerDemandes() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('demandes_roles').select('id, user_id, type, valeur, message, statut, reponse, traite_par, traite_le, cree_le').order('cree_le', { ascending: false });
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(d => ({
            id: d.id, userId: d.user_id, type: d.type, valeur: d.valeur, message: d.message || '',
            statut: d.statut, reponse: d.reponse || '', traitePar: d.traite_par, traiteLe: d.traite_le, creeLe: d.cree_le
        }));
    }

    // Boîte à idées : les siennes (ou toutes pour un modérateur, la base filtre). Renvoie null si la table n'existe pas encore.
    async function chargerIdees() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('idees').select('id, auteur_id, texte, statut, reponse, traite_par, traite_le, cree_le').order('cree_le', { ascending: false });
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(i => ({
            id: i.id, auteurId: i.auteur_id, texte: i.texte, statut: i.statut || 'nouvelle',
            reponse: i.reponse || '', traitePar: i.traite_par, traiteLe: i.traite_le, creeLe: i.cree_le
        }));
    }

    // Liste des fiches « Nos membres » (lecture publique).
    async function chargerFiches() {
        const c = sb();
        if (!c) return [];
        const r = await c.from('fiches_officielles').select('fiche').order('fiche', { ascending: true });
        if (r.error || !Array.isArray(r.data)) return [];
        return r.data.map(x => x.fiche);
    }

    // Cartes du Bureau et de « Nos membres » (lecture publique). Renvoie null si la table n'existe pas encore.
    async function chargerMembresOfficiels() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('membres_officiels')
            .select('id, nom, fiche, badge, titre, description, style, photo_url, est_bureau, depuis, ordre')
            .eq('actif', true)
            .order('ordre', { ascending: true })
            .order('cree_le', { ascending: true });
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(m => ({
            id: m.id, nom: m.nom || '', fiche: m.fiche || null, badge: m.badge || '', titre: m.titre || '',
            description: m.description || '', style: m.style || 'normal', photoUrl: m.photo_url || '',
            estBureau: !!m.est_bureau, depuis: m.depuis || '', ordre: Number(m.ordre) || 0
        }));
    }

    // Questions fréquentes et textes simples publiés (lecture publique). Renvoie null si la table n'existe pas encore.
    async function chargerContenus() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('contenus')
            .select('id, type, cle, titre, texte, icone, ordre')
            .eq('brouillon', false)
            .order('ordre', { ascending: true })
            .order('cree_le', { ascending: true });
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(x => ({
            id: x.id, type: x.type === 'faq' ? 'faq' : 'texte', cle: x.cle || null, titre: x.titre || '',
            texte: x.texte || '', icone: x.icone || '', ordre: Number(x.ordre) || 0
        }));
    }

    // Prochains événements où le compte connecté a donné sa présence.
    async function chargerMesEvenements() {
        const c = sb();
        if (!c) return null;
        let session = null;
        try { session = (await c.auth.getSession()).data.session || null; } catch (e) { session = null; }
        const uid = session && session.user ? session.user.id : null;
        if (!uid) return [];
        const [rP, rE] = await Promise.all([
            c.from('evenements_presence').select('evenement_id, reponse').eq('user_id', uid),
            c.from('evenements').select('id, date, titre, lieu').order('date', { ascending: true })
        ]);
        if (rP.error || rE.error || !Array.isArray(rP.data) || !Array.isArray(rE.data)) return null;
        const miennes = new Map(rP.data.map(p => [p.evenement_id, p.reponse]));
        const aujourdHui = new Date();
        aujourdHui.setHours(0, 0, 0, 0);
        return rE.data
            .filter(e => miennes.has(e.id) && miennes.get(e.id) !== 'absent' && new Date(e.date + 'T00:00:00') >= aujourdHui)
            .map(e => ({ id: e.id, date: e.date, titre: e.titre, lieu: e.lieu || '', maReponse: miennes.get(e.id) }));
    }

    // Présence aux événements : compteurs publics + réponses du compte connecté.
    // Renvoie { compteurs, miennes, connecte, moiId } ou null si la table n'existe pas encore.
    async function chargerPresences() {
        const c = sb();
        if (!c) return null;
        let session = null;
        try { session = (await c.auth.getSession()).data.session || null; } catch (e) { session = null; }
        const uid = session && session.user ? session.user.id : null;
        const [rC, rM] = await Promise.all([
            c.from('evenements_presence_compteurs').select('evenement_id, reponse, nb'),
            uid ? c.from('evenements_presence').select('evenement_id, reponse').eq('user_id', uid) : Promise.resolve({ data: [], error: null })
        ]);
        if (rC.error || rM.error || !Array.isArray(rC.data)) return null;
        const compteurs = {};
        rC.data.forEach(x => {
            if (!compteurs[x.evenement_id]) compteurs[x.evenement_id] = { participe: 0, peut_etre: 0, absent: 0 };
            compteurs[x.evenement_id][x.reponse] = Number(x.nb) || 0;
        });
        const miennes = {};
        (rM.data || []).forEach(x => { miennes[x.evenement_id] = x.reponse; });
        return { compteurs, miennes, connecte: !!uid, moiId: uid };
    }

    // Participation aux sondages visibles, par rôle : { [sondageId]: { eligibles, votants, abstentions, roles: [...] } }.
    async function chargerParticipationSondages() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('sondages_participation').select('sondage_id, role, eligibles, votants, abstentions');
        if (r.error || !Array.isArray(r.data)) return null;
        const parSondage = {};
        r.data.forEach(x => {
            if (!parSondage[x.sondage_id]) parSondage[x.sondage_id] = { eligibles: 0, votants: 0, abstentions: 0, roles: [] };
            const p = parSondage[x.sondage_id];
            p.eligibles += Number(x.eligibles) || 0;
            p.votants += Number(x.votants) || 0;
            p.abstentions += Number(x.abstentions) || 0;
            p.roles.push({ role: x.role, eligibles: Number(x.eligibles) || 0, votants: Number(x.votants) || 0, abstentions: Number(x.abstentions) || 0 });
        });
        return parSondage;
    }

    // Journal de modération (lisible par les modérateurs seulement, la base filtre).
    async function chargerJournalModeration() {
        const c = sb();
        if (!c) return null;
        const r = await c.from('journal_moderation').select('id, moderateur_id, action, cible, details, cree_le').order('cree_le', { ascending: false }).limit(60);
        if (r.error || !Array.isArray(r.data)) return null;
        return r.data.map(x => ({ id: x.id, moderateurId: x.moderateur_id, action: x.action, cible: x.cible || '', details: x.details || null, creeLe: x.cree_le }));
    }

    // Qui a réagi à une annonce (auteur de l'annonce ou modérateur). Renvoie null si indisponible.
    async function chargerReacteursAnnonce(annonceId) {
        const c = sb();
        if (!c) return null;
        try {
            const r = await c.rpc('reacteurs_annonce', { p_annonce: annonceId });
            if (r.error || !Array.isArray(r.data)) return null;
            return r.data.map(x => ({ reaction: x.reaction, nom: x.nom || 'Compte supprimé', creeLe: x.cree_le }));
        } catch (e) { return null; }
    }

    // Activité publique d'un profil (/profil/) : votes aux sondages publics et présences annoncées à l'agenda.
    // Deux vues publiques (profils_votes_publics, profils_presence_publique) : seuls les sondages ouverts à tous
    // les rôles y figurent, et seulement « participe » ou « peut_etre » pour les événements.
    // Renvoie { votes: liste | null, presences: liste | null } ; une liste vaut null tant que la vue n'existe
    // pas dans la base (script SQL de la section 23 pas encore relancé dans Supabase).
    async function chargerActivitePublique(id) {
        const c = sb();
        if (!c || !id) return { votes: null, presences: null };
        const [dispoVotes, dispoPresences] = await Promise.all([
            tableDisponible('profils_votes_publics'),
            tableDisponible('profils_presence_publique')
        ]);
        const [rV, rP] = await Promise.all([
            dispoVotes ? c.from('profils_votes_publics').select('sondage_id, question, sondage_cree_le, abstention, option_texte').eq('user_id', id).order('sondage_cree_le', { ascending: false }) : Promise.resolve({ data: null, error: true }),
            dispoPresences ? c.from('profils_presence_publique').select('evenement_id, date, titre, lieu, reponse').eq('user_id', id).order('date', { ascending: true }) : Promise.resolve({ data: null, error: true })
        ]);
        return {
            votes: (!rV.error && Array.isArray(rV.data)) ? rV.data.map(v => ({
                sondageId: v.sondage_id, question: v.question || '', creeLe: v.sondage_cree_le,
                abstention: !!v.abstention, option: v.option_texte || ''
            })) : null,
            presences: (!rP.error && Array.isArray(rP.data)) ? rP.data.map(e => ({
                evenementId: e.evenement_id, date: e.date, titre: e.titre || '', lieu: e.lieu || '', reponse: e.reponse
            })) : null
        };
    }

    return { LIBELLE_ROLE, REACTIONS, el, dateFr, dateHeureFr, initiales, adresseProfil, estUrlAvatar, remplirAvatar, nomAuteur, copierTexte, remplirTexteAvecLiens, paragraphesTexte, sb, appelFonction, chargerMembres, chargerAnnonces, chargerReactions, chargerSondages, chargerEvenements, chargerMoi, PERMISSIONS, estModerateur, aPermission, peutGererAgenda, peutParticiperSondages, peutPublierAnnonces, brancherFormulaireAnnonce, tableDisponible, chargerProfilPublic, chargerProfilPublicParNom, chargerReponsesAnnonces, zoneReponsesAnnonce, chargerNotifications, chargerDemandes, chargerIdees, chargerFiches, chargerMembresOfficiels, chargerContenus, chargerMesEvenements, chargerPresences, chargerParticipationSondages, chargerJournalModeration, chargerReacteursAnnonce, chargerActivitePublique };
})();
