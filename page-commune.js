// ===== SCRIPT COMMUN AUX PAGES SECONDAIRES (/agenda/ et /votes/) =====
// Menu mobile, apparition au défilement, thèmes (Clair, Sombre, Hiver) et mention « nouvelle fenêtre ».
// Dépend de hiver.js (startSnow / stopSnow / musique d'hiver) et animations.js, chargés avant.
    // ===== MENU MOBILE =====
    const menuToggle = document.getElementById('menuToggle');
    const navLinks = document.getElementById('navLinks');

    function openMenu() {
        menuToggle.classList.add('active');
        navLinks.classList.add('active');
        menuToggle.setAttribute('aria-expanded', 'true');
        document.body.classList.add('menu-open');
        // Le clavier entre directement dans le tiroir (après l'affichage du menu)
        const premierLien = navLinks.querySelector('a');
        if (premierLien) setTimeout(() => { if (navLinks.classList.contains('active')) premierLien.focus({ preventScroll: true }); }, 60);
    }

    function closeMenu() {
        menuToggle.classList.remove('active');
        navLinks.classList.remove('active');
        menuToggle.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
        // Rend le focus au bouton Menu si le focus était dans le tiroir
        const actif = document.activeElement;
        if (actif && actif.closest && actif.closest('.nav-links')) menuToggle.focus({ preventScroll: true });
    }

    menuToggle.addEventListener('click', () => {
        if (navLinks.classList.contains('active')) {
            closeMenu();
        } else {
            openMenu();
        }
    });

    // Échap ferme le tiroir
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && navLinks.classList.contains('active')) closeMenu();
    });

    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', () => {
            closeMenu();
        });
    });

    // ===== REVEAL AU SCROLL =====
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

    // ===== THÈMES : Clair, Sombre, Hiver (comme sur l'accueil) =====
    const themeToggle = document.getElementById('themeToggle');
    const themeIcon = document.getElementById('themeIcon');
    const winterToggle = document.getElementById('winterToggle');

    function majIcone(theme) {
        if (theme === 'dark') {
            themeIcon.innerHTML = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
        } else {
            themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
        }
    }

    function setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        try { localStorage.setItem('theme', theme); } catch (e) {}
        // Couleur de la barre du navigateur et de la barre d'état (application installée)
        const metaCouleur = document.querySelector('meta[name="theme-color"]');
        if (metaCouleur) metaCouleur.setAttribute('content', { light: '#FFFFFF', dark: '#121212', winter: '#0B1220' }[theme] || '#FFFFFF');
        majIcone(theme);
        themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
        winterToggle.classList.toggle('active', theme === 'winter');
        winterToggle.setAttribute('aria-pressed', String(theme === 'winter'));
        // Hiver : neige, yétis et musique, comme sur l'accueil
        if (theme === 'winter') {
            startSnow();
            if (window.startWinterMusic) window.startWinterMusic();
        } else {
            stopSnow();
            if (window.stopWinterMusic) window.stopWinterMusic();
        }
    }

    let themeEnregistre = 'light';
    try { themeEnregistre = localStorage.getItem('theme') || 'light'; } catch (e) {}
    if (themeEnregistre !== 'dark' && themeEnregistre !== 'winter') themeEnregistre = 'light';
    setTheme(themeEnregistre);

    themeToggle.addEventListener('click', () => {
        const actuel = document.documentElement.getAttribute('data-theme');
        setTheme(actuel === 'dark' ? 'light' : 'dark');
    });

    winterToggle.addEventListener('click', () => {
        const actuel = document.documentElement.getAttribute('data-theme');
        setTheme(actuel === 'winter' ? 'light' : 'winter');
    });

    // ===== LIENS EXTERNES : préciser « nouvelle fenêtre » aux lecteurs d'écran =====
    document.querySelectorAll('a[target="_blank"]').forEach(a => {
        if (a.querySelector('.sr-only')) return;
        const span = document.createElement('span');
        span.className = 'sr-only';
        span.textContent = ' (nouvelle fenêtre)';
        a.append(span);
    });
