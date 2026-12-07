/**
 * AetherIDE v1.5.0 — Native Rust / Tauri v2 Frontend Bridge
 * Automatically binds window.aetherAPI directly to compiled Rust #[tauri::command] handlers
 * when running inside the ultra-fast Tauri v2 native desktop shell (~8 MB, ~0.3s startup).
 */
(function (global) {
  "use strict";

  if (global.aetherAPI || !global.__TAURI__ || !global.__TAURI__.core) return;

  const invoke = global.__TAURI__.core.invoke;
  const listen = global.__TAURI__.event.listen;
  const getWin = () => global.__TAURI__.window && global.__TAURI__.window.getCurrentWindow();

  // Enable native frameless window dragging on .topbar (excluding buttons/inputs)
  document.addEventListener("DOMContentLoaded", () => {
    const bar = document.querySelector(".topbar");
    if (bar) {
      bar.addEventListener("mousedown", (e) => {
        if (e.buttons === 1 && !e.target.closest(".no-drag, button, input, select, a")) {
          const w = getWin();
          if (w && w.startDragging) w.startDragging();
        }
      });
      bar.addEventListener("dblclick", (e) => {
        if (!e.target.closest(".no-drag, button, input, select, a")) {
          const w = getWin();
          if (w && w.toggleMaximize) w.toggleMaximize();
        }
      });
    }
  });

  const ua = navigator.userAgent || "";
  const platform = /Mac/i.test(ua) ? "darwin" : /Linux/i.test(ua) ? "linux" : "win32";

  global.aetherAPI = {
    isDesktop: true,
    isRustNative: true,
    platform,
    window: {
      minimize: () => { const w = getWin(); if (w) w.minimize(); },
      maximize: () => { const w = getWin(); if (w) w.toggleMaximize(); },
      close: () => { const w = getWin(); if (w) w.close(); }
    },
    system: {
      getJdks: () => invoke("cmd_system_jdks")
    },
    fs: {
      pickFolder: () => invoke("cmd_fs_pick_folder"),
      openFolder: () => invoke("cmd_fs_open_folder"),
      rescanFolder: (rootDir) => invoke("cmd_fs_rescan_folder", { rootDir }),
      saveFile: ({ rootDir, relPath, content }) => invoke("cmd_fs_save_file", { rootDir, relPath, content }),
      createPlugin: (options) => invoke("cmd_fs_create_plugin", { options })
    },
    rename: {
      preview: (payload) => invoke("cmd_rename_preview", { payload }),
      applyDisk: (payload) => invoke("cmd_rename_apply_disk", { payload })
    },
    build: {
      sdkStatus: () => invoke("cmd_build_sdk_status"),
      ensureSdk: () => invoke("cmd_build_ensure_sdk"),
      run: (payload) => invoke("cmd_build_run", { payload }),
      showInFolder: (filePath) => invoke("cmd_build_show_in_folder", { filePath }),
      onLog: (cb) => { listen("build:log", (ev) => cb(ev.payload)); }
    },
    jar: {
      pickAndInspect: () => invoke("cmd_jar_pick_and_inspect"),
      scanFile: (jarPath) => invoke("cmd_jar_scan_file", { jarPath: jarPath || null }),
      scanProject: (filesMap) => invoke("cmd_jar_scan_project", { filesMap }),
      readEntry: ({ jarPath, entryName }) => invoke("cmd_jar_read_entry", { jarPath, entryName }),
      decompileClass: ({ jarPath, className }) => invoke("cmd_jar_decompile_class", { jarPath, className }),
      downloadCfr: () => invoke("cmd_jar_download_cfr"),
      exportProject: ({ jarPath }) => invoke("cmd_jar_export_project", { jarPath })
    },
    server: {
      pickAndInspect: () => invoke("cmd_server_pick"),
      togglePlugin: ({ serverDir, fileName }) => invoke("cmd_server_toggle", { serverDir, fileName }),
      saveSettings: ({ serverDir, eulaAccepted, properties }) =>
        invoke("cmd_server_save", { serverDir, eulaAccepted, properties }),
      genStartScript: ({ serverDir, coreJar, ramGB }) =>
        invoke("cmd_server_gen_script", { serverDir, coreJar, ramGb: ramGB }),
      deployJar: ({ serverDir, jarPath }) => invoke("cmd_server_deploy", { serverDir, jarPath: jarPath || null }),
      start: ({ serverDir, coreJar, ramGB, javaMajor }) =>
        invoke("cmd_server_start", { serverDir, coreJar, ramGb: ramGB, javaMajor }),
      cmd: (cmd) => invoke("cmd_server_cmd", { cmd }),
      stop: () => invoke("cmd_server_stop"),
      onLog: (cb) => { listen("server:log", (ev) => cb(ev.payload)); },
      onExit: (cb) => { listen("server:exit", (ev) => cb(ev.payload)); }
    },
    music: {
      search: (query) => invoke("cmd_music_search", { query }),
      resolve: (query) => invoke("cmd_music_resolve", { query }),
      radio: (tag) => invoke("cmd_music_radio", { tag }),
      pickTracks: async () => {
        const list = await invoke("cmd_music_pick_tracks");
        const conv = global.__TAURI__.core.convertFileSrc;
        return (list || []).map((t) => ({
          ...t,
          url: t.path && conv ? conv(t.path) : t.url
        }));
      }
    },
    github: {
      status: () => invoke("cmd_gh_status"),
      connectToken: (token) => invoke("cmd_gh_connect", { token }),
      disconnect: () => invoke("cmd_gh_disconnect"),
      publish: ({ projectDir, repoName, description, isPrivate }) =>
        invoke("cmd_gh_publish", { projectDir, repoName, description, isPrivate }),
      push: ({ projectDir, message }) => invoke("cmd_gh_push", { projectDir, message })
    },
    update: {
      check: () => invoke("cmd_update_check"),
      install: ({ assetUrl, assetName }) => invoke("cmd_update_install", { assetUrl, assetName: assetName || null }),
      onProgress: (cb) => { listen("update:progress", (ev) => cb(ev.payload)); }
    },
    openExternal: (url) => invoke("cmd_open_external", { url })
  };
})(window);
