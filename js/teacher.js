/* =========================================================
   Кабинет учителя
   ========================================================= */

(function () {
  "use strict";

  var $ = ZHUI.$;
  var $$ = ZHUI.$$;
  var store = ZHUI.store;
  var toast = ZHUI.toast;
  var esc = ZHUI.escapeHtml;
  var formatDate = ZHUI.formatDate;
  var uid = ZHUI.uid;

  var comments = store.get("comments", {});
  var repeats = store.get("repeatStudents", {});
  var customHomework = store.get("customHomework", []);
  var customMaterials = store.get("customMaterials", []);
  var submissions = store.get("submissions", {});
  var attendanceOverrides = store.get("attendance", {});

  var ATTENDANCE_DATES = [
    { day: "Вт", label: "24.11", full: "24 ноября, вторник" },
    { day: "Вт", label: "01.12", full: "1 декабря, вторник" },
    { day: "Вт", label: "08.12", full: "8 декабря, вторник" },
    { day: "Вт", label: "15.12", full: "15 декабря, вторник" },
  ];

  var homeworks = customHomework.concat(window.ZH.homeworks);
  var materials = customMaterials.concat(window.ZH.materials);

  var state = {
    week: "current",
    query: "",
    sort: "roster",
    group: "all",
    hwTab: "active",
    matTab: "all",
    openDetail: null,
    chatStudent: ((window.ZH && window.ZH.students && window.ZH.students[0] && window.ZH.students[0].id) || "s1"),
  };

  /* ---------- утилиты ---------- */

  function avg(marks) {
    if (!marks.length) return 0;
    return marks.reduce(function (sum, mark) {
      return sum + mark;
    }, 0) / marks.length;
  }

  function scoreOf(student) {
    return Math.round(avg(student.grades) * 10) / 10;
  }

  function progressOf(student) {
    var p = student.progress;
    return Math.round((p.hanzi + p.grammar + p.speaking) / 3);
  }

  function attendanceOf(student) {
    var raw = attendanceOverrides[student.id];
    if (!Array.isArray(raw)) raw = student.attendance || [];
    return ATTENDANCE_DATES.map(function (_, index) {
      return raw[index] || "p";
    });
  }

  function attendanceRate(student) {
    var marks = attendanceOf(student);
    var total = marks.length;
    var sum = marks.reduce(function (acc, mark) {
      if (mark === "p") return acc + 1;
      if (mark === "l") return acc + 0.5;
      return acc;
    }, 0);
    return total ? sum / total : 0;
  }

  function isRepeat(student) {
    if (typeof repeats[student.id] === "boolean") return repeats[student.id];
    return !!student.repeat;
  }

  function commentOf(student) {
    if (typeof comments[student.id] === "string") return comments[student.id];
    return student.note || "";
  }

  function initials(hanzi) {
    return (hanzi || "?").slice(0, 1);
  }

  function countSubmitted(hw) {
    var extra = 0;
    Object.keys(submissions).forEach(function (studentId) {
      var entry = submissions[studentId];
      if (entry && typeof entry === "object" && entry[hw.id]) extra += 1;
    });
    return Math.min(hw.total, Number(hw.submitted || 0) + extra);
  }

  function refreshStats() {
    var students = ZHAuth.students();
    var totalMarks = 0;
    var sum = 0;
    var totalScore = 0;

    students.forEach(function (s) {
      totalMarks += s.attendance.length;
      sum += attendanceRate(s) * s.attendance.length;
      totalScore += scoreOf(s);
    });

    var attendance = totalMarks ? Math.round((sum / totalMarks) * 100) : 0;
    var grade = students.length ? (totalScore / students.length).toFixed(1).replace(".", ",") : "—";

    var active = homeworks
      .filter(function (hw) {
        return !hw.archive;
      })
      .sort(function (a, b) {
        return String(a.due).localeCompare(String(b.due));
      });
    var focus = active[0];

    var statAttendance = $("#statAttendance");
    var statGrade = $("#statGrade");
    var statHomework = $("#statHomework");
    var attendanceAverage = $("#attendanceAverage");

    if (statAttendance) statAttendance.textContent = attendance + "%";
    if (attendanceAverage) attendanceAverage.textContent = attendance + "%";
    if (statGrade) statGrade.textContent = grade;
    if (statHomework) {
      statHomework.textContent = focus ? countSubmitted(focus) + "/" + focus.total : "—";
    }
  }

  /* ---------- расписание ---------- */

  function statusChip(status) {
    if (status === "today") return '<span class="chip chip--terra chip--dot">сегодня</span>';
    if (status === "past") return '<span class="chip chip--ghost">проведено</span>';
    return '<span class="chip chip--jade">предстоит</span>';
  }

  function renderLessons() {
    var list = $("#lessonList");
    if (!list) return;
    var lessons = window.ZH.lessons[state.week] || [];

    list.innerHTML = lessons
      .map(function (lesson) {
        return (
          '<article class="lesson lesson--' +
          esc(lesson.status) +
          '">' +
          '<div class="lesson__date">' +
          '<span class="lesson__day">' +
          esc(lesson.day) +
          "</span>" +
          "<strong>" +
          esc(lesson.date) +
          "</strong>" +
          '<span>' +
          esc(lesson.month) +
          "</span>" +
          "</div>" +
          '<div class="lesson__body">' +
          '<div class="lesson__title">' +
          esc(lesson.title) +
          " " +
          statusChip(lesson.status) +
          "</div>" +
          '<div class="lesson__meta">' +
          esc(lesson.time) +
          " <span>·</span> " +
          esc(lesson.room) +
          " <span>·</span> " +
          esc(lesson.count) +
          " учеников</div>" +
          '<div class="lesson__tags"><span>' +
          esc(lesson.group) +
          "</span></div>" +
          "</div>" +
          '<div class="lesson__action">' +
          '<button class="btn btn--outline btn--sm" type="button" data-lesson="' +
          esc(lesson.id) +
          '">Журнал</button>' +
          "</div>" +
          "</article>"
        );
      })
      .join("");

    var foot = $("#weekFoot");
    if (foot) {
      foot.innerHTML =
        "<strong>" +
        lessons.length +
        " занятия</strong> · " +
        window.ZH.teacher.studentsCount +
        " учеников в группе";
    }
  }

  function openLesson(id) {
    var lesson = null;
    ["current", "next"].forEach(function (week) {
      (window.ZH.lessons[week] || []).forEach(function (item) {
        if (item.id === id) lesson = item;
      });
    });
    if (!lesson) return;

    var title = $("#lessonModalTitle");
    var meta = $("#lessonModalMeta");
    var attendance = $("#lessonAttendance");

    if (title) title.textContent = lesson.title;
    if (meta) {
      meta.textContent =
        lesson.day + ", " + lesson.date + " " + lesson.month + " · " + lesson.time + " · " + lesson.room + " · " + lesson.group;
    }
    if (attendance) {
      attendance.innerHTML = ZHAuth.students()
        .map(function (s) {
          var marks = attendanceOf(s);
          var last = marks[marks.length - 1] || "p";
          return (
            '<div class="att-row">' +
            "<span>" +
            esc(s.name.split(" ")[0]) +
            "</span>" +
            '<div class="att-toggle" role="group" aria-label="Посещаемость: ' +
            esc(s.name) +
            '">' +
            '<button type="button" data-student="' +
            esc(s.id) +
            '" data-mark="p" class="' +
            (last === "p" ? "is-on" : "") +
            '" aria-label="Присутствовал">П</button>' +
            '<button type="button" data-student="' +
            esc(s.id) +
            '" data-mark="l" class="' +
            (last === "l" ? "is-on" : "") +
            '" aria-label="Опоздал">О</button>' +
            '<button type="button" data-student="' +
            esc(s.id) +
            '" data-mark="a" class="' +
            (last === "a" ? "is-on" : "") +
            '" aria-label="Пропустил">Н</button>' +
            "</div>" +
            "</div>"
          );
        })
        .join("");
    }

    ZHUI.openModal("lessonModal");
  }

  function initLessonEvents() {
    var list = $("#lessonList");
    if (list) {
      list.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-lesson]");
        if (btn) openLesson(btn.getAttribute("data-lesson"));
      });
    }

    var markBtn = $("#markAttendanceBtn");
    if (markBtn) {
      markBtn.addEventListener("click", function () {
        var today = (window.ZH.lessons.current || []).find(function (l) { return l.status === "today"; });
        openLesson(today ? today.id : "l5");
      });
    }

    var weekSelect = $("#weekSelect");
    if (weekSelect) {
      weekSelect.addEventListener("change", function () {
        state.week = weekSelect.value;
        renderLessons();
      });
    }

    var grid = $("#lessonAttendance");
    if (grid) {
      grid.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-mark]");
        if (!btn) return;
        var group = btn.parentElement;
        $$("button", group).forEach(function (b) {
          b.classList.remove("is-on");
        });
        btn.classList.add("is-on");
      });
    }

    var attendAll = $("#attendAllBtn");
    if (attendAll) {
      attendAll.addEventListener("click", function () {
        $$("#lessonAttendance .att-toggle").forEach(function (group) {
          $$("button", group).forEach(function (b) {
            b.classList.toggle("is-on", b.getAttribute("data-mark") === "p");
          });
        });
        toast("Все ученики отмечены присутствующими");
      });
    }
  }

  function initAttendanceEvents() {
    var body = $("#attendanceBody");
    if (!body) return;
    body.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-att-mark]");
      if (!btn) return;
      var id = btn.getAttribute("data-att-mark");
      var index = Number(btn.getAttribute("data-att-index"));
      var marks = attendanceOf(ZHAuth.find(id) || { id: id, attendance: [] });
      var order = ["p", "l", "a"];
      var current = marks[index] || "p";
      var next = order[(order.indexOf(current) + 1) % order.length];
      marks[index] = next;
      attendanceOverrides[id] = marks;
      store.set("attendance", attendanceOverrides);
      renderAttendance();
      refreshStats();
    });
  }

  /* ---------- ученики ---------- */

  function attendanceMarkup(student) {
    var titles = { p: "Присутствовал", l: "Опоздал", a: "Пропустил" };
    var letters = { p: "П", l: "О", a: "Н" };
    return attendanceOf(student)
      .map(function (mark) {
        return (
          '<span class="att att--' +
          esc(mark) +
          '" title="' +
          titles[mark] +
          '" aria-label="' +
          titles[mark] +
          '">' +
          letters[mark] +
          "</span>"
        );
      })
      .join("");
  }

  function renderAttendance() {
    var body = $("#attendanceBody");
    if (!body) return;
    var titles = { p: "Присутствовал", l: "Опоздал", a: "Пропустил" };
    var letters = { p: "П", l: "О", a: "Н" };
    var students = ZHAuth.students();

    body.innerHTML = students
      .map(function (s, rowIndex) {
        var marks = attendanceOf(s);
        var present = marks.filter(function (m) { return m === "p"; }).length;
        var late = marks.filter(function (m) { return m === "l"; }).length;
        var absent = marks.filter(function (m) { return m === "a"; }).length;
        var rate = Math.round(attendanceRate(s) * 100);

        var cells = marks
          .map(function (mark, index) {
            var isToday = index === marks.length - 1;
            return (
              '<td class="journal-table__cell' + (isToday ? " is-today" : "") + '">' +
              '<button type="button" class="mark mark--' + esc(mark) + (isToday ? " is-today" : "") + '" data-att-mark="' +
              esc(s.id) + '" data-att-index="' + index + '" aria-label="' +
              esc(s.name) + ", " + esc(ATTENDANCE_DATES[index].full) + ": " + titles[mark] + '. Нажмите, чтобы изменить">' +
              letters[mark] +
              "</button>" +
              "</td>"
            );
          })
          .join("");

        return (
          '<tr class="journal-row" data-student-row="' + esc(s.id) + '">' +
          '<td class="journal-table__student">' +
          '<div class="journal-student">' +
          '<span class="journal-student__num">' + (rowIndex + 1) + "</span>" +
          '<div class="avatar avatar--sm' + (s.id === "s1" ? " avatar--terra" : "") + '" aria-hidden="true">' + esc(initials(s.hanzi)) + "</div>" +
          '<div class="journal-student__name"><strong>' + esc(s.name) + "</strong><span>" + esc(s.hanzi) + "</span></div>" +
          "</div>" +
          "</td>" +
          cells +
          '<td class="journal-table__total-cell">' +
          '<div class="journal-total">' +
          '<strong class="' + (rate < 70 ? "is-low" : "") + '">' + rate + "%</strong>" +
          '<span>' + present + " / " + marks.length + (late ? " · опозд. " + late : "") + (absent ? " · проп. " + absent : "") + "</span>" +
          "</div>" +
          "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function sortedStudents() {
    var query = state.query.trim().toLowerCase();
    var list = ZHAuth.students().filter(function (s) {
      if (state.group === "hsk1") return false;
      if (!query) return true;
      return (s.name + " " + s.hanzi + " " + s.pinyin).toLowerCase().indexOf(query) !== -1;
    });

    if (state.sort === "roster") return list;

    list.sort(function (a, b) {
      if (state.sort === "score") return scoreOf(b) - scoreOf(a);
      if (state.sort === "attendance") return attendanceRate(b) - attendanceRate(a);
      return a.name.localeCompare(b.name, "ru");
    });
    return list;
  }

  function emptyRow(message, colspan) {
    return (
      '<tr><td colspan="' + (colspan || 4) + '"><div class="empty">' +
      '<span class="empty__hz" aria-hidden="true">空</span>' +
      "<span>" +
      esc(message) +
      "</span>" +
      "</div></td></tr>"
    );
  }

  function renderStudents() {
    var body = $("#studentsBody");
    if (!body) return;
    var list = sortedStudents();

    if (!list.length) {
      body.innerHTML = emptyRow("Никого не нашли. Измените запрос или группу.");
      return;
    }

    body.innerHTML = list
      .map(function (s) {
        var repeat = isRepeat(s);
        var comment = commentOf(s);
        var overall = progressOf(s);
        var score = scoreOf(s).toFixed(1).replace(".", ",");
        var dots = Array.apply(null, Array(5))
          .map(function (_, index) {
            return '<span class="grade-dot' + (index < Math.round(scoreOf(s)) ? " on" : "") + '"></span>';
          })
          .join("");

        return (
          '<tr class="student-row' +
          (repeat ? " is-repeat" : "") +
          '" data-id="' +
          esc(s.id) +
          '">' +
          '<td class="cell-student">' +
          '<div class="student">' +
          '<div class="avatar avatar--sm' +
          (s.id === "s1" ? " avatar--terra" : "") +
          '" aria-hidden="true">' +
          esc(initials(s.hanzi)) +
          "</div>" +
          '<div class="student__name">' +
          "<strong>" +
          esc(s.name) +
          "</strong>" +
          "<span>" +
          '<span class="hz" data-hanzi="' +
          esc(s.hanzi) +
          '" data-pinyin="' +
          esc(s.pinyin) +
          '" data-meaning="имя · ' +
          esc(s.name) +
          '">' +
          esc(s.hanzi) +
          "</span> · HSK 2</span>" +
          (comment
            ? '<div class="student__note" title="' +
              esc(comment) +
              '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>' +
              esc(comment) +
              "</div>"
            : "") +
          "</div>" +
          "</div>" +
          "</td>" +
          '<td class="cell-score"><span class="score">' +
          score +
          '</span><span class="score__sub">из 5</span><div class="grade-dots">' +
          dots +
          "</div></td>" +
          '<td class="cell-progress">' +
          '<div class="mini"><div class="bar"><div class="bar__fill" style="width:' +
          overall +
          '%"></div></div><b>' +
          overall +
          "%</b></div>" +
          '<div class="mini__meta">' +
          '<span class="hz" data-hanzi="汉字">汉字</span> ' +
          s.progress.hanzi +
          " · " +
          '<span class="hz" data-hanzi="语法">语法</span> ' +
          s.progress.grammar +
          " · " +
          '<span class="hz" data-hanzi="口语">口语</span> ' +
          s.progress.speaking +
          "</div></td>" +
          '<td class="cell-actions">' +
          '<button class="btn btn--icon" type="button" data-action="comment" aria-label="Комментарий об ученике ' +
          esc(s.name) +
          '" aria-expanded="' +
          (state.openDetail === s.id ? "true" : "false") +
          '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>' +
          "</button>" +
          '<button class="btn btn--icon btn-star' +
          (repeat ? " is-on" : "") +
          '" type="button" data-action="repeat" aria-label="Отметить для повторения" aria-pressed="' +
          (repeat ? "true" : "false") +
          '" title="Повторить">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/></svg>' +
          "</button>" +
          "</td>" +
          "</tr>" +
          '<tr class="detail-row" data-detail="' +
          esc(s.id) +
          '"' +
          (state.openDetail === s.id ? "" : " hidden") +
          ">" +
          '<td colspan="4">' +
          '<div class="detail">' +
          '<div class="detail__head">Комментарий<span>виден ученику</span></div>' +
          '<label class="sr-only" for="comment-' +
          esc(s.id) +
          '">Комментарий об ученике ' +
          esc(s.name) +
          "</label>" +
          '<textarea class="textarea" id="comment-' +
          esc(s.id) +
          '" data-comment-input placeholder="Сильные стороны, что повторить, следующий шаг…">' +
          esc(comment) +
          "</textarea>" +
          '<div class="detail__quick">' +
          '<button class="quick" type="button" data-quick="Отличная работа на уроке!">Отлично</button>' +
          '<button class="quick" type="button" data-quick="Нужна практика тонов — добавьте карточки.">Тоны</button>' +
          '<button class="quick" type="button" data-quick="Повторите 了 и 过 перед следующим занятием.">了 / 过</button>' +
          '<button class="quick" type="button" data-quick="Составим план, чтобы догнать группу.">Догнать группу</button>' +
          "</div>" +
          '<div class="detail__actions">' +
          '<span class="muted">Ученик увидит комментарий в своём кабинете</span>' +
          '<button class="btn btn--primary" type="button" data-action="save-comment">Сохранить</button>' +
          "</div>" +
          "</div>" +
          "</td>" +
          "</tr>"
        );
      })
      .join("");

    ZHUI.refreshHanzi(body);
  }

  function initStudentEvents() {
    var search = $("#studentSearch");
    if (search) {
      search.addEventListener("input", function () {
        state.query = search.value;
        state.openDetail = null;
        renderStudents();
      });
    }

    var sort = $("#sortSelect");
    if (sort) {
      sort.addEventListener("change", function () {
        state.sort = sort.value;
        renderStudents();
      });
    }

    var group = $("#groupSelect");
    if (group) {
      group.addEventListener("change", function () {
        state.group = group.value;
        renderStudents();
      });
    }

    var body = $("#studentsBody");
    if (!body) return;

    body.addEventListener("click", function (event) {
      var actionBtn = event.target.closest("[data-action]");
      var quick = event.target.closest("[data-quick]");
      var row = event.target.closest(".student-row");
      var detail = event.target.closest(".detail-row");

      if (quick && detail) {
        var textarea = detail.querySelector("[data-comment-input]");
        if (textarea) {
          textarea.value = quick.getAttribute("data-quick");
          textarea.focus();
        }
        return;
      }

      if (!actionBtn) return;
      var action = actionBtn.getAttribute("data-action");

      if (action === "comment" && row) {
        var id = row.getAttribute("data-id");
        var detailRow = body.querySelector('.detail-row[data-detail="' + id + '"]');
        if (!detailRow) return;
        var isHidden = detailRow.hasAttribute("hidden");
        state.openDetail = isHidden ? id : null;
        detailRow.toggleAttribute("hidden", !isHidden);
        actionBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
        if (isHidden) {
          var field = detailRow.querySelector("[data-comment-input]");
          if (field) field.focus({ preventScroll: true });
        }
      }

      if (action === "repeat" && row) {
        var studentId = row.getAttribute("data-id");
        repeats[studentId] = !isRepeatById(studentId);
        store.set("repeatStudents", repeats);
        renderStudents();
        toast(repeats[studentId] ? "Ученик отмечен для повторения" : "Отметка снята");
      }

      if (action === "save-comment" && detail) {
        var sid = detail.getAttribute("data-detail");
        var input = detail.querySelector("[data-comment-input]");
        var value = input ? input.value.trim() : "";
        comments[sid] = value;
        store.set("comments", comments);
        state.openDetail = sid;
        renderStudents();
        toast("Комментарий сохранён · ученик увидит его в кабинете");
      }
    });
  }

  function isRepeatById(id) {
    var student = ZHAuth.students().filter(function (s) {
      return s.id === id;
    })[0];
    if (!student) return false;
    return isRepeat(student);
  }

  /* ---------- домашние задания ---------- */

  function hwItemMarkup(hw) {
    var count = countSubmitted(hw);
    var percent = hw.total ? Math.round((count / hw.total) * 100) : 0;
    var icon = window.ZH.hwIcons[hw.type] || "作";
    var isCustom = !!hw.custom;
    var dueLabel = hw.archive ? "завершено" : "до " + hw.dueText;

    return (
      '<article class="hw-item" data-hw-id="' +
      esc(hw.id) +
      '">' +
      '<span class="hw-item__icon" aria-hidden="true">' +
      esc(icon) +
      "</span>" +
      '<div class="hw-item__body">' +
      '<div class="hw-item__top">' +
      "<h3>" +
      esc(hw.title) +
      "</h3>" +
      '<span class="chip ' +
      (hw.archive ? "chip--ghost" : "chip--terra") +
      '">' +
      esc(dueLabel) +
      "</span>" +
      "</div>" +
      '<div class="hw-item__meta"><span>' +
      esc(hw.type) +
      "</span><span>·</span><span>" +
      esc(hw.group) +
      "</span><span>·</span><span>" +
      esc(hw.minutes) +
      " мин</span></div>" +
      '<p class="hw-item__desc">' +
      esc(hw.desc || "Без описания") +
      "</p>" +
      '<div class="hw-item__foot">' +
      '<div class="hw-item__progress"><div class="bar"><div class="bar__fill" style="width:' +
      percent +
      '%"></div></div><b>' +
      count +
      " / " +
      hw.total +
      " сдали</b></div>" +
      (isCustom
        ? '<button class="hw-item__remind" type="button" data-remove-hw="' +
          esc(hw.id) +
          '">Удалить</button>'
        : "") +
      '<button class="hw-item__remind" type="button" data-remind="' +
      esc(hw.id) +
      '">Напомнить</button>' +
      "</div>" +
      "</div>" +
      "</article>"
    );
  }

  function renderHomework() {
    var list = $("#hwList");
    if (!list) return;
    var filtered = homeworks.filter(function (hw) {
      return state.hwTab === "archive" ? !!hw.archive : !hw.archive;
    });

    if (!filtered.length) {
      list.innerHTML =
        '<div class="empty"><span class="empty__hz" aria-hidden="true">空</span><span>' +
        (state.hwTab === "archive" ? "В архиве пока пусто" : "Активных заданий нет") +
        "</span></div>";
      return;
    }

    list.innerHTML = filtered.map(hwItemMarkup).join("");
  }

  function initHomeworkEvents() {
    var form = $("#hwForm");
    var file = $("#hwFile");
    var fileName = $("#hwFileName");

    if (file && fileName) {
      file.addEventListener("change", function () {
        fileName.textContent = file.files && file.files[0] ? file.files[0].name : "Прикрепить файл или пропись";
      });
    }

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var titleInput = $("#hwTitle");
        var dueInput = $("#hwDue");
        var title = titleInput.value.trim();
        var due = dueInput.value;

        if (!title) {
          titleInput.classList.add("input-error");
          titleInput.focus();
          toast("Укажите тему задания");
          return;
        }
        titleInput.classList.remove("input-error");

        if (!due) {
          dueInput.classList.add("input-error");
          dueInput.focus();
          toast("Выберите дату сдачи");
          return;
        }
        dueInput.classList.remove("input-error");

        var type = $("#hwType").value;
        var group = $("#hwGroup").value;

        var hw = {
          id: uid("hw"),
          title: title,
          type: type,
          group: group,
          due: due,
          dueText: formatDate(due),
          desc: $("#hwDesc").value.trim(),
          submitted: 0,
          total: window.ZH.teacher.studentsCount,
          minutes: 20,
          status: "active",
          archive: false,
          custom: true,
        };

        customHomework.unshift(hw);
        store.set("customHomework", customHomework);
        homeworks = customHomework.concat(window.ZH.homeworks);
        state.hwTab = "active";
        syncHwTabs();

        form.reset();
        $("#hwDue").value = "2026-12-09";
        if (fileName) fileName.textContent = "Прикрепить файл или пропись";
        $("#hwPublish").checked = true;

        renderHomework();
        refreshStats();
        toast("Задание опубликовано · ученики получат уведомление");
      });
    }

    var draft = $("#hwDraft");
    if (draft) {
      draft.addEventListener("click", function () {
        var title = $("#hwTitle").value.trim();
        toast(title ? "Черновик «" + title + "» сохранён" : "Пустой черновик сохранён локально");
      });
    }

    var newBtn = $("#newHomeworkBtn");
    if (newBtn) {
      newBtn.addEventListener("click", function () {
        var section = $("#homework");
        if (section) section.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(function () {
          $("#hwTitle").focus({ preventScroll: true });
        }, 450);
      });
    }

    var tabs = $("#hwTabs");
    if (tabs) {
      tabs.addEventListener("click", function (event) {
        var tab = event.target.closest("[data-hw-tab]");
        if (!tab) return;
        state.hwTab = tab.getAttribute("data-hw-tab");
        syncHwTabs();
        renderHomework();
      });
    }

    var list = $("#hwList");
    if (list) {
      list.addEventListener("click", function (event) {
        var remind = event.target.closest("[data-remind]");
        if (remind) {
          var hw = homeworks.filter(function (item) {
            return item.id === remind.getAttribute("data-remind");
          })[0];
          if (hw) {
            var left = hw.total - countSubmitted(hw);
            toast(left > 0 ? "Напоминание отправлено: " + left + " ученикам" : "Все уже сдали это задание");
          }
          return;
        }

        var remove = event.target.closest("[data-remove-hw]");
        if (remove) {
          var id = remove.getAttribute("data-remove-hw");
          customHomework = customHomework.filter(function (item) {
            return item.id !== id;
          });
          store.set("customHomework", customHomework);
          homeworks = customHomework.concat(window.ZH.homeworks);
          renderHomework();
          refreshStats();
          toast("Задание удалено");
        }
      });
    }
  }

  function syncHwTabs() {
    $$("#hwTabs .tab").forEach(function (tab) {
      var active = tab.getAttribute("data-hw-tab") === state.hwTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  /* ---------- материалы ---------- */

  function materialIcon(type) {
    if (type === "link") {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
    }
    if (type === "file") {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>';
  }

  function renderMaterials() {
    var list = $("#materialsList");
    if (!list) return;
    var filtered = materials.filter(function (item) {
      return state.matTab === "all" || item.type === state.matTab;
    });

    if (!filtered.length) {
      list.innerHTML =
        '<div class="empty"><span class="empty__hz" aria-hidden="true">空</span><span>Материалов этого типа пока нет</span></div>';
      return;
    }

    list.innerHTML = filtered
      .map(function (item) {
        var iconClass = item.type === "file" ? " material__icon--file" : item.type === "text" ? " material__icon--text" : "";
        return (
          '<article class="material" data-material-id="' +
          esc(item.id) +
          '">' +
          '<span class="material__icon' +
          iconClass +
          '" aria-hidden="true">' +
          materialIcon(item.type) +
          "</span>" +
          '<div class="material__body">' +
          '<div class="material__title" title="' +
          esc(item.title) +
          '">' +
          esc(item.title) +
          "</div>" +
          '<div class="material__meta">' +
          esc(item.meta) +
          "</div>" +
          "</div>" +
          '<button class="material__action" type="button" data-material-action="' +
          esc(item.action) +
          '">' +
          esc(item.action) +
          " →</button>" +
          "</article>"
        );
      })
      .join("");
  }

  function initMaterialEvents() {
    var tabs = $("#materialTabs");
    if (tabs) {
      tabs.addEventListener("click", function (event) {
        var tab = event.target.closest("[data-mat-tab]");
        if (!tab) return;
        state.matTab = tab.getAttribute("data-mat-tab");
        $$("#materialTabs .tab").forEach(function (item) {
          var active = item.getAttribute("data-mat-tab") === state.matTab;
          item.classList.toggle("is-active", active);
          item.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderMaterials();
      });
    }

    var addBtn = $("#addMaterialBtn");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        ZHUI.openModal("materialModal");
      });
    }

    var list = $("#materialsList");
    if (list) {
      list.addEventListener("click", function (event) {
        var action = event.target.closest("[data-material-action]");
        if (!action) return;
        var label = action.getAttribute("data-material-action");
        var map = {
          Открыть: "Ссылка откроется в новой вкладке",
          Скачать: "Файл добавлен в загрузки",
          Читать: "Материал открыт в режиме чтения",
        };
        toast(map[label] || "Материал открыт");
      });
    }

    var form = $("#materialForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var titleInput = $("#matTitle");
        var title = titleInput.value.trim();
        if (!title) {
          titleInput.classList.add("input-error");
          titleInput.focus();
          toast("Введите название материала");
          return;
        }
        titleInput.classList.remove("input-error");

        var type = $("#matType").value;
        var actionLabel = type === "link" ? "Открыть" : type === "file" ? "Скачать" : "Читать";
        var description = $("#matUrl").value.trim();

        var material = {
          id: uid("mat"),
          type: type,
          title: title,
          meta:
            (description || (type === "link" ? "внешняя ссылка" : type === "file" ? "файл · 1,0 МБ" : "короткий текст")) +
            " · добавлено сегодня",
          action: actionLabel,
          custom: true,
        };

        customMaterials.unshift(material);
        store.set("customMaterials", customMaterials);
        materials = customMaterials.concat(window.ZH.materials);

        form.reset();
        ZHUI.closeModal("materialModal");
        renderMaterials();
        toast("Материал добавлен в библиотеку");
      });
    }
  }

  /* ---------- доступы учеников ---------- */

  function updateAccessLegend() {
    var legend = $("#accessLegend");
    if (!legend) return;
    var pending = ZHAuth.pending().length;
    if (pending) {
      legend.textContent =
        pending + (pending === 1 ? " место без пароля" : " места без пароля") +
        " — откройте «Доступы»";
    } else {
      legend.textContent = "Все ученики могут войти · нажмите на иконку сообщения, чтобы оставить комментарий";
    }
  }

  function miniAccessField(label, attr, id, value) {
    return (
      '<label class="access-row__mini"><span>' +
      label +
      '</span><input class="input" type="text" ' +
      attr +
      '="' +
      esc(id) +
      '" value="' +
      esc(value || "") +
      '" autocomplete="off" spellcheck="false"></label>'
    );
  }

  function accessRowMarkup(student) {
    var password = ZHAuth.passwordOf(student.id);
    var has = password.length > 0;
    var identity =
      '<div class="avatar avatar--sm' +
      (student.id === "s1" ? " avatar--terra" : "") +
      '" data-access-avatar="' +
      esc(student.id) +
      '" aria-hidden="true">' +
      esc(ZHAuth.initials(student)) +
      "</div>" +
      '<div class="access-row__who"><strong data-access-who="' +
      esc(student.id) +
      '">' +
      esc(student.name || "Свободное место") +
      "</strong><span>" +
      (student.hanzi ? esc(student.hanzi) + " · " : "") +
      "HSK 2</span></div>";

    if (!has) {
      return (
        '<div class="access-row access-row--slot is-pending" data-access-row="' +
        esc(student.id) +
        '">' +
        identity +
        '<span class="access-row__status chip chip--terra" data-access-status="' +
        esc(student.id) +
        '">свободно</span>' +
        '<div class="access-row__edit">' +
        miniAccessField("Имя", "data-access-name", student.id, student.name) +
        miniAccessField("Иероглифы", "data-access-hanzi", student.id, student.hanzi) +
        miniAccessField("Пиньинь", "data-access-pinyin", student.id, student.pinyin) +
        miniAccessField("Пароль", "data-access-password", student.id, password) +
        "</div>" +
        "</div>"
      );
    }

    return (
      '<div class="access-row" data-access-row="' +
      esc(student.id) +
      '">' +
      identity +
      '<label class="access-row__field"><span class="sr-only">Пароль: ' +
      esc(student.name) +
      '</span><input class="input" type="text" data-access-password="' +
      esc(student.id) +
      '" value="' +
      esc(password) +
      '" placeholder="Задайте пароль" autocomplete="off" spellcheck="false"></label>' +
      '<span class="access-row__status chip chip--jade" data-access-status="' +
      esc(student.id) +
      '">доступ есть</span>' +
      "</div>"
    );
  }

  function renderAccessList() {
    var list = $("#accessList");
    if (!list) return;
    list.innerHTML = ZHAuth.students().map(accessRowMarkup).join("");
    var teacherInput = $("#teacherPasswordInput");
    if (teacherInput) teacherInput.value = ZHAuth.teacherPassword();
  }

  function initAccessEvents() {
    var open = $("#accessBtn");
    if (open) {
      open.addEventListener("click", function () {
        renderAccessList();
        ZHUI.openModal("accessModal");
      });
    }

    var list = $("#accessList");
    if (list) {
      list.addEventListener("input", function (event) {
        var row = event.target.closest("[data-access-row]");
        if (!row) return;

        var nameInput = row.querySelector("[data-access-name]");
        var hanziInput = row.querySelector("[data-access-hanzi]");
        var passwordInput = row.querySelector("[data-access-password]");
        var who = row.querySelector("[data-access-who]");
        var whoMeta = row.querySelector(".access-row__who span");
        var avatar = row.querySelector("[data-access-avatar]");
        var status = row.querySelector("[data-access-status]");

        if (nameInput && who) {
          who.textContent = nameInput.value.trim() || "Свободное место";
        }
        if (hanziInput && whoMeta) {
          whoMeta.textContent = (hanziInput.value.trim() || "—") + " · HSK 2";
        }
        if (avatar) {
          var hanzi = hanziInput ? hanziInput.value.trim() : "";
          var name = nameInput ? nameInput.value.trim() : who ? who.textContent : "";
          avatar.textContent = (hanzi || name || "?").slice(0, 1);
        }
        if (status && passwordInput) {
          var has = passwordInput.value.trim().length > 0;
          status.className = "access-row__status chip " + (has ? "chip--jade" : "chip--terra");
          status.textContent = has ? "доступ есть" : "свободно";
        }
      });
    }

    var save = $("#saveAccessBtn");
    if (save) {
      save.addEventListener("click", function () {
        var rows = $$("#accessList [data-access-row]");
        var invalid = null;

        rows.forEach(function (row) {
          var nameInput = row.querySelector("[data-access-name]");
          var passwordInput = row.querySelector("[data-access-password]");
          if (
            nameInput &&
            passwordInput &&
            passwordInput.value.trim() &&
            !nameInput.value.trim()
          ) {
            invalid = nameInput;
          }
        });

        if (invalid) {
          invalid.classList.add("input-error");
          invalid.focus();
          toast("Укажите имя ученика для свободного места");
          return;
        }

        var teacherInput = $("#teacherPasswordInput");
        if (teacherInput) {
          var teacherPassword = teacherInput.value.trim();
          if (!teacherPassword) {
            teacherInput.classList.add("input-error");
            teacherInput.focus();
            toast("Укажите пароль учителя");
            return;
          }
          ZHAuth.setTeacherPassword(teacherPassword);
        }

        rows.forEach(function (row) {
          var id = row.getAttribute("data-access-row");
          var nameInput = row.querySelector("[data-access-name]");
          var passwordInput = row.querySelector("[data-access-password]");

          if (nameInput) {
            ZHAuth.setProfile(id, {
              name: nameInput.value,
              hanzi: row.querySelector("[data-access-hanzi]").value,
              pinyin: row.querySelector("[data-access-pinyin]").value,
            });
          }

          ZHAuth.setPassword(id, passwordInput ? passwordInput.value : "");
        });

        renderStudents();
        refreshStats();
        updateAccessLegend();
        renderAccessList();
        toast("Доступы сохранены · ученики и учитель могут войти");
        ZHUI.closeModal("accessModal");
      });
    }
  }

  /* ---------- demo-ссылки ---------- */

  document.addEventListener("click", function (event) {
    var el = event.target.closest("[data-soon]");
    if (!el) return;
    if (el.tagName === "A") event.preventDefault();
    toast("«" + el.getAttribute("data-soon") + "» — в полной версии журнала");
  });

  /* ---------- чат с учеником ---------- */

  function chatKey(studentId) {
    return "chat:" + studentId;
  }

  function defaultChat(student) {
    var name = ZHAuth.firstName(student) || student.name || "Ученик";
    return (window.ZH.chat || []).map(function (message, index) {
      if (index !== 0) return Object.assign({}, message);
      return Object.assign({}, message, {
        text: name + ", добрый день! Проверила вашу пропись — иероглиф 茶 получился отлично. 加油！",
      });
    });
  }

  function getChat(studentId) {
    var student = ZHAuth.find(studentId) || { id: studentId, name: "Ученик" };
    var stored = store.get(chatKey(studentId), null);
    if (Array.isArray(stored)) return stored;
    return defaultChat(student);
  }

  function setChat(studentId, messages) {
    store.set(chatKey(studentId), messages);
  }

  function lastChatPreview(studentId) {
    var messages = getChat(studentId);
    if (!messages.length) return "Нет сообщений";
    var last = messages[messages.length - 1];
    var prefix = last.from === "teacher" ? "Вы: " : "";
    var text = String(last.text || "").replace(/\s+/g, " ").trim();
    if (text.length > 42) text = text.slice(0, 42) + "…";
    return prefix + text;
  }

  function renderChatContacts() {
    var wrap = $("#chatContacts");
    var select = $("#chatStudentSelect");
    var students = ZHAuth.students();
    if (!students.length) return;

    if (!students.some(function (s) { return s.id === state.chatStudent; })) {
      state.chatStudent = students[0].id;
    }

    if (wrap) {
      wrap.innerHTML = students.map(function (student) {
        var active = student.id === state.chatStudent;
        return (
          '<button type="button" class="chat-contact' + (active ? " is-active" : "") + '" data-chat-student="' + esc(student.id) + '">' +
          '<span class="avatar avatar--sm">' + esc(student.hanzi || "学") + '</span>' +
          '<span class="chat-contact__body">' +
          '<strong>' + esc(student.name) + '</strong>' +
          '<span>' + esc(lastChatPreview(student.id)) + '</span>' +
          '</span>' +
          '</button>'
        );
      }).join("");
    }

    if (select) {
      select.innerHTML = students.map(function (student) {
        return '<option value="' + esc(student.id) + '"' + (student.id === state.chatStudent ? " selected" : "") + '>' + esc(student.name) + '</option>';
      }).join("");
    }

    var navCount = $("#chatNavCount");
    if (navCount) navCount.textContent = students.length;
  }

  function renderTeacherChat() {
    renderChatContacts();

    var student = ZHAuth.find(state.chatStudent) || ZHAuth.students()[0];
    if (!student) return;
    state.chatStudent = student.id;

    var avatar = $("#chatAvatar");
    var name = $("#chatStudentName");
    var meta = $("#chatStudentMeta");
    var log = $("#teacherChatLog");
    var input = $("#teacherChatInput");

    if (avatar) avatar.textContent = student.hanzi || "学";
    if (name) name.textContent = student.name;
    if (meta) meta.textContent = (student.hanzi ? student.hanzi + " · " : "") + "личный чат с учеником";
    if (input) input.placeholder = "Написать " + (ZHAuth.firstName(student) || student.name) + "…";

    if (!log) return;
    var messages = getChat(student.id);
    log.innerHTML = messages.map(function (message) {
      var mine = message.from === "teacher";
      return (
        '<div class="msg ' + (mine ? "msg--me" : "msg--teacher") + '">' +
        '<div class="msg__bubble">' + esc(message.text) + '</div>' +
        '<div class="msg__time">' + esc(message.time || "") + (mine ? " · вы" : "") + '</div>' +
        '</div>'
      );
    }).join("");
    log.scrollTop = log.scrollHeight;
  }

  function sendTeacherMessage(text) {
    var value = String(text || "").trim();
    if (!value) return;
    var studentId = state.chatStudent;
    var messages = getChat(studentId);
    messages.push({
      from: "teacher",
      text: value,
      time: "сегодня, " + new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
    });
    setChat(studentId, messages);
    var input = $("#teacherChatInput");
    if (input) input.value = "";
    renderTeacherChat();
    var student = ZHAuth.find(studentId);
    toast("Сообщение отправлено" + (student ? ": " + ZHAuth.firstName(student) : ""));
  }

  function initTeacherChat() {
    var form = $("#teacherChatForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var input = $("#teacherChatInput");
        sendTeacherMessage(input ? input.value : "");
      });
    }

    var contacts = $("#chatContacts");
    if (contacts) {
      contacts.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-chat-student]");
        if (!btn) return;
        state.chatStudent = btn.getAttribute("data-chat-student");
        renderTeacherChat();
      });
    }

    var select = $("#chatStudentSelect");
    if (select) {
      select.addEventListener("change", function () {
        state.chatStudent = select.value;
        renderTeacherChat();
      });
    }
  }

  /* ---------- старт ---------- */

  window.addEventListener("storage", function (event) {
    if (event.key === "bamboo:submissions") {
      submissions = store.get("submissions", {});
      renderHomework();
      refreshStats();
    }
    if (event.key === "bamboo:comments") {
      comments = store.get("comments", {});
      renderStudents();
    }
    if (event.key === "bamboo:attendance") {
      attendanceOverrides = store.get("attendance", {});
      renderAttendance();
      refreshStats();
    }
    if (event.key && event.key.indexOf("bamboo:chat:") === 0) {
      renderTeacherChat();
    }
  });

  renderLessons();
  renderAttendance();
  renderStudents();
  renderHomework();
  renderMaterials();
  renderTeacherChat();
  var dateEl = $("#teacherDate");
  if (dateEl && window.ZH && window.ZH.meta && window.ZH.meta.todayLabel) {
    dateEl.textContent = window.ZH.meta.todayLabel + " · учебная неделя";
  }

  refreshStats();
  updateAccessLegend();
  initLessonEvents();
  initAttendanceEvents();
  initStudentEvents();
  initHomeworkEvents();
  initMaterialEvents();
  initAccessEvents();
  initTeacherChat();
  ZHUI.initNav();
})();
