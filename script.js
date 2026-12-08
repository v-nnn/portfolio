/**
 * Vishav Nandha · Portfolio interactions
 *
 * Each feature lives in its own small function and is started at the bottom of
 * this file. The page works without any of this: the script only adds polish
 * (theme toggle, mobile menu, click-to-play videos, certificate viewer, etc.).
 */
(() => {
    'use strict';

    const root = document.documentElement;
    const $ = (selector, scope = document) => scope.querySelector(selector);
    const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

    const THEME_KEY = 'portfolio-theme-preference';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    /** Listen for a media query change (older Safari only has addListener). */
    const onMediaChange = (query, handler) => {
        if (query.addEventListener) query.addEventListener('change', handler);
        else if (query.addListener) query.addListener(handler);
    };

    /** True for clicks meant to open a link in a new tab or window. */
    const isModifiedClick = (event) => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0;

    /* ----------------------------------------------------------------------
       Theme: light / dark toggle, remembered between visits
       (The first paint is handled by the tiny script in <head>.)
       ---------------------------------------------------------------------- */
    function initTheme() {
        const toggle = $('#themeToggle');
        const themeColor = $('meta[name="theme-color"]');
        const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

        const savedTheme = () => {
            try {
                const value = localStorage.getItem(THEME_KEY);
                return value === 'light' || value === 'dark' ? value : null;
            } catch (error) {
                return null;
            }
        };

        const apply = (theme) => {
            root.setAttribute('data-theme', theme);
            if (toggle) {
                toggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
            }
            // Keeps the phone's browser bar the same colour as the page
            if (themeColor) {
                themeColor.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
            }
            document.dispatchEvent(new CustomEvent('themechange'));
        };

        apply(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

        if (toggle) {
            toggle.addEventListener('click', () => {
                const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
                try {
                    localStorage.setItem(THEME_KEY, next);
                } catch (error) {
                    /* Private browsing: the choice just will not be remembered */
                }
                // Cross-fade between themes where the browser can do it
                if (document.startViewTransition && !reducedMotion.matches) {
                    document.startViewTransition(() => apply(next));
                } else {
                    apply(next);
                }
            });
        }

        // Follow the device setting until the visitor picks a theme themselves
        onMediaChange(systemDark, (event) => {
            if (!savedTheme()) apply(event.matches ? 'dark' : 'light');
        });
    }

    /* ----------------------------------------------------------------------
       Mobile menu
       ---------------------------------------------------------------------- */
    function initNavigation() {
        const header = $('#siteHeader');
        const nav = $('#siteNav');
        const toggle = $('#navToggle');
        const backdrop = $('#navBackdrop');
        if (!header || !nav || !toggle) return;

        const isOpen = () => nav.classList.contains('is-open');

        const setOpen = (open) => {
            nav.classList.toggle('is-open', open);
            header.classList.toggle('menu-open', open);
            root.classList.toggle('nav-open', open);
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        };

        toggle.addEventListener('click', () => {
            const open = !isOpen();
            setOpen(open);
            if (open) {
                const firstLink = $('a', nav);
                if (firstLink) firstLink.focus({ preventScroll: true });
            }
        });

        // Close after choosing a link, tapping outside, or pressing Escape
        nav.addEventListener('click', (event) => {
            if (event.target.closest('a')) setOpen(false);
        });

        if (backdrop) backdrop.addEventListener('click', () => setOpen(false));

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && isOpen()) {
                setOpen(false);
                toggle.focus();
            }
        });

        // Close if keyboard focus moves on to the page behind the menu
        header.addEventListener('focusout', (event) => {
            if (isOpen() && event.relatedTarget && !header.contains(event.relatedTarget)) setOpen(false);
        });

        // Close when the window grows into the desktop layout (e.g. rotating a tablet)
        onMediaChange(window.matchMedia('(min-width: 56em)'), () => setOpen(false));
    }

    /* ----------------------------------------------------------------------
       Things that depend on how far the page is scrolled:
       header background, back-to-top button, and the active menu link
       ---------------------------------------------------------------------- */
    function initScrollState() {
        const header = $('#siteHeader');
        const toTop = $('#toTop');
        const targets = $$('.nav-link[href^="#"]')
            .map((link) => ({ link, section: document.getElementById(link.getAttribute('href').slice(1)) }))
            .filter((target) => target.section);

        let queued = false;

        const update = () => {
            queued = false;
            const y = window.scrollY || window.pageYOffset || 0;

            if (header) header.classList.toggle('is-scrolled', y > 8);
            if (toTop) toTop.classList.toggle('is-visible', y > 600);

            // The active section is the last one whose top has passed a line 35% down the screen
            const line = y + window.innerHeight * 0.35;
            let current = null;
            targets.forEach((target) => {
                if (target.section.getBoundingClientRect().top + y <= line) current = target;
            });
            const atBottom = window.innerHeight + y >= root.scrollHeight - 2;
            if (atBottom && targets.length) current = targets[targets.length - 1];

            targets.forEach((target) => {
                const active = target === current;
                target.link.classList.toggle('is-active', active);
                if (active) target.link.setAttribute('aria-current', 'location');
                else target.link.removeAttribute('aria-current');
            });
        };

        const request = () => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(update);
        };

        window.addEventListener('scroll', request, { passive: true });
        window.addEventListener('resize', request);
        update();
    }

    /* ----------------------------------------------------------------------
       Fade sections in as they scroll into view
       ---------------------------------------------------------------------- */
    function initReveal() {
        const items = $$('[data-reveal]');
        if (!items.length || reducedMotion.matches || !('IntersectionObserver' in window)) return;

        // Only now does the CSS hide the items, so nothing stays hidden if this script fails
        root.classList.add('reveal-on');

        const observer = new IntersectionObserver((entries) => {
            let order = 0;
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                // Items that appear together (a row of cards) come in one after another
                entry.target.style.setProperty('--reveal-delay', `${Math.min(order, 5) * 80}ms`);
                order += 1;
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

        items.forEach((item) => observer.observe(item));
    }

    /* ----------------------------------------------------------------------
       Hero role: the typewriter effect itself is CSS. This keeps the character
       count in sync with the text and switches the effect off if the text is
       too long to fit on one line.
       ---------------------------------------------------------------------- */
    function initTypedRole() {
        const typed = $('#typedRole');
        const text = typed && $('.typed-text', typed);
        if (!typed || !text) return;

        typed.style.setProperty('--chars', String(text.textContent.trim().length));

        const fit = () => {
            typed.classList.remove('typed--static');
            if (text.scrollWidth > typed.parentElement.clientWidth) typed.classList.add('typed--static');
        };

        fit();
        window.addEventListener('resize', fit);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    }

    /* ----------------------------------------------------------------------
       Project videos: show a lightweight thumbnail, and only load the real
       YouTube player when someone presses play. Keeps the page fast.
       ---------------------------------------------------------------------- */
    function initVideos() {
        let active = null;
        let warmedUp = false;

        // Start the connection to YouTube as soon as someone shows interest
        const warmUp = () => {
            if (warmedUp) return;
            warmedUp = true;
            ['https://www.youtube-nocookie.com', 'https://www.google.com'].forEach((href) => {
                const link = document.createElement('link');
                link.rel = 'preconnect';
                link.href = href;
                document.head.appendChild(link);
            });
        };

        $$('.video-facade[data-video-id]').forEach((facade) => {
            facade.addEventListener('pointerenter', warmUp);
            facade.addEventListener('focus', warmUp);

            facade.addEventListener('click', (event) => {
                if (isModifiedClick(event)) return; // let "open in new tab" work normally
                event.preventDefault();

                // Only one video plays at a time: put the previous thumbnail back
                if (active) active.player.replaceWith(active.facade);

                const player = document.createElement('iframe');
                player.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(facade.dataset.videoId)}?autoplay=1&rel=0&playsinline=1`;
                player.title = facade.dataset.videoTitle || 'Project demo video';
                player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
                player.allowFullscreen = true;
                player.referrerPolicy = 'strict-origin-when-cross-origin';

                facade.replaceWith(player);
                player.focus({ preventScroll: true });
                active = { player, facade };
            });
        });
    }

    /* ----------------------------------------------------------------------
       Certificate viewer: links marked with data-lightbox open in a pop-up
       instead of leaving the page
       ---------------------------------------------------------------------- */
    function initLightbox() {
        const dialog = $('#lightbox');
        const links = $$('a[data-lightbox]');
        // Without <dialog> support the links simply open the image in a new tab
        if (!dialog || typeof dialog.showModal !== 'function' || !links.length) return;

        const title = $('#lightboxTitle');
        const openLink = $('#lightboxOpen');
        const closeButton = $('#lightboxClose');
        const stage = $('#lightboxStage');

        const image = document.createElement('img');
        image.id = 'lightboxImg';
        image.alt = '';
        stage.appendChild(image);

        const markLoaded = () => stage.classList.add('is-loaded');
        image.addEventListener('load', markLoaded);
        image.addEventListener('error', markLoaded);

        links.forEach((link) => {
            link.addEventListener('click', (event) => {
                if (isModifiedClick(event)) return;
                event.preventDefault();

                const label = link.dataset.title || link.textContent.trim();
                stage.classList.remove('is-loaded');
                title.textContent = label;
                image.alt = label;
                image.src = link.href;
                openLink.href = link.href;

                root.classList.add('is-locked');
                dialog.showModal();
            });
        });

        closeButton.addEventListener('click', () => dialog.close());

        // Clicking the dark area around the image closes the viewer
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog || event.target === stage) dialog.close();
        });

        dialog.addEventListener('close', () => {
            root.classList.remove('is-locked');
            image.removeAttribute('src');
        });
    }

    /* ----------------------------------------------------------------------
       Copy-to-clipboard buttons next to the email addresses and phone number
       ---------------------------------------------------------------------- */
    function initCopyButtons() {
        const toast = $('#toast');
        let toastTimer = 0;

        const showToast = (message) => {
            if (!toast) return;
            toast.textContent = message;
            toast.classList.add('is-visible');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
        };

        const copyText = (text) => {
            if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);

            // Fallback for older browsers and non-https pages
            return new Promise((resolve, reject) => {
                const field = document.createElement('textarea');
                field.value = text;
                field.setAttribute('readonly', '');
                field.style.position = 'fixed';
                field.style.opacity = '0';
                document.body.appendChild(field);
                field.select();
                const copied = document.execCommand('copy');
                field.remove();
                if (copied) resolve();
                else reject(new Error('Copy command was rejected'));
            });
        };

        $$('[data-copy]').forEach((button) => {
            button.hidden = false;
            let resetTimer = 0;

            button.addEventListener('click', () => {
                copyText(button.dataset.copy)
                    .then(() => {
                        button.classList.add('is-copied');
                        showToast(`${button.dataset.copyLabel || 'Text'} copied`);
                        clearTimeout(resetTimer);
                        resetTimer = setTimeout(() => button.classList.remove('is-copied'), 1800);
                    })
                    .catch(() => showToast('Could not copy. Please copy it by hand.'));
            });
        });
    }

    /* ----------------------------------------------------------------------
       Back-to-top button
       ---------------------------------------------------------------------- */
    function initBackToTop() {
        const button = $('#toTop');
        if (!button) return;

        button.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
            const brand = $('.brand');
            if (brand) brand.focus({ preventScroll: true });
        });
    }

    /* ----------------------------------------------------------------------
       Hero background: a slow-drifting network of dots drawn on a canvas.
       It pauses whenever the hero is off screen or the tab is hidden, and
       stays still for visitors who prefer reduced motion.
       ---------------------------------------------------------------------- */
    function initHeroCanvas() {
        const canvas = $('#heroCanvas');
        const hero = $('#home');
        if (!canvas || !hero || !canvas.getContext) return;

        const context = canvas.getContext('2d');
        const POINTER_DISTANCE = 190;
        const pointer = { x: null, y: null };

        let width = 0;
        let height = 0;
        let linkDistance = 140;
        let points = [];
        let frame = 0;
        let lastTime = 0;
        let inView = true;
        let dotColor = '10, 102, 201';
        let accentColor = '11, 154, 132';

        const readColors = () => {
            const styles = getComputedStyle(root);
            dotColor = styles.getPropertyValue('--net-rgb').trim() || dotColor;
            accentColor = styles.getPropertyValue('--net-rgb-2').trim() || accentColor;
        };

        const createPoint = () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.4,
            vy: (Math.random() - 0.5) * 0.4,
            radius: 1 + Math.random() * 1.6,
            accent: Math.random() < 0.35,
        });

        const draw = () => {
            context.clearRect(0, 0, width, height);
            context.lineWidth = 1;

            for (let i = 0; i < points.length; i += 1) {
                const a = points[i];

                for (let j = i + 1; j < points.length; j += 1) {
                    const b = points[j];
                    const distance = Math.hypot(a.x - b.x, a.y - b.y);
                    if (distance < linkDistance) {
                        context.strokeStyle = `rgba(${dotColor}, ${(1 - distance / linkDistance) * 0.26})`;
                        context.beginPath();
                        context.moveTo(a.x, a.y);
                        context.lineTo(b.x, b.y);
                        context.stroke();
                    }
                }

                // Dots near the mouse reach out to it
                if (pointer.x !== null) {
                    const distance = Math.hypot(a.x - pointer.x, a.y - pointer.y);
                    if (distance < POINTER_DISTANCE) {
                        context.strokeStyle = `rgba(${accentColor}, ${(1 - distance / POINTER_DISTANCE) * 0.55})`;
                        context.beginPath();
                        context.moveTo(a.x, a.y);
                        context.lineTo(pointer.x, pointer.y);
                        context.stroke();
                    }
                }
            }

            points.forEach((point) => {
                context.fillStyle = `rgba(${point.accent ? accentColor : dotColor}, 0.6)`;
                context.beginPath();
                context.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
                context.fill();
            });
        };

        const step = (time) => {
            // Scale movement by elapsed time so the speed is the same on 60Hz and 120Hz screens
            const delta = lastTime ? Math.min((time - lastTime) / 16.67, 3) : 1;
            lastTime = time;

            points.forEach((point) => {
                point.x += point.vx * delta;
                point.y += point.vy * delta;
                if (point.x < -20) point.x = width + 20;
                else if (point.x > width + 20) point.x = -20;
                if (point.y < -20) point.y = height + 20;
                else if (point.y > height + 20) point.y = -20;
            });

            draw();
            frame = requestAnimationFrame(step);
        };

        const stop = () => {
            cancelAnimationFrame(frame);
            frame = 0;
            lastTime = 0;
        };

        const start = () => {
            if (frame || !inView || document.hidden || reducedMotion.matches) return;
            frame = requestAnimationFrame(step);
        };

        const resize = () => {
            const bounds = canvas.getBoundingClientRect();
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            width = bounds.width;
            height = bounds.height;
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            context.setTransform(ratio, 0, 0, ratio, 0, 0);

            // Fewer dots on small screens, more on large ones
            const target = Math.max(14, Math.min(110, Math.round((width * height) / 15000)));
            while (points.length < target) points.push(createPoint());
            points.length = target;
            // On very wide screens the dots sit further apart, so let the lines reach further too
            linkDistance = Math.max(120, Math.min(220, Math.sqrt((width * height) / target) * 1.05));
            points.forEach((point) => {
                if (point.x > width) point.x = Math.random() * width;
                if (point.y > height) point.y = Math.random() * height;
            });

            draw();
        };

        readColors();
        resize();

        if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
        else window.addEventListener('resize', resize);

        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entries) => {
                inView = entries[0].isIntersecting;
                if (inView) start();
                else stop();
            }).observe(hero);
        }

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) stop();
            else start();
        });

        document.addEventListener('themechange', () => {
            readColors();
            draw();
        });

        onMediaChange(reducedMotion, () => {
            if (reducedMotion.matches) stop();
            else start();
        });

        hero.addEventListener('pointermove', (event) => {
            if (event.pointerType !== 'mouse') return;
            const bounds = canvas.getBoundingClientRect();
            pointer.x = event.clientX - bounds.left;
            pointer.y = event.clientY - bounds.top;
            if (!frame) draw();
        });

        hero.addEventListener('pointerleave', () => {
            pointer.x = null;
            pointer.y = null;
            if (!frame) draw();
        });

        start();
    }

    /* ----------------------------------------------------------------------
       Small extras
       ---------------------------------------------------------------------- */

    /** Keeps the copyright year current. */
    function initFooterYear() {
        const year = $('#year');
        if (year) year.textContent = String(new Date().getFullYear());
    }

    /** Printing: use the light theme and expand every "Key features" list. */
    function initPrint() {
        let printing = false;
        let themeBefore = null;
        let closedDetails = [];

        window.addEventListener('beforeprint', () => {
            if (printing) return; // some browsers fire this twice
            printing = true;
            themeBefore = root.getAttribute('data-theme');
            root.setAttribute('data-theme', 'light');
            closedDetails = $$('details:not([open])');
            closedDetails.forEach((details) => { details.open = true; });
        });

        window.addEventListener('afterprint', () => {
            if (!printing) return;
            printing = false;
            if (themeBefore) root.setAttribute('data-theme', themeBefore);
            closedDetails.forEach((details) => { details.open = false; });
            closedDetails = [];
        });
    }

    /* ----------------------------------------------------------------------
       Start everything. One feature failing never stops the others.
       ---------------------------------------------------------------------- */
    [
        initTheme,
        initNavigation,
        initScrollState,
        initReveal,
        initTypedRole,
        initVideos,
        initLightbox,
        initCopyButtons,
        initBackToTop,
        initHeroCanvas,
        initFooterYear,
        initPrint,
    ].forEach((start) => {
        try {
            start();
        } catch (error) {
            console.error(`Portfolio: "${start.name}" could not start.`, error);
        }
    });
})();
