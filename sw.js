// ===== SERVICE WORKER DU SITE FSE =====
// Il rend le site installable comme application et utilisable hors ligne :
// - à l'installation, il copie les pages et les fichiers utiles dans le cache ;
// - il répond avec le réseau quand il est disponible, sinon avec le cache ;
// - si une page n'est ni en ligne ni en cache, il affiche /hors-ligne.html.
// Pour une nouvelle version : changer VERSION ci-dessous, passer les ?v= des pages à la nouvelle
// valeur, puis mettre à jour la liste A_METTRE_EN_CACHE (et ?v= dans pwa.js).

const VERSION = 'v72';
const CACHE = 'fse-' + VERSION;
const PAGE_HORS_LIGNE = '/hors-ligne.html';

const A_METTRE_EN_CACHE = [
    // Pages du site
    '/',
    '/agenda/',
    '/votes/',
    '/sondages/',
    '/compte/',
    '/membre/',
    '/profil/',
    '/assemblee/',
    '/wrapped/',
    '/studio/',
    '/demande/',
    '/outils/',
    '/qg/',
    '/confidentialite/',
    '/mentions-legales/',
    '/404.html',
    PAGE_HORS_LIGNE,
    // Feuille de style, scripts et polices
    '/style.css?v=53',
    '/animations.js?v=13',
    '/themes.js?v=2',
    '/page-commune.js?v=11',
    '/menu-outils.js?v=1',
    '/parti.js?v=11',
    '/pwa.js?v=62',
    '/tutoriel.js?v=6',
    '/hiver-neige.js?v=2',
    '/hiver-yetis.js?v=2',
    '/hiver-camion.js?v=2',
    '/hiver-musique.js?v=2',
    '/votes.js',
    '/wrapped/wrapped.css?v=15',
    '/wrapped/wrapped.js?v=2',
    '/agenda.js?v=4',
    '/comptes.js?v=15',
    '/comptes-commun.js?v=8',
    '/compte.js?v=16',
    '/notifications.js?v=5',
    '/push-notifications.js?v=4',
    '/recherche.js?v=6',
    '/stats-assemblee.js',
    '/assemblee.js',
    '/studio-clip.js',
    '/studio.js?v=5',
    '/demande.js',
    '/qg.js',
    '/sondages.js?v=2',
    '/membre.js?v=5',
    '/profil.js?v=5',
    '/config-supabase.js',
    '/supabase.min.js',
    '/fonts/inter.woff2',
    '/fonts/montserrat.woff2',
    // Données du site (dernière version connue)
    '/parti.json',
    '/groupe.json',
    '/votes.json',
    '/chambre.json',
    '/direct.json',
    '/wrapped.json',
    // Icônes, logos et images
    '/manifest.webmanifest',
    '/logo-fse-160.webp',
    '/logo-fse-160.jpg',
    '/favicon-32.png',
    '/favicon-96.png',
    '/apple-touch-icon.png',
    '/icone-192.png',
    '/icone-512.png',
    '/icone-maskable-512.png',
    '/presse-populaire.webp',
    '/l-action.webp',
    '/la-voie-libre.webp'
];

// ----- Installation : copie des fichiers de base dans le cache -----
// Chaque fichier est demandé au réseau sans passer par le cache HTTP du navigateur :
// le nouveau cache contient ainsi toujours les versions qui viennent d'être mises en ligne.
self.addEventListener('install', (evenement) => {
    evenement.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(A_METTRE_EN_CACHE.map((url) => new Request(url, { cache: 'reload' }))))
            .then(() => self.skipWaiting())
    );
});

// ----- Activation : supprime les anciens caches du site -----
self.addEventListener('activate', (evenement) => {
    evenement.waitUntil(
        caches.keys()
            .then((noms) => Promise.all(
                noms.filter((nom) => nom.startsWith('fse-') && nom !== CACHE)
                    .map((nom) => caches.delete(nom))
            ))
            .then(() => self.clients.claim())
    );
});

// ----- Pages : le réseau d'abord, le cache ensuite, la page hors ligne en dernier -----
async function pageEnCache(url) {
    const chemin = url.pathname;
    const essais = [chemin];
    if (chemin.endsWith('/')) essais.push(chemin + 'index.html');
    else if (chemin.endsWith('/index.html')) essais.push(chemin.slice(0, -'index.html'.length));
    else essais.push(chemin + '/', chemin + '.html', chemin + '/index.html');
    for (const essai of essais) {
        const reponse = await caches.match(essai);
        if (reponse) return reponse;
    }
    return null;
}

async function repondrePage(evenement) {
    try {
        const reponse = await fetch(evenement.request);
        if (reponse && reponse.ok && !reponse.redirected) {
            const copie = reponse.clone();
            evenement.waitUntil(caches.open(CACHE).then((cache) => cache.put(evenement.request, copie)));
        }
        return reponse;
    } catch (erreur) {
        const url = new URL(evenement.request.url);
        const enCache = await pageEnCache(url);
        if (enCache) return enCache;
        const horsLigne = await caches.match(PAGE_HORS_LIGNE);
        if (horsLigne) return horsLigne;
        return new Response('Hors ligne', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
    }
}

// ----- Autres fichiers -----
// - avec ?v= : le fichier ne change pas (le numéro change à chaque mise à jour), on le sert depuis le cache ;
// - sans ?v= : on sert le cache et on le met à jour en arrière-plan quand le réseau répond.
async function repondreFichier(evenement) {
    const requete = evenement.request;
    const url = new URL(requete.url);
    const cache = await caches.open(CACHE);

    // Données du Wrapped : le réseau d'abord (pour avoir les chiffres à jour), le cache ensuite hors ligne.
    if (url.pathname === '/wrapped.json') {
        try {
            const reponse = await fetch(requete);
            if (reponse.ok) evenement.waitUntil(cache.put(requete, reponse.clone()));
            return reponse;
        } catch (erreur) {
            const enCache = await cache.match(requete);
            if (enCache) return enCache;
            return new Response('', { status: 504, statusText: 'Hors ligne' });
        }
    }

    if (url.searchParams.has('v')) {
        const enCache = await cache.match(requete);
        if (enCache) return enCache;
        try {
            const reponse = await fetch(requete);
            if (reponse.ok) evenement.waitUntil(cache.put(requete, reponse.clone()));
            return reponse;
        } catch (erreur) {
            return new Response('', { status: 504, statusText: 'Hors ligne' });
        }
    }

    const enCache = await cache.match(requete);
    const reseau = fetch(requete)
        .then(async (reponse) => {
            if (reponse.ok && !reponse.redirected) await cache.put(requete, reponse.clone());
            return reponse;
        })
        .catch(() => null);

    if (enCache) {
        evenement.waitUntil(reseau);
        return enCache;
    }
    const reponse = await reseau;
    if (reponse) return reponse;
    return new Response('', { status: 504, statusText: 'Hors ligne' });
}

// ----- Notifications sur le téléphone (Web Push) -----
// Payload envoyé par l'Edge Function « push » : { titre, texte, lien, tag }.
self.addEventListener('push', (evenement) => {
    let donnees = {};
    try {
        const brut = evenement.data ? evenement.data.text() : '';
        try { donnees = JSON.parse(brut) || {}; } catch (e) { donnees = { texte: brut }; }
    } catch (e) { donnees = {}; }
    const titre = donnees.titre || 'FSE';
    const options = {
        body: donnees.texte || '',
        icon: '/icone-192.png',
        badge: '/favicon-96.png',
        data: { url: donnees.lien || '/compte/' },
        tag: donnees.tag || 'fse-notification',
        renotify: false
    };
    evenement.waitUntil(self.registration.showNotification(titre, options));
});

// Clic sur la notification : ouvre la page concernée (ou ramène l'onglet déjà ouvert au premier plan).
self.addEventListener('notificationclick', (evenement) => {
    evenement.notification.close();
    const cible = (evenement.notification.data && evenement.notification.data.url) || '/compte/';
    let url = self.location.origin + '/compte/';
    try { url = new URL(cible, self.location.origin).href; } catch (e) {}
    evenement.waitUntil((async () => {
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of clients) {
            if (client.url === url && 'focus' in client) return client.focus();
        }
        for (const client of clients) {
            if ('focus' in client && 'navigate' in client) {
                try { await client.navigate(url); return client.focus(); } catch (e) {}
            }
        }
        if (self.clients.openWindow) return self.clients.openWindow(url);
    })());
});

// ----- Réception des requêtes -----
self.addEventListener('fetch', (evenement) => {
    const requete = evenement.request;
    if (requete.method !== 'GET') return;

    const url = new URL(requete.url);
    // Requêtes externes (Supabase, Discord, etc.) : le service worker n'y touche pas.
    if (url.origin !== self.location.origin) return;
    // Le service worker lui-même n'est jamais mis en cache.
    if (url.pathname === '/sw.js') return;
    // Musique et PDF : lecture directe depuis le réseau (le navigateur demande des morceaux du fichier).
    if (requete.headers.has('range')) return;

    if (requete.mode === 'navigate') {
        evenement.respondWith(repondrePage(evenement));
        return;
    }
    evenement.respondWith(repondreFichier(evenement));
});
