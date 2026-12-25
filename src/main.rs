// No console window in the finished Windows app.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

#[cfg(not(windows))]
fn main() { eprintln!("This desktop window is built for Windows. Use `cargo run --example serve` to test elsewhere."); }

#[cfg(windows)]
fn main() -> Result<(), Box<dyn std::error::Error>> {
    use vitruvian::Store;
    use std::{borrow::Cow, sync::Arc};
    use tao::{dpi::LogicalSize, event::{Event, WindowEvent}, event_loop::{ControlFlow, EventLoopBuilder}, window::WindowBuilder};
    use wry::{http::Response, MemoryUsageLevel, NewWindowResponse, WebContext, WebViewBuilder, WebViewExtWindows};

    // Everything lives beside the .exe: data, builds and the window's own cache.
    let exe = std::env::current_exe()?; // read once: an update renames this file while we run
    let root = exe.parent().ok_or("no folder")?.to_path_buf();
    let store = Arc::new(Store::new(root.clone()));

    // Started by the copy that just updated itself: give it a moment to let go of the window's cache.
    if std::env::args().any(|a| a == "--restarted") { std::thread::sleep(std::time::Duration::from_millis(1500)); }

    enum Ask { Zoom(f64), Restart } // what the page may ask of the window
    let events = EventLoopBuilder::<Ask>::with_user_event().build();
    let page = events.create_proxy();
    let window = WindowBuilder::new()
        .with_title("Vitruvian - A Warframe Companion")
        .with_inner_size(LogicalSize::new(1600.0, 960.0))
        .with_min_inner_size(LogicalSize::new(900.0, 600.0))
        .with_maximized(true)
        .build(&events)?;

    fn ours(url: &str) -> bool { url.starts_with("wf://localhost/") || url.starts_with("http://wf.localhost/") || url.starts_with("blob:") }
    fn outside(url: &str) { if url.starts_with("https://") { let _ = open::that_detached(url); } }

    let mut context = WebContext::new(Some(root.join("webview-cache")));
    let webview = WebViewBuilder::new_with_web_context(&mut context)
        .with_asynchronous_custom_protocol("wf".into(), move |_, request, responder| {
            let store = store.clone();
            std::thread::spawn(move || {
                let uri = request.uri();
                let planner = request.headers().get("X-Planner").is_some_and(|v| v == "1");
                let r = store.handle(request.method().as_str(), uri.path(), uri.query().unwrap_or(""), planner, request.body());
                let response = Response::builder().status(r.code).header("Content-Type", r.kind).header("Cache-Control", "no-store")
                    .body(Cow::Owned(r.body)).expect("valid response");
                responder.respond(response);
            });
        })
        .with_ipc_handler(move |message| {
            let ask = match message.body().as_str() {
                "restart" => Some(Ask::Restart),
                m => m.strip_prefix("zoom:").and_then(|v| v.parse().ok()).map(Ask::Zoom),
            };
            if let Some(ask) = ask { let _ = page.send_event(ask); }
        })
        .with_navigation_handler(|url| { let ok = ours(&url); if !ok { outside(&url); } ok })
        .with_new_window_req_handler(|url, _| { outside(&url); NewWindowResponse::Deny })
        .with_background_color((5, 9, 8, 255))
        .with_url("wf://localhost/")
        .build(&window)?;

    // Enlarge the whole page to suit the window. `applied` avoids redoing it on every resize step.
    let (mut hidden, mut size, mut applied) = (false, 1.0, 0.0);
    let fit = move |window: &tao::window::Window, webview: &wry::WebView, size: f64, applied: &mut f64| {
        let inner = window.inner_size().to_logical::<f64>(window.scale_factor());
        if inner.width < 1.0 || inner.height < 1.0 { return; } // minimised
        let scale = vitruvian::ui_scale(inner.width, inner.height, size);
        if scale != *applied && webview.zoom(scale).is_ok() { *applied = scale; }
    };
    fit(&window, &webview, size, &mut applied);
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait; // sleeps until Windows has something for us
        match event {
            Event::UserEvent(Ask::Zoom(v)) => { size = v; applied = 0.0; fit(&window, &webview, size, &mut applied); }
            Event::UserEvent(Ask::Restart) => {
                // if the new copy cannot start, stay open rather than vanish
                if std::process::Command::new(&exe).arg("--restarted").spawn().is_ok() { *flow = ControlFlow::Exit; }
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => *flow = ControlFlow::Exit,
            Event::WindowEvent { event: WindowEvent::ScaleFactorChanged { .. }, .. } => fit(&window, &webview, size, &mut applied),
            Event::WindowEvent { event: WindowEvent::Resized(_) | WindowEvent::Focused(_), .. } => {
                let min = window.is_minimized();
                if min != hidden { // stop drawing and give memory back while minimised
                    hidden = min;
                    let _ = webview.set_visible(!min);
                    let _ = webview.set_memory_usage_level(if min { MemoryUsageLevel::Low } else { MemoryUsageLevel::Normal });
                }
                if !min { fit(&window, &webview, size, &mut applied); }
            }
            _ => {}
        }
    })
}
