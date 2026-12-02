/**
 * AetherIDE — Live Multi-Language Code Analyzer & 1-Click Quick-Fix Engine
 * Detects Errors (red) & Warnings (yellow) and proposes real automated code fixes!
 */
(function (global) {
  "use strict";

  const JAVA_TYPOS = {
    pubilc: "public",
    pbulic: "public",
    puclic: "public",
    privte: "private",
    pirvate: "private",
    proected: "protected",
    viod: "void",
    voild: "void",
    Stirng: "String",
    strign: "String",
    Sring: "String",
    improt: "import",
    ipmort: "import",
    pakcage: "package",
    packge: "package",
    retrun: "return",
    reutrn: "return",
    calss: "class",
    clss: "class",
    extedns: "extends",
    etxends: "extends",
    implments: "implements",
    implemnts: "implements",
    statci: "static",
    fianl: "final",
    flase: "false",
    ture: "true",
    bolean: "boolean",
    Overide: "Override",
    EvnetHandler: "EventHandler"
  };

  function detectLang(filename) {
    const lower = String(filename || "").toLowerCase();
    if (lower.endsWith(".java") || lower.endsWith(".class")) return "java";
    if (lower.endsWith(".kt") || lower.endsWith(".kts")) return "kotlin";
    if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
    if (lower.endsWith(".xml")) return "xml";
    if (lower.endsWith(".gradle")) return "gradle";
    if (lower.endsWith(".json")) return "json";
    if (lower.endsWith(".js") || lower.endsWith(".ts")) return "js";
    return "text";
  }

  function analyzeFile(file, context = {}) {
    if (!file || file.isDecompiled) return [];
    const text = file.content || "";
    const lines = text.split("\n");
    const lang = file.lang || detectLang(file.name);
    const diags = [];

    const add = (line, severity, message, fix = null, source = "AetherAnalyzer") => {
      diags.push({
        id: `${file.id}:${line}:${diags.length}`,
        file: file.id,
        line,
        col: 1,
        severity,
        message,
        source,
        fix
      });
    };

    // ==================== JAVA / KOTLIN / GRADLE / JS ====================
    if (["java", "kotlin", "gradle", "js"].includes(lang)) {
      const stack = [];
      const pairs = { "{": "}", "(": ")", "[": "]" };
      const closing = { "}": "{", ")": "(", "]": "[" };

      lines.forEach((rawLine, idx) => {
        const lineNum = idx + 1;
        const trimmed = rawLine.trim();

        // Non-critical warnings
        if (/\/\/\s*(TODO|FIXME)\b/i.test(rawLine)) {
          add(lineNum, "warning", "Заметка TODO/FIXME — не забудьте завершить задачу.");
        }

        if (lang === "java") {
          // 1. Typo detection with 1-click replacement!
          const codePartNoStr = rawLine.replace(/\/\/.*$/, "").replace(/"[^"]*"/g, '""');
          for (const [bad, good] of Object.entries(JAVA_TYPOS)) {
            const re = new RegExp(`\\b${bad}\\b`);
            if (re.test(codePartNoStr)) {
              add(
                lineNum,
                "error",
                `Опечатка в ключевом слове '${bad}' — вероятно, имелось в виду '${good}'.`,
                {
                  title: `Исправить '${bad}' → '${good}'`,
                  type: "replaceInLine",
                  line: lineNum,
                  from: bad,
                  to: good
                }
              );
            }
          }

          // 2. System.out.println warning + Quick-Fix to getLogger().info
          const sysOutMatch = rawLine.match(/System\.out\.println\s*\((.*)\)/);
          if (sysOutMatch) {
            add(
              lineNum,
              "warning",
              "В плагинах лучше использовать getLogger().info(...) вместо System.out.println.",
              {
                title: "Заменить на getLogger().info(...)",
                type: "replaceInLine",
                line: lineNum,
                from: "System.out.println",
                to: "getLogger().info"
              }
            );
          }

          // 3. Thread.sleep warning + Quick-Fix hint
          if (/Thread\.sleep\s*\(/.test(rawLine)) {
            add(
              lineNum,
              "warning",
              "Thread.sleep() замораживает главный поток сервера (TPS). Используйте BukkitScheduler.",
              {
                title: "Заменить на runTaskLater (20L = 1 сек)",
                type: "replaceLine",
                line: lineNum,
                newLine: rawLine.match(/^\s*/)[0] + `Bukkit.getScheduler().runTaskLater(this, () -> { /* код */ }, 20L);`
              }
            );
          }

          // 4. Deprecated ChatColor warning + Quick-Fix
          if (/\bChatColor\.\w+/.test(rawLine)) {
            add(
              lineNum,
              "warning",
              "ChatColor устарел в Paper 1.21 — рекомендуется Adventure Component / MiniMessage.",
              {
                title: "Заменить ChatColor на MiniMessage",
                type: "replaceRegexInLine",
                line: lineNum,
                pattern: "ChatColor\\.\\w+\\s*\\+\\s*",
                replacement: ""
              }
            );
          }
        }

        // Strip comments & analyze quotes/brackets
        const codeOnly = rawLine.replace(/\/\/.*$/, "");
        let inD = false;
        let inS = false;
        for (let i = 0; i < codeOnly.length; i++) {
          const ch = codeOnly[i];
          if (ch === '"' && !inS && codeOnly[i - 1] !== "\\") inD = !inD;
          else if (ch === "'" && !inD && codeOnly[i - 1] !== "\\") inS = !inS;
          else if (!inD && !inS) {
            if (pairs[ch]) stack.push({ ch, line: lineNum });
            else if (closing[ch]) {
              if (stack.length === 0 || stack[stack.length - 1].ch !== closing[ch]) {
                add(
                  lineNum,
                  "error",
                  `Лишняя или несовпадающая скобка '${ch}'.`,
                  {
                    title: `Удалить лишнюю '${ch}'`,
                    type: "removeLastChar",
                    line: lineNum,
                    char: ch
                  }
                );
              } else {
                stack.pop();
              }
            }
          }
        }

        if (inD) {
          add(lineNum, "error", "Незакрытая строковая кавычка \".", {
            title: "Закрыть кавычку '\"' в конце строки",
            type: "appendToLine",
            line: lineNum,
            suffix: `"`
          });
        }

        // Java missing semicolon heuristic + Quick-Fix!
        if (lang === "java") {
          const noCom = codeOnly.trim();
          if (
            noCom &&
            !inD &&
            !noCom.startsWith("//") &&
            !noCom.startsWith("/*") &&
            !noCom.startsWith("*") &&
            !noCom.startsWith("@") &&
            !/[;{},:(\[]$/.test(noCom) &&
            !/^(public|private|protected|class|interface|enum|record|if|else|for|while|switch|try|catch|finally)\b/.test(noCom)
          ) {
            const nextLine = (lines[idx + 1] || "").trim();
            if (!nextLine.startsWith(".") && !nextLine.startsWith(")") && !nextLine.startsWith("{")) {
              add(lineNum, "error", "Отсутствует точка с запятой ';' в конце инструкции.", {
                title: "Добавить ';' в конец строки",
                type: "appendBeforeComment",
                line: lineNum,
                suffix: ";"
              });
            }
          }
        }

        // Gradle settings.gradle check
        if (file.name === "settings.gradle" && /rootProject\.name\s*=\s*['"]\s*['"]/.test(trimmed)) {
          add(lineNum, "error", "Имя проекта rootProject.name не должно быть пустым.", {
            title: `Установить rootProject.name = '${context.projectName || "AetherPlugin"}'`,
            type: "replaceLine",
            line: lineNum,
            newLine: `rootProject.name = '${context.projectName || "AetherPlugin"}'`
          });
        }
      });

      for (const unclosed of stack) {
        const expected = pairs[unclosed.ch];
        add(unclosed.line, "error", `Незакрытая скобка '${unclosed.ch}' (ожидается '${expected}').`, {
          title: `Добавить закрывающую '${expected}' в конец файла`,
          type: "appendToFile",
          text: `\n${expected}\n`
        });
      }
    }

    // ==================== YAML (config.yml, plugin.yml) ====================
    if (lang === "yaml") {
      lines.forEach((rawLine, idx) => {
        const lineNum = idx + 1;
        if (/^\t+/.test(rawLine)) {
          add(lineNum, "error", "В YAML запрещена табуляция (Tab) — используйте пробелы.", {
            title: "Заменить табы на 2 пробела",
            type: "replaceLine",
            line: lineNum,
            newLine: rawLine.replace(/\t/g, "  ")
          });
        }
        const trimmed = rawLine.trim();
        if (trimmed && !trimmed.startsWith("#")) {
          const quotes = (trimmed.match(/(?<!\\)"/g) || []).length;
          if (quotes % 2 !== 0) {
            add(lineNum, "error", "Незакрытая кавычка в значении YAML.", {
              title: "Закрыть кавычку '\"'",
              type: "appendToLine",
              line: lineNum,
              suffix: `"`
            });
          }
          if (!trimmed.startsWith("-") && !trimmed.includes(":")) {
            add(lineNum, "error", "Некорректная строка YAML: отсутствует ':'.", {
              title: "Добавить ':' в конец ключа",
              type: "appendToLine",
              line: lineNum,
              suffix: ":"
            });
          }
        }
      });

      if (file.name === "plugin.yml") {
        if (!/^name\s*:/m.test(text)) {
          add(1, "error", "В plugin.yml обязательно поле 'name:'.", {
            title: `Добавить name: ${context.projectName || "AePlugin"}`,
            type: "prependToFile",
            text: `name: ${context.projectName || "AePlugin"}\n`
          });
        }
        if (!/^main\s*:/m.test(text)) {
          add(1, "error", "В plugin.yml обязательно поле 'main:' (путь к главному классу).", {
            title: "Добавить поле main:",
            type: "appendToFile",
            text: `\nmain: ${context.groupId || "pro.aetherdev"}.${context.projectName || "AePlugin"}\n`
          });
        }
        if (!/^api-version\s*:/m.test(text)) {
          add(1, "warning", "Рекомендуется указать api-version (например, \"1.21\") в plugin.yml.", {
            title: `Добавить api-version: "1.21"`,
            type: "appendToFile",
            text: `\napi-version: "1.21"\n`
          });
        }
      }
    }

    // ==================== XML (pom.xml) ====================
    if (lang === "xml") {
      const tagStack = [];
      const tagRegex = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g;
      lines.forEach((rawLine, idx) => {
        const lineNum = idx + 1;
        const clean = rawLine.replace(/<!--.*?-->/g, "").replace(/<\?.*?\?>/g, "");
        let m;
        while ((m = tagRegex.exec(clean)) !== null) {
          const isClosing = m[1] === "/";
          const tagName = m[2];
          const isSelfClosing = m[4] === "/";
          if (isSelfClosing) continue;
          if (!isClosing) {
            tagStack.push({ tagName, line: lineNum });
          } else {
            if (tagStack.length === 0 || tagStack[tagStack.length - 1].tagName !== tagName) {
              add(lineNum, "error", `Несовпадающий закрывающий XML-тег </${tagName}>.`);
            } else {
              tagStack.pop();
            }
          }
        }
      });

      for (const open of tagStack) {
        add(open.line, "error", `Незакрытый XML-тег <${open.tagName}>.`, {
          title: `Закрыть тег </${open.tagName}>`,
          type: "appendToLine",
          line: open.line,
          suffix: `</${open.tagName}>`
        });
      }

      if (file.name === "pom.xml" && context.selectedJdkMajor) {
        const m = text.match(/<maven\.compiler\.target>\s*(\d+)\s*<\/maven\.compiler\.target>/);
        if (m) {
          const pomJava = Number(m[1]);
          if (pomJava !== context.selectedJdkMajor) {
            const targetLine = lines.findIndex((l) => l.includes("maven.compiler.target")) + 1;
            add(
              targetLine || 1,
              "warning",
              `В pom.xml указана Java ${pomJava}, а выбрана JDK ${context.selectedJdkMajor}.`,
              {
                title: `Синхронизировать pom.xml на Java ${context.selectedJdkMajor}`,
                type: "replaceInLine",
                line: targetLine || 1,
                from: `>${pomJava}<`,
                to: `>${context.selectedJdkMajor}<`
              }
            );
          }
        }
      }
    }

    // ==================== JSON ====================
    if (lang === "json") {
      try {
        JSON.parse(text);
      } catch (err) {
        add(1, "error", `Ошибка синтаксиса JSON: ${err.message}`);
      }
    }

    return diags;
  }

  function applyQuickFix(content, fix) {
    if (!fix) return content;
    const lines = content.split("\n");
    const idx = (fix.line || 1) - 1;

    switch (fix.type) {
      case "replaceInLine":
        if (lines[idx] !== undefined) {
          lines[idx] = lines[idx].replace(fix.from, fix.to);
        }
        return lines.join("\n");

      case "replaceRegexInLine":
        if (lines[idx] !== undefined) {
          lines[idx] = lines[idx].replace(new RegExp(fix.pattern), fix.replacement);
        }
        return lines.join("\n");

      case "replaceLine":
        if (lines[idx] !== undefined) {
          lines[idx] = fix.newLine;
        }
        return lines.join("\n");

      case "appendToLine":
        if (lines[idx] !== undefined) {
          lines[idx] = lines[idx] + fix.suffix;
        }
        return lines.join("\n");

      case "appendBeforeComment":
        if (lines[idx] !== undefined) {
          const comPos = lines[idx].indexOf("//");
          if (comPos !== -1) {
            const before = lines[idx].slice(0, comPos).trimEnd();
            const after = lines[idx].slice(comPos);
            lines[idx] = `${before}${fix.suffix} ${after}`;
          } else {
            lines[idx] = lines[idx].trimEnd() + fix.suffix;
          }
        }
        return lines.join("\n");

      case "removeLastChar":
        if (lines[idx] !== undefined) {
          const pos = lines[idx].lastIndexOf(fix.char);
          if (pos !== -1) {
            lines[idx] = lines[idx].slice(0, pos) + lines[idx].slice(pos + 1);
          }
        }
        return lines.join("\n");

      case "appendToFile":
        return content.trimEnd() + fix.text;

      case "prependToFile":
        return fix.text + content;

      default:
        return content;
    }
  }

  global.AetherAnalyzer = {
    detectLang,
    analyzeFile,
    applyQuickFix
  };
})(window);
