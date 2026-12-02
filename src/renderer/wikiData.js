/**
 * AetherIDE v1.0.0 — Illustrated Minecraft & Java Wiki + Function Call Helper
 * Studio: Aetherdev.pro
 */
(function (global) {
  "use strict";

  const CALL_SIGNATURES = {
    plugin: [
      { name: "getLogger().info", sig: "getLogger().info(String msg)", ret: "void", insert: `getLogger().info("Сообщение");`, desc: "Выводит информационное сообщение в консоль сервера с префиксом плагина." },
      { name: "getServer().getPluginManager().registerEvents", sig: "registerEvents(Listener listener, Plugin plugin)", ret: "void", insert: `getServer().getPluginManager().registerEvents(new MyListener(this), this);`, desc: "Регистрирует класс-слушатель событий (@EventHandler) на сервере." },
      { name: "getCommand", sig: "getCommand(String name)", ret: "PluginCommand", insert: `getCommand("mycmd").setExecutor(new MyCommand(this));`, desc: "Получает команду из plugin.yml и назначает обработчик CommandExecutor." },
      { name: "saveDefaultConfig", sig: "saveDefaultConfig()", ret: "void", insert: `saveDefaultConfig();`, desc: "Копирует config.yml из resources в папку плагина, если файла ещё нет." },
      { name: "getConfig", sig: "getConfig()", ret: "FileConfiguration", insert: `getConfig().getString("settings.prefix", "[Aether] ");`, desc: "Возвращает объект конфигурации config.yml." },
      { name: "reloadConfig", sig: "reloadConfig()", ret: "void", insert: `reloadConfig();`, desc: "Перечитывает config.yml с диска без перезапуска сервера." }
    ],
    getLogger: [
      { name: "info", sig: "info(String msg)", ret: "void", insert: `info("Плагин успешно загружен!");`, desc: "Сообщение уровня INFO в консоль." },
      { name: "warning", sig: "warning(String msg)", ret: "void", insert: `warning("Проверьте настройки конфига!");`, desc: "Предупреждение жёлтого уровня WARNING." },
      { name: "severe", sig: "severe(String msg)", ret: "void", insert: `severe("Критическая ошибка инициализации!");`, desc: "Критическая ошибка уровня SEVERE." }
    ],
    getServer: [
      { name: "getPluginManager", sig: "getPluginManager()", ret: "PluginManager", insert: `getPluginManager().registerEvents(listener, this);`, desc: "Регистрация событий и проверка других плагинов." },
      { name: "getScheduler", sig: "getScheduler()", ret: "BukkitScheduler", insert: `getScheduler().runTaskLater(this, () -> {}, 20L);`, desc: "Планировщик задач: 20 тиков = 1 секунда." },
      { name: "getOnlinePlayers", sig: "getOnlinePlayers()", ret: "Collection<? extends Player>", insert: `getOnlinePlayers()`, desc: "Список всех игроков онлайн." },
      { name: "getPlayer", sig: "getPlayer(String name)", ret: "Player", insert: `getPlayer("Steve")`, desc: "Поиск онлайн-игрока по нику (может вернуть null)." }
    ],
    player: [
      { name: "sendMessage", sig: "sendMessage(Component | String msg)", ret: "void", insert: `sendMessage("Привет от Aetherdev.pro!");`, desc: "Отправляет сообщение в чат игрока." },
      { name: "hasPermission", sig: "hasPermission(String node)", ret: "boolean", insert: `hasPermission("aether.admin")`, desc: "Проверяет право (permission) у игрока." },
      { name: "getName", sig: "getName()", ret: "String", insert: `getName()`, desc: "Никнейм игрока." },
      { name: "getUniqueId", sig: "getUniqueId()", ret: "UUID", insert: `getUniqueId()`, desc: "Уникальный UUID игрока (рекомендуется для БД)." },
      { name: "getInventory", sig: "getInventory()", ret: "PlayerInventory", insert: `getInventory().addItem(new ItemStack(Material.DIAMOND));`, desc: "Работа с инвентарём игрока." },
      { name: "openInventory", sig: "openInventory(Inventory inv)", ret: "InventoryView", insert: `openInventory(inv);`, desc: "Открывает кастомное GUI меню." },
      { name: "playSound", sig: "playSound(Location loc, Sound sound, float vol, float pitch)", ret: "void", insert: `playSound(player.getLocation(), Sound.ENTITY_EXPERIENCE_ORB_PICKUP, 1.0f, 1.2f);`, desc: "Проигрывает звук игроку." }
    ],
    Bukkit: [
      { name: "createInventory", sig: "Bukkit.createInventory(owner, size, title)", ret: "Inventory", insert: `createInventory(null, 27, "Меню Aether");`, desc: "Создаёт GUI сундук (size кратен 9: 9..54)." },
      { name: "getScheduler", sig: "Bukkit.getScheduler()", ret: "BukkitScheduler", insert: `getScheduler().runTaskAsynchronously(plugin, () -> {});`, desc: "Запуск отложенных и фоновых задач." },
      { name: "getOnlinePlayers", sig: "Bukkit.getOnlinePlayers()", ret: "Collection<? extends Player>", insert: `getOnlinePlayers()`, desc: "Все игроки на сервере." },
      { name: "dispatchCommand", sig: "Bukkit.dispatchCommand(sender, cmd)", ret: "boolean", insert: `dispatchCommand(Bukkit.getConsoleSender(), "say Привет!");`, desc: "Выполнить серверную команду из кода." }
    ],
    config: [
      { name: "getString", sig: "getString(String path, String def)", ret: "String", insert: `getString("settings.prefix", "[Aether] ")`, desc: "Читает строку из YAML с запасным значением." },
      { name: "getInt", sig: "getInt(String path, int def)", ret: "int", insert: `getInt("settings.limit", 10)`, desc: "Читает число из YAML." },
      { name: "getBoolean", sig: "getBoolean(String path, boolean def)", ret: "boolean", insert: `getBoolean("settings.debug", false)`, desc: "Читает флаг true/false." },
      { name: "set", sig: "set(String path, Object value)", ret: "void", insert: `set("settings.enabled", true);`, desc: "Меняет значение в конфиге (затем saveConfig())." }
    ],
    Component: [
      { name: "text", sig: "Component.text(String content, NamedTextColor color)", ret: "TextComponent", insert: `text("Aetherdev.pro", NamedTextColor.AQUA)`, desc: "Создаёт компонент текста Adventure API." },
      { name: "empty", sig: "Component.empty()", ret: "TextComponent", insert: `empty()`, desc: "Пустой компонент для сборки через .append()." }
    ],
    MiniMessage: [
      { name: "miniMessage().deserialize", sig: "MiniMessage.miniMessage().deserialize(String input)", ret: "Component", insert: `miniMessage().deserialize("<gradient:#93c5fd:#5b8def>Aetherdev.pro</gradient>")`, desc: "Преобразует MiniMessage строку (градиенты, HEX, hover) в Component." }
    ],
    event: [
      { name: "getPlayer", sig: "event.getPlayer()", ret: "Player", insert: `getPlayer()`, desc: "Игрок, вызвавший событие." },
      { name: "setCancelled", sig: "event.setCancelled(boolean cancel)", ret: "void", insert: `setCancelled(true);`, desc: "Отменяет действие события." }
    ],
    CompletableFuture: [
      { name: "supplyAsync", sig: "CompletableFuture.supplyAsync(Supplier<T>)", ret: "CompletableFuture<T>", insert: `supplyAsync(() -> loadFromDb())`, desc: "Асинхронная операция (БД / HTTP) без лагов TPS." },
      { name: "runAsync", sig: "CompletableFuture.runAsync(Runnable)", ret: "CompletableFuture<Void>", insert: `runAsync(() -> saveToDb())`, desc: "Фоновая задача без возврата значения." }
    ]
  };

  const WIKI_ARTICLES = [
    {
      id: "java-plugin-lifecycle",
      category: "Paper / Bukkit API",
      level: "Новичок",
      image: "../../assets/wiki/wiki-plugin-core.jpg",
      title: "Основы плагина: JavaPlugin, onEnable и onDisable",
      tags: ["JavaPlugin", "onEnable", "onDisable", "старт", "плагин", "командный блок"],
      summary: "Точка входа любого Minecraft плагина (Paper / Spigot / Purpur). Здесь регистрируются команды, события, конфиги и базы данных.",
      tip: "Не храните тяжёлую логику в конструкторе — всегда инициализируйте модули внутри onEnable().",
      calls: [
        { sig: "saveDefaultConfig()", desc: "Создаёт config.yml в папке plugins/<ИмяПлагина> из ресурсов JAR" },
        { sig: "getLogger().info(String)", desc: "Пишет сообщение в консоль с именем плагина вместо System.out" },
        { sig: "getServer().getPluginManager().registerEvents(l, this)", desc: "Активирует класс-слушатель событий" },
        { sig: "getCommand(\"name\").setExecutor(exec)", desc: "Привязывает команду из plugin.yml к вашему Java-классу" }
      ],
      code: `public final class AetherPlugin extends JavaPlugin {
    @Override
    public void onEnable() {
        saveDefaultConfig();
        getServer().getPluginManager().registerEvents(new JoinListener(this), this);
        getLogger().info("Плагин успешно запущен!");
    }

    @Override
    public void onDisable() {
        getLogger().info("Плагин корректно остановлен.");
    }
}`
    },
    {
      id: "commands-tab",
      category: "Paper / Bukkit API",
      level: "Новичок",
      image: "../../assets/wiki/wiki-plugin-core.jpg",
      title: "Команды игрока: CommandExecutor и TabCompleter",
      tags: ["command", "onCommand", "TabCompleter", "args", "permission", "команды"],
      summary: "Создание удобных команд с проверкой прав, подкомандами (/aether reload) и красивым автодополнением по клавише Tab.",
      tip: "Каждую команду обязательно нужно зарегистрировать в src/main/resources/plugin.yml, иначе getCommand() вернёт null!",
      calls: [
        { sig: "sender instanceof Player player", desc: "Безопасная проверка, что команду ввёл игрок, а не консоль (Java 16+)" },
        { sig: "sender.hasPermission(\"node\")", desc: "Проверка прав (LuckPerms / OP)" },
        { sig: "onTabComplete(..., String[] args)", desc: "Возвращает список подсказок для текущего аргумента" }
      ],
      code: `public class AetherCommand implements CommandExecutor, TabCompleter {
    @Override
    public boolean onCommand(CommandSender sender, Command cmd, String label, String[] args) {
        if (!sender.hasPermission("aether.admin")) {
            sender.sendMessage("У вас нет прав!");
            return true;
        }
        if (args.length > 0 && args[0].equalsIgnoreCase("reload")) {
            sender.sendMessage("Конфигурация перезагружена!");
            return true;
        }
        sender.sendMessage("Использование: /" + label + " <reload|info>");
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender s, Command c, String a, String[] args) {
        return args.length == 1 ? List.of("reload", "info") : List.of();
    }
}`
    },
    {
      id: "events-listener",
      category: "Paper / Bukkit API",
      level: "Новичок",
      image: "../../assets/wiki/wiki-events-combat.jpg",
      title: "События Minecraft: @EventHandler, приоритеты и отмена",
      tags: ["event", "listener", "PlayerJoinEvent", "BlockBreakEvent", "cancel", "события"],
      summary: "Реакция на вход игроков, разрушение блоков, урон, клики в меню и перемещение через порталы с помощью Listener.",
      tip: "Используйте ignoreCancelled = true, чтобы не обрабатывать события, которые уже отменил WorldGuard или другой плагин.",
      calls: [
        { sig: "@EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)", desc: "Задаёт порядок вызова вашего обработчика" },
        { sig: "event.getPlayer()", desc: "Возвращает игрока, связанного с событием" },
        { sig: "event.setCancelled(true)", desc: "Запрещает действие (например, не даёт сломать блок или забрать предмет)" }
      ],
      code: `public class GuardListener implements Listener {
    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onBlockBreak(BlockBreakEvent event) {
        Player player = event.getPlayer();
        if (event.getBlock().getType() == Material.BEDROCK && !player.isOp()) {
            event.setCancelled(true);
            player.sendMessage("Этот блок защищён AetherGuard!");
        }
    }
}`
    },
    {
      id: "scheduler-async",
      category: "Paper / Bukkit API",
      level: "Средний",
      image: "../../assets/wiki/wiki-events-combat.jpg",
      title: "Таймеры и асинхронность (BukkitScheduler, 20 тиков = 1 сек)",
      tags: ["scheduler", "async", "timer", "runTaskLater", "tps", "тики"],
      summary: "Как делать задержки, таймеры и фоновые запросы в базу данных без просадки TPS и фризов сервера.",
      tip: "Никогда не вызывайте Thread.sleep() и не меняйте блоки/сущности из асинхронного потока — возвращайтесь в Sync через runTask()!",
      calls: [
        { sig: "runTaskLater(plugin, () -> {}, 60L)", desc: "Выполнить код через 3 секунды (60 тиков)" },
        { sig: "runTaskTimer(plugin, () -> {}, 0L, 20L)", desc: "Повторять каждую секунду" },
        { sig: "runTaskAsynchronously(plugin, () -> {})", desc: "Выполнить БД / HTTP запрос в отдельном потоке" }
      ],
      code: `// Отложенное действие через 3 секунды (60 тиков)
Bukkit.getScheduler().runTaskLater(plugin, () -> {
    player.sendMessage("Телепортация выполнена!");
}, 60L);

// Асинхронная загрузка + безопасный возврат в главный поток
Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
    int coins = database.fetchCoins(player.getUniqueId());
    Bukkit.getScheduler().runTask(plugin, () -> {
        player.sendMessage("Ваши монеты: " + coins);
    });
});`
    },
    {
      id: "items-gui",
      category: "Paper / Bukkit API",
      level: "Средний",
      image: "../../assets/wiki/wiki-gui-items.jpg",
      title: "Кастомные предметы (ItemStack) и сундук-меню (GUI)",
      tags: ["ItemStack", "ItemMeta", "Inventory", "GUI", "Material", "сундук", "меню"],
      summary: "Создание зачарованных предметов с лором, защита меню от кражи предметов через InventoryClickEvent и красивая раскладка слотов.",
      tip: "Попробуйте встроенный «Дизайнер GUI» во вкладке Утилиты слева — он сам сгенерирует Java-код меню по кликам!",
      calls: [
        { sig: "new ItemStack(Material.DIAMOND_SWORD, 1)", desc: "Создаёт стак предметов нужного материала" },
        { sig: "meta.setDisplayName(...) / meta.setLore(...)", desc: "Задаёт имя и строки описания предмета" },
        { sig: "Bukkit.createInventory(null, 27, title)", desc: "Создаёт меню на 3 ряда (27 слотов) или 6 рядов (54 слота)" }
      ],
      code: `Inventory gui = Bukkit.createInventory(null, 27, "Меню Aetherdev");

ItemStack sword = new ItemStack(Material.DIAMOND_SWORD);
ItemMeta meta = sword.getItemMeta();
if (meta != null) {
    meta.setDisplayName("Ледяной Клинок");
    meta.setLore(List.of("Редкость: Мифическая", "Студия: Aetherdev.pro"));
    sword.setItemMeta(meta);
}
gui.setItem(13, sword);
player.openInventory(gui);`
    },
    {
      id: "adventure-minimessage",
      category: "Paper / Bukkit API",
      level: "Средний",
      image: "../../assets/wiki/wiki-gui-items.jpg",
      title: "Adventure & MiniMessage: градиенты, HEX-цвета и клики",
      tags: ["MiniMessage", "Component", "gradient", "hex", "цвета", "ChatColor"],
      summary: "Современный стандарт красивого текста в Paper 1.21+ вместо старого ChatColor. Поддерживает плавные градиенты, hover-подсказки и кликабельные команды.",
      tip: "В разделе «Утилиты» есть живой конструктор градиентов MiniMessage с мгновенным превью!",
      calls: [
        { sig: "MiniMessage.miniMessage().deserialize(str)", desc: "Парсит теги <gradient>, <bold>, <click>, <hover>" },
        { sig: "Component.text(\"Текст\", NamedTextColor.AQUA)", desc: "Простой цветной текст без парсера" },
        { sig: "player.sendActionBar(component)", desc: "Показывает текст над хотбаром игрока" }
      ],
      code: `import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.minimessage.MiniMessage;

Component banner = MiniMessage.miniMessage().deserialize(
    "<gradient:#e2e8f0:#5b8def><bold>Aetherdev.pro</bold></gradient> " +
    "<gray>» <click:run_command:'/menu'><hover:show_text:'Открыть меню'>[Нажми]</hover></click>"
);
player.sendMessage(banner);`
    },
    {
      id: "java-collections-streams",
      category: "Java Core",
      level: "Новичок",
      image: "../../assets/wiki/wiki-java-build.jpg",
      title: "Java Core: Коллекции (List, Map, Set) и Stream API",
      tags: ["List", "Map", "HashMap", "ConcurrentHashMap", "Stream", "UUID"],
      summary: "Фундамент любого Java-разработчика: как хранить данные игроков по UUID, фильтровать списки онлайн-игроков и избегать ConcurrentModificationException.",
      tip: "Всегда используйте UUID как ключ Map<UUID, ...>, а если к карте обращается асинхронный поток — берите ConcurrentHashMap.",
      calls: [
        { sig: "Map<UUID, Integer> map = new ConcurrentHashMap<>()", desc: "Потокобезопасная таблица ключ → значение" },
        { sig: "map.getOrDefault(uuid, 0)", desc: "Безопасное чтение без риска получить null" },
        { sig: "list.stream().filter(...).map(...).toList()", desc: "Чистая фильтрация и преобразование коллекций" }
      ],
      code: `Map<UUID, Integer> scores = new ConcurrentHashMap<>();
scores.put(player.getUniqueId(), 250);

List<String> vipNames = Bukkit.getOnlinePlayers().stream()
    .filter(p -> p.hasPermission("aether.vip"))
    .map(Player::getName)
    .toList();`
    },
    {
      id: "java-modern-17-25",
      category: "Java Core",
      level: "Про",
      image: "../../assets/wiki/wiki-java-build.jpg",
      title: "Современная Java 17–25: record, switch, Optional, Future",
      tags: ["record", "var", "switch", "Java 21", "Java 25", "Optional", "CompletableFuture"],
      summary: "Фичи современных версий Java (JDK 17, 21, 25), которые делают код плагинов в 2 раза короче, безопаснее и быстрее.",
      tip: "AetherIDE автоматически определяет все установленные у вас JDK (17 / 21 / 25) и подставляет их в pom.xml и build.gradle.",
      calls: [
        { sig: "public record UserData(UUID id, int level) {}", desc: "Неизменяемый класс данных в одну строку" },
        { sig: "Optional.ofNullable(x).orElse(def)", desc: "Элегантная защита от NullPointerException" },
        { sig: "CompletableFuture.supplyAsync(() -> ...)", desc: "Цепочки асинхронных вычислений" }
      ],
      code: `public record PlayerCard(UUID id, String rank, int coins) {}

String badge = switch (card.rank()) {
    case "OWNER" -> "Владелец Aetherdev";
    case "DEV"   -> "Разработчик";
    default      -> "Игрок";
};

CompletableFuture.supplyAsync(() -> loadCard(uuid))
    .thenAccept(loaded -> getLogger().info("Загружен: " + loaded.rank()));`
    },
    {
      id: "build-configs-guide",
      category: "Сборка и Velocity",
      level: "Новичок",
      image: "../../assets/wiki/wiki-java-build.jpg",
      title: "Сборка плагина: Maven (pom.xml), Gradle и Velocity",
      tags: ["pom.xml", "settings.gradle", "build.gradle", "plugin.yml", "Velocity", "Maven", "Gradle"],
      summary: "Как правильно настроить зависимости Paper / Spigot / Velocity, указать версию Java toolchain и не ловить ошибки версии байткода.",
      tip: "Используйте «Мастер создания плагина» (+ Плагин вверху) — он создаст готовый проект сразу в C:\\Program Files\\AetherIDE\\Projects.",
      calls: [
        { sig: "settings.gradle → rootProject.name = 'MyPlugin'", desc: "Задаёт имя собираемого JAR-файла в Gradle" },
        { sig: "java.toolchain.languageVersion = JavaLanguageVersion.of(21)", desc: "Фиксирует версию JDK для компиляции" },
        { sig: "@Plugin(id = \"myproxy\", name = \"MyProxy\", version = \"1.0.0\")", desc: "Аннотация главного класса в Velocity Proxy" }
      ],
      code: `// build.gradle (Paper 1.21.4 + Java 21)
plugins {
    id 'java'
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
    maven { url = 'https://repo.papermc.io/repository/maven-public/' }
}

dependencies {
    compileOnly 'io.papermc.paper:paper-api:1.21.4-R0.1-SNAPSHOT'
}`
    }
  ];

  global.AetherWiki = {
    CALL_SIGNATURES,
    WIKI_ARTICLES
  };
})(window);
