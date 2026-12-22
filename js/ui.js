/* =========================================================
   Общий UI-слой: стор, тосты, модальные окна,
   карточки иероглифов, озвучка, навигация
   ========================================================= */

(function () {
  "use strict";

  var NS = "bamboo:";

  /* ---------- DOM ---------- */

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  /* ---------- хранилище ---------- */

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(NS + key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (err) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        localStorage.setItem(NS + key, JSON.stringify(value));
        if (window.ZHSync) window.ZHSync.push(key, value);
        return true;
      } catch (err) {
        return false;
      }
    },
    remove: function (key) {
      try {
        localStorage.removeItem(NS + key);
        if (window.ZHSync) window.ZHSync.push(key, null);
      } catch (err) {
        /* noop */
      }
    },
  };

  /* ---------- миграция старых данных ---------- */

  function isStudentKey(key) {
    return /^s\d+$/.test(key);
  }

  function migrateStore() {
    var submissions = store.get("submissions", null);
    if (submissions && typeof submissions === "object") {
      var legacySubmissions = false;
      var nested = {};

      Object.keys(submissions).forEach(function (key) {
        if (isStudentKey(key)) {
          nested[key] = submissions[key];
        } else if (submissions[key] && typeof submissions[key] === "object") {
          legacySubmissions = true;
        }
      });

      if (legacySubmissions) {
        nested.s1 = nested.s1 || {};
        Object.keys(submissions).forEach(function (key) {
          if (!isStudentKey(key)) nested.s1[key] = submissions[key];
        });
        store.set("submissions", nested);
      }
    }

    var reviews = store.get("reviewTopics", null);
    if (reviews && typeof reviews === "object") {
      var legacyReviews = Object.keys(reviews).some(function (key) {
        return !isStudentKey(key);
      });

      if (legacyReviews) {
        var wrapped = { s1: {} };
        Object.keys(reviews).forEach(function (key) {
          if (isStudentKey(key) && reviews[key] && typeof reviews[key] === "object") {
            wrapped[key] = reviews[key];
          } else {
            wrapped.s1[key] = reviews[key];
          }
        });
        store.set("reviewTopics", wrapped);
      }
    }

    var chat = store.get("chat", null);
    if (Array.isArray(chat)) {
      if (!store.get("chat:s1", null)) store.set("chat:s1", chat);
      store.remove("chat");
    }
  }

  migrateStore();

  /* ---------- утилиты ---------- */

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(iso) {
    if (!iso) return "";
    try {
      var parts = iso.split("-");
      var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
    } catch (err) {
      return iso;
    }
  }

  function uid(prefix) {
    return (prefix || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function debounce(fn, wait) {
    var timer;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(self, args);
      }, wait);
    };
  }

  /* ---------- тост ---------- */

  var toastTimer;

  function toast(message) {
    var el = $("#toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span></span>';
      document.body.appendChild(el);
    }
    var text = el.querySelector("span");
    if (text) text.textContent = message;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("is-show");
    }, 2800);
  }

  /* ---------- модальные окна ---------- */

  var lastFocused = null;

  function openModal(target) {
    var modal = typeof target === "string" ? document.getElementById(target) : target;
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
    var panel = modal.querySelector(".modal__panel");
    setTimeout(function () {
      if (panel) {
        if (!panel.hasAttribute("tabindex")) panel.setAttribute("tabindex", "-1");
        panel.focus({ preventScroll: true });
      }
    }, 60);
  }

  function closeModal(target) {
    var modal = typeof target === "string" ? document.getElementById(target) : target;
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".modal.is-open")) {
      document.body.classList.remove("no-scroll");
    }
    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus({ preventScroll: true });
    }
  }

  function initModals() {
    document.addEventListener("click", function (event) {
      var closer = event.target.closest("[data-close]");
      if (closer) {
        var modal = closer.closest(".modal");
        if (modal) closeModal(modal);
      }
    });

    document.addEventListener("click", function (event) {
      var opener = event.target.closest("[data-open-modal]");
      if (opener) {
        event.preventDefault();
        openModal(opener.getAttribute("data-open-modal"));
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        var open = document.querySelector(".modal.is-open");
        if (open) closeModal(open);
        hideHanziPop(true);
      }
      if (event.key !== "Tab") return;
      var modal = document.querySelector(".modal.is-open");
      if (!modal) return;
      var focusables = $$(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        modal
      ).filter(function (el) {
        return el.offsetParent !== null;
      });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  /* ---------- озвучка ---------- */

  var voices = [];

  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    voices = window.speechSynthesis.getVoices() || [];
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) {
      toast("Синтез речи не поддерживается браузером");
      return;
    }
    if (!voices.length) loadVoices();
    window.speechSynthesis.cancel();
    var utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 0.78;
    utterance.pitch = 1;
    var voice = voices.find(function (v) {
      return /^zh/i.test(v.lang) || /chinese|mandarin|中文|普通话/i.test(v.name);
    });
    if (voice) utterance.voice = voice;
    try {
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      toast("Не удалось воспроизвести произношение");
    }
  }

  function initSpeak() {
    if ("speechSynthesis" in window) {
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    document.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-speak]");
      if (!btn) return;
      event.preventDefault();
      event.stopPropagation();
      speak(btn.getAttribute("data-speak"));
      btn.classList.add("is-speaking");
      setTimeout(function () {
        btn.classList.remove("is-speaking");
      }, 700);
    });
  }

  /* ---------- карточка иероглифа ---------- */

  var pop = null;
  var pinnedEl = null;
  var hoverEl = null;
  var hideTimer = null;

  function ensurePop() {
    if (pop) return pop;
    pop = document.createElement("div");
    pop.id = "hzPop";
    pop.className = "hz-pop";
    pop.setAttribute("role", "tooltip");
    pop.setAttribute("aria-hidden", "true");
    pop.innerHTML =
      '<div class="hz-pop__head">' +
      '<span class="hz-pop__char"></span>' +
      '<button class="hz-pop__speak" type="button" aria-label="Произнести по-китайски">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>' +
      "</button>" +
      "</div>" +
      '<div class="hz-pop__pinyin"></div>' +
      '<div class="hz-pop__meaning"></div>' +
      '<div class="hz-pop__meta"></div>';
    document.body.appendChild(pop);
    return pop;
  }

  function hanziInfo(el) {
    var word = el.getAttribute("data-hanzi") || el.textContent.trim();
    var vocab = (window.ZH && window.ZH.vocab) || {};
    var entry = vocab[word] || {};
    return {
      word: word,
      pinyin: el.getAttribute("data-pinyin") || entry.pinyin || "",
      meaning: el.getAttribute("data-meaning") || entry.meaning || "Нажмите, чтобы услышать",
      meta: el.getAttribute("data-meta") || entry.meta || "",
    };
  }

  function placePop(el) {
    if (!pop) return;
    var rect = el.getBoundingClientRect();
    var width = pop.offsetWidth;
    var height = pop.offsetHeight;
    var top = rect.bottom + 9;
    if (top + height > window.innerHeight - 12) {
      top = rect.top - height - 9;
    }
    top = Math.max(10, top);
    var left = rect.left + rect.width / 2 - width / 2;
    left = Math.min(Math.max(12, left), window.innerWidth - width - 12);
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }

  function showHanzi(el, pin) {
    clearTimeout(hideTimer);
    ensurePop();
    var info = hanziInfo(el);
    pop.querySelector(".hz-pop__char").textContent = info.word;
    pop.querySelector(".hz-pop__pinyin").textContent = info.pinyin;
    pop.querySelector(".hz-pop__meaning").textContent = info.meaning;
    pop.querySelector(".hz-pop__meta").textContent = info.meta;
    pop.querySelector(".hz-pop__speak").setAttribute("data-speak", info.word);
    pop.classList.add("is-visible");
    pop.setAttribute("aria-hidden", "false");
    placePop(el);
    if (pin) {
      pinnedEl = el;
      el.setAttribute("aria-expanded", "true");
    }
    hoverEl = el;
  }

  function hideHanziPop(force) {
    if (!pop) return;
    if (!force && pinnedEl) return;
    pop.classList.remove("is-visible");
    pop.setAttribute("aria-hidden", "true");
    if (pinnedEl) pinnedEl.removeAttribute("aria-expanded");
    pinnedEl = null;
    hoverEl = null;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (pinnedEl) return;
      if (pop && pop.matches(":hover")) return;
      hideHanziPop(false);
    }, 220);
  }

  function isHanziTrigger(el) {
    return !!(el && el.nodeType === 1 && el.hasAttribute("data-hanzi"));
  }

  function initHanzi() {
    ensurePop();

    document.addEventListener("mouseover", function (event) {
      var el = event.target.closest("[data-hanzi]");
      if (!isHanziTrigger(el)) return;
      if (pinnedEl && pinnedEl !== el) return;
      if (hoverEl === el) return;
      showHanzi(el, false);
    });

    document.addEventListener("mouseout", function (event) {
      var el = event.target.closest("[data-hanzi]");
      if (!isHanziTrigger(el)) return;
      if (el.contains(event.relatedTarget)) return;
      scheduleHide();
    });

    document.addEventListener("mouseover", function (event) {
      if (pop && pop.contains(event.target)) {
        clearTimeout(hideTimer);
      }
    });

    document.addEventListener("mouseout", function (event) {
      if (pop && pop.contains(event.target) && !pop.contains(event.relatedTarget)) {
        if (!pinnedEl) scheduleHide();
      }
    });

    document.addEventListener("focusin", function (event) {
      var el = event.target.closest("[data-hanzi]");
      if (!isHanziTrigger(el)) return;
      showHanzi(el, false);
    });

    document.addEventListener("focusout", function (event) {
      var el = event.target.closest("[data-hanzi]");
      if (!isHanziTrigger(el)) return;
      scheduleHide();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
      var el = event.target.closest("[data-hanzi]");
      if (!isHanziTrigger(el)) return;
      event.preventDefault();
      if (pinnedEl === el) {
        hideHanziPop(true);
      } else {
        showHanzi(el, true);
        el.setAttribute("aria-expanded", "true");
      }
    });

    document.addEventListener("click", function (event) {
      var el = event.target.closest("[data-hanzi]");
      if (isHanziTrigger(el)) {
        if (event.target.closest(".hz-pop")) return;
        if (pinnedEl === el) {
          hideHanziPop(true);
        } else {
          if (pinnedEl) pinnedEl.removeAttribute("aria-expanded");
          showHanzi(el, true);
          el.setAttribute("aria-expanded", "true");
        }
        return;
      }
      if (pop && !pop.contains(event.target)) hideHanziPop(true);
    });

    document.addEventListener("scroll", function () {
      hideHanziPop(true);
    }, true);

    window.addEventListener("resize", function () {
      if (pop && pop.classList.contains("is-visible") && hoverEl) placePop(hoverEl);
    });
  }

  function refreshHanzi(root) {
    var scope = root || document;
    var nodes = $$("[data-hanzi]", scope);
    if (scope.nodeType === 1 && scope.hasAttribute && scope.hasAttribute("data-hanzi")) {
      nodes.push(scope);
    }
    nodes.forEach(function (el) {
      if (!el.classList.contains("hz-trigger")) el.classList.add("hz-trigger");
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
      if (!el.hasAttribute("role")) el.setAttribute("role", "button");
      el.setAttribute("aria-expanded", pinnedEl === el ? "true" : "false");
    });
  }

  /* ---------- навигация по секциям ---------- */

  function initNav() {
    var sections = $$("[data-section]");
    if (!sections.length) return;
    var links = $$(".nav-item[href^='#'], .tabbar a[href^='#']");
    if (!links.length) return;

    var frame = null;

    function update() {
      frame = null;
      var marker = window.scrollY + 150;
      var current = sections[0];
      sections.forEach(function (section) {
        var top = section.getBoundingClientRect().top + window.scrollY;
        if (top <= marker) current = section;
      });
      if (window.scrollY + window.innerHeight >= document.body.scrollHeight - 40) {
        current = sections[sections.length - 1];
      }
      links.forEach(function (link) {
        var id = (link.getAttribute("href") || "").replace("#", "");
        link.classList.toggle("is-active", id === current.id);
      });
    }

    window.addEventListener("scroll", function () {
      if (!frame) frame = requestAnimationFrame(update);
    }, { passive: true });

    window.addEventListener("resize", update);
    update();
  }

  /* ---------- инициализация ---------- */

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      initModals();
      initSpeak();
      initHanzi();
    });
  } else {
    initModals();
    initSpeak();
    initHanzi();
  }

  window.ZHUI = {
    $: $,
    $$: $$,
    store: store,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    speak: speak,
    escapeHtml: escapeHtml,
    formatDate: formatDate,
    uid: uid,
    debounce: debounce,
    refreshHanzi: refreshHanzi,
    initNav: initNav,
    hideHanziPop: hideHanziPop,
  };
})();
