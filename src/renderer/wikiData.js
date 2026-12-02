/**
 * AetherIDE — Built-in Java & Plugin API Wiki + Function Call Helper Database
 * Studio: Aetherdev.pro
 */
(function (global) {
  "use strict";

  // Context-aware Function Call Helper suggestions (triggered by "." or Ctrl+Space)
  const CALL_SIGNATURES = {
    // General / Plugin methods (this. or empty context)
    plugin: [
      {
        name: "getLogger().info",
        sig: "getLogger().info(String msg)",
        ret: "void",
        insert: `getLogger().info("Сообщение");`,
        desc: "Выводит информационное сообщение в консоль сервера с префиксом плагина."
      },
      {
        name: "getServer().getPluginManager().registerEvents",
        sig: "registerEvents(Listener listener, Plugin plugin)",
        ret: "void",
        insert: `getServer().getPluginManager().registerEvents(new MyListener(this), this);`,
        desc: "Регистрирует класс-слушатель событий (@EventHandler) на сервере."
      },
      {
        name: "getCommand",
        sig: "getCommand(String name)",
        ret: "PluginCommand",
        insert: `getCommand("mycmd").setExecutor(new MyCommand(this));`,
        desc: "Получает команду из plugin.yml для назначения обработчика CommandExecutor."
      },
      {
        name: "saveDefaultConfig",
        sig: "saveDefaultConfig()",
        ret: "void",
        insert: `saveDefaultConfig();`,
        desc: "Копирует config.yml из resources в папку плагина, если файла ещё нет."
      },
      {
        name: "getConfig",
        sig: "getConfig()",
        ret: "FileConfiguration",
        insert: `getConfig().getString("settings.prefix", "[Aether] ");`,
        desc: "Возвращает объект конфигурации config.yml для чтения настроек."
      },
      {
        name: "reloadConfig",
        sig: "reloadConfig()",
        ret: "void",
        insert: `reloadConfig();`,
        desc: "Перечитывает файл config.yml с диска без перезапуска сервера."
      }
    ],

    getLogger: [
      { name: "info", sig: "info(String msg)", ret: "void", insert: `info("Плагин готов!");`, desc: "Обычное сообщение уровня INFO в консоль." },
      { name: "warning", sig: "warning(String msg)", ret: "void", insert: `warning("Внимание: проверьте конфиг!");`, desc: "Предупреждение жёлтого уровня WARNING." },
      { name: "severe", sig: "severe(String msg)", ret: "void", insert: `severe("Критическая ошибка загрузки!");`, desc: "Сообщение об ошибке уровня SEVERE." }
    ],

    getServer: [
      { name: "getPluginManager", sig: "getPluginManager()", ret: "PluginManager", insert: `getPluginManager().registerEvents(listener, this);`, desc: "Менеджер плагинов и регистрации событий." },
      { name: "getScheduler", sig: "getScheduler()", ret: "BukkitScheduler", insert: `getScheduler().runTaskLater(this, () -> {}, 20L);`, desc: "Планировщик отложенных, повторяющихся и асинхронных задач (20 тиков = 1 сек)." },
      { name: "getOnlinePlayers", sig: "getOnlinePlayers()", ret: "Collection<? extends Player>", insert: `getOnlinePlayers()`, desc: "Возвращает коллекцию всех игроков онлайн." },
      { name: "getPlayer", sig: "getPlayer(String name)", ret: "Player", insert: `getPlayer("Notch")`, desc: "Ищет онлайн-игрока по нику (может вернуть null)." }
    ],

    player: [
      { name: "sendMessage", sig: "sendMessage(Component | String message)", ret: "void", insert: `sendMessage("Привет от Aetherdev!");`, desc: "Отправляет сообщение в чат игроку." },
      { name: "hasPermission", sig: "hasPermission(String node)", ret: "boolean", insert: `hasPermission("aether.admin")`, desc: "Проверяет наличие права (permission) у игрока." },
      { name: "getName", sig: "getName()", ret: "String", insert: `getName()`, desc: "Возвращает игровой ник игрока." },
      { name: "getUniqueId", sig: "getUniqueId()", ret: "UUID", insert: `getUniqueId()`, desc: "Возвращает уникальный UUID игрока (надёжно для баз данных)." },
      { name: "getInventory", sig: "getInventory()", ret: "PlayerInventory", insert: `getInventory().addItem(new ItemStack(Material.DIAMOND));`, desc: "Доступ к инвентарю игрока (выдача/проверка предметов)." },
      { name: "openInventory", sig: "openInventory(Inventory inv)", ret: "InventoryView", insert: `openInventory(inv);`, desc: "Открывает игроку кастомное GUI меню." },
      { name: "playSound", sig: "playSound(Location loc, Sound sound, float vol, float pitch)", ret: "void", insert: `playSound(player.getLocation(), Sound.ENTITY_EXPERIENCE_ORB_PICKUP, 1.0f, 1.2f);`, desc: "Проигрывает звук в позиции игрока." },
      { name: "teleport", sig: "teleport(Location location)", ret: "boolean", insert: `teleport(targetLocation);`, desc: "Телепортирует игрока в указанные координаты." }
    ],

    Bukkit: [
      { name: "createInventory", sig: "Bukkit.createInventory(InventoryHolder owner, int size, String title)", ret: "Inventory", insert: `createInventory(null, 27, "Меню Aether");`, desc: "Создаёт сундук-меню (size кратен 9: 9, 18, 27, 36, 45, 54)." },
      { name: "getScheduler", sig: "Bukkit.getScheduler()", ret: "BukkitScheduler", insert: `getScheduler().runTaskAsynchronously(plugin, () -> {});`, desc: "Запуск задач в основном или асинхронном потоке." },
      { name: "getOnlinePlayers", sig: "Bukkit.getOnlinePlayers()", ret: "Collection<? extends Player>", insert: `getOnlinePlayers()`, desc: "Список всех текущих игроков на сервере." },
      { name: "dispatchCommand", sig: "Bukkit.dispatchCommand(CommandSender sender, String cmd)", ret: "boolean", insert: `dispatchCommand(Bukkit.getConsoleSender(), "say Привет!");`, desc: "Выполняет команду от имени консоли или игрока." }
    ],

    config: [
      { name: "getString", sig: "getString(String path, String def)", ret: "String", insert: `getString("settings.prefix", "[Aether] ")`, desc: "Читает строку из YAML с запасным значением по умолчанию." },
      { name: "getInt", sig: "getInt(String path, int def)", ret: "int", insert: `getInt("settings.max-players", 20)`, desc: "Читает целое число из YAML." },
      { name: "getBoolean", sig: "getBoolean(String path, boolean def)", ret: "boolean", insert: `getBoolean("settings.debug", false)`, desc: "Читает логическое значение true/false." },
      { name: "getStringList", sig: "getStringList(String path)", ret: "List<String>", insert: `getStringList("messages.lines")`, desc: "Читает список строк из YAML." },
      { name: "set", sig: "set(String path, Object value)", ret: "void", insert: `set("settings.enabled", true);`, desc: "Устанавливает новое значение (после нужно вызвать saveConfig())." }
    ],

    Component: [
      { name: "text", sig: "Component.text(String content, NamedTextColor color)", ret: "TextComponent", insert: `text("Aetherdev.pro", NamedTextColor.AQUA)`, desc: "Создаёт текстовый компонент Adventure API." },
      { name: "empty", sig: "Component.empty()", ret: "TextComponent", insert: `empty()`, desc: "Пустой компонент для склейки через .append(...)." }
    ],

    MiniMessage: [
      { name: "miniMessage().deserialize", sig: "MiniMessage.miniMessage().deserialize(String input)", ret: "Component", insert: `miniMessage().deserialize("<gradient:#93c5fd:#5b8def>Aetherdev.pro</gradient>")`, desc: "Парсит строку с тегами градиентов, HEX и кликов в Component." }
    ],

    event: [
      { name: "getPlayer", sig: "event.getPlayer()", ret: "Player", insert: `getPlayer()`, desc: "Игрок, вызвавший событие." },
      { name: "setCancelled", sig: "event.setCancelled(boolean cancel)", ret: "void", insert: `setCancelled(true);`, desc: "Отменяет действие события (если событие реализует Cancellable)." },
      { name: "isCancelled", sig: "event.isCancelled()", ret: "boolean", insert: `isCancelled()`, desc: "Проверяет, было ли событие уже отменено другим плагином." }
    ],

    CompletableFuture: [
      { name: "supplyAsync", sig: "CompletableFuture.supplyAsync(Supplier<T> supplier)", ret: "CompletableFuture<T>", insert: `supplyAsync(() -> loadDataFromDb())`, desc: "Выполняет тяжёлую задачу (БД/HTTP) асинхронно без лагов TPS." },
      { name: "runAsync", sig: "CompletableFuture.runAsync(Runnable task)", ret: "CompletableFuture<Void>", insert: `runAsync(() -> saveData())`, desc: "Запускает фоновую задачу без возвращаемого значения." },
      { name: "completedFuture", sig: "CompletableFuture.completedFuture(T value)", ret: "CompletableFuture<T>", insert: `completedFuture(true)`, desc: "Возвращает мгновенно завершённый Future." }
    ]
  };

  // Built-in searchable Wiki in Russian
  const WIKI_ARTICLES = [
    {
      id: "java-plugin-lifecycle",
      category: "Paper / Bukkit API",
      title: "JavaPlugin: onEnable и onDisable",
      tags: ["JavaPlugin", "onEnable", "onDisable", "старт", "плагин"],
      summary: "Базовый класс любого Bukkit/Spigot/Paper плагина. Метод onEnable() вызывается при включении сервера, onDisable() — при выключении.",
      calls: [
        "saveDefaultConfig() — копирует config.yml из resources",
        "getLogger().info(msg) — безопасный вывод в консоль",
        "getServer().getPluginManager().registerEvents(listener, this) — регистрация событий",
        "getCommand(\"name\").setExecutor(exec) — привязка команды"
      ],
      code: `public final class MyPlugin extends JavaPlugin {
    @Override
    public void onEnable() {
        saveDefaultConfig();
        getLogger().info("Плагин запущен!");
    }

    @Override
    public void onDisable() {
        getLogger().info("Плагин остановлен.");
    }
}`
    },
    {
      id: "events-listener",
      category: "Paper / Bukkit API",
      title: "События (@EventHandler и Listener)",
      tags: ["event", "listener", "PlayerJoinEvent", "EventPriority", "cancel"],
      summary: "Чтобы реагировать на действия игроков (вход, ломание блока, клик в меню), создайте класс с implements Listener и пометьте методы аннотацией @EventHandler.",
      calls: [
        "@EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)",
        "event.getPlayer() — получить игрока",
        "event.setCancelled(true) — отменить событие"
      ],
      code: `public class JoinListener implements Listener {
    @EventHandler(priority = EventPriority.NORMAL)
    public void onJoin(PlayerJoinEvent event) {
        Player player = event.getPlayer();
        player.sendMessage("Добро пожаловать, " + player.getName() + "!");
    }
}`
    },
    {
      id: "commands-tab",
      category: "Paper / Bukkit API",
      title: "Команды (CommandExecutor + TabCompleter)",
      tags: ["command", "onCommand", "TabCompleter", "args", "permission"],
      summary: "Реализуйте CommandExecutor для обработки команды и TabCompleter для подсказок аргументов по кнопке Tab. Не забудьте прописать команду в plugin.yml!",
      calls: [
        "sender instanceof Player player — проверка, что вызвал игрок",
        "sender.hasPermission(\"node\") — проверка прав",
        "args.length и args[0] — аргументы команды"
      ],
      code: `public class AetherCmd implements CommandExecutor, TabCompleter {
    @Override
    public boolean onCommand(CommandSender sender, Command cmd, String label, String[] args) {
        if (!sender.hasPermission("aether.use")) {
            sender.sendMessage("Нет прав!");
            return true;
        }
        sender.sendMessage("Команда выполнена!");
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender s, Command c, String a, String[] args) {
        return args.length == 1 ? List.of("reload", "help") : List.of();
    }
}`
    },
    {
      id: "scheduler-async",
      category: "Paper / Bukkit API",
      title: "Планировщик задач (BukkitScheduler: Sync и Async)",
      tags: ["scheduler", "async", "timer", "runTaskLater", "tps", "тики"],
      summary: "Никогда не используйте Thread.sleep() в плагинах! Для задержек и таймеров используйте BukkitScheduler. 20 тиков = 1 секунда. Работу с БД/HTTP делайте Async, а работу с миром/игроками — Sync.",
      calls: [
        "runTaskLater(plugin, () -> {}, 20L) — выполнить через 1 секунду",
        "runTaskTimer(plugin, () -> {}, 0L, 100L) — повторять каждые 5 секунд",
        "runTaskAsynchronously(plugin, () -> {}) — выполнить в фоновом потоке"
      ],
      code: `// Через 3 секунды (60 тиков) отправить сообщение
Bukkit.getScheduler().runTaskLater(plugin, () -> {
    player.sendMessage("Прошло 3 секунды!");
}, 60L);

// Фоновая задача (например, запрос в БД)
Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
    // тяжёлая операция вне главного потока
});`
    },
    {
      id: "adventure-minimessage",
      category: "Paper / Bukkit API",
      title: "Adventure & MiniMessage (Градиенты, HEX, Клики)",
      tags: ["MiniMessage", "Component", "gradient", "hex", "цвета", "ChatColor"],
      summary: "Современный способ оформления текста в Paper 1.21+ вместо устаревшего ChatColor. Поддерживает градиенты, HEX-цвета, наведение (hover) и клики по тексту.",
      calls: [
        "MiniMessage.miniMessage().deserialize(\"<gradient:#93c5fd:#5b8def>Текст</gradient>\")",
        "player.sendMessage(component)",
        "Component.text(\"Привет\", NamedTextColor.AQUA)"
      ],
      code: `import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.minimessage.MiniMessage;

Component msg = MiniMessage.miniMessage().deserialize(
    "<gradient:#e2e8f0:#5b8def><bold>Aetherdev.pro</bold></gradient> <gray>» Готово!"
);
player.sendMessage(msg);`
    },
    {
      id: "items-gui",
      category: "Paper / Bukkit API",
      title: "Предметы (ItemStack) и GUI-меню",
      tags: ["ItemStack", "ItemMeta", "Inventory", "GUI", "Material"],
      summary: "Создание кастомных предметов с именем, описанием (lore) и отображение их в меню Inventory.",
      calls: [
        "new ItemStack(Material.DIAMOND, 1) — создать предмет",
        "item.getItemMeta() / item.setItemMeta(meta) — изменить имя и лор",
        "Bukkit.createInventory(null, 27, title) — меню на 3 строки (27 слотов)"
      ],
      code: `ItemStack item = new ItemStack(Material.DIAMOND_SWORD);
ItemMeta meta = item.getItemMeta();
if (meta != null) {
    meta.setDisplayName("Клинок Эфира");
    meta.setLore(List.of("Редкость: Легендарная", "Студия: Aetherdev.pro"));
    item.setItemMeta(meta);
}
player.getInventory().addItem(item);`
    },
    {
      id: "java-collections-streams",
      category: "Java Core",
      title: "Коллекции (List, Map, Set) и Stream API",
      tags: ["List", "Map", "HashMap", "Set", "Stream", "filter", "UUID"],
      summary: "Для хранения данных игроков используйте Map<UUID, Data> (или ConcurrentHashMap для асинхронного доступа), а не никнеймы — UUID не меняется при смене ника.",
      calls: [
        "Map<UUID, Integer> balances = new ConcurrentHashMap<>();",
        "balances.getOrDefault(uuid, 0) — безопасно получить значение",
        "list.stream().filter(...).map(...).toList() — фильтрация (Java 16+)"
      ],
      code: `Map<UUID, Integer> points = new ConcurrentHashMap<>();
points.put(player.getUniqueId(), 100);

List<String> onlineAdmins = Bukkit.getOnlinePlayers().stream()
    .filter(p -> p.hasPermission("aether.admin"))
    .map(Player::getName)
    .toList();`
    },
    {
      id: "java-modern-17-25",
      category: "Java Core",
      title: "Современная Java 17–25: record, var, switch",
      tags: ["record", "var", "switch", "Java 21", "Java 25", "Optional"],
      summary: "Современные фичи Java делают код плагина короче и чище: record заменяет длинные DTO-классы, новый switch возвращает значение без break.",
      calls: [
        "public record PlayerStats(UUID id, int kills, double balance) {}",
        "var pm = getServer().getPluginManager(); — вывод типа компилятором",
        "Optional.ofNullable(value).orElse(defaultVal) — защита от NullPointerException"
      ],
      code: `public record PlayerProfile(UUID id, String rank, int level) {}

String title = switch (profile.rank()) {
    case "ADMIN" -> "Администратор";
    case "VIP" -> "Привилегия VIP";
    default -> "Игрок";
};`
    },
    {
      id: "java-async-future",
      category: "Java Core",
      title: "Асинхронность: CompletableFuture",
      tags: ["CompletableFuture", "supplyAsync", "thenAccept", "БД", "SQL"],
      summary: "Идеально для работы с MySQL/SQLite и HTTP API без просадок TPS: вычисляем в фоне, а результат возвращаем в главный поток сервера.",
      calls: [
        "CompletableFuture.supplyAsync(() -> queryDb())",
        ".thenAccept(result -> ...)",
        ".exceptionally(ex -> { logger.severe(ex.getMessage()); return null; })"
      ],
      code: `CompletableFuture.supplyAsync(() -> loadBalanceFromDb(uuid))
    .thenAccept(balance -> Bukkit.getScheduler().runTask(plugin, () -> {
        player.sendMessage("Ваш баланс: " + balance);
    }));`
    },
    {
      id: "velocity-basics",
      category: "Velocity Proxy",
      title: "Плагин для Velocity 3.4",
      tags: ["Velocity", "@Plugin", "@Inject", "@Subscribe", "ProxyServer"],
      summary: "В Velocity нет plugin.yml — метаданные задаются аннотацией @Plugin, а зависимости внедряются через @Inject в конструктор.",
      calls: [
        "@Plugin(id = \"myplugin\", name = \"MyPlugin\", version = \"1.0.0\")",
        "@Inject public MyPlugin(ProxyServer server, Logger logger)",
        "@Subscribe public void onInit(ProxyInitializeEvent event)"
      ],
      code: `@Plugin(id = "aetherproxy", name = "AetherProxy", version = "1.0.0")
public class AetherProxy {
    @Inject
    public AetherProxy(ProxyServer server, Logger logger) {
        logger.info("AetherProxy загружен!");
    }

    @Subscribe
    public void onProxyInit(ProxyInitializeEvent event) {
        // Инициализация модулей прокси
    }
}`
    },
    {
      id: "build-configs-guide",
      category: "Сборка и манифесты",
      title: "Шпаргалка: pom.xml, settings.gradle и plugin.yml",
      tags: ["pom.xml", "settings.gradle", "build.gradle", "plugin.yml", "Maven", "Gradle"],
      summary: "Maven использует pom.xml, Gradle — пару settings.gradle (имя проекта) + build.gradle (зависимости и toolchain Java). Для Bukkit/Paper обязателен src/main/resources/plugin.yml.",
      calls: [
        "settings.gradle → rootProject.name = 'ИмяПлагина'",
        "build.gradle → java.toolchain.languageVersion = JavaLanguageVersion.of(21)",
        "pom.xml → <maven.compiler.target>21</maven.compiler.target>"
      ],
      code: `// settings.gradle
rootProject.name = 'AeFunSettings'

// plugin.yml
name: AeFunSettings
version: 1.0.0
main: aether.dev.pro.AeFunSettings
api-version: "1.21"`
    }
  ];

  global.AetherWiki = {
    CALL_SIGNATURES,
    WIKI_ARTICLES
  };
})(window);
