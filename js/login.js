/* =========================================================
   Страница входа
   ========================================================= */

(function () {
  "use strict";

  var $ = ZHUI.$;

  var form = $("#loginForm");
  var select = $("#loginStudent");
  var password = $("#loginPassword");
  var submit = $("#loginSubmit");
  var error = $("#loginError");
  var hint = $("#loginHint");
  var toggle = $("#togglePassword");
  var slots = $("#loginSlots");
  var currentBox = $("#loginCurrent");
  var currentName = $("#loginCurrentName");
  var currentCabinet = $("#loginCurrentCabinet");
  var eyebrow = $("#loginEyebrow");
  var title = $("#loginTitle");
  var lede = $("#loginLede");
  var studentField = $("#studentField");
  var teacherField = $("#teacherField");
  var teacherName = $("#teacherName");
  var roleStudent = $("#loginRoleStudent");
  var roleTeacher = $("#loginRoleTeacher");

  var isTeacher = new URLSearchParams(window.location.search).get("role") === "teacher";

  function makeOption(value, label, disabled) {
    var option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    option.disabled = !!disabled;
    return option;
  }

  function buildSelect() {
    if (!select) return;
    var available = ZHAuth.withAccess();
    var pending = ZHAuth.pending();

    select.innerHTML = "";

    if (available.length) {
      var group = document.createElement("optgroup");
      group.label = "Ученики";
      available.forEach(function (student) {
        group.appendChild(
          makeOption(
            student.id,
            student.name + (student.hanzi ? " · " + student.hanzi : ""),
            false
          )
        );
      });
      select.appendChild(group);
    }

    if (pending.length) {
      var pendingGroup = document.createElement("optgroup");
      pendingGroup.label = "Свободные места";
      pending.forEach(function (student) {
        pendingGroup.appendChild(makeOption(student.id, student.name + " — пароль не задан", true));
      });
      select.appendChild(pendingGroup);
    }

    if (!available.length) {
      var placeholder = makeOption("", "Пока нет настроенных доступов", true);
      placeholder.selected = true;
      select.appendChild(placeholder);
    }
  }

  function renderSlots() {
    if (!slots) return;
    var pending = ZHAuth.pending();

    if (pending.length === 0 || isTeacher) {
      slots.hidden = true;
      return;
    }

    slots.hidden = false;

    var head = document.createElement("div");
    head.className = "login__slots-head";
    var titleEl = document.createElement("strong");
    titleEl.textContent = "Свободные места";
    var count = document.createElement("span");
    count.textContent = pending.length + " из " + ZHAuth.students().length;
    head.appendChild(titleEl);
    head.appendChild(count);

    var list = document.createElement("div");
    list.className = "login__slot-list";

    pending.forEach(function (student) {
      var row = document.createElement("div");
      row.className = "login__slot";
      var name = document.createElement("span");
      name.textContent = student.name;
      var status = document.createElement("span");
      status.className = "chip chip--terra";
      status.textContent = "пароль не задан";
      row.appendChild(name);
      row.appendChild(status);
      list.appendChild(row);
    });

    var note = document.createElement("p");
    note.textContent =
      (pending.length === 1 ? "Это место заполняется" : "Эти места заполняются") +
      " в кабинете учителя, раздел «Доступы». После сохранения ученик сможет войти.";

    slots.innerHTML = "";
    slots.appendChild(head);
    slots.appendChild(list);
    slots.appendChild(note);
  }

  function showError(message) {
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
    password.classList.add("input-error");
    password.focus();
  }

  function clearError() {
    if (!error) return;
    error.hidden = true;
    error.textContent = "";
    password.classList.remove("input-error");
  }

  function updateHint() {
    if (!hint) return;
    if (isTeacher) {
      hint.textContent = "Пароль учителя. После входа откроется журнал группы.";
      return;
    }
    var student = ZHAuth.find(select.value);
    if (!student) {
      hint.textContent = "Выберите имя из списка. Если доступа нет — напишите преподавателю.";
      return;
    }
    hint.textContent = "Вход для: " + student.name + ". Пароль выдаёт преподаватель.";
  }

  function initCurrentSession() {
    var teacher = ZHAuth.currentTeacher();
    var student = ZHAuth.current();
    if (!teacher && !student) return;
    if (!currentBox || !currentName) return;
    if (teacher) {
      currentName.textContent = teacher.name + (teacher.hanzi ? " · " + teacher.hanzi : "");
      if (currentCabinet) {
        currentCabinet.href = "teacher.html";
        currentCabinet.textContent = "Открыть кабинет";
      }
    } else {
      currentName.textContent = student.name + (student.hanzi ? " · " + student.hanzi : "");
      if (currentCabinet) {
        currentCabinet.href = "student.html";
        currentCabinet.textContent = "Открыть кабинет";
      }
    }
    currentBox.hidden = false;
  }

  function initToggle() {
    if (!toggle || !password) return;
    toggle.addEventListener("click", function () {
      var visible = password.type === "text";
      password.type = visible ? "password" : "text";
      toggle.textContent = visible ? "Показать" : "Скрыть";
      toggle.setAttribute("aria-label", visible ? "Показать пароль" : "Скрыть пароль");
      toggle.setAttribute("aria-pressed", visible ? "false" : "true");
      password.focus();
    });
  }

  function initForm() {
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      clearError();

      var value = password.value;
      if (!value) {
        showError("Введите пароль.");
        return;
      }

      var result;
      var destination;
      if (isTeacher) {
        result = ZHAuth.loginTeacher(value);
        destination = "teacher.html";
      } else {
        var id = select.value;
        if (!id) {
          showError("Выберите ученика из списка.");
          return;
        }
        result = ZHAuth.login(id, value);
        destination = "student.html";
      }

      if (!result.ok) {
        showError(result.message);
        return;
      }

      if (submit) {
        submit.disabled = true;
        submit.textContent = "Входим…";
      }
      window.location.href = destination;
    });

    password.addEventListener("input", clearError);
    if (select) {
      select.addEventListener("change", function () {
        clearError();
        updateHint();
      });
    }
  }

  function applyRole() {
    if (studentField) studentField.hidden = isTeacher;
    if (teacherField) teacherField.hidden = !isTeacher;
    if (slots) slots.hidden = isTeacher;

    if (isTeacher) {
      if (eyebrow) eyebrow.textContent = "Вход в журнал · 老师";
      if (title) title.innerHTML = 'Здравствуйте <span class="hz">老师</span>';
      if (lede) lede.textContent = "Введите пароль учителя, чтобы открыть журнал.";
      if (password) password.placeholder = "Пароль учителя";
      if (teacherName) {
        var t = window.ZH && window.ZH.teacher;
        teacherName.textContent = (t && t.name) || "Учитель";
      }
      if (roleTeacher) roleTeacher.classList.add("is-active");
      if (roleStudent) roleStudent.classList.remove("is-active");
    } else {
      if (eyebrow) eyebrow.textContent = "Вход в журнал · 学生";
      if (title) title.innerHTML = 'С возвращением <span class="hz">欢迎</span>';
      if (lede) lede.textContent = "Выберите своё имя и введите пароль, который выдал преподаватель.";
      if (password) password.placeholder = "Введите пароль";
      if (roleStudent) roleStudent.classList.add("is-active");
      if (roleTeacher) roleTeacher.classList.remove("is-active");
    }
  }

  window.addEventListener("storage", function (event) {
    if (event.key !== "bamboo:credentials" && event.key !== "bamboo:profiles") return;
    var selected = select ? select.value : "";
    buildSelect();
    if (selected && select && ZHAuth.find(selected)) select.value = selected;
    renderSlots();
    updateHint();
    if (teacherName && isTeacher) {
      var t = window.ZH && window.ZH.teacher;
      teacherName.textContent = (t && t.name) || "Учитель";
    }
  });

  applyRole();
  buildSelect();
  renderSlots();
  initCurrentSession();
  initToggle();
  initForm();
  updateHint();
})();
