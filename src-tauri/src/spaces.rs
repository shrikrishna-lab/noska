//! Noska Spaces — Multi-window floating desktop widget manager (Tauri 2 desktop).
//! Security & Lifecycle:
//! - Widget labels are strictly `widget-<type>-<uuid>` created only by Rust.
//! - Every widget_type, UUID, opacity (0.2..=1.0), and dimension is validated.
//! - Layout persistence is local-first (`spaces-layout.json` in app_config_dir)
//!   with monitor/DPI bounds clamping so widgets never restore off-screen.

use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const LAYOUT_FILE_NAME: &str = "spaces-layout.json";
pub const WIDGET_TYPES: [&str; 59] = [
    // Legacy Spaces aliases
    "tasks",
    "notes",
    "calendar",
    "focus",
    "goals",
    "ai",
    // Platform widget registry IDs + Phase 3 additions
    "quick-create",
    "my-tasks",
    "upcoming-tasks",
    "recent-pages",
    "sticky-note",
    "streak-tracker",
    "focus-timer",
    "vitality-battery",
    "habit-matrix",
    "activity-graph",
    "progress-rings",
    "ai-neural-hub",
    "ai-insights",
    "ai-health",
    "ai-activity",
    "ai-quick-ask",
    "ai-usage",
    "workspace-kpi",
    "task-velocity-chart",
    "project-distribution-donut",
    "quick-calculator",
    "quick-capture",
    "database-summary",
    "writing-stats",
    "countdown",
    "github-prs",
    "github-issues",
    "google-calendar",
    "google-drive",
    "figma-preview",
    "action-buttons",
    "external-embed",
    "workspace-overview",
    "recent-activity",
    "favorites",
    "pinned-items",
    "unread-notifications",
    "mentions",
    "attention-required",
    "sprint-velocity",
    "project-progress",
    "milestones",
    "world-clock",
    "ambient-soundscapes",
    "sync-status",
    "connection-status",
    "integrations-hub",
    "apple-analog-clock",
    "timezone-scrubber",
    "appearance-widget",
    "planner-split-glass",
    "today",
    "noska-island",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WidgetConfig {
    pub id: String,
    pub widget_type: String,
    pub title: String,
    pub enabled: bool,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub always_on_top: bool,
    pub skip_taskbar: bool,
    pub opacity: f32,
    #[serde(default)]
    pub click_through: bool,
    #[serde(default)]
    pub settings: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpacesLayout {
    pub device_id: String,
    pub widgets: Vec<WidgetConfig>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MonitorRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

pub struct SpacesState {
    pub layout: Mutex<SpacesLayout>,
    pub layout_path: Mutex<Option<PathBuf>>,
}

impl Default for SpacesState {
    fn default() -> Self {
        Self {
            layout: Mutex::new(SpacesLayout {
                device_id: generate_uuid_v4(),
                widgets: Vec::new(),
            }),
            layout_path: Mutex::new(None),
        }
    }
}

pub fn is_allowed_widget_type(wt: &str) -> bool {
    WIDGET_TYPES.contains(&wt)
}

pub fn is_valid_uuid(id: &str) -> bool {
    let bytes = id.as_bytes();
    if bytes.len() != 36 {
        return false;
    }
    for (i, &b) in bytes.iter().enumerate() {
        if i == 8 || i == 13 || i == 18 || i == 23 {
            if b != b'-' {
                return false;
            }
        } else if !b.is_ascii_hexdigit() {
            return false;
        }
    }
    true
}

pub fn widget_label(widget_type: &str, id: &str) -> Result<String, String> {
    if !is_allowed_widget_type(widget_type) {
        return Err(format!("Unsupported widget type: {widget_type}"));
    }
    if !is_valid_uuid(id) {
        return Err("Invalid widget ID (expected UUID)".into());
    }
    Ok(format!("widget-{widget_type}-{id}"))
}

pub fn is_widget_label(label: &str) -> bool {
    let Some(rest) = label.strip_prefix("widget-") else {
        return false;
    };
    // UUID is 36 chars; label is `<type>-<uuid>` so split at len - 37
    if rest.len() <= 37 {
        return false;
    }
    let split_idx = rest.len() - 37;
    if rest.as_bytes()[split_idx] != b'-' {
        return false;
    }
    let wt = &rest[..split_idx];
    let id = &rest[split_idx + 1..];
    is_allowed_widget_type(wt) && is_valid_uuid(id)
}

fn generate_uuid_v4() -> String {
    let mut b = [0u8; 16];
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let mut h1 = RandomState::new().build_hasher();
    h1.write_u128(now);
    let r1 = h1.finish().to_le_bytes();
    let mut h2 = RandomState::new().build_hasher();
    h2.write_u32(std::process::id());
    h2.write_u64(h1.finish());
    let r2 = h2.finish().to_le_bytes();
    b[..8].copy_from_slice(&r1);
    b[8..].copy_from_slice(&r2);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]
    )
}

pub fn default_size_for_type(widget_type: &str) -> (u32, u32) {
    match widget_type {
        "tasks" | "my-tasks" | "upcoming-tasks" => (320, 400),
        "notes" | "quick-capture" => (340, 380),
        "sticky-note" => (280, 280),
        "calendar" | "google-calendar" | "today" => (360, 420),
        "planner-split-glass" => (440, 320),
        "apple-analog-clock" | "world-clock" => (240, 240),
        "focus" | "focus-timer" => (280, 280),
        "goals" | "habit-matrix" | "streak-tracker" | "progress-rings" => (320, 340),
        "ai" | "ai-quick-ask" | "ai-neural-hub" => (360, 400),
        "noska-island" => (380, 180),
        _ => (320, 360),
    }
}

/// Clamp widget coordinates and dimensions so at least `min_visible` px stay inside
/// one of the active monitors (falling back to the primary monitor if off-screen).
pub fn clamp_to_monitors(
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    monitors: &[MonitorRect],
) -> (i32, i32, u32, u32) {
    let w = width.clamp(220, 1200);
    let h = height.clamp(180, 1200);
    if monitors.is_empty() {
        return (x.max(0), y.max(0), w, h);
    }

    let min_visible = 64;
    let visible_on_any = monitors.iter().any(|m| {
        let overlap_x = (x + w as i32).min(m.x + m.width) - x.max(m.x);
        let overlap_y = (y + h as i32).min(m.y + m.height) - y.max(m.y);
        overlap_x >= min_visible && overlap_y >= min_visible
    });

    if visible_on_any {
        return (x, y, w, h);
    }

    let primary = monitors[0];
    let clamped_w = w.min(primary.width.max(220) as u32);
    let clamped_h = h.min(primary.height.max(180) as u32);
    let max_x = primary.x + (primary.width - clamped_w as i32).max(0);
    let max_y = primary.y + (primary.height - clamped_h as i32).max(0);
    (
        x.clamp(primary.x, max_x),
        y.clamp(primary.y, max_y),
        clamped_w,
        clamped_h,
    )
}

fn snap_to_grid_and_edges(
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    monitors: &[MonitorRect],
) -> (i32, i32) {
    const GRID: i32 = 12;
    const EDGE_SNAP: i32 = 16;
    let mut sx = ((x as f64 / GRID as f64).round() as i32) * GRID;
    let mut sy = ((y as f64 / GRID as f64).round() as i32) * GRID;
    if let Some(m) = monitors.iter().find(|m| {
        x + (width as i32) / 2 >= m.x
            && x + (width as i32) / 2 <= m.x + m.width
            && y + (height as i32) / 2 >= m.y
            && y + (height as i32) / 2 <= m.y + m.height
    }) {
        if (sx - m.x).abs() <= EDGE_SNAP {
            sx = m.x + 12;
        } else if ((m.x + m.width) - (sx + width as i32)).abs() <= EDGE_SNAP {
            sx = m.x + m.width - width as i32 - 12;
        }
        if (sy - m.y).abs() <= EDGE_SNAP {
            sy = m.y + 12;
        } else if ((m.y + m.height) - (sy + height as i32)).abs() <= EDGE_SNAP {
            sy = m.y + m.height - height as i32 - 12;
        }
    }
    (sx, sy)
}

fn collect_monitors(app: &AppHandle) -> Vec<MonitorRect> {
    app.available_monitors()
        .unwrap_or_default()
        .into_iter()
        .map(|m| {
            let scale = m.scale_factor().max(1.0);
            let pos = m.position();
            let size = m.size();
            MonitorRect {
                x: (pos.x as f64 / scale).round() as i32,
                y: (pos.y as f64 / scale).round() as i32,
                width: (size.width as f64 / scale).round() as i32,
                height: (size.height as f64 / scale).round() as i32,
            }
        })
        .collect()
}

pub fn initialize(app: &AppHandle) -> Result<(), String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(LAYOUT_FILE_NAME);
    let loaded = match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<SpacesLayout>(&raw).unwrap_or_else(|_| SpacesLayout {
            device_id: generate_uuid_v4(),
            widgets: Vec::new(),
        }),
        Err(_) => SpacesLayout {
            device_id: generate_uuid_v4(),
            widgets: Vec::new(),
        },
    };
    let state = app.state::<SpacesState>();
    if let Ok(mut guard) = state.layout.lock() {
        *guard = loaded;
    }
    if let Ok(mut p) = state.layout_path.lock() {
        *p = Some(path);
    }
    Ok(())
}

fn persist_layout(app: &AppHandle) {
    let state = app.state::<SpacesState>();
    let path_opt = state.layout_path.lock().ok().and_then(|g| g.clone());
    let Some(path) = path_opt else { return; };
    let Ok(layout) = state.layout.lock() else { return; };
    let Ok(json) = serde_json::to_string_pretty(&*layout) else { return; };
    let tmp = path.with_extension("json.tmp");
    if fs::write(&tmp, json).is_ok() {
        let _ = fs::rename(&tmp, &path);
    }
}

pub fn has_open_widgets(app: &AppHandle) -> bool {
    app.webview_windows()
        .keys()
        .any(|label| is_widget_label(label))
}

pub fn close_all_widget_windows(app: &AppHandle) {
    for (label, win) in app.webview_windows() {
        if is_widget_label(&label) {
            let _ = win.close();
        }
    }
}

pub fn set_all_widgets_visible(app: &AppHandle, visible: bool) {
    if visible {
        restore_enabled_widgets(app);
    }
    for (label, win) in app.webview_windows() {
        if is_widget_label(&label) {
            if visible {
                let _ = win.show();
            } else {
                let _ = win.hide();
            }
        }
    }
}

pub fn restore_enabled_widgets(app: &AppHandle) {
    let widgets = {
        let state = app.state::<SpacesState>();
        let Ok(guard) = state.layout.lock() else { return; };
        guard.widgets.clone()
    };
    for w in widgets.into_iter().filter(|w| w.enabled) {
        let _ = spawn_widget_window(app, &w);
    }
}

pub fn quick_launch_from_tray(app: &AppHandle, widget_type: &str) -> Result<WidgetConfig, String> {
    if !is_allowed_widget_type(widget_type) {
        return Err(format!("Unsupported widget type: {widget_type}"));
    }
    let widget_id = generate_uuid_v4();
    let (dw, dh) = default_size_for_type(widget_type);
    let monitors = collect_monitors(app);
    let (dx, dy, _, _) = clamp_to_monitors(80, 80, dw, dh, &monitors);
    let cfg = {
        let state = app.state::<SpacesState>();
        let mut layout = state.layout.lock().map_err(|e| e.to_string())?;
        let offset = (layout.widgets.len() as i32 % 5) * 28;
        let new_cfg = WidgetConfig {
            id: widget_id,
            widget_type: widget_type.to_string(),
            title: format!("Noska {}", capitalize(widget_type)),
            enabled: true,
            x: dx + offset,
            y: dy + offset,
            width: dw,
            height: dh,
            always_on_top: false,
            skip_taskbar: true,
            opacity: 1.0,
            click_through: false,
            settings: serde_json::json!({}),
        };
        layout.widgets.push(new_cfg.clone());
        new_cfg
    };
    persist_layout(app);
    spawn_widget_window(app, &cfg)?;
    Ok(cfg)
}

pub fn require_main_label(label: &str) -> Result<(), String> {
    if label == "main" {
        Ok(())
    } else {
        Err("Only the main hub window may invoke this command".into())
    }
}

fn require_main(window: &WebviewWindow) -> Result<(), String> {
    require_main_label(window.label())
}

fn spawn_widget_window(app: &AppHandle, cfg: &WidgetConfig) -> Result<(), String> {
    let started = std::time::Instant::now();
    let label = widget_label(&cfg.widget_type, &cfg.id)?;
    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }
    let monitors = collect_monitors(app);
    let (cx, cy, cw, ch) = clamp_to_monitors(cfg.x, cfg.y, cfg.width, cfg.height, &monitors);
    let url_str = format!("widgets.html#/{}/{}", cfg.widget_type, cfg.id);
    let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::App(url_str.into()))
        .title(&cfg.title)
        .inner_size(cw as f64, ch as f64)
        .min_inner_size(220.0, 80.0)
        .max_inner_size(1200.0, 1200.0)
        .position(cx as f64, cy as f64)
        .visible(true)
        .decorations(false)
        .shadow(true)
        .resizable(true)
        .always_on_top(cfg.always_on_top)
        .skip_taskbar(cfg.skip_taskbar)
        .visible_on_all_workspaces(true)
        .background_color(tauri::window::Color(0, 0, 0, 0));
    #[cfg(not(target_os = "macos"))]
    let builder = builder.transparent(true);
    let win = builder
        .build()
        .map_err(|e| format!("Failed to create widget window: {e}"))?;

    let _ = win.show();
    let _ = win.set_focus();

    if cfg.click_through {
        let _ = win.set_ignore_cursor_events(true);
    }
    eprintln!(
        "[spaces] spawn_widget_window label={} elapsed_ms={}",
        label,
        started.elapsed().as_millis()
    );
    Ok(())
}

#[tauri::command]
pub fn spaces_get_layout(app: AppHandle, window: WebviewWindow) -> Result<SpacesLayout, String> {
    require_main(&window)?;
    let state = app.state::<SpacesState>();
    let layout = state.layout.lock().map_err(|e| e.to_string())?.clone();
    Ok(layout)
}

#[tauri::command]
pub fn spaces_open_widget(
    app: AppHandle,
    window: WebviewWindow,
    widget_type: String,
    title: Option<String>,
    id: Option<String>,
) -> Result<WidgetConfig, String> {
    require_main(&window)?;
    if !is_allowed_widget_type(&widget_type) {
        return Err(format!("Unsupported widget type: {widget_type}"));
    }
    let widget_id = match id {
        Some(ref existing_id) => {
            if !is_valid_uuid(existing_id) {
                return Err("Invalid widget UUID".into());
            }
            existing_id.clone()
        }
        None => generate_uuid_v4(),
    };

    let (dw, dh) = default_size_for_type(&widget_type);
    let monitors = collect_monitors(&app);
    let (dx, dy, _, _) = clamp_to_monitors(80, 80, dw, dh, &monitors);

    let cfg = {
        let state = app.state::<SpacesState>();
        let mut layout = state.layout.lock().map_err(|e| e.to_string())?;
        if let Some(found) = layout.widgets.iter_mut().find(|w| w.id == widget_id) {
            found.enabled = true;
            found.clone()
        } else {
            let offset = (layout.widgets.len() as i32 % 5) * 28;
            let new_cfg = WidgetConfig {
                id: widget_id,
                widget_type: widget_type.clone(),
                title: title.unwrap_or_else(|| format!("Noska {}", capitalize(&widget_type))),
                enabled: true,
                x: dx + offset,
                y: dy + offset,
                width: dw,
                height: dh,
                always_on_top: false,
                skip_taskbar: true,
                opacity: 1.0,
                click_through: false,
                settings: serde_json::json!({}),
            };
            layout.widgets.push(new_cfg.clone());
            new_cfg
        }
    };

    spawn_widget_window(&app, &cfg)?;
    let _ = app.emit_to("main", "spaces://request-sync", &cfg.id);
    let app_for_persist = app.clone();
    tauri::async_runtime::spawn(async move {
        persist_layout(&app_for_persist);
    });
    Ok(cfg)
}

#[tauri::command]
pub fn spaces_close_widget(
    app: AppHandle,
    window: WebviewWindow,
    widget_type: String,
    id: String,
    remove: Option<bool>,
) -> Result<(), String> {
    require_main(&window)?;
    let label = widget_label(&widget_type, &id)?;
    if let Some(w) = app.get_webview_window(&label) {
        let _ = w.close();
    }
    {
        let state = app.state::<SpacesState>();
        let mut layout = state.layout.lock().map_err(|e| e.to_string())?;
        if remove.unwrap_or(false) {
            layout.widgets.retain(|w| w.id != id);
        } else if let Some(found) = layout.widgets.iter_mut().find(|w| w.id == id) {
            found.enabled = false;
        }
    }
    persist_layout(&app);
    Ok(())
}

#[tauri::command]
pub fn spaces_close_all_widgets(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    close_all_widget_windows(&app);
    Ok(())
}

#[tauri::command]
pub fn spaces_restore_session(app: AppHandle, window: WebviewWindow) -> Result<Vec<WidgetConfig>, String> {
    require_main(&window)?;
    let widgets = {
        let state = app.state::<SpacesState>();
        let guard = state.layout.lock().map_err(|e| e.to_string())?;
        guard.widgets.clone()
    };
    let mut restored = Vec::new();
    for w in widgets.into_iter().filter(|w| w.enabled) {
        if spawn_widget_window(&app, &w).is_ok() {
            restored.push(w);
        }
    }
    Ok(restored)
}

#[tauri::command]
pub fn spaces_update_widget_options(
    app: AppHandle,
    window: WebviewWindow,
    widget_type: String,
    id: String,
    always_on_top: Option<bool>,
    skip_taskbar: Option<bool>,
    opacity: Option<f32>,
    click_through: Option<bool>,
    settings: Option<serde_json::Value>,
) -> Result<WidgetConfig, String> {
    let caller = window.label();
    if caller != "main" {
        if !is_widget_label(caller) {
            return Err("Unauthorized window".into());
        }
        let caller_id = caller
            .rsplitn(6, '-')
            .take(5)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("-");
        if caller_id != id {
            return Err("Widget windows may only update their own options".into());
        }
    }
    let label = widget_label(&widget_type, &id)?;
    let updated = {
        let state = app.state::<SpacesState>();
        let mut layout = state.layout.lock().map_err(|e| e.to_string())?;
        let found = layout
            .widgets
            .iter_mut()
            .find(|w| w.id == id)
            .ok_or_else(|| "Widget not found".to_string())?;
        if let Some(aot) = always_on_top {
            found.always_on_top = aot;
        }
        if let Some(st) = skip_taskbar {
            found.skip_taskbar = st;
        }
        if let Some(op) = opacity {
            found.opacity = op.clamp(0.2, 1.0);
        }
        if let Some(ct) = click_through {
            found.click_through = ct;
        }
        if let Some(next_settings) = settings {
            found.settings = next_settings;
        }
        found.clone()
    };

    if let Some(w) = app.get_webview_window(&label) {
        let _ = w.set_always_on_top(updated.always_on_top);
        let _ = w.set_skip_taskbar(updated.skip_taskbar);
        let _ = w.set_ignore_cursor_events(updated.click_through);
        let _ = app.emit_to(&label, "spaces://options-updated", &updated);
    }
    persist_layout(&app);
    Ok(updated)
}

#[tauri::command]
pub fn spaces_report_bounds(
    app: AppHandle,
    window: WebviewWindow,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
) -> Result<(), String> {
    if !is_widget_label(window.label()) {
        return Err("Only widget windows may report widget bounds".into());
    }
    let id = window.label().rsplitn(6, '-').take(5).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("-");
    let monitors = collect_monitors(&app);
    let (sx, sy) = snap_to_grid_and_edges(x, y, width, height, &monitors);
    let (cx, cy, cw, ch) = clamp_to_monitors(sx, sy, width, height, &monitors);
    {
        let state = app.state::<SpacesState>();
        let mut layout = state.layout.lock().map_err(|e| e.to_string())?;
        if let Some(found) = layout.widgets.iter_mut().find(|w| w.id == id) {
            found.x = cx;
            found.y = cy;
            found.width = cw;
            found.height = ch;
        }
    }
    persist_layout(&app);
    Ok(())
}

#[tauri::command]
pub fn spaces_open_in_main(
    app: AppHandle,
    window: WebviewWindow,
    view: Option<String>,
    page_id: Option<String>,
) -> Result<(), String> {
    if !is_widget_label(window.label()) && window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    if let Some(ref pid) = page_id {
        if !is_valid_uuid(pid) {
            return Err("Invalid page ID".into());
        }
    }
    crate::focus_main_window(&app);
    let _ = app.emit_to(
        "main",
        "spaces://navigate",
        serde_json::json!({ "view": view, "pageId": page_id }),
    );
    Ok(())
}

#[tauri::command]
pub fn spaces_broadcast_to_widgets(
    app: AppHandle,
    window: WebviewWindow,
    event: String,
    payload: serde_json::Value,
) -> Result<(), String> {
    require_main(&window)?;
    if !matches!(event.as_str(), "spaces://auth-state" | "spaces://data-sync") {
        return Err("Unsupported broadcast event".into());
    }
    for label in app.webview_windows().keys() {
        if is_widget_label(label) {
            let _ = app.emit_to(label, &event, &payload);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn spaces_dispatch_mutation(
    app: AppHandle,
    window: WebviewWindow,
    payload: serde_json::Value,
) -> Result<(), String> {
    if !is_widget_label(window.label()) && window.label() != "main" {
        return Err("Unauthorized window".into());
    }
    let _ = app.emit_to("main", "spaces://mutation", payload);
    Ok(())
}

fn capitalize(s: &str) -> String {
    let mut c = s.chars();
    match c.next() {
        None => String::new(),
        Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // ── Label validation ──────────────────────────────────────────────────────

    #[test]
    fn validates_widget_labels_and_rejects_arbitrary_strings() {
        let id = "550e8400-e29b-41d4-a716-446655440000";
        let lbl = widget_label("tasks", id).unwrap();
        assert_eq!(lbl, format!("widget-tasks-{id}"));
        assert!(is_widget_label(&lbl));
        assert!(widget_label("shell", id).is_err());
        assert!(widget_label("tasks", "not-a-uuid").is_err());
        assert!(!is_widget_label("main"));
        assert!(!is_widget_label("widget-evil-123"));
    }

    #[test]
    fn all_allowed_widget_types_produce_valid_labels() {
        let id = "550e8400-e29b-41d4-a716-446655440000";
        for wt in WIDGET_TYPES {
            let lbl = widget_label(wt, id).unwrap();
            assert!(is_widget_label(&lbl), "is_widget_label failed for type: {wt}");
        }
    }

    #[test]
    fn rejects_injection_attempts_in_widget_type() {
        let id = "550e8400-e29b-41d4-a716-446655440000";
        let evil_types = [
            "../../etc",
            "tasks;rm -rf",
            "tasks\n",
            "tasks tasks",
            "__proto__",
            "",
            "TASKS", // case-sensitive
        ];
        for t in evil_types {
            assert!(widget_label(t, id).is_err(), "Should reject type: {t:?}");
        }
    }

    #[test]
    fn rejects_injection_attempts_in_widget_id() {
        let evil_ids = [
            "not-a-uuid",
            "550e8400-e29b-41d4-a716-44665544000G", // non-hex char
            "550e8400e29b41d4a716446655440000",       // no dashes
            "550e8400-e29b-41d4-a716-4466554400",     // too short
            "",
        ];
        for id in evil_ids {
            assert!(widget_label("tasks", id).is_err(), "Should reject id: {id:?}");
        }
    }

    // ── UUID generation ───────────────────────────────────────────────────────

    #[test]
    fn generate_uuid_v4_produces_valid_format() {
        let uuid = generate_uuid_v4();
        assert_eq!(uuid.len(), 36, "UUID length must be 36");
        // Check version nibble (4) and variant bits (8, 9, a, b)
        let bytes: Vec<u8> = uuid.as_bytes().to_vec();
        assert_eq!(bytes[14], b'4', "Version nibble must be '4'");
        assert!(
            matches!(bytes[19], b'8' | b'9' | b'a' | b'b'),
            "Variant nibble must be 8, 9, a, or b"
        );
        // Must be parseable by our own validator
        assert!(is_valid_uuid(&uuid), "Generated UUID must pass is_valid_uuid");
    }

    #[test]
    fn generate_uuid_v4_produces_unique_values() {
        let ids: Vec<String> = (0..50).map(|_| generate_uuid_v4()).collect();
        let unique: std::collections::HashSet<&str> = ids.iter().map(|s| s.as_str()).collect();
        assert_eq!(unique.len(), ids.len(), "All generated UUIDs must be unique");
    }

    // ── Monitor clamping ──────────────────────────────────────────────────────

    #[test]
    fn clamps_offscreen_and_disconnected_monitor_positions() {
        let monitors = vec![MonitorRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        }];
        // Disconnected second monitor at x=2500 -> relocated inside primary
        let (x, y, w, h) = clamp_to_monitors(2500, 100, 320, 400, &monitors);
        assert!(x <= 1920 - w as i32);
        assert_eq!(y, 100);
        assert_eq!((w, h), (320, 400));

        // On-screen position remains intact
        let (x2, y2, _, _) = clamp_to_monitors(200, 150, 320, 400, &monitors);
        assert_eq!((x2, y2), (200, 150));
    }

    #[test]
    fn clamps_to_primary_when_no_monitors_provided() {
        // With no monitors: position is kept, dimensions clamped to [220,1200]
        let (x, y, w, h) = clamp_to_monitors(-50, -50, 100, 100, &[]);
        // x and y are max(original, 0)
        assert_eq!((x, y), (0, 0));
        // width clamped up to minimum 220
        assert_eq!(w, 220);
        assert_eq!(h, 180);
    }

    #[test]
    fn clamps_dimensions_within_min_max_range() {
        let monitors = vec![MonitorRect { x: 0, y: 0, width: 1920, height: 1080 }];
        // Too small: 50×50 → clamped to 220×180
        let (_, _, w, h) = clamp_to_monitors(0, 0, 50, 50, &monitors);
        assert_eq!((w, h), (220, 180));
        // Too large: 2000×2000 → clamped to 1200×1200
        let (_, _, w2, h2) = clamp_to_monitors(0, 0, 2000, 2000, &monitors);
        assert_eq!((w2, h2), (1200, 1200));
    }

    #[test]
    fn stays_on_screen_across_dual_monitor_setup() {
        let monitors = vec![
            MonitorRect { x: 0, y: 0, width: 1920, height: 1080 },
            MonitorRect { x: 1920, y: 0, width: 1920, height: 1080 },
        ];
        // Position visible on second monitor (1920+100, 100) → kept intact
        let (x, y, w, h) = clamp_to_monitors(2020, 100, 320, 400, &monitors);
        assert_eq!((x, y, w, h), (2020, 100, 320, 400));

        // Position off both monitors → clamped to primary
        let (x2, _, _, _) = clamp_to_monitors(4100, 100, 320, 400, &monitors);
        assert!(x2 < 1920, "Should clamp to primary monitor");
    }

    // ── Broadcast allowlist ───────────────────────────────────────────────────

    #[test]
    fn broadcast_event_allowlist_pure_logic() {
        // Test the pure string matching logic used in spaces_broadcast_to_widgets
        let allowed = ["spaces://auth-state", "spaces://data-sync"];
        let blocked = [
            "spaces://mutation",
            "spaces://navigate",
            "arbitrary-event",
            "spaces://auth-state\n",
            "",
        ];
        for ev in allowed {
            assert!(
                matches!(ev, "spaces://auth-state" | "spaces://data-sync"),
                "Should allow: {ev}"
            );
        }
        for ev in blocked {
            assert!(
                !matches!(ev, "spaces://auth-state" | "spaces://data-sync"),
                "Should block: {ev:?}"
            );
        }
    }

    // ── Default sizes ─────────────────────────────────────────────────────────

    #[test]
    fn default_size_for_type_covers_all_widget_types() {
        for wt in WIDGET_TYPES {
            let (w, h) = default_size_for_type(wt);
            assert!(w >= 220, "Width too small for {wt}");
            assert!(h >= 180, "Height too small for {wt}");
        }
        // Unknown type falls back to safe defaults
        let (w, h) = default_size_for_type("unknown");
        assert_eq!((w, h), (320, 360));
    }

    // ── Capability / Hub-only guard ──────────────────────────────────────────

    #[test]
    fn require_main_label_rejects_widget_windows() {
        assert!(require_main_label("main").is_ok());
        let id = "550e8400-e29b-41d4-a716-446655440000";
        let widget = widget_label("tasks", id).unwrap();
        assert!(require_main_label(&widget).is_err());
        assert!(require_main_label("widget-ai-550e8400-e29b-41d4-a716-446655440000").is_err());
        assert!(require_main_label("").is_err());
    }
}
