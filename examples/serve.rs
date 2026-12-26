//! Test harness only (not shipped): serves the Rust core over localhost so it can be checked in a browser.
//! Windows' text reader is not there on other systems, so reading a screenshot goes to `tesseract` instead when it is installed.
use vitruvian::Store;
use std::io::{BufRead, BufReader, Read, Write};
use base64::Engine;

/// The same answer as src/ocr.rs, from tesseract's word table.
fn read_shot(body: &[u8]) -> Option<String> {
    let v: serde_json::Value = serde_json::from_slice(body).ok()?;
    let png = base64::engine::general_purpose::STANDARD.decode(v["png"].as_str()?).ok()?;
    let mut run = std::process::Command::new("tesseract").env("OMP_THREAD_LIMIT", "1").args(["-", "-", "--psm", "11", "tsv"])
        .stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null()).spawn().ok()?;
    run.stdin.take()?.write_all(&png).ok()?;
    let out = String::from_utf8_lossy(&run.wait_with_output().ok()?.stdout).into_owned();
    let mut lines: Vec<(String, Vec<serde_json::Value>)> = Vec::new();
    for row in out.lines().skip(1) {
        let c: Vec<&str> = row.split('\t').collect();
        if c.len() < 12 || c[0] != "5" || c[11].trim().is_empty() { continue; }
        let n = |i: usize| c[i].parse::<f64>().unwrap_or(0.0);
        let id = c[1..5].join("-");
        if lines.last().is_none_or(|l| l.0 != id) { lines.push((id, Vec::new())); }
        lines.last_mut()?.1.push(serde_json::json!([c[11], n(6), n(7), n(8), n(9)]));
    }
    let lines: Vec<_> = lines.into_iter().map(|(_, w)| {
        let text = w.iter().filter_map(|x| x[0].as_str()).collect::<Vec<_>>().join(" ");
        serde_json::json!({"text": text, "words": w})
    }).collect();
    Some(serde_json::json!({"lines": lines}).to_string())
}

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
            let mut body = vec![0; len.min(vitruvian::SHOT_LIMIT)];
            r.read_exact(&mut body).ok()?;
            let mut it = first.split_whitespace();
            let (method, target) = (it.next()?, it.next()?);
            let (path, query) = target.split_once('?').unwrap_or((target, ""));
            if path == "/api/readshot" && cfg!(not(windows)) {
                if let Some(text) = read_shot(&body) {
                    let mut s = r.into_inner();
                    return write!(s, "HTTP/1.1 200 X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len()).ok();
                }
            }
            let res = store.handle(method, path, query, planner, &body);
            let mut s = r.into_inner();
            write!(s, "HTTP/1.1 {} X\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", res.code, res.kind, res.body.len()).ok()?;
            s.write_all(&res.body).ok()
        });
    }
}
