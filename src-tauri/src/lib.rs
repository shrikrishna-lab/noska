//! Noska native shell (Tauri 2) — desktop AND mobile.
//!
//! Rust is ONLY the native layer: window, tray, deep links, notifications,
//! single-instance, auto-update. All Noska application logic stays in the
//! React + TypeScript frontend under `src/`.
//!
//! Platform split:
//! - Desktop (Windows/macOS/Linux): window menu, tray, single-instance,
//!   window-state, updater, local Whisper transcription, text injection.
//! - Mobile (iOS/Android): deep links + notifications; the desktop-only
//!   commands above resolve to graceful stubs (`mobile_stubs.rs`).

use tauri::{Emitter, Manager};

#[cfg(desktop)]
mod desktop_lifecycle;
#[cfg(desktop)]
mod desktop_preferences;
#[cfg(desktop)]
use desktop_lifecycle::{get_desktop_preferences, set_desktop_unread_count, show_desktop_main, update_desktop_preferences};
#[cfg(desktop)]
mod local_transcription;
#[cfg(desktop)]
mod text_injector;
#[cfg(desktop)]
mod voice_dictionary;
#[cfg(desktop)]
mod spaces;
#[cfg(mobile)]
mod mobile_stubs;

use tauri_plugin_deep_link::DeepLinkExt;

// Desktop implementations of the shared command surface…
#[cfg(desktop)]
use local_transcription::{
    capability_check, install_local_model, local_model_status, start_local_transcription,
    stop_local_transcription,
};
#[cfg(desktop)]
use text_injector::inject_text;
#[cfg(desktop)]
use voice_dictionary::{load_voice_dictionary, save_voice_dictionary};

// …and the mobile stubs under the same names, so `generate_handler!` is
// identical on every platform.
#[cfg(mobile)]
use mobile_stubs::{
    capability_check, inject_text, install_local_model, load_voice_dictionary,
    local_model_status, save_voice_dictionary, start_local_transcription,
    stop_local_transcription, get_desktop_preferences, update_desktop_preferences,
    show_desktop_main, set_desktop_unread_count,
};

const TRAY_ACTION_EVENT: &str = "tray://action";
/// Event emitted to the webview when a `noska://` deep link is opened.
/// Payload: array of URL strings.
const DEEP_LINK_EVENT: &str = "deep-link://open-url";
/// Requests the Voice preferences surface from the native app menu.
const VOICE_SETTINGS_EVENT: &str = "voice://open-settings";

#[cfg(desktop)]
fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn emit_deep_links(app: &tauri::AppHandle, urls: Vec<String>) {
    if urls.is_empty() {
        return;
    }
    // Ensure the window is visible when launched via a deep link (desktop).
    #[cfg(desktop)]
    focus_main_window(app);
    // App-level broadcast — reaches the webview on every platform.
    let _ = app.emit(DEEP_LINK_EVENT, urls);
}

#[cfg(target_os = "macos")]
fn setup_app_menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::{
        menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    };
    let settings = MenuItem::with_id(app, "voice-settings", "Settings…", true, Some("CmdOrCtrl+,"))?;
    let quit = MenuItem::with_id(app, "quit-app", "Quit Noska", true, Some("CmdOrCtrl+Q"))?;
    let separator = PredefinedMenuItem::separator(app)?;
    let app_menu = Submenu::with_items(app, "Noska", true, &[&settings, &separator, &quit])?;
    let menu = Menu::with_items(app, &[&app_menu])?;
    app.set_menu(menu)?;
    app.on_menu_event(|handle, event| match event.id().as_ref() {
        "quit-app" => handle.exit(0),
        "voice-settings" => {
            focus_main_window(handle);
            if let Some(window) = handle.get_webview_window("main") {
                let _ = window.emit(VOICE_SETTINGS_EVENT, ());
            }
        }
        _ => {}
    });
    Ok(())
}

#[cfg(desktop)]
fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::{
        menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
        tray::TrayIconBuilder,
    };
    let open = MenuItem::with_id(app, "open", "Open Noska", true, None::<&str>)?;
    let new_page = MenuItem::with_id(app, "new-page", "New Page", true, None::<&str>)?;
    let search = MenuItem::with_id(app, "search", "Search", true, None::<&str>)?;
    let inbox = MenuItem::with_id(app, "inbox", "Inbox", true, None::<&str>)?;
    let paused = desktop_lifecycle::preferences(app.handle())
        .map(|preferences| preferences.notifications_paused).unwrap_or(false);
    let pause = CheckMenuItem::with_id(app, "pause-notifications", "Pause Notifications", true, paused, None::<&str>)?;

    let w_show = MenuItem::with_id(app, "widgets-show-all", "Show All Widgets", true, None::<&str>)?;
    let w_hide = MenuItem::with_id(app, "widgets-hide-all", "Hide All Widgets", true, None::<&str>)?;
    let w_only = MenuItem::with_id(app, "widgets-only-mode", "Widgets-Only Mode (Hide App)", true, None::<&str>)?;
    let w_sep1 = PredefinedMenuItem::separator(app)?;
    let w_today = MenuItem::with_id(app, "widget-add:today", "Add Today Agenda", true, None::<&str>)?;
    let w_island = MenuItem::with_id(app, "widget-add:noska-island", "Add Noska Island", true, None::<&str>)?;
    let w_clock = MenuItem::with_id(app, "widget-add:apple-analog-clock", "Add Analog Clock", true, None::<&str>)?;
    let w_planner = MenuItem::with_id(app, "widget-add:planner-split-glass", "Add Planner & Clock", true, None::<&str>)?;
    let w_sticky = MenuItem::with_id(app, "widget-add:sticky-note", "Add Sticky Note", true, None::<&str>)?;
    let w_habits = MenuItem::with_id(app, "widget-add:habit-matrix", "Add Daily Habits", true, None::<&str>)?;
    let w_tasks = MenuItem::with_id(app, "widget-add:tasks", "Add Tasks Widget", true, None::<&str>)?;
    let w_focus = MenuItem::with_id(app, "widget-add:focus", "Add Focus Timer Widget", true, None::<&str>)?;
    let w_ai = MenuItem::with_id(app, "widget-add:ai", "Add Noska AI Widget", true, None::<&str>)?;
    let w_sep2 = PredefinedMenuItem::separator(app)?;
    let spaces_item = MenuItem::with_id(app, "spaces", "Manage Spaces…", true, None::<&str>)?;
    let widgets_menu = Submenu::with_items(
        app,
        "Widgets",
        true,
        &[
            &w_show,
            &w_hide,
            &w_only,
            &w_sep1,
            &w_today,
            &w_island,
            &w_clock,
            &w_planner,
            &w_sticky,
            &w_habits,
            &w_tasks,
            &w_focus,
            &w_ai,
            &w_sep2,
            &spaces_item,
        ],
    )?;

    let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Noska", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;

    let menu = Menu::with_items(
        app,
        &[&open, &sep1, &new_page, &search, &inbox, &widgets_menu, &pause, &settings, &sep2, &quit],
    )?;

    let mut tray = TrayIconBuilder::with_id("noska-tray")
        .tooltip("Noska")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if let Some(widget_type) = id.strip_prefix("widget-add:") {
                let _ = spaces::quick_launch_from_tray(app, widget_type);
                return;
            }
            match id {
                "quit" => {
                    spaces::close_all_widget_windows(app);
                    app.exit(0);
                }
                "widgets-show-all" => spaces::set_all_widgets_visible(app, true),
                "widgets-hide-all" => spaces::set_all_widgets_visible(app, false),
                "widgets-only-mode" => {
                    spaces::set_all_widgets_visible(app, true);
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.hide();
                    }
                }
                "pause-notifications" => desktop_lifecycle::toggle_pause(app),
                action @ ("open" | "new-page" | "search" | "inbox" | "spaces" | "settings") => {
                    focus_main_window(app);
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.emit(desktop_lifecycle::ACTION_EVENT, action);
                        if action == "new-page" {
                            let _ = win.emit(TRAY_ACTION_EVENT, action);
                        }
                    }
                }
                _ => {}
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    desktop_lifecycle::register_tray(app.handle(), pause);
    Ok(())
}

fn setup_deep_links(app: &tauri::App) {
    let deep_link = app.deep_link();

    // Desktop: register the noska:// scheme at runtime. macOS has no
    // installer hook, so without this the browser cannot hand back to the
    // app (auth flow); on Windows/Linux it also self-heals dev builds and
    // registry drift. On iOS/Android schemes are declared statically in
    // Info.plist / AndroidManifest.xml (see scripts/patch-mobile-manifests.mjs).
    #[cfg(desktop)]
    let _ = deep_link.register_all();

    // Deep links received while this process was the launching process
    // (cold start: desktop argv/open event, or the mobile app being launched
    // via a link).
    if let Ok(Some(urls)) = deep_link.get_current() {
        let urls: Vec<String> = urls.iter().map(|u| u.to_string()).collect();
        if !urls.is_empty() {
            let handle = app.handle().clone();
            // The webview may not be ready yet; retry shortly from a plain
            // thread (never block Tauri's async runtime).
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(1500));
                emit_deep_links(&handle, urls);
            });
        }
    }

    // Runtime deep links while the app is already running.
    let handle = app.handle().clone();
    app.deep_link().on_open_url(move |event| {
        let urls: Vec<String> = event.urls().iter().map(|u| u.to_string()).collect();
        emit_deep_links(&handle, urls);
    });
}

/// Mobile entry point: generates the JNI exports (Rust.create/start) the
/// generated Android shell calls after System.loadLibrary — without this the
/// APK crashes with UnsatisfiedLinkError on launch.
#[tauri::command]
fn send_desktop_notification(
    app: tauri::AppHandle,
    title: String,
    body: String,
    notification_id: Option<String>,
    silent: Option<bool>,
) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use tauri::{Emitter, Manager};
        use tauri_winrt_notification::{Duration, Sound, Toast};
        let app_id = app.config().identifier.clone();
        let app_handle = app.clone();
        let nid = notification_id.clone();
        let mut toast = Toast::new(&app_id)
            .title(&title)
            .text1(&body)
            .duration(Duration::Short);
        if silent.unwrap_or(false) {
            toast = toast.sound(None);
        } else {
            toast = toast.sound(Some(Sound::Default));
        }
        toast = toast.on_activated(move |_action| {
            if let Some(main) = app_handle.get_webview_window("main") {
                let _ = main.show();
                let _ = main.unminimize();
                let _ = main.set_focus();
                if let Some(ref id) = nid {
                    let _ = main.emit("desktop://notification-clicked", id.clone());
                }
            }
            Ok(())
        });
        toast.show().map_err(|e| format!("Windows toast failed: {e}"))?;
        return Ok(true);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, title, body, notification_id, silent);
        Ok(false)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(desktop)]
    let builder = {
        let mut builder = tauri::Builder::default();

        // Second launch: focus the existing window and forward any deep-link
        // argv to it instead of starting a second instance.
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if !argv.iter().any(|arg| arg == "--autostart") {
                focus_main_window(app);
            }
            let urls: Vec<String> = argv
                .iter()
                .filter(|a| a.starts_with("noska://"))
                .cloned()
                .collect();
            emit_deep_links(app, urls);
        }));

        builder = builder.manage(spaces::SpacesState::default());

        // Persist size, position, and maximized state for the main hub window.
        // Exclude DECORATIONS so the custom borderless titlebar stays clean, and
        // filter out widget-* windows which manage their own layout.
        builder = builder.plugin(
            tauri_plugin_window_state::Builder::default()
                .with_filter(|label| label == "main")
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build()
        )
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_process::init())
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                Some(vec!["--autostart"]),
            ))
            .on_window_event(desktop_lifecycle::on_window_event);

        builder
    };

    #[cfg(mobile)]
    let builder = tauri::Builder::default();

    builder
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .invoke_handler(tauri::generate_handler![
            capability_check,
            local_model_status,
            install_local_model,
            start_local_transcription,
            stop_local_transcription,
            inject_text,
            load_voice_dictionary,
            save_voice_dictionary,
            get_desktop_preferences,
            update_desktop_preferences,
            show_desktop_main,
            set_desktop_unread_count,
            send_desktop_notification,
            spaces::spaces_get_layout,
            spaces::spaces_open_widget,
            spaces::spaces_close_widget,
            spaces::spaces_close_all_widgets,
            spaces::spaces_restore_session,
            spaces::spaces_update_widget_options,
            spaces::spaces_report_bounds,
            spaces::spaces_open_in_main,
            spaces::spaces_broadcast_to_widgets,
            spaces::spaces_dispatch_mutation,
        ])
        .setup(|app| {
            // Deep links work on every platform.
            setup_deep_links(app);

            #[cfg(desktop)]
            {
                desktop_lifecycle::initialize(app.handle()).map_err(std::io::Error::other)?;
                let _ = spaces::initialize(app.handle());
                #[cfg(target_os = "macos")]
                setup_app_menu(app)?;
                if let Err(error) = setup_tray(app) {
                    eprintln!("System tray is unavailable: {error}");
                }

                // Enforce borderless frameless window without native OS titlebar
                // and self-heal degenerate window-state restores.
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.set_decorations(false);
                    let size = win.outer_size().unwrap_or_default();
                    if size.width < 500 || size.height < 400 {
                        let _ = win.unmaximize();
                        let _ = win.set_size(tauri::LogicalSize::new(1280.0, 800.0));
                    }
                    let _ = win.center();
                    let _ = win.maximize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                desktop_lifecycle::apply_launch_visibility(app.handle());
                // Defer spawning enabled widget windows slightly so the main
                // window paints first on cold start without competing for WebView2 init.
                let widget_app = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(180));
                    spaces::restore_enabled_widgets(&widget_app);
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Noska")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                focus_main_window(_app);
            }
        });
}
