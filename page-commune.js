// ===== SCRIPT COMMUN AUX PAGES SECONDAIRES (/agenda/ et /votes/) =====
// Menu mobile, apparition au défilement, thèmes (Clair, Sombre, Hiver, Élection) et mention « nouvelle fenêtre ».
// Dépend de hiver.js (startSnow / stopSnow / musique d'hiver) et animations.js, chargés avant.
    // ===== MENU MOBILE =====
    const menuToggle = document.getElementById('menuToggle');
    const navLinks = document.getElementById('navLinks');

    function openMenu() {
        menuToggle.classList.add('active');
        navLinks.classList.add('active');
        menuToggle.setAttribute('aria-expanded', 'true');
        document.body.classList.add('menu-open');
    }

    function closeMenu() {
        menuToggle.classList.remove('active');
        navLinks.classList.remove('active');
        menuToggle.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
    }

    menuToggle.addEventListener('click', () => {
        if (navLinks.classList.contains('active')) {
            closeMenu();
        } else {
            openMenu();
        }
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

    // ===== THÈMES : Clair, Sombre, Hiver, Élection (comme sur l'accueil) =====
    const themeToggle = document.getElementById('themeToggle');
    const themeIcon = document.getElementById('themeIcon');
    const winterToggle = document.getElementById('winterToggle');
    const electionToggle = document.getElementById('electionToggle');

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
        majIcone(theme);
        winterToggle.classList.toggle('active', theme === 'winter');
        electionToggle.classList.toggle('active', theme === 'election');
        document.querySelectorAll('[data-theme-set]').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-theme-set') === theme);
        });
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
    if (themeEnregistre !== 'dark' && themeEnregistre !== 'winter' && themeEnregistre !== 'election') themeEnregistre = 'light';
    setTheme(themeEnregistre);

    themeToggle.addEventListener('click', () => {
        const actuel = document.documentElement.getAttribute('data-theme');
        setTheme(actuel === 'dark' ? 'light' : 'dark');
    });

    winterToggle.addEventListener('click', () => {
        const actuel = document.documentElement.getAttribute('data-theme');
        setTheme(actuel === 'winter' ? 'light' : 'winter');
    });

    electionToggle.addEventListener('click', () => {
        const actuel = document.documentElement.getAttribute('data-theme');
        setTheme(actuel === 'election' ? 'light' : 'election');
    });

    document.querySelectorAll('[data-theme-set]').forEach(btn => {
        btn.addEventListener('click', () => {
            setTheme(btn.getAttribute('data-theme-set'));
            closeMenu();
        });
    });

    // ===== LIENS EXTERNES : préciser « nouvelle fenêtre » aux lecteurs d'écran =====
    document.querySelectorAll('a[target="_blank"]').forEach(a => {
        if (a.querySelector('.sr-only')) return;
        const span = document.createElement('span');
        span.className = 'sr-only';
        span.textContent = ' (nouvelle fenêtre)';
        a.append(span);
    });
