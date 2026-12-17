/* =========================================================
   Firebase: общее хранилище журнала
   =========================================================
   1. Создайте проект на https://console.firebase.google.com
   2. Включите Firestore Database и анонимный вход
      (Authentication → Sign-in method → Anonymous).
   3. Project settings → Your apps → Web (</>) → скопируйте
      объект firebaseConfig и вставьте значения ниже.
   4. Опубликуйте правила Firestore из FIREBASE.md.

   Пока поля пустые, журнал автоматически работает через
   server.py (по http) или localStorage (по file://).
   ========================================================= */

window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDyY4FOp6jy_VfJNBU3qj-zt3Iqu8NcuBQ",
  authDomain: "dnevnik-chinese.firebaseapp.com",
  projectId: "dnevnik-chinese",
  storageBucket: "dnevnik-chinese.firebasestorage.app",
  messagingSenderId: "310828083691",
  appId: "1:310828083691:web:f618c1a7a619f86d7811ae",

  /* true — вход анонимно (нужны правила с request.auth != null).
     false — без входа (нужны публичные правила, см. FIREBASE.md). */
  useAuth: true,
};

/* Коллекция Firestore, где хранится состояние журнала. */
window.FIREBASE_COLLECTION = "bamboo_state";
