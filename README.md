# AetherIDE — Winter Desktop Edition (Aetherdev.pro)

Нативная десктопная IDE на базе **Electron** в фирменных зимних цветах студии **Aetherdev.pro** (без браузера и без ИИ-панелей), созданная специально для разработки, сборки и разбора плагинов.

## Архитектура `src/`

- `src/main/main.js` и `src/main/preload.js` — нативное окно Windows (Electron), системные диалоги выбора папок и `.jar`, IPC-мост.
- `src/core/jdkDetector.js` — реальное автоопределение установленных JDK на ПК (17, 21, 25 и т.д.).
- `src/core/projectFs.js` — чтение/сохранение реальных файлов на диске и **Мастер создания плагинов** (Paper / Spigot / Velocity + Maven/Gradle + стартовые модули).
- `src/core/buildRunner.js` — сборка и проверка синтаксиса через реальный `javac` с парсингом ошибок по строкам.
- `src/core/jarInspector.js` — реальный разбор `.jar` архивов (классы, `plugin.yml`, `MANIFEST.MF`, версия байткода JVM).
- `src/core/updater.js` — система автообновления (GitHub Releases / `updates/latest.json`).
- `src/renderer/analyzer.js` — живой мультиязычный анализатор кода (Java, Kotlin, YAML, XML, Gradle, JSON, JS) с **автоисправлениями Quick-Fix (`⚡ Исправить`)**.
- `src/renderer/wikiData.js` — встроенная **Wiki на русском** по Java Core, Paper/Spigot/Velocity API + контекстная **помощь по вызовам функций** (`Ctrl + Space` или `.`).

## Запуск десктопного приложения

Двойной клик по **`start-aetheride.bat`** или в терминале:

```bash
npm start
```

## Публикация в GitHub через GitHub CLI (`gh`)

1. Установите [Git for Windows](https://git-scm.com/download/win), если ещё не установлен.
2. Авторизуйтесь в GitHub CLI: `gh auth login`.
3. Запустите **`publish-github.bat`**.
