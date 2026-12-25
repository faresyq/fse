// ===== THÈMES : Clair, Sombre, Hiver, Printemps =====
// Un seul fichier pour toutes les pages (accueil et pages secondaires).
// Dépend de hiver.js (startSnow / stopSnow / musique d'hiver) et animations.js, chargés avant.
(function () {
    // Pour ajouter un thème : l'ajouter ici (couleur de la barre du navigateur) et dans BOUTONS,
    // créer son bouton dans les pages, ses styles [data-theme="..."] dans style.css et l'ajouter
    // à la validation du script anti-FOUC des pages.
    const THEMES = {
        light: { couleur: '#FFFFFF' },
        dark: { couleur: '#121212' },
        winter: { couleur: '#0B1220' },
        spring: { couleur: '#F4FAF5' }
    };
    // Thème basculé par chaque bouton ; un clic sur le bouton actif revient au thème clair.
    const BOUTONS = { dark: 'themeToggle', winter: 'winterToggle', spring: 'springToggle' };

    const themeIcon = document.getElementById('themeIcon');
    const boutons = {};
    Object.keys(BOUTONS).forEach(nom => { boutons[nom] = document.getElementById(BOUTONS[nom]); });

    function majIcone(theme) {
        if (!themeIcon) return;
        if (theme === 'dark') {
            themeIcon.innerHTML = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
        } else {
            themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
        }
    }

    function setTheme(theme) {
        if (!THEMES[theme]) theme = 'light';
        document.documentElement.setAttribute('data-theme', theme);
        try { localStorage.setItem('theme', theme); } catch (e) {}
        // Couleur de la barre du navigateur et de la barre d'état (application installée)
        const metaCouleur = document.querySelector('meta[name="theme-color"]');
        if (metaCouleur) metaCouleur.setAttribute('content', THEMES[theme].couleur);
        majIcone(theme);
        Object.keys(boutons).forEach(nom => {
            const bouton = boutons[nom];
            if (!bouton) return;
            bouton.classList.toggle('active', theme === nom);
            bouton.setAttribute('aria-pressed', String(theme === nom));
        });
        // Hiver : neige, yétis et musique ; les autres thèmes arrêtent la neige et la musique.
        if (theme === 'winter') {
            if (typeof startSnow === 'function') startSnow();
            if (window.startWinterMusic) window.startWinterMusic();
        } else {
            if (typeof stopSnow === 'function') stopSnow();
            if (window.stopWinterMusic) window.stopWinterMusic();
        }
    }

    let enregistre = 'light';
    try { enregistre = localStorage.getItem('theme') || 'light'; } catch (e) {}
    if (!THEMES[enregistre]) enregistre = 'light';
    setTheme(enregistre);

    Object.keys(boutons).forEach(nom => {
        const bouton = boutons[nom];
        if (!bouton) return;
        bouton.addEventListener('click', () => {
            const actuel = document.documentElement.getAttribute('data-theme');
            setTheme(actuel === nom ? 'light' : nom);
        });
    });
})();
