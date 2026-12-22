/* =========================================================
   Кабинет ученика
   ========================================================= */

(function () {
  "use strict";

  var $ = ZHUI.$;
  var $$ = ZHUI.$$;
  var store = ZHUI.store;
  var toast = ZHUI.toast;
  var esc = ZHUI.escapeHtml;
  var formatDate = ZHUI.formatDate;

  var me = ZHAuth.requireStudent();
  if (!me) return;

  var customHomework = store.get("customHomework", []);
  var allSubmissions = store.get("submissions", {});
  var submissions = allSubmissions[me.id] || {};
  var reviewStore = store.get("reviewTopics", {});
  var repeats = reviewStore[me.id] || {};
  var comments = store.get("comments", {});
  var messages = store.get("chat:" + me.id, null) || window.ZH.chat.map(function (message, index) {
    if (index !== 0) return message;
    return Object.assign({}, message, {
      text: ZHAuth.firstName(me) + ", добрый день! Проверила вашу пропись — иероглиф 茶 получился отлично. 加油！",
    });
  });

  var state = {
    hwTab: "active",
    currentHw: null,
    pendingReplies: 0,
  };

  var allHomework = customHomework.concat(window.ZH.homeworks);

  /* ---------- утилиты ---------- */

  function todayISO() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, "0");
    var day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
  }

  function timeNow() {
    return new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }

  function decorateChinese(text) {
    return esc(text).replace(/([\u4e00-\u9fff]+)/g, function (word) {
      return '<span class="hz" data-hanzi="' + word + '">' + word + "</span>";
    });
  }

  function reviewCount() {
    return Object.keys(repeats).filter(function (key) {
      return repeats[key] === true;
    }).length;
  }

  function progressValue(item) {
    var progress = me.progress || {};
    if (item.id === "p1" && typeof progress.hanzi === "number") return progress.hanzi;
    if (item.id === "p2" && typeof progress.grammar === "number") return progress.grammar;
    if (item.id === "p3" && typeof progress.listening === "number") {
      return progress.listening;
    }
    if (item.id === "p4" && typeof progress.speaking === "number") return progress.speaking;
    return item.value;
  }

  function renderIdentity() {
    var avatar = ZHAuth.initials(me);
    var name = $("#studentName");
    var meta = $("#studentMeta");
    var avatarEl = $("#studentAvatar");
    var avatarMobile = $("#studentAvatarMobile");
    var greeting = $("#greetingName");
    var hanzi = $("#studentHanzi");

    if (name) name.textContent = me.name;
    if (meta) {
      meta.textContent =
        (me.gender === "m" ? "Ученик" : "Ученица") +
        " · " +
        (window.ZH.student.level || "HSK 2");
    }
    if (avatarEl) avatarEl.textContent = avatar;
    if (avatarMobile) avatarMobile.textContent = avatar;
    if (greeting) greeting.textContent = ZHAuth.firstName(me);
    if (hanzi) {
      hanzi.textContent = me.hanzi || avatar;
      hanzi.setAttribute("data-hanzi", me.hanzi || avatar);
    }

    document.title = "Кабинет ученика · " + me.name + " · Бамбук 汉语";
    ZHUI.refreshHanzi(document.querySelector(".page-head"));
  }

  /* ---------- занятия ---------- */

  function studentLessons() {
    var current = (window.ZH.lessons.current || []).filter(function (lesson) {
      return lesson.status !== "past";
    });
    var next = (window.ZH.lessons.next || []).slice(0, 2);
    return current.concat(next);
  }

  function renderLessons() {
    var list = $("#studentLessons");
    if (!list) return;

    list.innerHTML = studentLessons()
      .map(function (lesson) {
        var isToday = lesson.status === "today";
        var chip = isToday
          ? '<span class="chip chip--terra chip--dot">сегодня</span>'
          : '<span class="chip chip--jade">предстоит</span>';
        return (
          '<article class="lesson lesson--' +
          (isToday ? "today" : "next") +
          '">' +
          '<div class="lesson__date">' +
          '<span class="lesson__day">' +
          esc(lesson.day) +
          "</span><strong>" +
          esc(lesson.date) +
          "</strong><span>" +
          esc(lesson.month) +
          "</span>" +
          "</div>" +
          '<div class="lesson__body">' +
          '<div class="lesson__title">' +
          esc(lesson.title) +
          " " +
          chip +
          "</div>" +
          '<div class="lesson__meta">' +
          esc(lesson.time) +
          " <span>·</span> " +
          esc(lesson.room) +
          " <span>·</span> " +
          esc(lesson.group) +
          "</div>" +
          "</div>" +
          '<div class="lesson__action">' +
          '<button class="btn btn--outline btn--sm" type="button" data-remind-lesson="' +
          esc(lesson.id) +
          '" data-title="' +
          esc(lesson.title) +
          '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>' +
          "Напомнить" +
          "</button>" +
          "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  /* ---------- прогресс ---------- */

  function renderProgress() {
    var list = $("#progressList");
    if (!list) return;

    list.innerHTML = window.ZH.progress
      .map(function (item) {
        var on = repeats[item.id] === true;
        var value = progressValue(item);
        return (
          '<div class="progress-item">' +
          '<div class="progress-item__top">' +
          '<span class="progress-item__label">' +
          esc(item.label) +
          ' <span class="hz" data-hanzi="' +
          esc(item.hanzi) +
          '">' +
          esc(item.hanzi) +
          "</span></span>" +
          '<span class="progress-item__side"><b>' +
          value +
          '%</b>' +
          '<button class="review-btn' +
          (on ? " is-on" : "") +
          '" type="button" data-review="' +
          esc(item.id) +
          '" aria-pressed="' +
          (on ? "true" : "false") +
          '" aria-label="Отметить тему для повторения" title="Повторить">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>' +
          "</button></span>" +
          "</div>" +
          '<div class="bar"><div class="bar__fill" data-value="' +
          value +
          '"></div></div>' +
          '<div class="progress-item__detail"><span>' +
          esc(item.detail) +
          "</span><span class=\"progress-item__state\">" +
          (on ? "в повторении" : "") +
          "</span></div>" +
          "</div>"
        );
      })
      .join("");

    var counter = $("#reviewCount");
    if (counter) counter.textContent = reviewCount();

    requestAnimationFrame(function () {
      $$("#progressList .bar__fill").forEach(function (bar) {
        bar.style.width = bar.getAttribute("data-value") + "%";
      });
    });

    ZHUI.refreshHanzi(list);
  }

  /* ---------- домашние задания ---------- */

  function renderTeacherNote() {
    var box = $("#teacherNote");
    var text = $("#teacherNoteText");
    if (!box || !text) return;
    var note = comments[me.id] || me.note || "";
    box.hidden = !note;
    text.textContent = note;
  }

  function sortedHomework() {
    return allHomework.slice().sort(function (a, b) {
      return String(a.due).localeCompare(String(b.due));
    });
  }

  function renderHomework() {
    var list = $("#homeworkList");
    if (!list) return;

    var items = sortedHomework().filter(function (hw) {
      if (hw.archive) return false;
      if (state.hwTab === "submitted") return !!submissions[hw.id];
      return true;
    });

    if (!items.length) {
      list.innerHTML =
        '<div class="empty"><span class="empty__hz" aria-hidden="true">空</span><span>' +
        (state.hwTab === "submitted" ? "Пока нет сданных заданий" : "Активных заданий нет — можно отдохнуть") +
        "</span></div>";
      return;
    }

    list.innerHTML = items
      .map(function (hw) {
        var submitted = submissions[hw.id];
        var due = hw.dueText || formatDate(hw.due);
        var chip = submitted
          ? '<span class="chip chip--jade">на проверке</span>'
          : '<span class="chip chip--terra">до ' + esc(due) + "</span>";
        var action = submitted
          ? '<span class="hw-card__done"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Сдано ' +
            esc(submitted.date || "") +
            "</span>"
          : '<button class="btn btn--primary btn--sm" type="button" data-submit="' +
            esc(hw.id) +
            '">Сдать</button>';

        return (
          '<article class="hw-card' +
          (submitted ? " hw-card--submitted" : "") +
          '" data-hw="' +
          esc(hw.id) +
          '">' +
          '<div class="hw-card__top"><h3>' +
          esc(hw.title) +
          "</h3>" +
          chip +
          "</div>" +
          '<p class="hw-card__desc">' +
          esc(hw.desc || "Задание без описания") +
          "</p>" +
          '<div class="hw-card__meta">' +
          "<span>" +
          esc(hw.type) +
          "</span>" +
          "<span>·</span>" +
          "<span>" +
          esc(hw.minutes || 20) +
          " мин</span>" +
          "<span>·</span>" +
          "<span>" +
          esc(hw.group) +
          "</span>" +
          "</div>" +
          '<div class="hw-card__foot">' +
          '<span class="hw-card__hint">' +
          (submitted ? "Учитель проверит и вернётся с комментарием" : "Можно приложить фото или файл") +
          "</span>" +
          action +
          "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  function openSubmit(id) {
    var hw = allHomework.filter(function (item) {
      return item.id === id;
    })[0];
    if (!hw) return;
    state.currentHw = hw;

    var title = $("#submitModalTitle");
    var meta = $("#submitMeta");
    if (title) title.textContent = hw.title;
    if (meta) {
      meta.textContent =
        "до " + (hw.dueText || formatDate(hw.due)) + " · " + hw.type + " · " + hw.group;
    }

    var comment = $("#submitComment");
    if (comment) comment.value = "";

    var help = $("#submitHelp");
    if (help) help.checked = false;

    var file = $("#submitFile");
    if (file) file.value = "";
    var fileName = $("#submitFileName");
    if (fileName) fileName.textContent = "Прикрепить фото или файл";

    ZHUI.openModal("submitModal");
  }

  function syncHwTabs() {
    $$("#studentHwTabs .tab").forEach(function (tab) {
      var active = tab.getAttribute("data-student-hw") === state.hwTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function initHomework() {
    var tabs = $("#studentHwTabs");
    if (tabs) {
      tabs.addEventListener("click", function (event) {
        var tab = event.target.closest("[data-student-hw]");
        if (!tab) return;
        state.hwTab = tab.getAttribute("data-student-hw");
        syncHwTabs();
        renderHomework();
      });
    }

    var list = $("#homeworkList");
    if (list) {
      list.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-submit]");
        if (btn) openSubmit(btn.getAttribute("data-submit"));
      });
    }

    var file = $("#submitFile");
    var fileName = $("#submitFileName");
    if (file && fileName) {
      file.addEventListener("change", function () {
        fileName.textContent =
          file.files && file.files[0] ? file.files[0].name : "Прикрепить фото или файл";
      });
    }

    var form = $("#submitForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!state.currentHw) return;

        submissions[state.currentHw.id] = {
          date: formatDate(todayISO()),
          iso: todayISO(),
          comment: $("#submitComment").value.trim(),
          help: $("#submitHelp").checked,
          fileName: file && file.files && file.files[0] ? file.files[0].name : "",
          studentId: me.id,
          studentName: me.name,
        };
        allSubmissions[me.id] = submissions;
        store.set("submissions", allSubmissions);

        renderHomework();
        ZHUI.closeModal("submitModal");
        toast("Задание сдано · учитель получил уведомление");
        state.currentHw = null;
      });
    }
  }

  /* ---------- новости ---------- */

  function renderNews() {
    var list = $("#newsList");
    if (!list) return;

    list.innerHTML = window.ZH.news
      .map(function (item) {
        return (
          '<article class="news-item">' +
          "<div>" +
          '<div class="news-item__date">' +
          esc(item.date) +
          " · " +
          esc(item.tag) +
          "</div>" +
          "<h3>" +
          esc(item.title) +
          "</h3>" +
          "<p>" +
          esc(item.text) +
          "</p>" +
          "</div>" +
          '<span class="news-item__hz" aria-hidden="true">' +
          esc(item.hanzi) +
          "</span>" +
          "</article>"
        );
      })
      .join("");
  }

  /* ---------- чат ---------- */

  function renderChat() {
    var log = $("#chatLog");
    if (!log) return;

    var html = messages
      .map(function (message) {
        return (
          '<div class="msg msg--' +
          esc(message.from) +
          '">' +
          '<div class="msg__bubble">' +
          decorateChinese(message.text) +
          "</div>" +
          '<div class="msg__time">' +
          esc(message.time) +
          "</div>" +
          "</div>"
        );
      })
      .join("");

    if (state.pendingReplies > 0) {
      html +=
        '<div class="msg msg--teacher msg--typing"><div class="msg__bubble" aria-label="Учитель печатает"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div></div>';
    }

    log.innerHTML = html;
    ZHUI.refreshHanzi(log);
    log.scrollTop = log.scrollHeight;
  }

  function replyFor(text) {
    var value = text.toLowerCase();

    if (/谢谢|спасибо|благодар/.test(value)) {
      return "不客气 (bú kè qì) — не за что! Рада, что получается. 加油！";
    }
    if (/пятниц|сдать|домаш|срок|дедлайн/.test(value)) {
      return "К пятнице: пропись 11–20 и аудирование «В чайной». Диктант перенесла на понедельник — не переживайте.";
    }
    if (/разниц|了.*过|грамматик/.test(value)) {
      return "Коротко: 了 — действие завершилось, 过 — был опыт в прошлом.\n我吃了 — я поел. 我去过 — я бывал. Разберём на уроке подробнее.";
    }
    if (/перенес|занят|расписан/.test(value)) {
      return "Можно перенести на четверг после 17:00 или на субботу до клуба. Напишите, какой вариант удобнее.";
    }
    if (/произнос|тон|怎么|как чита|как сказать/.test(value)) {
      return "谢谢 — xiè xie: четвёртый тон + нейтральный. Слушайте карточку и повторяйте медленно, затем быстрее.";
    }
    if (/экзамен|hsk|тест/.test(value)) {
      return "Пробный HSK 2 устроим 13 декабря. Будет аудирование, чтение и короткое письмо — без стресса, как тренировка.";
    }

    var fallbacks = [
      "Хороший вопрос! Посмотрю и вернусь с ответом — или разберём в начале занятия.",
      "Записала. Если срочно — посмотрите карточки в разделе «Прогресс», там есть подсказка.",
      "Поняла вас. Давайте обсудим это на уроке, чтобы разобрать с примерами.",
    ];
    return fallbacks[Math.floor(Math.random() * fallbacks.length)];
  }

  function sendMessage(text) {
    var value = String(text || "").trim();
    if (!value) return;

    messages.push({
      from: "me",
      text: value,
      time: "сегодня, " + timeNow(),
    });
    store.set("chat:" + me.id, messages);
    state.pendingReplies += 1;
    renderChat();

    var input = $("#chatInput");
    if (input) input.value = "";

    setTimeout(function () {
      messages.push({
        from: "teacher",
        text: replyFor(value),
        time: "сегодня, " + timeNow(),
      });
      store.set("chat:" + me.id, messages);
      state.pendingReplies = Math.max(0, state.pendingReplies - 1);
      renderChat();
    }, 1200 + Math.random() * 500);
  }

  function initChat() {
    var form = $("#chatForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var input = $("#chatInput");
        if (input) sendMessage(input.value);
      });
    }

    var quick = $("#chatQuick");
    if (quick) {
      quick.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-quick]");
        if (!btn) return;
        var input = $("#chatInput");
        if (input) input.value = btn.getAttribute("data-quick");
        sendMessage(btn.getAttribute("data-quick"));
      });
    }
  }

  /* ---------- общие обработчики ---------- */

  function initMisc() {
    var list = $("#studentLessons");
    if (list) {
      list.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-remind-lesson]");
        if (!btn) return;
        toast("Напоминание включено: " + btn.getAttribute("data-title"));
      });
    }

    var progressList = $("#progressList");
    if (progressList) {
      progressList.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-review]");
        if (!btn) return;
        var id = btn.getAttribute("data-review");
        repeats[id] = !repeats[id];
        reviewStore[me.id] = repeats;
        store.set("reviewTopics", reviewStore);
        renderProgress();
        toast(repeats[id] ? "Тема добавлена в повторение" : "Тема убрана из повторения");
      });
    }

    var reviewScroll = $("#reviewScroll");
    if (reviewScroll) {
      reviewScroll.addEventListener("click", function () {
        var progress = $("#progress");
        if (progress) progress.scrollIntoView({ behavior: "smooth", block: "center" });
        var count = reviewCount();
        setTimeout(function () {
          toast(
            count
              ? "В повторении " + count + " тем — откройте карточки"
              : "Отметьте тему кнопкой ↻, чтобы повторить её позже"
          );
        }, 450);
      });
    }

    document.addEventListener("click", function (event) {
      var el = event.target.closest("[data-soon]");
      if (!el) return;
      if (el.tagName === "A") event.preventDefault();
      toast("«" + el.getAttribute("data-soon") + "» — в полной версии журнала");
    });
  }

  /* ---------- старт ---------- */

  window.addEventListener("storage", function (event) {
    if (event.key === "bamboo:comments") {
      comments = store.get("comments", {});
      renderTeacherNote();
    }
    if (event.key === "bamboo:submissions") {
      allSubmissions = store.get("submissions", {});
      submissions = allSubmissions[me.id] || {};
      renderHomework();
    }
    if (event.key === "bamboo:customHomework") {
      customHomework = store.get("customHomework", []);
      allHomework = customHomework.concat(window.ZH.homeworks);
      renderHomework();
    }
    if (event.key === "bamboo:reviewTopics") {
      reviewStore = store.get("reviewTopics", {});
      repeats = reviewStore[me.id] || {};
      renderProgress();
    }
    if (event.key === "bamboo:chat:" + me.id) {
      messages = store.get("chat:" + me.id, messages);
      renderChat();
    }
  });

  renderIdentity();
  renderLessons();
  renderProgress();
  renderTeacherNote();
  renderHomework();
  renderNews();
  renderChat();
  initHomework();
  initChat();
  initMisc();
  ZHUI.refreshHanzi();
  ZHUI.initNav();
})();
