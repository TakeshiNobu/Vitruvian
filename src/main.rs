// No console window in the finished Windows app.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

#[cfg(not(windows))]
fn main() { eprintln!("This desktop window is built for Windows. Use `cargo run --example serve` to test elsewhere."); }

#[cfg(windows)]
fn main() -> Result<(), Box<dyn std::error::Error>> {
    use vitruvian::Store;
    use std::{borrow::Cow, sync::Arc};
    use tao::{dpi::LogicalSize, event::{Event, WindowEvent}, event_loop::{ControlFlow, EventLoop}, window::WindowBuilder};
    use wry::{http::Response, MemoryUsageLevel, NewWindowResponse, WebContext, WebViewBuilder, WebViewExtWindows};

    // Everything lives beside the .exe: data, builds and the window's own cache.
    let root = std::env::current_exe()?.parent().ok_or("no folder")?.to_path_buf();
    let store = Arc::new(Store::new(root.clone()));
    let background = store.clone();
    std::thread::spawn(move || background.auto());

    let events = EventLoop::new();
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
        .with_navigation_handler(|url| { let ok = ours(&url); if !ok { outside(&url); } ok })
        .with_new_window_req_handler(|url, _| { outside(&url); NewWindowResponse::Deny })
        .with_background_color((5, 9, 8, 255))
        .with_url("wf://localhost/")
        .build(&window)?;

    let mut hidden = false;
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait; // sleeps until Windows has something for us
        if let Event::WindowEvent { event, .. } = event {
            match event {
                WindowEvent::CloseRequested => *flow = ControlFlow::Exit,
                WindowEvent::Resized(_) | WindowEvent::Focused(_) => {
                    let min = window.is_minimized();
                    if min != hidden { // stop drawing and give memory back while minimised
                        hidden = min;
                        let _ = webview.set_visible(!min);
                        let _ = webview.set_memory_usage_level(if min { MemoryUsageLevel::Low } else { MemoryUsageLevel::Normal });
                    }
                }
                _ => {}
            }
        }
    })
}
