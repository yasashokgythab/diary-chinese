/* =========================================================
   Общее состояние журнала между браузерами
   Режимы (выбираются автоматически):
   1. Firebase — если заполнен js/firebase-config.js;
   2. server.py — если сайт открыт по http(s) без Firebase;
   3. localStorage — если открыт файл напрямую (file://).

   Страницы по-прежнему читают данные синхронно из localStorage,
   а этот файл загружает их с сервера и отправляет изменения обратно.
   ========================================================= */

(function () {
  "use strict";

  var NS = "bamboo:";
  var API = "api/state";
  var FIREBASE_VERSION = "10.12.5";
  var DEFAULT_COLLECTION = "bamboo_state";

  var script = document.currentScript;
  var sources = (script && script.getAttribute("data-scripts") || "")
    .split(",")
    .map(function (item) {
      return item.trim();
    })
    .filter(Boolean);

  var IS_HTTP = location.protocol === "http:" || location.protocol === "https:";
  var config = window.FIREBASE_CONFIG || null;
  var collection = window.FIREBASE_COLLECTION || DEFAULT_COLLECTION;

  var backend = null;
  var pending = {};
  var flushTimer = null;
  var lastWrite = {};
  var serverPolling = false;
  var setupError = "";

  /* ---------- localStorage ---------- */

  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function rawOf(value) {
    return JSON.stringify(value);
  }

  function isSession(key) {
    return key === "session";
  }

  function localKeys() {
    var keys = [];
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var full = localStorage.key(i);
        if (!full || full.indexOf(NS) !== 0) continue;
        var key = full.slice(NS.length);
        if (!isSession(key)) keys.push(key);
      }
    } catch (err) {
      /* noop */
    }
    return keys;
  }

  function readLocal(key) {
    try {
      var raw = localStorage.getItem(NS + key);
      return raw ? JSON.parse(raw) : undefined;
    } catch (err) {
      return undefined;
    }
  }

  function applyRemote(key, raw) {
    if (isSession(key)) return;
    var current = localStorage.getItem(NS + key);
    if (current === raw) return;
    localStorage.setItem(NS + key, raw);
    notify(key, raw);
  }

  function notify(key, raw) {
    try {
      var event;
      try {
        event = new StorageEvent("storage", {
          key: NS + key,
          newValue: raw,
          oldValue: null,
          url: location.href,
          storageArea: null,
        });
      } catch (err) {
        event = document.createEvent("Event");
        event.initEvent("storage", false, false);
        event.key = NS + key;
        event.newValue = raw;
        event.oldValue = null;
      }
      window.dispatchEvent(event);
    } catch (err) {
      /* noop */
    }
  }

  /* ---------- ошибки ---------- */

  function describe(error) {
    var code = (error && error.code) || "";

    if (code === "permission-denied") {
      return "Firebase: нет доступа к Firestore. Проверьте правила и включите анонимный вход.";
    }
    if (code === "auth/operation-not-allowed") {
      return "Firebase: включите анонимный вход в Authentication → Sign-in method.";
    }
    if (code === "auth/configuration-not-found" || code === "auth/admin-restricted-operation") {
      return "Firebase: сначала включите Authentication и анонимный вход (Authentication → Sign-in method → Anonymous).";
    }
    if (code === "auth/unauthorized-domain") {
      return "Firebase: добавьте домен сайта в Authentication → Authorized domains.";
    }
    if (code === "failed-precondition") {
      return "Firebase: создайте базу Firestore (Firestore Database → Create database).";
    }
    if (code === "unavailable") {
      return "Firebase недоступен. Проверьте интернет и настройки проекта.";
    }
    if (error && error.message) return "Синхронизация недоступна: " + error.message;
    return "Синхронизация недоступна: " + String(error);
  }

  function reportError(error) {
    var message = describe(error);
    try {
      console.error("[Бамбук]", error);
    } catch (err) {
      /* noop */
    }
    if (!setupError) setupError = message;
  }

  /* ---------- общая отправка изменений ---------- */

  function scheduleFlush(wait) {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, wait || 140);
  }

  function push(key, value) {
    if (!backend || backend.name === "local" || !key || isSession(key)) return;
    lastWrite[key] = Date.now();
    pending[key] = value;
    scheduleFlush();
  }

  function flush() {
    flushTimer = null;
    if (!backend || backend.name === "local") return;

    var changes = {};
    Object.keys(pending).forEach(function (key) {
      changes[key] = pending[key];
      delete pending[key];
    });
    if (!Object.keys(changes).length) return;

    backend.write(changes).catch(function (error) {
      reportError(error);
      Object.keys(changes).forEach(function (key) {
        if (!hasOwn(pending, key)) pending[key] = changes[key];
      });
      scheduleFlush(6000);
    });
  }

  /* ---------- применение состояния ---------- */

  function applyState(data, seed) {
    if (!data || typeof data !== "object") return;

    var keys = Object.keys(data).filter(function (key) {
      return !isSession(key);
    });

    /* Хранилище пустое, а в браузере уже есть данные — загружаем их. */
    if (seed && !keys.length) {
      localKeys().forEach(function (key) {
        var value = readLocal(key);
        if (typeof value !== "undefined") push(key, value);
      });
      scheduleFlush(0);
      return;
    }

    keys.forEach(function (key) {
      if (hasOwn(pending, key)) return;
      if (Date.now() - (lastWrite[key] || 0) < 2000) return;
      applyRemote(key, rawOf(data[key]));
    });
  }

  /* ---------- режим 1: без сети ---------- */

  var localBackend = {
    name: "local",
    load: function () {
      return Promise.resolve(null);
    },
    write: function () {
      return Promise.resolve();
    },
    subscribe: function () {},
  };

  /* ---------- режим 2: server.py ---------- */

  function fetchState() {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timeout = setTimeout(function () {
      if (controller) controller.abort();
    }, 2500);

    return fetch(API, {
      cache: "no-store",
      signal: controller ? controller.signal : undefined,
    })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .finally(function () {
        clearTimeout(timeout);
      });
  }

  function pullServer() {
    if (!backend || backend.name !== "server" || serverPolling) return;
    serverPolling = true;
    fetchState()
      .then(function (payload) {
        if (payload && payload.data) applyState(payload.data, false);
      })
      .catch(function () {
        /* сервер недоступен — остаёмся на локальных данных */
      })
      .then(function () {
        serverPolling = false;
      });
  }

  function createServerBackend() {
    return {
      name: "server",
      load: function () {
        return fetchState().then(function (payload) {
          return { data: (payload && payload.data) || {} };
        });
      },
      write: function (changes) {
        return fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ changes: changes }),
        }).then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        });
      },
      subscribe: function () {
        setInterval(pullServer, 5000);
        window.addEventListener("focus", pullServer);
        document.addEventListener("visibilitychange", function () {
          if (!document.hidden) pullServer();
        });
      },
    };
  }

  /* ---------- режим 3: Firebase ---------- */

  function loadExternalScript(src) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = src;
      el.async = false;
      el.onload = function () {
        resolve();
      };
      el.onerror = function () {
        reject(new Error("Не удалось загрузить Firebase SDK"));
      };
      document.head.appendChild(el);
    });
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error("Firebase не ответил за " + Math.round(ms / 1000) + " с"));
      }, ms);
      promise.then(
        function (value) {
          clearTimeout(timer);
          resolve(value);
        },
        function (error) {
          clearTimeout(timer);
          reject(error);
        }
      );
    });
  }

  function createFirebaseBackend(cfg) {
    var db = null;
    var loaded = null;
    var base = "https://www.gstatic.com/firebasejs/" + FIREBASE_VERSION + "/";

    function init() {
      return loadExternalScript(base + "firebase-app-compat.js")
        .then(function () {
          if (cfg.useAuth === false) return null;
          return loadExternalScript(base + "firebase-auth-compat.js");
        })
        .then(function () {
          return loadExternalScript(base + "firebase-firestore-compat.js");
        })
        .then(function () {
          if (!window.firebase) throw new Error("Firebase SDK недоступен");
          firebase.initializeApp(cfg);
          db = firebase.firestore();

          if (cfg.useAuth === false || !firebase.auth) return null;
          return firebase
            .auth()
            .signInAnonymously()
            .catch(function (error) {
              reportError(error);
              return null;
            });
        })
        .then(function () {
          return db.collection(collection).get();
        })
        .then(function (snapshot) {
          loaded = {};
          snapshot.forEach(function (doc) {
            loaded[doc.id] = doc.data().value;
          });
        });
    }

    return withTimeout(init(), 12000).then(function () {
      return {
        name: "firebase",
        load: function () {
          return Promise.resolve({ data: loaded || {} });
        },
        write: function (changes) {
          var operations = Object.keys(changes).map(function (key) {
            var ref = db.collection(collection).doc(key);
            if (changes[key] === null) return ref.delete();
            return ref.set({
              value: changes[key],
              updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            });
          });
          return Promise.all(operations);
        },
        subscribe: function () {
          db.collection(collection).onSnapshot(
            function (snapshot) {
              var data = {};
              snapshot.forEach(function (doc) {
                data[doc.id] = doc.data().value;
              });
              applyState(data, false);
            },
            function (error) {
              reportError(error);
            }
          );
        },
      };
    });
  }

  /* ---------- загрузка скриптов страницы ---------- */

  function loadScripts() {
    var chain = Promise.resolve();
    sources.forEach(function (src) {
      chain = chain.then(function () {
        return new Promise(function (resolve) {
          var el = document.createElement("script");
          el.src = src;
          el.onload = resolve;
          el.onerror = resolve;
          document.body.appendChild(el);
        });
      });
    });
    return chain;
  }

  function showSetupError() {
    if (!setupError) return;
    if (window.ZHUI && window.ZHUI.toast) {
      window.ZHUI.toast(setupError);
    } else {
      console.error("[Бамбук]", setupError);
    }
  }

  function start() {
    var ready;

    if (!IS_HTTP) {
      ready = Promise.resolve(localBackend);
    } else if (config && config.apiKey && config.projectId) {
      ready = createFirebaseBackend(config).catch(function (error) {
        reportError(error);
        return localBackend;
      });
    } else {
      ready = Promise.resolve(createServerBackend());
    }

    ready
      .then(function (selected) {
        backend = selected;
        return backend.load();
      })
      .then(function (state) {
        if (state && state.data) applyState(state.data, true);
      })
      .catch(function (error) {
        reportError(error);
      })
      .then(loadScripts)
      .then(function () {
        if (backend && backend.subscribe) backend.subscribe();
        showSetupError();
      });
  }

  window.ZHSync = {
    get online() {
      return !!backend && backend.name !== "local";
    },
    get mode() {
      return backend ? backend.name : "init";
    },
    push: push,
    flush: flush,
  };

  start();
})();
