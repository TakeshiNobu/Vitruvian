//! Vitruvian core, a local Warframe companion. Never reads, launches or modifies the game.
pub mod codex;
mod gear;
mod news;
mod ocr;
mod update;
pub mod world;

use base64::Engine;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha512};
use std::collections::HashMap;
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub type Res<T> = Result<T, Box<dyn std::error::Error + Send + Sync>>;

const SOURCE: &str = "https://registry.npmjs.org/@wfcd/items/latest"; // community game database
const FILES: [&str; 11] = ["Warframes", "Primary", "Secondary", "Melee", "Arch-Gun", "Arch-Melee", "SentinelWeapons", "Sentinels", "Pets", "Mods", "Arcanes"];
const SHOP: [&str; 4] = ["Skins", "Glyphs", "Sigils", "Quests"]; // read once per update for Baro's pictures, not kept
const LIVE: &str = "https://api.warframestat.us/pc?language=en";
pub const SHOT_LIMIT: usize = 80_000_000; // a pasted screenshot; everything else the page sends is small
const DROP: [&str; 2] = ["patchlogs", "description_long"]; // never stored
const SLIM: [&str; 3] = ["drops", "components", "introduced"]; // not needed by the arsenal screens

macro_rules! asset { ($p:literal, $t:literal) => { ($p, $t, include_bytes!(concat!("../static/", $p)) as &[u8]) }; }

include!("assets.rs");

pub fn now(fmt: &str) -> String { chrono::Local::now().format(fmt).to_string() }
fn epoch() -> f64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0) }

/// How much to enlarge the page for a window of this size (in Windows' own scaled units).
/// The layout is drawn for about 1700 x 960; bigger windows get bigger text and controls, not more empty space.
/// `size` is the choice in Settings. Never leaves less than 1010 units of width, where the narrow layout starts.
pub fn ui_scale(width: f64, height: f64, size: f64) -> f64 {
    let size = if size.is_finite() { size.clamp(0.5, 2.0) } else { 1.0 };
    let auto = (width / 1700.0).min(height / 960.0).clamp(1.0, 3.0);
    let room = (width / 1010.0).max(1.0);
    ((auto * size).min(room) * 20.0 + 1e-6).floor() / 20.0
}

pub struct Reply { pub code: u16, pub kind: &'static str, pub body: Vec<u8> }
fn reply(code: u16, v: &Value) -> Reply { Reply { code, kind: "application/json", body: v.to_string().into_bytes() } }

pub struct Store {
    pub root: PathBuf,
    updating: Mutex<()>,
    writing: Mutex<()>,
    live: Mutex<Option<(f64, bool, Value)>>,
    stock: Mutex<Option<codex::Stock>>, // Baro's items with their pictures, so the index is read once per visit
    noted: Mutex<(f64, Option<String>)>, // last patch notes request, and what went wrong
    gear: Mutex<()>, // weapon configs and the loadouts that use them are read and written as one
    comes: Mutex<HashMap<String, HashMap<String, gear::Kinds>>>, // the polarities weapons come with, only while old loadouts are taken in
    pub(crate) names: Mutex<Option<(Vec<Option<SystemTime>>, Arc<HashMap<String, String>>)>>,
}

impl Store {
    pub fn new(root: PathBuf) -> Self { Store { root, updating: Mutex::new(()), writing: Mutex::new(()), gear: Mutex::new(()), comes: Mutex::new(HashMap::new()), names: Mutex::new(None), live: Mutex::new(None), stock: Mutex::new(None), noted: Mutex::new((0.0, None)) } }
    fn data(&self, n: &str) -> PathBuf { self.root.join("data").join(format!("{n}.json")) }
    pub fn has(&self, n: &str) -> bool { self.data(n).is_file() }
    pub fn modified(&self, n: &str) -> Option<SystemTime> { std::fs::metadata(self.data(n)).and_then(|m| m.modified()).ok() }
    /// Read a data file. Nothing is kept in memory afterwards, to stay light while the game runs.
    pub fn load(&self, n: &str) -> Value {
        std::fs::read(self.data(n)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null)
    }
    fn write(&self, path: &std::path::Path, bytes: &[u8]) -> Res<()> {
        let _guard = self.writing.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(dir) = path.parent() { std::fs::create_dir_all(dir)?; }
        let tmp = path.with_extension("tmp");
        std::fs::write(&tmp, bytes)?;
        std::fs::rename(&tmp, path)?;
        Ok(())
    }
    pub fn save(&self, n: &str, v: &Value) -> Res<()> { self.write(&self.data(n), v.to_string().as_bytes()) }
    pub fn extras(&self) -> Value {
        let file = std::fs::read(self.root.join("extras.json")).ok();
        serde_json::from_slice(file.as_deref().unwrap_or(include_bytes!("../extras.json"))).unwrap_or(Value::Null)
    }

    pub fn get(&self, url: &str) -> Res<Vec<u8>> { self.get_within(url, 180) }

    fn get_within(&self, url: &str, seconds: u64) -> Res<Vec<u8>> {
        use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
        let tls = TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build();
        let agent: ureq::Agent = ureq::Agent::config_builder().tls_config(tls).timeout_global(Some(Duration::from_secs(seconds))).build().into();
        let mut res = agent.get(url).header("User-Agent", "vitruvian").call()?;
        Ok(res.body_mut().with_config().limit(500_000_000).read_to_vec()?)
    }

    /// Download an npm tarball, check it, and parse only the named files. Nothing is unpacked to disk.
    pub fn tarball(&self, meta: &Value, wanted: &[&str]) -> Res<Vec<Value>> {
        let dist = &meta["dist"];
        let blob = self.get(codex::text(dist, "tarball"))?;
        let digest = codex::text(dist, "integrity").strip_prefix("sha512-").ok_or("unsupported checksum")?;
        if base64::engine::general_purpose::STANDARD.encode(Sha512::digest(&blob)) != digest {
            return Err("download failed its integrity check".into());
        }
        let mut found: Vec<Option<Value>> = wanted.iter().map(|_| None).collect();
        let mut tar = tar::Archive::new(flate2::read::GzDecoder::new(&blob[..]));
        for item in tar.entries()? {
            let mut item = item?;
            let path = item.path()?.to_string_lossy().into_owned();
            if let Some(i) = wanted.iter().position(|w| *w == path) {
                let mut bytes = Vec::new();
                item.read_to_end(&mut bytes)?;
                let mut v: Value = serde_json::from_slice(&bytes)?;
                if let Some(rows) = v.as_array_mut() {
                    for row in rows { if let Some(o) = row.as_object_mut() { for k in DROP { o.shift_remove(k); } } }
                }
                found[i] = Some(v);
            }
        }
        found.into_iter().collect::<Option<Vec<_>>>().ok_or_else(|| "download is missing a file".into())
    }

    /// The public world state, fetched at most once a minute. On failure the last good copy is kept.
    /// Live info, asked for at most once a minute. `de` reads DE's feed first, with warframestat.us as backup.
    fn live(&self, de: bool) -> Value {
        let mut cache = self.live.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((at, was, out)) = cache.as_ref() {
            if *was == de && epoch() - at < 60.0 { return out.clone(); }
        }
        let fetch = |url: &str| self.get_within(url, 20).and_then(|b| Ok(serde_json::from_slice::<Value>(&b)?));
        let mut problems = Vec::new();
        let mut got = None;
        if de {
            match fetch(world::FEED).map(|raw| world::read(&raw, (epoch() * 1000.0) as i64)) {
                Ok(Some(data)) => got = Some(("Digital Extremes", data)),
                Ok(None) => problems.push("Digital Extremes: unexpected reply".to_string()),
                Err(e) => problems.push(format!("Digital Extremes: {e}")),
            }
        }
        if got.is_none() {
            match fetch(LIVE) {
                Ok(data) if data.is_object() => got = Some(("warframestat.us", data)),
                Ok(_) => problems.push("warframestat.us: unexpected reply".to_string()),
                Err(e) => problems.push(format!("warframestat.us: {e}")),
            }
        }
        let why = problems.join("; ");
        let out = match got {
            Some((source, mut data)) => {
                self.picture_stock(&mut data);
                json!({"fetched": epoch(), "source": source, "data": data, "note": why})
            }
            None => {
                let old = cache.as_ref().map(|c| c.2.clone()).unwrap_or(Value::Null);
                json!({"fetched": old["fetched"], "source": old["source"], "data": old["data"], "error": why})
            }
        };
        *cache = Some((epoch(), de, out.clone()));
        out
    }

    /// Give everything Baro sells its picture, group and codex page. Works with either live source.
    fn picture_stock(&self, data: &mut Value) {
        let when = self.modified("pictures");
        let mut memo = self.stock.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(t) = data.get_mut("voidTrader") { codex::picture(t, &mut memo, when, || self.load("pictures")); }
        for t in data.get_mut("voidTraders").and_then(Value::as_array_mut).into_iter().flatten() {
            codex::picture(t, &mut memo, when, || self.load("pictures"));
        }
    }

    /// Patch notes from warframe.com. Asked for only while the News page is open: the list at most every five
    /// minutes, a page when it is opened. Read pages are kept on disk, so they still open offline.
    fn notes(&self, de: bool, force: bool, id: Option<&str>) -> Res<Value> {
        let mut tried = self.noted.lock().unwrap_or_else(|e| e.into_inner());
        let mut have = self.load("notes");
        let fetch = |url: &str| self.get_within(url, 30).map(|b| String::from_utf8_lossy(&b).into_owned());
        if let Some(id) = id.filter(|id| news::is_version(id)) {
            let note = have["notes"].as_array_mut().into_iter().flatten().find(|n| n["id"] == id).ok_or("not found")?;
            // notes are often extended after release, so a page is read again after six hours
            if de && epoch() - note["read"].as_f64().unwrap_or(0.0) > 21600.0 {
                match fetch(&format!("{}/{id}", news::INDEX)).and_then(|h| news::page(&h).ok_or_else(|| "unexpected reply".into())) {
                    Ok((date, blocks)) => {
                        if !date.is_null() { note["date"] = date; }
                        note["blocks"] = Value::Array(blocks);
                        note["read"] = json!(epoch());
                        let note = note.clone();
                        self.save("notes", &have)?;
                        return Ok(note);
                    }
                    Err(e) if note["blocks"].is_null() => return Err(e),
                    Err(_) => {} // the copy we have is still good to read
                }
            }
            return if note["blocks"].is_null() { Err("not downloaded yet".into()) } else { Ok(note.clone()) };
        }
        if de && epoch() - have["fetched"].as_f64().unwrap_or(0.0).max(tried.0) > if force { 30.0 } else { 300.0 } {
            let got = fetch(news::INDEX).and_then(|h| news::index(&h).ok_or_else(|| "unexpected reply".into()));
            *tried = (epoch(), got.as_ref().err().map(|e| e.to_string()));
            if let Ok(mut notes) = got {
                for n in &mut notes { // keep what was read before, unless the title shows it has grown
                    if let Some(old) = have["notes"].as_array().into_iter().flatten().find(|o| o["id"] == n["id"]) {
                        if n["date"].is_null() { n["date"] = old["date"].clone(); }
                        n["blocks"] = old["blocks"].clone();
                        n["read"] = if old["title"] == n["title"] { old["read"].clone() } else { json!(0) };
                    }
                }
                have = json!({"fetched": epoch(), "notes": notes});
                self.save("notes", &have)?;
            }
        }
        for n in have["notes"].as_array_mut().into_iter().flatten() { if let Some(o) = n.as_object_mut() { o.shift_remove("blocks"); o.shift_remove("read"); } }
        Ok(json!({"fetched": have["fetched"], "notes": have["notes"], "error": tried.1}))
    }

    fn version(&self) -> Value {
        let v = self.load("version");
        if v.is_object() { v } else { json!({"version": null, "checked": 0}) }
    }

    pub fn update(&self, force: bool) -> Res<Value> {
        let _guard = self.updating.lock().unwrap_or_else(|e| e.into_inner());
        let meta: Value = serde_json::from_slice(&self.get(SOURCE)?)?;
        let v = codex::text(&meta, "version").to_string();
        let state = self.version();
        let files: Vec<&str> = FILES.iter().chain(codex::EXTRA_FILES.iter()).copied().collect();
        let tracked = state["codex"].as_bool().unwrap_or(false);
        let have = tracked && files.iter().all(|n| self.has(n)) && self.has("pictures");
        let changed = state["version"].as_str() != Some(v.as_str());
        let mut updated = false;
        if changed || !have || force {
            let paths: Vec<String> = files.iter().chain(&SHOP).map(|n| format!("package/data/json/{n}.json")).collect();
            let new = self.tarball(&meta, &paths.iter().map(String::as_str).collect::<Vec<_>>())?;
            if tracked { // compare before replacing, so the codex can highlight changes
                let before = self.load("Components");
                let after = &new[files.iter().position(|n| *n == "Components").unwrap()];
                for (n, items) in files.iter().zip(&new) { codex::diff(self, n, &self.load(n), items, &before, after)?; }
            }
            for (n, items) in files.iter().zip(&new) { self.save(n, items)?; }
            self.save("pictures", &codex::pictures(files.iter().chain(&SHOP).copied().zip(&new)))?;
            updated = changed;
        }
        let mut versions: Map<String, Value> = state["sources"].as_object().cloned().unwrap_or_default();
        let rules = self.has("stances") && self.has("fits");
        let problems = codex::side_sources(self, &mut versions, force);
        updated |= !rules && self.has("stances") && self.has("fits"); // first run with this data: have the page load it now
        self.save("version", &json!({"version": v, "checked": epoch(), "codex": true, "sources": versions}))?;
        Ok(json!({"updated": updated, "version": v, "problems": problems}))
    }

    /// Rivens live in their own folder inside `builds`, so copying or backing up `builds` takes them along.
    fn rivens(&self) -> Value { Self::folder(&self.root.join("builds").join("rivens")) }

    /// Every readable .json file directly inside a folder, in name order.
    fn folder(dir: &std::path::Path) -> Value {
        let mut paths: Vec<PathBuf> = std::fs::read_dir(dir).into_iter().flatten()
            .filter_map(|e| e.ok().map(|e| e.path())).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
        paths.sort();
        Value::Array(paths.iter().filter_map(|p| serde_json::from_slice(&std::fs::read(p).ok()?).ok()).collect())
    }

    fn post(&self, path: &str, body: &[u8]) -> Res<Value> {
        if body.len() > if path == "/api/readshot" { SHOT_LIMIT } else { 1_000_000 } { return Err("too large".into()); }
        let mut body: Value = if body.is_empty() { json!({}) } else { serde_json::from_slice(body)? };
        let builds = self.root.join("builds");
        match path {
            "/api/update" => self.update(body["force"].as_bool().unwrap_or(false)),
            "/api/readshot" => ocr::read(&base64::engine::general_purpose::STANDARD.decode(codex::text(&body, "png"))?),
            "/api/seen" => codex::seen(self, &body),
            "/api/appcheck" => self.app_check(),
            "/api/appupdate" => self.app_install(),
            "/api/save" => {
                let name = slug(codex::text(&body, "name"))?;
                let file = builds.join(format!("{name}.json"));
                if file.exists() { // keep the previous copy so a save can be undone
                    self.keep_old(&file, &format!("{name} {}", now("%Y%m%d-%H%M%S")))?;
                }
                body.as_object_mut().ok_or("bad build")?.insert("name".into(), name.clone().into());
                self.save_loadout(&file, &mut body)?;
                Ok(json!({"ok": true, "name": name}))
            }
            "/api/add" => { // a build from someone else: always a new file, whatever it is called
                let name = Self::free_name(&builds, codex::text(&body, "name"));
                body.as_object_mut().ok_or("bad build")?.insert("name".into(), name.clone().into());
                self.save_loadout(&builds.join(format!("{name}.json")), &mut body)?;
                Ok(json!({"ok": true, "name": name}))
            }
            "/api/gear" => { self.save_set(codex::text(&body, "role"), &body["entry"])?; Ok(json!({"ok": true})) }
            "/api/delete" => {
                let name = slug(codex::text(&body, "name"))?;
                let file = builds.join(format!("{name}.json"));
                if file.exists() { self.keep_old(&file, &format!("{name} deleted {}", epoch() as u64))?; std::fs::remove_file(&file)?; }
                Ok(json!({"ok": true}))
            }
            "/api/riven" | "/api/rivendelete" => {
                let id = riven_id(codex::text(&body, "id"))?;
                let (file, old) = (builds.join("rivens").join(format!("{id}.json")), builds.join("history"));
                let gone = path == "/api/rivendelete";
                if !gone && (codex::text(&body, "weapon").is_empty() || !body["stats"].is_array()) { return Err("not a riven".into()); }
                if file.exists() { // edits and deletes both leave the previous copy behind
                    std::fs::create_dir_all(&old)?;
                    std::fs::copy(&file, old.join(format!("riven {id} {}.json", now("%Y%m%d-%H%M%S"))))?;
                }
                if !gone { self.write(&file, serde_json::to_string_pretty(&body)?.as_bytes())?; }
                else if file.exists() { std::fs::remove_file(&file)?; }
                Ok(json!({"ok": true}))
            }
            _ => Err("not found".into()),
        }
    }

    /// The name, or the name with a number behind it when that file exists. Short enough that saving it again keeps the number.
    fn free_name(builds: &std::path::Path, name: &str) -> String {
        let name: String = slug(name).unwrap_or_else(|_| "Shared loadout".into()).chars().take(54).collect();
        let mut name = name.trim().to_string();
        let device = name.to_ascii_uppercase(); // Windows keeps these names for itself, with any ending
        if ["CON", "PRN", "AUX", "NUL"].contains(&device.as_str()) || (device.chars().count() == 4 && (device.starts_with("COM") || device.starts_with("LPT"))) { name += " build"; }
        (1..).map(|n| if n == 1 { name.clone() } else { format!("{name} {n}") }).find(|n| !builds.join(format!("{n}.json")).exists()).expect("a free name")
    }

    /// Answer one request from the app's own window.
    pub fn handle(&self, method: &str, path: &str, query: &str, planner: bool, body: &[u8]) -> Reply {
        if method == "POST" {
            if !planner { return reply(403, &json!({"error": "forbidden"})); }
            return match self.post(path, body) { Ok(v) => reply(200, &v), Err(e) => reply(400, &json!({"error": e.to_string()})) };
        }
        let page = if path == "/" { "index.html" } else { &path[1..] };
        if let Some((_, kind, bytes)) = ASSETS.iter().find(|a| a.0 == page) {
            return Reply { code: 200, kind, body: bytes.to_vec() };
        }
        let q = params(query);
        let get = |k: &str| q.get(k).map(String::as_str);
        let found = match path {
            "/api/data" => {
                let mut out = Map::new();
                for n in FILES.into_iter().chain(["Archwing"]) { // that one is stored with the codex files
                    let mut rows = self.load(n);
                    if !rows.is_array() { rows = json!([]); }
                    for row in rows.as_array_mut().into_iter().flatten() {
                        let never = codex::unreleased(n, row); // still sent, so a saved build that holds one can name it
                        if let Some(o) = row.as_object_mut() {
                            for k in SLIM { o.shift_remove(k); }
                            if never { o.insert("unreleased".into(), true.into()); }
                        }
                    }
                    out.insert(n.into(), rows);
                }
                let bound: std::collections::HashSet<String> = out["Warframes"].as_array().into_iter().flatten()
                    .flat_map(|w| w["exalted"].as_array().into_iter().flatten()).filter_map(|x| x.as_str().map(String::from)).collect();
                let mut misc = self.load("Misc");
                let exalted: Vec<Value> = misc.as_array_mut().map(std::mem::take).unwrap_or_default().into_iter()
                    .filter(|x| bound.contains(codex::text(x, "uniqueName")))
                    .map(|mut x| { if let Some(o) = x.as_object_mut() { for k in SLIM { o.shift_remove(k); } } x }).collect();
                out.insert("Exalted".into(), Value::Array(exalted));
                out.insert("version".into(), self.version()["version"].clone());
                out.insert("stances".into(), self.load("stances"));
                out.insert("fits".into(), self.load("fits"));
                Ok(Value::Object(out))
            }
            "/api/codex" => match get("cat") { Some(c) => codex::listing(self, c), None => Ok(codex::index(self)) },
            "/api/entry" => codex::entry(self, get("file").unwrap_or(""), get("name").unwrap_or("")),
            "/api/builds" => Ok(self.builds()),
            "/api/gear" => Ok(self.sets()),
            "/api/rivens" => Ok(self.rivens()),
            "/api/live" => Ok(self.live(get("de") != Some("0"))),
            "/api/notes" => self.notes(get("de") != Some("0"), get("force") == Some("1"), get("id")),
            "/api/about" => Ok(json!({"app": env!("CARGO_PKG_VERSION"), "data": self.version()["version"], "checked": self.version()["checked"]})),
            "/api/patchnotes" => Ok(update::patch_notes()),
            _ => Err("not found".into()),
        };
        match found { Ok(v) => reply(200, &v), Err(e) => reply(404, &json!({"error": e.to_string()})) }
    }
}

fn slug(name: &str) -> Res<String> {
    let kept: String = name.chars().filter(|c| c.is_alphanumeric() || matches!(c, '_' | ' ' | '-')).collect();
    let s: String = kept.trim().chars().take(60).collect();
    if s.is_empty() { return Err("build needs a name with letters or numbers".into()); }
    Ok(s)
}

/// A riven's id is also its file name, so only plain letters, digits and dashes are allowed.
fn riven_id(id: &str) -> Res<&str> {
    let ok = !id.is_empty() && id.len() <= 40 && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-');
    if ok { Ok(id) } else { Err("bad riven id".into()) }
}

fn params(query: &str) -> HashMap<String, String> {
    let decode = |s: &str| {
        let b = s.as_bytes();
        let (mut out, mut i) = (Vec::new(), 0);
        while i < b.len() {
            let hex = (b[i] == b'%').then(|| b.get(i + 1..i + 3)).flatten()
                .and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok());
            match hex { Some(c) => { out.push(c); i += 3; } None => { out.push(if b[i] == b'+' { b' ' } else { b[i] }); i += 1; } }
        }
        String::from_utf8_lossy(&out).into_owned()
    };
    query.split('&').filter_map(|p| p.split_once('=')).map(|(k, v)| (decode(k), decode(v))).collect()
}

#[cfg(test)]
mod tests {
    use super::{ui_scale, Store};
    use serde_json::json;

    #[test]
    fn rivens_are_kept_apart_from_loadouts() {
        let root = std::env::temp_dir().join(format!("vitruvian-rivens-{}", std::process::id()));
        let store = Store::new(root.clone());
        let send = |path: &str, v: serde_json::Value| store.handle("POST", path, "", true, v.to_string().as_bytes()).code;
        assert_eq!(send("/api/save", json!({"name": "Mine", "items": {}})), 200);
        assert_eq!(send("/api/riven", json!({"id": "r1", "weapon": "Soma", "stats": []})), 200);
        assert_eq!(store.builds().as_array().unwrap().len(), 1); // a riven never shows up as a loadout
        assert_eq!(store.rivens()[0]["weapon"], "Soma");
        for id in ["", "../Mine", "a/b", "a.b"] { assert_eq!(send("/api/riven", json!({"id": id, "weapon": "Soma", "stats": []})), 400); }
        assert_eq!(send("/api/riven", json!({"id": "r1"})), 400);
        assert_eq!(send("/api/rivendelete", json!({"id": "r1"})), 200);
        assert!(store.rivens().as_array().unwrap().is_empty());
        assert_eq!(std::fs::read_dir(root.join("builds").join("history")).unwrap().count(), 1); // the deleted one can be put back
        assert_eq!(store.builds().as_array().unwrap().len(), 1);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_shared_build_never_replaces_one_of_yours() {
        let root = std::env::temp_dir().join(format!("vitruvian-shared-{}", std::process::id()));
        let store = Store::new(root.clone());
        let send = |path: &str, v: serde_json::Value| {
            let r = store.handle("POST", path, "", true, v.to_string().as_bytes());
            assert_eq!(r.code, 200);
            serde_json::from_slice::<serde_json::Value>(&r.body).unwrap()["name"].as_str().unwrap_or("").to_string()
        };
        send("/api/save", json!({"name": "Nova", "mine": true}));
        assert_eq!(send("/api/add", json!({"name": "Nova"})), "Nova 2");
        assert_eq!(send("/api/add", json!({"name": "../Nova"})), "Nova 3");
        assert_eq!(send("/api/add", json!({"name": "??"})), "Shared loadout");
        assert_eq!(send("/api/add", json!({"name": "con"})), "con build");
        let long = "x".repeat(80);
        send("/api/save", json!({"name": long, "mine": true}));
        send("/api/add", json!({"name": long}));
        let second = send("/api/add", json!({"name": long}));
        assert_eq!(send("/api/save", json!({"name": second})), second); // saving it again hits the same file, not yours
        assert_eq!(store.builds().as_array().unwrap().iter().filter(|b| b["mine"] == true).count(), 2);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn page_grows_with_the_window() {
        assert_eq!(ui_scale(1600.0, 960.0, 1.0), 1.0); // the starting window
        assert_eq!(ui_scale(900.0, 600.0, 1.0), 1.0); // the smallest window
        assert_eq!(ui_scale(1920.0, 1010.0, 1.0), 1.05);
        assert_eq!(ui_scale(3440.0, 1367.0, 1.0), 1.4); // maximised ultrawide: height decides
        assert_eq!(ui_scale(3440.0, 1367.0, 1.3), 1.85);
        assert_eq!(ui_scale(1200.0, 900.0, 1.3), 1.15); // stays out of the narrow layout
        assert_eq!(ui_scale(1600.0, 960.0, f64::NAN), 1.0);
    }
}
