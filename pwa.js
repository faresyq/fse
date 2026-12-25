// ===== APPLICATION INSTALLABLE ET HORS LIGNE =====
// Enregistre le service worker (/sw.js) : il garde les pages et les fichiers du site en mémoire
// pour que l'application fonctionne sans connexion et que le navigateur propose de l'installer.
// Pour une nouvelle version : changer VERSION dans sw.js et les ?v= des fichiers dans les pages
// et dans sw.js ; augmenter aussi le ?v= ci-dessous si un cache garde l'ancien sw.js.
(function () {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js?v=5', { updateViaCache: 'none' }).catch(function () {});
    });
})();
