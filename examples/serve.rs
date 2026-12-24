//! Test harness only (not shipped): serves the Rust core over localhost so it can be checked in a browser.
use vitruvian::Store;
use std::io::{BufRead, BufReader, Read, Write};
fn main() {
    let store = std::sync::Arc::new(Store::new(std::env::args().nth(1).expect("folder").into()));
    for stream in std::net::TcpListener::bind("127.0.0.1:8766").expect("port").incoming().flatten() {
        let store = store.clone();
        std::thread::spawn(move || {
            let mut r = BufReader::new(stream);
            let mut first = String::new();
            r.read_line(&mut first).ok()?;
            let (mut len, mut planner) = (0usize, false);
            loop {
                let mut h = String::new();
                if r.read_line(&mut h).ok()? == 0 || h == "\r\n" { break; }
                let h = h.to_ascii_lowercase();
                if let Some(v) = h.strip_prefix("content-length:") { len = v.trim().parse().ok()?; }
                if h.trim() == "x-planner: 1" { planner = true; }
            }
            let mut body = vec![0; len.min(1_000_001)];
            r.read_exact(&mut body).ok()?;
            let mut it = first.split_whitespace();
            let (method, target) = (it.next()?, it.next()?);
            let (path, query) = target.split_once('?').unwrap_or((target, ""));
            let res = store.handle(method, path, query, planner, &body);
            let mut s = r.into_inner();
            write!(s, "HTTP/1.1 {} X\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", res.code, res.kind, res.body.len()).ok()?;
            s.write_all(&res.body).ok()
        });
    }
}
