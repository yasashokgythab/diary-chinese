/* Быстрая проверка сессии учителя до отрисовки кабинета. */
(function () {
  "use strict";
  try {
    var raw = localStorage.getItem("bamboo:session");
    if (!raw) {
      window.location.replace("login.html?role=teacher");
      return;
    }
    var session = JSON.parse(raw);
    if (!session || session.role !== "teacher") {
      window.location.replace("login.html?role=teacher");
    }
  } catch (error) {
    window.location.replace("login.html?role=teacher");
  }
})();
