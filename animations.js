(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cover = document.querySelector('[data-notebook-cover]');
  const openBtn = document.querySelector('[data-notebook-open]');
  const closeBtns = Array.from(document.querySelectorAll('[data-notebook-close]'));
  const navShell = document.querySelector('[data-nav-shell]');
  const content = document.querySelector('[data-notebook-content]');
  const openingFocus = document.querySelector('[data-opening-focus]') || content;
  const progressRail = document.querySelector('[data-progress-rail]');
  const revealItems = Array.from(document.querySelectorAll('[data-reveal]'));
  const chapters = Array.from(document.querySelectorAll('[data-chapter]'));
  const navLinks = Array.from(document.querySelectorAll('[data-chapter-nav] a[href^="#"]'));
  const parallaxItems = Array.from(document.querySelectorAll('[data-parallax]'));
  const counterItems = Array.from(document.querySelectorAll('[data-count-to]'));
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const menuLabel = document.querySelector('[data-menu-label]');
  const mobileMenu = document.querySelector('[data-mobile-menu]');

  let isOpen = false;
  let rafId = 0;
  let revealObserver = null;
  let counterObserver = null;

  /* 1. Apply stagger delays safely */
  revealItems.forEach((el) => {
    const raw = Number.parseInt(el.getAttribute('data-reveal-delay') || '0', 10);
    if (Number.isFinite(raw) && raw > 0) {
      el.style.setProperty('--reveal-delay', `${Math.min(raw, 420)}ms`);
    }
  });

  const markVisible = (el) => {
    el.classList.add('is-visible');
    if (revealObserver) {
      revealObserver.unobserve(el);
    }
  };

  const revealAll = () => {
    revealItems.forEach(markVisible);
  };

  const revealInView = () => {
    if (!isOpen) return;
    if (reducedMotion.matches) {
      revealAll();
      return;
    }
    const cutoff = window.innerHeight * 0.98;
    revealItems.forEach((el) => {
      if (el.classList.contains('is-visible')) return;
      if (el.getBoundingClientRect().top <= cutoff) {
        markVisible(el);
      }
    });
  };

  const setupRevealObserver = () => {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    if (reducedMotion.matches || typeof IntersectionObserver === 'undefined') {
      revealAll();
      return;
    }
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            markVisible(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.04 }
    );
    revealItems.forEach((el) => {
      if (!el.classList.contains('is-visible')) {
        revealObserver.observe(el);
      }
    });
  };

  /* 2. Smooth Numeric Counters */
  const animateCounter = (el) => {
    if (el.dataset.counted === 'true') return;
    el.dataset.counted = 'true';
    const target = Number.parseFloat(el.getAttribute('data-count-to') || '0');
    const decimals = Number.parseInt(el.getAttribute('data-count-decimals') || '0', 10);
    if (!Number.isFinite(target) || reducedMotion.matches) {
      el.textContent = target.toFixed(decimals);
      return;
    }
    const duration = 900;
    const startTime = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = (target * eased).toFixed(decimals);
      if (t < 1) {
        window.requestAnimationFrame(tick);
      } else {
        el.textContent = target.toFixed(decimals);
      }
    };
    window.requestAnimationFrame(tick);
  };

  const setupCounterObserver = () => {
    if (counterObserver) {
      counterObserver.disconnect();
      counterObserver = null;
    }
    if (reducedMotion.matches || typeof IntersectionObserver === 'undefined') {
      counterItems.forEach(animateCounter);
      return;
    }
    counterObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCounter(entry.target);
            counterObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.35 }
    );
    counterItems.forEach((el) => {
      if (el.dataset.counted !== 'true') {
        counterObserver.observe(el);
      }
    });
  };

  /* 3. Scroll-linked progress, scroll-spy & gentle parallax */
  const updateOnScroll = () => {
    rafId = 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = isOpen ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    root.style.setProperty('--scroll-progress', ratio.toFixed(4));
    if (progressRail) {
      progressRail.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    }

    if (isOpen && chapters.length > 0) {
      const triggerY = window.innerHeight * 0.32;
      let activeId = chapters[0].id;
      chapters.forEach((ch) => {
        if (ch.getBoundingClientRect().top <= triggerY) {
          activeId = ch.id;
        }
      });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
        activeId = chapters[chapters.length - 1].id;
      }
      navLinks.forEach((link) => {
        const match = link.getAttribute('href') === `#${activeId}`;
        if (match) {
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    }

    if (isOpen && !reducedMotion.matches && window.innerWidth > 860) {
      const vh = window.innerHeight;
      parallaxItems.forEach((el) => {
        const speed = Number.parseFloat(el.getAttribute('data-parallax') || '0.04');
        const rect = el.getBoundingClientRect();
        const delta = rect.top + rect.height / 2 - vh / 2;
        const shift = Math.max(-28, Math.min(28, -delta * speed));
        el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      });
    } else if (reducedMotion.matches || window.innerWidth <= 860) {
      parallaxItems.forEach((el) => {
        el.style.transform = '';
      });
    }

    revealInView();
  };

  const scheduleUpdate = () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(updateOnScroll);
    }
  };

  /* 4. Mobile drawer toggle */
  const closeMobileMenu = () => {
    if (!mobileMenu || !menuToggle) return;
    mobileMenu.setAttribute('hidden', '');
    menuToggle.setAttribute('aria-expanded', 'false');
    if (menuLabel) menuLabel.textContent = 'Menu';
  };

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener('click', () => {
      const openNow = mobileMenu.hasAttribute('hidden');
      if (openNow) {
        mobileMenu.removeAttribute('hidden');
        menuToggle.setAttribute('aria-expanded', 'true');
        if (menuLabel) menuLabel.textContent = 'Close';
      } else {
        closeMobileMenu();
      }
    });
  }

  /* 5. Open / Close Notebook hinge transition */
  const setOpen = (nextOpen, opts = {}) => {
    const { instant = false, target = null, restoreFocus = true } = opts;
    isOpen = nextOpen;
    root.classList.toggle('notebook-open', nextOpen);
    closeMobileMenu();

    if (openBtn) {
      openBtn.setAttribute('aria-expanded', String(nextOpen));
    }

    if (nextOpen) {
      if (cover) {
        cover.setAttribute('aria-hidden', 'true');
        cover.setAttribute('inert', '');
      }
      if (content) {
        content.removeAttribute('inert');
        content.setAttribute('aria-hidden', 'false');
      }
      if (navShell) {
        navShell.removeAttribute('inert');
        navShell.setAttribute('aria-hidden', 'false');
      }

      setupRevealObserver();
      setupCounterObserver();

      const waitMs = instant || reducedMotion.matches ? 0 : 280;
      window.setTimeout(() => {
        if (!isOpen) return;
        if (target) {
          target.scrollIntoView({
            behavior: instant || reducedMotion.matches ? 'auto' : 'smooth',
            block: 'start',
          });
        } else if (restoreFocus && openingFocus) {
          openingFocus.focus({ preventScroll: true });
        }
        scheduleUpdate();
      }, waitMs);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (content) {
        content.setAttribute('inert', '');
        content.setAttribute('aria-hidden', 'true');
      }
      if (navShell) {
        navShell.setAttribute('inert', '');
        navShell.setAttribute('aria-hidden', 'true');
      }
      if (cover) {
        cover.removeAttribute('inert');
        cover.setAttribute('aria-hidden', 'false');
      }
      if (restoreFocus && openBtn) {
        openBtn.focus({ preventScroll: true });
      }
      scheduleUpdate();
    }
  };

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      if (!isOpen) setOpen(true);
    });
  }

  closeBtns.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      if (!isOpen) return;
      event.preventDefault();
      setOpen(false);
    });
  });

  /* Anchor navigation smoothly opens notebook if needed */
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    const href = link.getAttribute('href');
    if (!href || href === '#cover' || href.length < 2) return;
    if (link.hasAttribute('data-notebook-close')) return;
    const target = document.querySelector(href);
    if (!target || !content || !content.contains(target)) return;

    link.addEventListener('click', (event) => {
      event.preventDefault();
      closeMobileMenu();
      const scrollToTarget = () => {
        target.scrollIntoView({
          behavior: reducedMotion.matches ? 'auto' : 'smooth',
          block: 'start',
        });
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', href);
        }
        window.setTimeout(scheduleUpdate, reducedMotion.matches ? 0 : 320);
      };
      if (!isOpen) {
        setOpen(true, { target });
      } else {
        scrollToTarget();
      }
    });
  });

  /* 6. Interactive Full-Screen Image Lightbox */
  const lightbox = document.querySelector('[data-lightbox]');
  const lbImg = document.querySelector('[data-lightbox-img]');
  const lbCaption = document.querySelector('[data-lightbox-caption]');
  const lbPrev = document.querySelector('[data-lightbox-prev]');
  const lbNext = document.querySelector('[data-lightbox-next]');
  const lbItems = Array.from(document.querySelectorAll('[data-lightbox-item]'));
  let lbIndex = -1;
  let lastTrigger = null;

  const renderLightbox = (idx) => {
    if (!lightbox || !lbImg || lbItems.length === 0) return;
    lbIndex = (idx + lbItems.length) % lbItems.length;
    const item = lbItems[lbIndex];
    const sourceImg = item.querySelector('img');
    if (!sourceImg) return;
    lbImg.src = sourceImg.currentSrc || sourceImg.src;
    lbImg.alt = sourceImg.alt || '';
    if (lbCaption) {
      lbCaption.textContent = item.getAttribute('data-caption') || sourceImg.alt || '';
    }
  };

  const openLightbox = (idx, trigger) => {
    if (!lightbox) return;
    lastTrigger = trigger;
    renderLightbox(idx);
    lightbox.removeAttribute('hidden');
    const closeEl = lightbox.querySelector('.lightbox-close');
    if (closeEl) closeEl.focus({ preventScroll: true });
  };

  const closeLightbox = () => {
    if (!lightbox || lightbox.hasAttribute('hidden')) return;
    lightbox.setAttribute('hidden', '');
    if (lastTrigger) {
      lastTrigger.focus({ preventScroll: true });
      lastTrigger = null;
    }
  };

  lbItems.forEach((item, idx) => {
    item.setAttribute('tabindex', '0');
    item.setAttribute('role', 'button');
    item.addEventListener('click', () => openLightbox(idx, item));
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openLightbox(idx, item);
      }
    });
  });

  if (lightbox) {
    lightbox.querySelectorAll('[data-lightbox-close]').forEach((el) => {
      el.addEventListener('click', closeLightbox);
    });
    if (lbPrev) lbPrev.addEventListener('click', () => renderLightbox(lbIndex - 1));
    if (lbNext) lbNext.addEventListener('click', () => renderLightbox(lbIndex + 1));

    document.addEventListener('keydown', (event) => {
      if (lightbox.hasAttribute('hidden')) return;
      if (event.key === 'Escape') closeLightbox();
      if (event.key === 'ArrowLeft') renderLightbox(lbIndex - 1);
      if (event.key === 'ArrowRight') renderLightbox(lbIndex + 1);
    });
  }

  /* 7. Listeners & Initial State */
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate, { passive: true });
  window.addEventListener('load', scheduleUpdate);

  const onMotionPrefChange = () => {
    if (reducedMotion.matches) {
      revealAll();
      counterItems.forEach(animateCounter);
      parallaxItems.forEach((el) => { el.style.transform = ''; });
    } else if (isOpen) {
      setupRevealObserver();
      scheduleUpdate();
    }
  };

  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', onMotionPrefChange);
  } else if (typeof reducedMotion.addListener === 'function') {
    reducedMotion.addListener(onMotionPrefChange);
  }

  const hashEl =
    window.location.hash && window.location.hash.length > 1
      ? document.querySelector(window.location.hash)
      : null;

  if (!cover || !openBtn) {
    setOpen(true, { instant: true, restoreFocus: false });
  } else if (hashEl && content && content.contains(hashEl)) {
    setOpen(true, { instant: true, target: hashEl, restoreFocus: false });
  } else {
    setOpen(false, { instant: true, restoreFocus: false });
  }
})();
