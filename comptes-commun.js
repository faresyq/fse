// ===== Aides communes aux pages « comptes » (accueil + /compte/) =====
// Partagées par comptes.js et compte.js. Les comptes, les rôles et les annonces sont stockés sur Supabase
// (voir config-supabase.js). La clé utilisée ici est la clé publiable : elle ne donne que les droits
// permis par la sécurité par ligne de la base (RLS). La clé secrète reste côté serveur (Edge Functions).
// Sans configuration ou sans la bibliothèque Supabase, sb() renvoie null et les scripts ne changent rien à la page.
window.FSEComptes = (function () {
    const LIBELLE_ROLE = { membre: 'Membre', bureau: 'Bureau', depute: 'Député', president: 'Président du groupe SEC', moderateur: 'Modérateur' };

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
    // Profil public : id, nom, bio, role, fiche, creeLe (vue profils_publics).
    const versPublic = (l) => ({ id: l.id, nom: l.nom, bio: l.bio || '', role: l.role || 'membre', fiche: l.fiche || null, creeLe: l.cree_le });

    // Tous les membres du site (une ligne par compte). Renvoie null si le service est indisponible.
    async function chargerMembres() {
        const c = sb();
        if (!c) return null;
        const { data, error } = await c.from('profils_publics').select('id, nom, bio, fiche, cree_le, role').order('cree_le', { ascending: true });
        if (error || !Array.isArray(data)) return null;
        return data.map(versPublic);
    }

    // Annonces du groupe : les épinglées d'abord, puis de la plus récente à la plus ancienne,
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
                auteurRole: auteur ? (auteur.role || 'membre') : 'membre'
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

    // Sondages internes : questions, options, nombre de voix et son propre vote.
    // La base ne renvoie que les sondages visibles par le rôle du compte (roles_vote) ou gérables par lui.
    // Les voix ne sont comptées que si les résultats sont visibles (montrés avant la clôture, ou sondage clôturé).
    // Renvoie null si la lecture échoue.
    async function chargerSondages() {
        const c = sb();
        if (!c) return null;
        const [rS, rO, rR, rV] = await Promise.all([
            c.from('sondages').select('id, question, clos, cloture_le, roles_vote, resultats_avant_cloture').order('cree_le', { ascending: false }),
            c.from('sondage_options').select('id, sondage_id, texte, ordre').order('ordre', { ascending: true }),
            c.from('sondages_resultats').select('sondage_id, option_id, nb_votes'),
            c.from('sondage_votes').select('sondage_id, option_id')
        ]);
        if (rS.error || rO.error || rR.error || rV.error || !Array.isArray(rS.data)) return null;
        const optionsParSondage = new Map();
        (rO.data || []).forEach(o => {
            if (!optionsParSondage.has(o.sondage_id)) optionsParSondage.set(o.sondage_id, []);
            optionsParSondage.get(o.sondage_id).push(o);
        });
        const voixParOption = new Map();
        (rR.data || []).forEach(r => { voixParOption.set(r.option_id, Number(r.nb_votes) || 0); });
        const monVote = new Map();
        (rV.data || []).forEach(v => { monVote.set(v.sondage_id, v.option_id); });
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
                rolesVote: Array.isArray(s.roles_vote) ? s.roles_vote : [],
                resultatsVisibles,
                options,
                total: resultatsVisibles ? options.reduce((n, o) => n + o.voix, 0) : 0,
                monChoix: monVote.get(s.id) || null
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

    // Sondages internes (créer, gérer, voir tous les sondages) : bureau, président du groupe SEC,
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
        const [p, r] = await Promise.all([
            c.from('profils').select('id, nom, bio, fiche, cree_le').eq('id', uid).maybeSingle(),
            c.from('roles_site').select('role, permissions, role_manuel, role_discord, discord_nom, discord_roles, discord_roles_lus').eq('user_id', uid).maybeSingle()
        ]);
        if (p.error || !p.data) return { etat: 'anonyme', compte: null, session: null };
        const roleLigne = r.data || {};
        return {
            etat: 'connecte',
            session,
            compte: {
                id: p.data.id,
                nom: p.data.nom,
                bio: p.data.bio || '',
                fiche: p.data.fiche || null,
                creeLe: p.data.cree_le,
                role: roleLigne.role || 'membre',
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

    return { LIBELLE_ROLE, el, dateFr, dateHeureFr, initiales, remplirTexteAvecLiens, sb, appelFonction, chargerMembres, chargerAnnonces, chargerReactions, chargerSondages, chargerEvenements, chargerMoi, PERMISSIONS, estModerateur, aPermission, peutGererAgenda, peutParticiperSondages, peutPublierAnnonces, brancherFormulaireAnnonce };
})();
