//! One set of configs per weapon, used by every loadout.
//!
//! `builds/weapons/<weapon>.json` holds the configs. A loadout file keeps a copy of them, so an older Vitruvian can
//! still open it, and a `gear` note per slot: `pick`, the config this loadout has selected, and `mark`, a fingerprint
//! of the copy. A copy that no longer fits its mark was changed by something else (an older version, a file put back
//! by hand), so its configs are added to the weapon's set instead of being ignored. Nothing is dropped on the way.
use crate::{codex::text, now, slug, Res, Store};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha512};
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// Whose configs are shared. A kind added here is taken in from the saved loadouts by itself the next time the app opens.
const SHARED: [&str; 6] = ["Primary", "Secondary", "Melee", "Arch-Gun", "Arch-Melee", "SentinelWeapons"];
const OLD_MOST: usize = 20; // an older version skips a weapon with more configs than this

type Pool = BTreeMap<String, Value>;
pub(crate) type Kinds = BTreeMap<String, Vec<String>>; // per kind of slot, its polarities
struct Loadout { path: PathBuf, body: Value }

fn list<'a>(v: &'a Value, k: &str) -> &'a [Value] { v[k].as_array().map_or(&[], Vec::as_slice) }
fn forma(e: &Value) -> u64 { e["forma"].as_u64().unwrap_or(0) }
fn name(e: &Value, i: usize) -> &str { e["names"][i].as_str().unwrap_or("").trim() }
fn uid(c: &Value) -> &str { text(c, "uid") }
fn new_uid() -> String {
    static N: AtomicU64 = AtomicU64::new(0);
    let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos() as u64);
    format!("{t:x}-{:x}", N.fetch_add(1, Ordering::Relaxed))
}

/// Which set a slot's weapon uses, or None when it is not shared or not in a shape we know.
/// A Necramech's arch-gun keeps a set apart from the same gun on the Archwing, because one loadout can hold both.
fn key(role: &str, e: &Value) -> Option<String> {
    let configs = list(e, "configs");
    let first = configs.first()?;
    let (item, cat) = (first["item"].as_str()?, first["cat"].as_str()?);
    let ok = SHARED.contains(&cat) && !item.is_empty() && configs.iter().all(|c| c["item"] == item && c["slots"].is_array())
        && (e["active"].as_u64()? as usize) < configs.len();
    ok.then(|| if role == "mechgun" { format!("{item} on Necramech") } else { item.to_string() })
}
fn mine(l: &Value) -> bool { l["items"].is_object() && l["shared"] != true }
fn mark(e: &Value) -> String { Sha512::digest(e.to_string()).iter().take(8).map(|b| format!("{b:02x}")).collect() }

// ---------- comparing configs ----------
/// Per kind of slot what is in it, without the empty end, so an older slot layout compares the same.
fn slots<T: PartialEq + Default>(c: &Value, read: impl Fn(&Value) -> T) -> BTreeMap<String, Vec<T>> {
    let mut out: BTreeMap<String, Vec<T>> = BTreeMap::new();
    for s in list(c, "slots") { out.entry(text(s, "kind").into()).or_default().push(read(s)); }
    for v in out.values_mut() { while v.last().is_some_and(|x| *x == T::default()) { v.pop(); } }
    out.retain(|_, v| !v.is_empty());
    out
}
fn mods(c: &Value) -> BTreeMap<String, Vec<(String, u64)>> {
    slots(c, |s| s["id"].as_str().filter(|x| !x.is_empty()).map_or_else(Default::default, |id| (id.to_string(), s["rank"].as_u64().unwrap_or(0))))
}
fn polarity(p: &str) -> String { if p == "omni" { "universal" } else { p }.into() }
fn polarities(c: &Value) -> Kinds {
    let mut out = slots(c, |s| polarity(text(s, "pol")));
    out.remove("Arcane");
    out
}
/// What belongs to the item and may simply not be filled in yet.
const FACTS: [&str; 4] = ["valence", "evo", "parts", "helminth"];
fn unset(k: &str, v: &Value) -> bool {
    match v {
        Value::Null => true,
        Value::Array(a) => a.iter().all(|x| x.is_null() || x == ""),
        Value::Object(o) if k == "evo" => o.iter().all(|(k, v)| v.is_null() || v == "" || (k == "on" && v == false)),
        _ => false,
    }
}
fn same_facts(x: &Value, y: &Value) -> bool { FACTS.iter().all(|k| unset(k, &x[*k]) || x[*k] == y[*k]) }
fn has_build(c: &Value, name: &str) -> bool { !name.is_empty() || !mods(c).is_empty() || !text(c, "custom").trim().is_empty() || !text(c, "notes").trim().is_empty() }

impl Store {
    fn weapons(&self) -> PathBuf { self.root.join("builds").join("weapons") }

    /// Are these the polarities the weapon comes with? False when the game data cannot tell.
    fn factory(&self, c: &Value) -> bool {
        let tidy = |m: Kinds| -> Kinds { m.into_iter().map(|(k, mut v)| { v.retain(|p| !p.is_empty()); v.sort(); (k, v) }).filter(|(_, v)| !v.is_empty()).collect() };
        let (cat, item) = (text(c, "cat"), text(c, "item"));
        let mut memo = self.comes.lock().unwrap_or_else(|e| e.into_inner());
        for file in [cat, "Misc"] { // weapons that belong to a Warframe are in Misc
            let from = memo.entry(file.to_string()).or_insert_with(|| self.load(file).as_array().into_iter().flatten().map(|it| {
                let one = |k: &str| vec![polarity(text(it, k))];
                (text(it, "name").to_string(), tidy(Kinds::from([
                    ("Mod".into(), list(it, "polarities").iter().filter_map(|p| p.as_str().map(polarity)).collect()),
                    ("Exilus".into(), one("exilusPolarity")), ("Stance".into(), one("stancePolarity"))])))
            }).collect());
            if let Some(own) = from.get(item) { return *own == tidy(polarities(c)); }
        }
        // beast claws are not in the game data: they come with one Precept slot, for the Posture
        cat == "SentinelWeapons" && item.ends_with(" Claws") && tidy(polarities(c)) == Kinds::from([("Stance".into(), vec!["penjaga".into()])])
    }
    /// Does `y` hold everything `x` does?
    fn covers(&self, y: (&Value, &str), x: (&Value, &str)) -> bool {
        let same = |k: &str| text(x.0, k).trim().is_empty() || text(x.0, k).trim() == text(y.0, k).trim();
        (x.1.is_empty() || x.1 == y.1) && mods(x.0) == mods(y.0) && text(x.0, "custom").trim() == text(y.0, "custom").trim() && same("notes")
            && same_facts(x.0, y.0) && (polarities(x.0) == polarities(y.0) || self.factory(x.0))
    }

    /// Add one loadout's configs to a weapon's set and say which one that loadout has selected.
    /// `used` are the selected configs of other loadouts: an empty one among them is not filled in.
    fn merge(&self, set: &mut Value, e: &Value, label: &str, used: &mut HashSet<String>) -> String {
        let active = e["active"].as_u64().unwrap_or(0) as usize;
        let configs = list(e, "configs");
        let (most, reactor) = (forma(set).max(forma(e)), set["reactor"] != false || e["reactor"] != false);
        if most > 0 { set["forma"] = most.into(); }
        if reactor { set.as_object_mut().map(|o| o.shift_remove("reactor")); }
        let builds = configs.iter().enumerate().filter(|(i, c)| has_build(c, name(e, *i))).count();
        let mut pick = None;
        for (i, c) in configs.iter().enumerate() {
            let (own, have) = (name(e, i), list(set, "configs").to_vec());
            let empty = !has_build(c, own);
            let known = |y: &Value| same_facts(c, y) && (polarities(c) == polarities(y) || self.factory(c));
            // an empty config says nothing new, unless it has polarities or a Valence the weapon's set does not know of
            if empty && (have.iter().any(known) || (FACTS.iter().all(|k| unset(k, &c[*k])) && self.factory(c))) { continue; }
            let at = have.iter().enumerate().position(|(j, y)| self.covers((y, name(set, j)), (c, own)));
            let less = || have.iter().enumerate().position(|(j, y)| has_build(y, name(set, j)) && self.covers((c, own), (y, name(set, j))));
            let id = if let Some(j) = at { uid(&have[j]).to_string() }
            else if let Some(j) = less() { // the same build with more filled in: it takes that one's place
                let id = uid(&have[j]).to_string();
                put(set, j, c, own, &id);
                id
            } else {
                let id = new_uid();
                let free = have.iter().enumerate().position(|(j, y)| !has_build(y, name(set, j)) && !used.contains(uid(y)) && same_facts(y, c) 
                    && (polarities(y) == polarities(c) || have.iter().enumerate().any(|(n, o)| n != j && polarities(o) == polarities(y)) || self.factory(y)));
                let told = if !own.is_empty() || empty { own.to_string() }
                    else if builds > 1 { format!("{} {}", label.chars().take(28).collect::<String>(), (b'A' + (i % 26) as u8) as char) }
                    else { label.chars().take(30).collect() };
                put(set, free.unwrap_or(have.len()), c, &told, &id);
                id
            };
            if i == active { pick = Some(id); }
        }
        let have = list(set, "configs");
        let id = pick.unwrap_or_else(|| {
            // an empty config was selected. A loadout that never had a build for this weapon gets the first one there is
            let build = have.iter().enumerate().position(|(j, y)| has_build(y, name(set, j)));
            let blank = have.iter().enumerate().position(|(j, y)| !has_build(y, name(set, j)));
            let j = if builds == 0 { build.or(blank) } else { blank };
            j.map(|j| uid(&have[j]).to_string()).unwrap_or_default()
        });
        let id = if id.is_empty() { let id = new_uid(); let n = have.len(); put(set, n, &configs[active], "", &id); id } else { id };
        used.insert(id.clone());
        id
    }

    // ---------- files ----------
    fn load_pool(&self) -> Pool {
        Self::folder(&self.weapons()).as_array_mut().map(std::mem::take).unwrap_or_default().into_iter()
            .filter(|s| s["key"].is_string() && !list(s, "configs").is_empty()).map(|s| (text(&s, "key").to_string(), s)).collect()
    }
    fn load_loadouts(&self) -> Vec<Loadout> {
        let mut paths: Vec<PathBuf> = std::fs::read_dir(self.root.join("builds")).into_iter().flatten()
            .filter_map(|e| e.ok().map(|e| e.path())).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
        paths.sort();
        paths.into_iter().filter_map(|path| Some(Loadout { body: serde_json::from_slice(&std::fs::read(&path).ok()?).ok()?, path })).collect()
    }
    fn history(&self) -> Res<PathBuf> { let d = self.root.join("builds").join("history"); std::fs::create_dir_all(&d)?; Ok(d) }
    /// Keep the previous copy of a loadout. Without its `gear` note, so that putting it back brings its weapon builds back too.
    pub(crate) fn keep_old(&self, file: &Path, name: &str) -> Res<()> {
        let to = self.history()?.join(format!("{name}.json"));
        match serde_json::from_slice::<Value>(&std::fs::read(file)?) {
            Ok(mut v) if v.is_object() => { v.as_object_mut().map(|o| o.shift_remove("gear")); self.write(&to, serde_json::to_string_pretty(&v)?.as_bytes()) }
            _ => { std::fs::copy(file, to)?; Ok(()) }
        }
    }
    fn write_set(&self, k: &str, set: &mut Value) -> Res<()> {
        let same = |p: &Path| std::fs::read(p).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).is_some_and(|v| v["key"] == k);
        let base = slug(k).unwrap_or_else(|_| "weapon".into());
        let mut file = self.weapons().join(format!("{base}.json"));
        if file.exists() && !same(&file) { // two names that only differ in signs a file name cannot have, or a damaged file
            let taken = std::fs::read(&file).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).is_some_and(|v| v["key"].is_string());
            if taken { file = self.weapons().join(format!("{base} {}.json", &mark(&json!(k))[..6])); }
        }
        if file.exists() { std::fs::copy(&file, self.history()?.join(format!("weapon {base} {}.json", now("%Y%m%d-%H%M%S"))))?; }
        set["key"] = k.into();
        set["rev"] = new_uid().into();
        self.write(&file, serde_json::to_string_pretty(set)?.as_bytes())
    }

    /// Bring a loadout's copies up to date with the sets, with `picks` as its selected configs.
    fn copy_in(body: &mut Value, pool: &Pool, picks: &BTreeMap<String, String>) -> bool {
        let was = body.clone();
        let mut notes = Map::new();
        for (role, e) in body["items"].as_object_mut().into_iter().flatten() {
            let Some(set) = key(role, e).and_then(|k| pool.get(&k)) else { continue };
            let id = picks.get(role).map(String::as_str).unwrap_or_else(|| text(&was["gear"][role], "pick"));
            let mut copy = view(set, id, e);
            let at = copy["active"].as_u64().unwrap_or(0) as usize;
            let picked = uid(&copy["configs"][at]).to_string();
            if list(&copy, "configs").len() > OLD_MOST { // the first ones, and the selected one
                let keep: Vec<usize> = (0..OLD_MOST - 1).chain([at.max(OLD_MOST - 1)]).collect();
                let names: Vec<Value> = keep.iter().map(|i| name(&copy, *i).into()).collect();
                copy["configs"] = keep.iter().map(|i| copy["configs"][*i].clone()).collect();
                copy["names"] = names.into();
                copy["active"] = keep.iter().position(|i| *i == at).into();
            }
            copy.as_object_mut().map(|o| o.shift_remove("rev"));
            notes.insert(role.clone(), json!({"pick": picked, "mark": mark(&copy)}));
            *e = copy;
        }
        if let Some(o) = body.as_object_mut() { if notes.is_empty() { o.shift_remove("gear"); } else { o.insert("gear".into(), Value::Object(notes)); } }
        *body != was
    }

    /// Read everything and take in what is not shared yet. The first time, the whole folder is copied to history before anything is written.
    fn sync(&self) -> Res<(Pool, Vec<Loadout>)> {
        let (mut pool, mut all) = (self.load_pool(), self.load_loadouts());
        let mut found: Vec<(usize, String, String)> = Vec::new();
        for (i, l) in all.iter().enumerate().filter(|(_, l)| mine(&l.body)) {
            for (role, e) in l.body["items"].as_object().into_iter().flatten() {
                if let Some(k) = key(role, e) {
                    if !pool.contains_key(&k) || l.body["gear"][role]["mark"] != mark(e) { found.push((i, role.clone(), k)); }
                }
            }
        }
        if found.is_empty() { return Ok((pool, all)); }
        if self.weapons().is_dir() {
            for i in found.iter().map(|f| f.0).collect::<HashSet<_>>() {
                let stem = all[i].path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
                self.keep_old(&all[i].path, &format!("{stem} {}", now("%Y%m%d-%H%M%S")))?;
            }
        } else { self.backup()?; }
        // the copy with the most forma and builds comes first and keeps its order, then the newest
        let rank = |i: usize, role: &str| {
            let e = &all[i].body["items"][role];
            let n = list(e, "configs").iter().enumerate().filter(|(j, c)| has_build(c, name(e, *j))).count();
            (n > 0, forma(e), n, std::fs::metadata(&all[i].path).and_then(|m| m.modified()).ok())
        };
        found.sort_by_cached_key(|(i, role, _)| std::cmp::Reverse(rank(*i, role)));
        let mut used: HashSet<String> = all.iter().flat_map(|l| l.body["gear"].as_object().into_iter().flatten()).map(|(_, g)| text(g, "pick").to_string()).collect();
        let mut picks: BTreeMap<usize, BTreeMap<String, String>> = BTreeMap::new();
        let mut changed: HashSet<String> = HashSet::new();
        for (i, role, k) in &found {
            let (e, label) = (&all[*i].body["items"][role], text(&all[*i].body, "name"));
            let id = self.take(&mut pool, k, e, label, &mut used, &mut changed);
            picks.entry(*i).or_default().insert(role.clone(), id);
        }
        self.comes.lock().unwrap_or_else(|e| e.into_inner()).clear();
        for k in &changed { if let Some(set) = pool.get_mut(k) { self.write_set(k, set)?; } }
        self.write_copies(&mut all, &pool, &picks);
        Ok((pool, all))
    }
    fn take(&self, pool: &mut Pool, k: &str, e: &Value, label: &str, used: &mut HashSet<String>, changed: &mut HashSet<String>) -> String {
        if let Some(set) = pool.get_mut(k) {
            let was = set.clone();
            let id = self.merge(set, e, label, used);
            if *set != was { changed.insert(k.into()); }
            return id;
        }
        let set = plain(e, None);
        let id = uid(&set["configs"][e["active"].as_u64().unwrap_or(0) as usize]).to_string();
        used.insert(id.clone());
        pool.insert(k.into(), set);
        changed.insert(k.into());
        id
    }
    /// A copy that cannot be written now keeps its old mark, so it is still read right and written the next time.
    fn write_copies(&self, all: &mut [Loadout], pool: &Pool, picks: &BTreeMap<usize, BTreeMap<String, String>>) {
        let none = BTreeMap::new();
        for (i, l) in all.iter_mut().enumerate().filter(|(_, l)| mine(&l.body)) {
            if Self::copy_in(&mut l.body, pool, picks.get(&i).unwrap_or(&none)) { let _ = serde_json::to_string_pretty(&l.body).map(|t| self.write(&l.path, t.as_bytes())); }
        }
    }
    fn backup(&self) -> Res<()> {
        let (from, stamp) = (self.root.join("builds"), now("%Y%m%d-%H%M%S"));
        let to = self.history()?.join(format!("before shared weapons {stamp}"));
        for sub in ["", "rivens"] {
            let (from, to) = (from.join(sub), to.join(sub));
            if !from.is_dir() { continue; }
            std::fs::create_dir_all(&to)?;
            for f in std::fs::read_dir(from)? {
                let f = f?.path();
                if f.is_file() { if let Some(n) = f.file_name() { std::fs::copy(&f, to.join(n))?; } }
            }
        }
        Ok(())
    }

    // ---------- what the page asks for ----------
    /// Every saved loadout with its weapons' current configs, or as they are on disk when those could not be brought together.
    pub(crate) fn builds(&self) -> Value {
        let _guard = self.gear.lock().unwrap_or_else(|e| e.into_inner());
        let Ok((pool, all)) = self.sync() else { return Self::folder(&self.root.join("builds")) };
        all.into_iter().map(|mut l| {
            if mine(&l.body) {
                let notes = l.body.as_object_mut().and_then(|o| o.shift_remove("gear")).unwrap_or_default();
                for (role, e) in l.body["items"].as_object_mut().into_iter().flatten() {
                    if let Some(set) = key(role, e).and_then(|k| pool.get(&k)) { *e = view(set, text(&notes[role], "pick"), e); }
                }
            }
            l.body
        }).collect()
    }
    pub(crate) fn sets(&self) -> Value {
        let _guard = self.gear.lock().unwrap_or_else(|e| e.into_inner());
        let (pool, problem) = match self.sync() { Ok((p, _)) => (p, None), Err(e) => (self.load_pool(), Some(e.to_string())) };
        json!({"cats": SHARED, "sets": pool.values().map(|s| view(s, "", s)).collect::<Vec<_>>(), "keys": pool.keys().collect::<Vec<_>>(), "problem": problem})
    }

    /// Save a loadout under this name, and its weapons' configs for every loadout. `also` in the body are weapons that were
    /// edited and then taken off again: [{role, entry}].
    pub(crate) fn save_loadout(&self, file: &Path, body: &mut Value) -> Res<()> {
        let _guard = self.gear.lock().unwrap_or_else(|e| e.into_inner());
        let also = body.as_object_mut().ok_or("bad build")?.shift_remove("also").unwrap_or_default();
        body.as_object_mut().map(|o| o.shift_remove("gear"));
        let label = text(body, "name").to_string();
        let mut slots: Vec<(String, Value, bool)> = also.as_array().into_iter().flatten().map(|x| (text(x, "role").to_string(), x["entry"].clone(), false)).collect();
        if !mine(body) { // from someone else: it stays apart from your weapons
            if !slots.is_empty() { self.store(&slots, &label, None)?; }
            for e in body["items"].as_object_mut().into_iter().flatten().map(|x| x.1) {
                if let Some(o) = e.as_object_mut() { o.shift_remove("rev"); }
                for c in e["configs"].as_array_mut().into_iter().flatten() { if let Some(o) = c.as_object_mut() { o.shift_remove("uid"); } }
            }
            return self.write(file, serde_json::to_string_pretty(body)?.as_bytes());
        }
        slots.extend(body["items"].as_object().into_iter().flatten().map(|(r, e)| (r.clone(), e.clone(), true)));
        self.store(&slots, &label, Some((file, body)))
    }
    /// Save one weapon's configs without a loadout.
    pub(crate) fn save_set(&self, role: &str, entry: &Value) -> Res<()> {
        let _guard = self.gear.lock().unwrap_or_else(|e| e.into_inner());
        if key(role, entry).is_none() { return Err("not a shared weapon".into()); }
        self.store(&[(role.into(), entry.clone(), false)], "Copy", None)
    }
    fn store(&self, slots: &[(String, Value, bool)], label: &str, loadout: Option<(&Path, &mut Value)>) -> Res<()> {
        let (mut pool, mut all) = self.sync()?;
        let mut used: HashSet<String> = all.iter().flat_map(|l| l.body["gear"].as_object().into_iter().flatten()).map(|(_, g)| text(g, "pick").to_string()).collect();
        let (mut picks, mut changed) = (BTreeMap::new(), HashSet::new());
        for (role, e, worn) in slots {
            let Some(k) = key(role, e) else { continue };
            let current = pool.get(&k).filter(|s| e["rev"].is_string() && s["rev"] == e["rev"] && !changed.contains(&k));
            let id = if let Some(was) = current { // edited from the newest configs: this is what they are now
                let mut set = plain(e, Some(was));
                let id = uid(&set["configs"][e["active"].as_u64().unwrap_or(0) as usize]).to_string();
                set["rev"] = was["rev"].clone();
                set["key"] = was["key"].clone();
                if set != *was { pool.insert(k.clone(), set); changed.insert(k.clone()); }
                id
            } else { self.take(&mut pool, &k, e, label, &mut used, &mut changed) }; // from somewhere else, or an outdated copy: keep both
            if *worn { picks.insert(role.clone(), id); }
        }
        for k in &changed { if let Some(set) = pool.get_mut(k) { self.write_set(k, set)?; } }
        if let Some((file, body)) = loadout {
            Self::copy_in(body, &pool, &picks);
            self.write(file, serde_json::to_string_pretty(body)?.as_bytes())?;
            all.retain(|l| l.path != file);
        }
        self.write_copies(&mut all, &pool, &BTreeMap::new());
        Ok(())
    }
}

fn put(set: &mut Value, at: usize, c: &Value, name: &str, id: &str) {
    let mut c = c.clone();
    c["uid"] = id.into();
    c["cat"] = set["configs"][0]["cat"].clone();
    let n = list(set, "configs").len().max(at + 1);
    let mut names: Vec<Value> = (0..n).map(|i| self::name(set, i).into()).collect();
    names[at] = name.into();
    set["names"] = names.into();
    if let Some(a) = set["configs"].as_array_mut() { if at < a.len() { a[at] = c; } else { a.push(c); } }
}
/// A set as it is stored: every config has an id of its own. A copied config brought its original's id along; the one
/// that sits where that id was before keeps it.
fn plain(e: &Value, was: Option<&Value>) -> Value {
    let mut set = e.clone();
    if let Some(o) = set.as_object_mut() { for k in ["active", "rev", "key"] { o.shift_remove(k); } }
    let old: Vec<&str> = was.map(|w| list(w, "configs").iter().map(uid).collect()).unwrap_or_default();
    let ids: Vec<String> = list(e, "configs").iter().map(|c| uid(c).to_string()).collect();
    let mut seen = HashSet::new();
    for (i, id) in ids.iter().enumerate() {
        let home = old.iter().position(|o| o == id).filter(|h| ids.get(*h) == Some(id));
        let keeps = !id.is_empty() && old.contains(&id.as_str()) && home.is_none_or(|h| h == i) && seen.insert(id.clone());
        if !keeps { set["configs"][i]["uid"] = new_uid().into(); }
    }
    let names: Vec<Value> = (0..ids.len()).map(|i| name(e, i).into()).collect();
    set["names"] = names.into();
    set
}
/// A set the way a loadout holds it, with the config `id` selected.
fn view(set: &Value, id: &str, like: &Value) -> Value {
    let configs = list(set, "configs");
    let at = configs.iter().position(|c| uid(c) == id).unwrap_or_else(|| (like["active"].as_u64().unwrap_or(0) as usize).min(configs.len() - 1));
    let cat = like["configs"][0]["cat"].clone();
    let mut out = json!({"active": at});
    for (k, v) in set.as_object().into_iter().flatten() { if k != "key" { out[k] = v.clone(); } }
    for c in out["configs"].as_array_mut().into_iter().flatten() { c["cat"] = cat.clone(); }
    out
}

#[cfg(test)]
#[path = "gear_tests.rs"]
mod tests;
