/**
 * AetherIDE v1.2.0 — Contextual Line Mentor, Event Generator & Code Formatter
 * Adapts assistance depth to user's Java skill level (beginner / intermediate / pro)
 */
(function (global) {
  "use strict";

  // Contextual line hints for Beginner / Intermediate developers (never writes whole plugin — explains calls!)
  const LINE_MENTOR_RULES = [
    {
      pattern: /\bextends\s+JavaPlugin\b/,
      title: "Главный класс плагина (JavaPlugin)",
      text: "Каждый Bukkit/Paper плагин наследует JavaPlugin — именно этот класс прописывается в plugin.yml в поле main:.",
      wikiId: "java-plugin-lifecycle"
    },
    {
      pattern: /\bvoid\s+onEnable\s*\(/,
      title: "Метод onEnable() — запуск плагина",
      text: "Вызывается сервером один раз при включении плагина. Здесь регистрируют команды, события и загружают config.yml.",
      wikiId: "java-plugin-lifecycle"
    },
    {
      pattern: /\bvoid\s+onDisable\s*\(/,
      title: "Метод onDisable() — выключение",
      text: "Вызывается при остановке сервера или выгрузке плагина. Здесь закрывают соединения с БД и сохраняют данные.",
      wikiId: "java-plugin-lifecycle"
    },
    {
      pattern: /registerEvents\s*\(/,
      title: "Регистрация слушателя событий",
      text: "registerEvents(Listener, Plugin) подключает ваш класс с @EventHandler к серверу. Второй аргумент — ссылка на главный класс (this).",
      wikiId: "events-listener"
    },
    {
      pattern: /@EventHandler/,
      title: "Аннотация @EventHandler",
      text: "Помечает метод как обработчик события Minecraft. Метод должен быть public void и принимать ровно 1 аргумент (например, PlayerJoinEvent).",
      wikiId: "events-listener"
    },
    {
      pattern: /getLogger\(\)/,
      title: "Логгер плагина getLogger()",
      text: "Безопасный вывод в консоль сервера: info() — обычное сообщение, warning() — жёлтое предупреждение, severe() — ошибка.",
      wikiId: "java-plugin-lifecycle"
    },
    {
      pattern: /CommandExecutor|onCommand\s*\(/,
      title: "Обработчик команды (onCommand)",
      text: "sender — кто ввёл команду (Player или консоль), args — массив слов после команды. Верните true, если команда обработана.",
      wikiId: "commands-tab"
    },
    {
      pattern: /BukkitScheduler|runTask/,
      title: "Планировщик задач (BukkitScheduler)",
      text: "20 тиков = 1 секунда. Используйте runTaskAsynchronously для БД/сети, а runTask — для изменений мира и игроков.",
      wikiId: "scheduler-async"
    },
    {
      pattern: /ItemStack|ItemMeta|createInventory/,
      title: "Предметы и GUI-инвентари",
      text: "После изменения ItemMeta обязательно вызовите item.setItemMeta(meta), иначе имя и описание предмета не применятся!",
      wikiId: "items-gui"
    },
    {
      pattern: /MiniMessage|Component\./,
      title: "Adventure & MiniMessage",
      text: "Современное форматирование текста Paper 1.21+: поддерживает <gradient:#hex:#hex>, <bold>, <hover> и <click>.",
      wikiId: "adventure-minimessage"
    },
    {
      pattern: /CompletableFuture/,
      title: "Асинхронные операции (CompletableFuture)",
      text: "supplyAsync() вычисляет результат в фоновом потоке, а thenAccept() обрабатывает его после завершения без фризов TPS.",
      wikiId: "java-modern-17-25"
    },
    {
      pattern: /maven\.compiler\.(source|target)|JavaLanguageVersion/,
      title: "Версия Java для сборки",
      text: "Указывает, под какую версию JDK компилируется плагин. Для Paper 1.21+ рекомендуется Java 21 или Java 25.",
      wikiId: "build-configs-guide"
    },
    {
      pattern: /^api-version\s*:/,
      title: "Поле api-version в plugin.yml",
      text: "Сообщает серверу минимальную версию API (например, \"1.21\"). Без него сервер включает медленный режим совместимости 1.12.",
      wikiId: "build-configs-guide"
    }
  ];

  // Popular Minecraft Events for 1-click @EventHandler insertion
  const MINECRAFT_EVENTS = [
    {
      id: "PlayerJoinEvent",
      label: "PlayerJoinEvent",
      desc: "Игрок зашёл на сервер",
      code: `@EventHandler\npublic void onPlayerJoin(PlayerJoinEvent event) {\n    var player = event.getPlayer();\n    player.sendMessage("Добро пожаловать, " + player.getName() + "!");\n}`
    },
    {
      id: "PlayerQuitEvent",
      label: "PlayerQuitEvent",
      desc: "Игрок вышел с сервера",
      code: `@EventHandler\npublic void onPlayerQuit(PlayerQuitEvent event) {\n    getLogger().info("Игрок вышел: " + event.getPlayer().getName());\n}`
    },
    {
      id: "BlockBreakEvent",
      label: "BlockBreakEvent",
      desc: "Игрок сломал блок (можно отменить)",
      code: `@EventHandler(ignoreCancelled = true)\npublic void onBlockBreak(BlockBreakEvent event) {\n    if (event.getBlock().getType() == Material.DIAMOND_ORE) {\n        event.getPlayer().sendMessage("Вы нашли алмазную руду!");\n    }\n}`
    },
    {
      id: "InventoryClickEvent",
      label: "InventoryClickEvent",
      desc: "Клик по слоту в GUI-меню",
      code: `@EventHandler\npublic void onInventoryClick(InventoryClickEvent event) {\n    if (!event.getView().getTitle().contains("Меню")) return;\n    event.setCancelled(true);\n    int slot = event.getRawSlot();\n}`
    },
    {
      id: "PlayerInteractEvent",
      label: "PlayerInteractEvent",
      desc: "ПКМ / ЛКМ предметом или по блоку",
      code: `@EventHandler\npublic void onInteract(PlayerInteractEvent event) {\n    if (event.getItem() == null) return;\n    if (event.getItem().getType() == Material.NETHER_STAR) {\n        event.getPlayer().sendMessage("Активирован артефакт!");\n    }\n}`
    },
    {
      id: "EntityDamageByEntityEvent",
      label: "EntityDamageByEntityEvent",
      desc: "PvP / урон от сущности",
      code: `@EventHandler(ignoreCancelled = true)\npublic void onDamage(EntityDamageByEntityEvent event) {\n    if (event.getDamager() instanceof Player attacker && event.getEntity() instanceof Player victim) {\n        // Обработка PvP удара\n    }\n}`
    }
  ];

  function getLineMentor(lineText, skillLevel) {
    if (skillLevel === "pro") return null;
    const trimmed = String(lineText || "").trim();
    if (!trimmed) return null;
    for (const rule of LINE_MENTOR_RULES) {
      if (rule.pattern.test(trimmed)) {
        return rule;
      }
    }
    return null;
  }

  // Clean lightweight multi-language auto-formatter (Java, Kotlin, Gradle, JS, JSON)
  function formatCode(content, lang) {
    const raw = String(content || "");
    if (lang === "json") {
      try {
        return JSON.stringify(JSON.parse(raw), null, 2) + "\n";
      } catch {
        return raw;
      }
    }

    if (["java", "kotlin", "gradle", "js"].includes(lang)) {
      const lines = raw.replace(/\r\n/g, "\n").split("\n");
      let indent = 0;
      const out = [];
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          out.push("");
          continue;
        }
        if (/^[}\])]/.test(trimmed)) {
          indent = Math.max(0, indent - 1);
        }
        out.push("    ".repeat(indent) + trimmed);
        const noStr = trimmed.replace(/\/\/.*$/, "").replace(/"[^"]*"|'[^']*'/g, "");
        const opens = (noStr.match(/[{([]/g) || []).length;
        const closes = (noStr.match(/[})\]]/g) || []).length;
        if (opens > closes) {
          indent += opens - closes;
        } else if (closes > opens && !/^[}\])]/.test(trimmed)) {
          indent = Math.max(0, indent - (closes - opens));
        }
      }
      return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
    }

    return raw;
  }

  global.AetherAssist = {
    getLineMentor,
    formatCode,
    MINECRAFT_EVENTS
  };
})(window);
