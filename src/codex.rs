//! The built-in codex: change tracking and page assembly. Local files only.
use crate::{Res, Store};
use aho_corasick::AhoCorasick;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

pub const EXTRA_FILES: [&str; 8] = ["Components", "Relics", "Resources", "Enemy", "Gear", "Misc", "Archwing", "Fish"];
const PATCHES: &str = "https://registry.npmjs.org/@wfcd/patchlogs/latest";
const RECIPES: &str = "https://registry.npmjs.org/warframe-public-export-plus/latest";
const DROPS: &str = "https://raw.githubusercontent.com/WFCD/warframe-drop-data/gh-pages/data/";
const CATEGORIES: [(&str, &str, &[&str]); 8] = [
    ("warframes", "Warframes", &["Warframes"]),
    ("weapons", "Weapons", &["Primary", "Secondary", "Melee", "Arch-Gun", "Arch-Melee", "SentinelWeapons"]),
    ("relics", "Relics", &["Relics"]),
    ("arcanes", "Arcanes", &["Arcanes"]),
    ("companions", "Companions", &["Sentinels", "Pets"]),
    ("mods", "Mods", &["Mods"]),
    ("factions", "Factions", &["Enemy"]),
    ("objects", "Objects", &["Resources", "Gear", "Fish", "Misc", "Archwing"]),
];
const WATCH: [&str; 25] = ["health", "shield", "armor", "power", "sprintSpeed", "masteryReq", "description", "passiveDescription",
    "abilities", "damage", "attacks", "criticalChance", "criticalMultiplier", "procChance", "fireRate",
    "magazineSize", "reloadTime", "multishot", "disposition", "levelStats", "baseDrain", "drops",
    "components", "vaulted", "rewards"];
const WATCH_MORE: [&str; 3] = ["resistances", "buildPrice", "buildTime"];

pub fn text<'a>(v: &'a Value, k: &str) -> &'a str { v.get(k).and_then(Value::as_str).unwrap_or("") }
fn list(v: &Value) -> &[Value] { v.as_array().map(Vec::as_slice).unwrap_or(&[]) }
fn field(v: &Value, k: &str) -> Value { v.get(k).cloned().unwrap_or(Value::Null) }
fn truthy(v: &Value) -> bool {
    match v { Value::Null => false, Value::Bool(b) => *b, Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(), Value::Array(a) => !a.is_empty(), Value::Object(o) => !o.is_empty() }
}
fn unique(v: &Value) -> &str { let u = text(v, "uniqueName"); if u.is_empty() { text(v, "name") } else { u } }

/// Mods in the game's files that players could never get, or only by a bug that was quickly closed. Checked against
/// the WARFRAME Wiki on 2026-12-25. Items that left the game's stores or events are not here: people still own them.
const NEVER_RELEASED: [&str; 9] = ["Cannonade", "Fizzbang Flourish", "Necramech Stamina", "Primed Charged Chamber", "Primed Electrified Barrel",
    "Primed Streamline", "Resilient Focus", "Sampleantiqueupgrade", "Soaring Truth"];

/// Was this mod or arcane never released? Besides the list above, that is anything the game hides from its own codex
/// that has no wiki page and nowhere to get it (Arcane Liquid). It shows up by itself once the data has either.
pub fn unreleased(file: &str, x: &Value) -> bool {
    if !matches!(file, "Mods" | "Arcanes") { return false; }
    NEVER_RELEASED.contains(&text(x, "name"))
        || (x["codexSecret"] == true && !truthy(&x["wikiAvailable"]) && !truthy(&x["drops"]) && truthy(&x["levelStats"]))
}

fn entry_name(file: &str, x: &Value) -> String {
    let n = text(x, "name");
    if file == "Relics" {
        for s in [" Intact", " Exceptional", " Flawless", " Radiant"] {
            if let Some(base) = n.strip_suffix(s) { return base.to_string(); }
        }
    }
    n.to_string()
}

fn refinement(name: &str) -> &str {
    for s in ["Intact", "Exceptional", "Flawless", "Radiant"] {
        if name.ends_with(&format!(" {s}")) { return s; }
    }
    "Intact"
}

/// The data lists the Helminth as a Warframe. It is not one you can play, so the codex leaves it out; the rest of the app keeps it.
fn not_a_frame(file: &str, name: &str) -> bool { file == "Warframes" && name == "Helminth" }

/// Rows of one data file grouped by page name, in file order.
fn entries<'a>(file: &str, rows: &'a Value) -> Vec<(String, Vec<&'a Value>)> {
    let mut at: HashMap<String, usize> = HashMap::new();
    let mut out: Vec<(String, Vec<&Value>)> = Vec::new();
    for x in list(rows) {
        if file != "Relics" && x.get("excludeFromCodex").is_some_and(truthy) || unreleased(file, x) || not_a_frame(file, text(x, "name")) { continue; }
        let n = entry_name(file, x);
        match at.get(&n) {
            Some(&i) => out[i].1.push(x),
            None => { at.insert(n.clone(), out.len()); out.push((n, vec![x])); }
        }
    }
    out
}

// ---------- enemies ----------
/// Faction, art, whereabouts and stats for every enemy, from the WARFRAME Wiki (see LICENSE-wiki-ability-data.txt). The community
/// database has broken picture names and none of the newer factions, so rows marked `x` are whole enemies it lacks.
const ENEMIES: &str = include_str!("enemies.json");
const FACTIONS: [(&str, &str); 16] = [("grineer", "Grineer"), ("corpus", "Corpus"), ("infested", "Infested"), ("corrupted", "Corrupted"),
    ("sentient", "Sentient"), ("narmer", "Narmer"), ("murmur", "Murmur"), ("stalker", "Stalker"), ("techrot", "Techrot"),
    ("scaldra", "Scaldra"), ("anarchs", "Anarchs"), ("sump", "Sump Dazannah"), ("drowners", "Fornax Drowners"), ("duviri", "Duviri"),
    ("wildlife", "Wildlife"), ("other", "Other")];

/// A picture on the wiki, no wider than `px` when the original is bigger.
fn wiki_art(e: &Value, px: u32) -> Value {
    let i = text(e, "i");
    if i.is_empty() { return Value::Null; }
    let file = i.split('?').next().unwrap_or(i);
    let path = if e["w"] == 1 { format!("thumb/{file}/{px}px-{i}") } else { i.to_string() };
    format!("https://wiki.warframe.com/images/{path}").into()
}

fn with_wiki(downloaded: Value, px: u32) -> Value {
    let wiki: Value = serde_json::from_str(ENEMIES).unwrap_or(Value::Null);
    let known: HashMap<&str, &Value> = list(&wiki).iter().map(|e| (text(e, "n"), e)).collect();
    let dress = |x: &mut Value, e: &Value| {
        x["type"] = FACTIONS.iter().find(|f| f.0 == text(e, "f")).map_or("Other", |f| f.1).into();
        let art = wiki_art(e, px);
        if !art.is_null() { x["wikiaThumbnail"] = art; x["imageName"] = Value::Null; }
        for (from, to) in [("p", "planets"), ("m", "missions"), ("v", "versions")] { if truthy(&e[from]) { x[to] = e[from].clone(); } }
        // only there when the download has no drops for it
        if truthy(&e["dr"]) {
            x["drops"] = list(&e["dr"]).iter().map(|d| json!({"location": d[0], "chance": d[1]})).collect();
            x["wikiDrops"] = true.into();
        }
    };
    let mut rows = match downloaded { Value::Array(a) => a, _ => Vec::new() };
    let have: HashSet<String> = rows.iter().map(|x| text(x, "name").to_lowercase()).collect();
    for x in &mut rows { if let Some(e) = known.get(text(x, "name")) { dress(x, e); } }
    for e in list(&wiki).iter().filter(|e| e["x"] == 1 && !have.contains(&text(e, "n").to_lowercase())) {
        let mut x = json!({"name": e["n"], "category": "Enemy", "wikiOnly": true});
        for (from, to) in [("d", "description")] { if truthy(&e[from]) { x[to] = e[from].clone(); } }
        if truthy(&e["l"]) { x["wikiaUrl"] = format!("https://wiki.warframe.com/w/{}", text(e, "l")).into(); }
        dress(&mut x, e);
        rows.push(x);
    }
    Value::Array(rows)
}

/// One data file as the codex shows it.
fn rows(store: &Store, file: &str, px: u32) -> Value {
    let found = store.load(file);
    if file == "Enemy" && truthy(&found) { with_wiki(found, px) } else { found }
}

/// The filter button an entry sits under, for the categories that have them.
fn group(file: &str, x: &Value) -> Value {
    let first = text(x, "name").split(' ').next().unwrap_or("");
    match file {
        "Enemy" => field(x, "type"),
        "Relics" => if ["Lith", "Meso", "Neo", "Axi", "Requiem", "Vanguard"].contains(&first) { first.into() } else { "Other".into() },
        "Arcanes" => match text(x, "type") { "Bow Arcane" | "Shotgun Arcane" => "Primary".into(), "Arcane" | "" => "Other".into(), t => t.trim_end_matches(" Arcane").into() },
        "Warframes" => if text(x, "type") == "Necramech" { "Necramech".into() } else { version(text(x, "name")).into() },
        "Primary" | "Secondary" => file.into(),
        "Melee" => if text(x, "type") == "Zaw Component" { "Zaw parts".into() } else { "Melee".into() },
        "Arch-Gun" | "Arch-Melee" => "Archwing".into(),
        "SentinelWeapons" => "Companion".into(),
        "Mods" => mod_group(x).into(),
        "Resources" | "Gear" | "Fish" | "Misc" | "Archwing" => object_group(text(x, "type")).into(),
        _ => Value::Null,
    }
}

fn mod_group(x: &Value) -> &'static str {
    match text(x, "type") {
        t if t.ends_with("Riven Mod") => "Rivens",
        "Warframe Mod" => match text(x, "compatName") { "WARFRAME" => "Warframe", "AURA" => "Aura", _ => "Warframe augments" },
        "Primary Mod" | "Shotgun Mod" => "Primary",
        "Secondary Mod" => "Secondary",
        "Melee Mod" => "Melee",
        "Stance Mod" => "Stance",
        "Companion Mod" => "Companion",
        "Archwing Mod" | "Arch-Gun Mod" | "Arch-Melee Mod" => "Archwing",
        "Necramech Mod" => "Necramech",
        "Plexus Mod" => "Railjack",
        "Parazon Mod" => "Parazon",
        "K-Drive Mod" => "K-Drive",
        "Tektolyst Artifact Mod" => "Tektolyst",
        _ => "Other",
    }
}

fn object_group(kind: &str) -> &'static str {
    match kind {
        "Resource" | "Alloy" | "Currency" => "Resources",
        "Gem" | "Cut Gem" => "Gems",
        "Plant" => "Plants",
        "Gear" | "Specter" => "Gear",
        "Fish" | "Fish Bait" | "Fish Part" => "Fishing",
        "Conservation Tag" => "Conservation",
        "Pet Resource" | "Pet Collar" => "Companion",
        "Focus Lens" | "Eidolon Shard" => "Focus",
        "Equipment Adapter" => "Forma & adapters",
        "Ayatan Sculpture" | "Ayatan Star" => "Ayatan",
        "Medallion" => "Medallions",
        "Kitgun Component" => "Kitgun parts",
        "Amp" => "Amp parts",
        "K-Drive Component" => "K-Drive parts",
        "Archwing" => "Archwings",
        "Orbiter" | "Ship Segment" | "Extractor" => "Ship",
        "Captura" | "Simulacrum" => "Scenes",
        "Nightwave Challenge" => "Nightwave",
        _ => "Other",
    }
}

/// Which version of a Warframe or weapon this is, from its name.
fn version(name: &str) -> &'static str {
    const SYNDICATE: [&str; 6] = ["Rakta", "Sancti", "Secura", "Synoid", "Telos", "Vaykor"];
    let first = name.split([' ', '-']).next().unwrap_or("");
    let has = |w: &str| name.split(' ').any(|x| x == w);
    if has("Umbra") { return "Umbra"; }
    for v in ["Prime", "Prisma", "Vandal", "Wraith", "Kuva", "Tenet", "Coda"] { if has(v) { return v; } }
    if SYNDICATE.contains(&first) { "Syndicate" } else if ["Mk1", "Dex", "Carmine", "Mara", "Ceti"].contains(&first) { "Special" } else { "Base" }
}

/// The second row of buttons, for weapons only: the first is the slot, this is the version.
fn weapon_version(file: &str, x: &Value) -> Value {
    let weapon = matches!(file, "Primary" | "Secondary" | "Melee" | "Arch-Gun" | "Arch-Melee" | "SentinelWeapons");
    if weapon && text(x, "type") != "Zaw Component" { version(text(x, "name")).into() } else { Value::Null }
}

fn components_by_id(rows: &Value) -> HashMap<&str, &Value> {
    list(rows).iter().map(|c| (text(c, "uniqueName"), c)).collect()
}

/// Which stances go on which melee weapon: the tags the game itself matches them by, for every stance and every weapon that takes one.
fn stances(weapons: &Value, upgrades: &Value) -> Value {
    let rows = |v: &Value| v.as_object().cloned().unwrap_or_default();
    let mut out: Map<String, Value> = rows(upgrades).into_iter().filter(|(_, u)| text(u, "type") == "STANCE")
        .map(|(id, u)| (id, field(&u, "compatibilityTags"))).collect();
    let known: HashSet<Value> = out.values().flat_map(|t| list(t).iter().cloned()).collect();
    for (id, w) in rows(weapons) {
        let tags: Vec<Value> = list(&w["compatibilityTags"]).iter().filter(|t| known.contains(*t)).cloned().collect();
        if !tags.is_empty() { out.insert(id, tags.into()); }
    }
    Value::Object(out)
}

/// Which mods go on which companion weapon, the way the game decides it: a mod names the weapon class it is for, and may need or refuse certain tags.
/// `weapons` holds each weapon's line of classes and its tags, `mods` each mod's class, needed tags and refused tags.
fn companion_fits(weapons: &Value, upgrades: &Value, virtuals: &Value) -> Value {
    let parent = |id: &str| [weapons, virtuals].iter().find_map(|v| v.get(id)?.get("parentName")?.as_str());
    let (mut out, mut classes) = (Map::new(), HashSet::new());
    for (id, w) in weapons.as_object().into_iter().flatten().filter(|(_, w)| text(w, "productCategory") == "SentinelWeapons") {
        let mut line = vec![id.as_str()];
        while let Some(up) = parent(line[line.len() - 1]).filter(|p| !line.contains(p)) { line.push(up); }
        classes.extend(line.iter().copied());
        out.insert(id.clone(), json!({"up": line, "tags": list(&w["compatibilityTags"])}));
    }
    let mods: Map<String, Value> = upgrades.as_object().into_iter().flatten()
        .filter(|(_, u)| text(u, "type") != "STANCE" && classes.contains(text(u, "compat")))
        .map(|(id, u)| (id.clone(), json!([text(u, "compat"), list(&u["compatibilityTags"]), list(&u["incompatibilityTags"])]))).collect();
    json!({"weapons": out, "mods": mods})
}

// ---------- side sources ----------
fn npm(store: &Store, url: &str, wanted: &[&str], seen: Option<&str>) -> Res<(String, Option<Vec<Value>>)> {
    let meta: Value = serde_json::from_slice(&store.get(url)?)?;
    let v = text(&meta, "version").to_string();
    if seen == Some(v.as_str()) { return Ok((v, None)); }
    let got = store.tarball(&meta, wanted)?;
    Ok((v, Some(got)))
}

fn boundary(c: Option<char>) -> bool { !c.is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '-') }

fn index_patches(patches: &Value, names: &[String]) -> Res<Value> {
    if names.is_empty() { return Ok(json!({})); }
    let finder = AhoCorasick::new(names)?;
    let mut sorted: Vec<&Value> = list(patches).iter().collect();
    sorted.sort_by(|a, b| text(b, "date").cmp(text(a, "date")));
    let mut out: Map<String, Value> = Map::new();
    for p in sorted {
        let mut order: Vec<usize> = Vec::new();
        let mut hits: HashMap<usize, Vec<String>> = HashMap::new();
        for part in ["additions", "changes", "fixes"] {
            for line in text(p, part).split('\n') {
                let mut found: Vec<(usize, usize, usize)> = finder.find_overlapping_iter(line)
                    .filter(|m| boundary(line[..m.start()].chars().next_back()) && boundary(line[m.end()..].chars().next()))
                    .map(|m| (m.start(), m.end(), m.pattern().as_usize())).collect();
                found.sort_by_key(|&(s, e, _)| (s, std::cmp::Reverse(e)));
                let mut end = 0;
                let mut used = HashSet::new(); // a name counts once per line
                for (s, e, id) in found {
                    if s < end { continue; }
                    end = e;
                    if !used.insert(id) { continue; }
                    let short: String = line.chars().take(400).collect();
                    let lines = hits.entry(id).or_insert_with(|| { order.push(id); Vec::new() });
                    if lines.len() < 6 && !lines.iter().any(|l| l == line) { lines.push(short); }
                }
            }
        }
        for id in order {
            let rows = out.entry(names[id].clone()).or_insert_with(|| json!([])).as_array_mut().unwrap();
            if rows.len() < 30 {
                let date: String = text(p, "date").chars().take(10).collect();
                rows.push(json!({"name": field(p, "name"), "url": field(p, "url"), "date": date, "lines": hits[&id]}));
            }
        }
    }
    Ok(Value::Object(out))
}

fn all_names(store: &Store) -> Vec<String> {
    let mut names = HashSet::new();
    for (_, _, files) in CATEGORIES {
        for f in files.iter().filter(|f| !matches!(**f, "Relics" | "Misc")) {
            for x in list(&store.load(f)) {
                if text(x, "name").chars().count() > 2 { names.insert(text(x, "name").to_string()); }
            }
        }
    }
    names.into_iter().collect()
}

/// Patch notes, crafting recipes, official drop tables. Each may fail without blocking the rest.
pub fn side_sources(store: &Store, versions: &mut Map<String, Value>, force: bool) -> Vec<String> {
    let mut problems = Vec::new();
    let have = |n: &str| store.has(n) && !force;
    let seen = |versions: &Map<String, Value>, k: &str, file: &str| {
        if have(file) { versions.get(k).and_then(Value::as_str).map(String::from) } else { None }
    };

    let patches = (|| -> Res<String> {
        let (v, got) = npm(store, PATCHES, &["package/data/patchlogs.json"], seen(versions, "patches", "patches").as_deref())?;
        if let Some(got) = got {
            let old = store.load("patches");
            let new = index_patches(&got[0], &all_names(store))?;
            if old.as_object().is_some_and(|o| !o.is_empty()) { mark_patches(store, &old, &new)?; }
            store.save("patches", &new)?;
        }
        Ok(v)
    })();
    match patches { Ok(v) => { versions.insert("patches".into(), v.into()); } Err(e) => problems.push(format!("patch notes: {e}")) }

    let recipes = (|| -> Res<String> {
        let had = if store.has("stances") && store.has("fits") { seen(versions, "recipes", "recipes") } else { None };
        let (v, got) = npm(store, RECIPES, &["package/ExportRecipes.json", "package/ExportWeapons.json", "package/ExportUpgrades.json", "package/ExportVirtuals.json"], had.as_deref())?;
        if let Some(got) = got {
            store.save("stances", &stances(&got[1], &got[2]))?;
            store.save("fits", &companion_fits(&got[1], &got[2], &got[3]))?;
            let mut out = Map::new();
            for r in got[0].as_object().ok_or("unexpected recipe file")?.values() {
                let result = text(r, "resultType");
                if result.is_empty() { continue; }
                let ing: Vec<Value> = list(&field(r, "ingredients")).iter().map(|i| json!([field(i, "ItemType"), field(i, "ItemCount")])).collect();
                out.insert(result.into(), json!({"credits": field(r, "buildPrice"), "time": field(r, "buildTime"), "ing": ing}));
            }
            store.save("recipes", &Value::Object(out))?;
        }
        Ok(v)
    })();
    match recipes { Ok(v) => { versions.insert("recipes".into(), v.into()); } Err(e) => problems.push(format!("crafting recipes: {e}")) }

    let drops = (|| -> Res<String> {
        let info: Value = serde_json::from_slice(&store.get(&format!("{DROPS}info.json"))?)?;
        let h = info.get("hash").and_then(Value::as_str).ok_or("no hash")?.to_string();
        if versions.get("drops").and_then(Value::as_str) != Some(h.as_str()) || !have("drops") {
            let rows: Value = serde_json::from_slice(&store.get(&format!("{DROPS}all.slim.json"))?)?;
            let mut table: Map<String, Value> = Map::new();
            for row in list(&rows) {
                let entry = json!([strip_tags(text(row, "place")), field(row, "chance"), field(row, "rarity")]);
                let rows = table.entry(text(row, "item").to_string()).or_insert_with(|| json!([])).as_array_mut().unwrap();
                if !rows.contains(&entry) { rows.push(entry); }
            }
            store.save("drops", &Value::Object(table))?;
        }
        Ok(h)
    })();
    match drops { Ok(v) => { versions.insert("drops".into(), v.into()); } Err(e) => problems.push(format!("drop tables: {e}")) }
    problems
}

fn strip_tags(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(a) = rest.find('<') {
        match rest[a..].find('>') { Some(b) => { out.push_str(&rest[..a]); rest = &rest[a + b + 1..]; } None => break }
    }
    out.push_str(rest);
    out
}

// ---------- what changed since last time ----------
fn load_changes(store: &Store) -> Map<String, Value> {
    match store.load("changes") { Value::Object(o) => o, _ => Map::new() }
}

fn mark(changes: &mut Map<String, Value>, key: &str, field: Option<&str>, was: Value, new: bool) {
    let c = changes.entry(key.to_string()).or_insert_with(|| json!({"date": crate::now("%Y-%m-%d"), "new": false, "fields": {}}));
    if new { c["new"] = true.into(); }
    if let (Some(f), Some(fields)) = (field, c["fields"].as_object_mut()) { fields.entry(f.to_string()).or_insert(was); }
}

fn watched(item: &Value, f: &str, components: &HashMap<&str, &Value>) -> Value {
    let v = field(item, f);
    let drops = |d: &Value| { let mut a: Vec<String> = list(d).iter().map(|d| json!([field(d, "location"), field(d, "type"), field(d, "chance")]).to_string()).collect(); a.sort(); a };
    if f == "drops" && truthy(&v) { return json!(drops(&v)); }
    if f == "components" && truthy(&v) {
        let mut out: Vec<String> = list(&v).iter().map(|c| {
            let empty = Value::Null;
            let comp = components.get(text(c, "uniqueName")).copied().unwrap_or(&empty);
            let mut d: Vec<String> = list(&field(comp, "drops")).iter().map(|d| json!([field(d, "location"), field(d, "chance")]).to_string()).collect();
            d.sort();
            json!([field(c, "uniqueName"), field(c, "itemCount"), d]).to_string()
        }).collect();
        out.sort();
        return json!(out);
    }
    v
}

/// Record differences for one data file. Called before the old file is replaced.
pub fn diff(store: &Store, name: &str, old: &Value, new: &Value, old_components: &Value, new_components: &Value) -> Res<()> {
    if list(old).is_empty() || name == "Components" { return Ok(()); }
    let (oc, nc) = (components_by_id(old_components), components_by_id(new_components));
    let mut changes = load_changes(store);
    let before: HashMap<&str, &Value> = list(old).iter().map(|x| (unique(x), x)).collect();
    for x in list(new) {
        let key = format!("{name}|{}", entry_name(name, x));
        let Some(o) = before.get(unique(x)) else { mark(&mut changes, &key, None, Value::Null, true); continue };
        for f in WATCH.iter().chain(WATCH_MORE.iter()) {
            let (a, b) = (watched(o, f, &oc), watched(x, f, &nc));
            if a != b {
                let was = if a.is_array() || a.is_object() { Value::Null } else { a };
                mark(&mut changes, &key, Some(f), was, false);
            }
        }
    }
    store.save("changes", &Value::Object(changes))
}

fn mark_patches(store: &Store, old: &Value, new: &Value) -> Res<()> {
    let mut changes = load_changes(store);
    let mut place: HashMap<String, &str> = HashMap::new();
    for (_, _, files) in CATEGORIES {
        for f in files { for x in list(&store.load(f)) { place.entry(text(x, "name").to_string()).or_insert(*f); } }
    }
    for (name, rows) in new.as_object().into_iter().flatten() {
        let before = list(&old[name.as_str()]);
        let known: HashSet<&str> = before.iter().map(|r| text(r, "name")).collect();
        let newest = before.iter().map(|r| text(r, "date")).max().unwrap_or("");
        if let Some(f) = place.get(name) {
            if list(rows).iter().any(|r| !known.contains(text(r, "name")) && text(r, "date") >= newest) {
                mark(&mut changes, &format!("{f}|{name}"), Some("patches"), Value::Null, false);
            }
        }
    }
    store.save("changes", &Value::Object(changes))
}

pub fn seen(store: &Store, body: &Value) -> Res<Value> {
    let mut changes = load_changes(store);
    if body.get("all").is_some_and(truthy) {
        changes = Map::new();
    } else {
        let (key, f) = (text(body, "key"), text(body, "field"));
        let mut gone = false;
        if let Some(c) = changes.get_mut(key) {
            if let Some(fields) = c["fields"].as_object_mut() { fields.shift_remove(f); }
            if f == "new" { c["new"] = false.into(); }
            gone = !truthy(&c["fields"]) && !truthy(&c["new"]);
        }
        if gone { changes.shift_remove(key); }
    }
    store.save("changes", &Value::Object(changes))?;
    Ok(json!({"ok": true}))
}

// ---------- pages ----------
pub fn index(store: &Store) -> Value {
    let changes = load_changes(store);
    Value::Array(CATEGORIES.iter().map(|(id, title, files)| {
        let count: usize = files.iter().map(|f| entries(f, &rows(store, f, 200)).len()).sum();
        let changed = changes.keys().filter_map(|c| c.split_once('|')).filter(|(f, n)| files.contains(f) && !not_a_frame(f, n)).count();
        json!({"id": id, "title": title, "count": count, "changed": changed})
    }).collect())
}

/// Every entry of one category, or of the whole codex for `all`, which is what the search box looks through.
pub fn listing(store: &Store, cat: &str) -> Res<Value> {
    let wanted: Vec<_> = CATEGORIES.iter().filter(|c| cat == "all" || c.0 == cat).collect();
    if wanted.is_empty() { return Err("unknown category".into()); }
    let changes = load_changes(store);
    let mut out = Vec::new();
    for (_, title, files) in wanted {
        for f in files.iter() {
            let rows = rows(store, f, 200);
            for (name, same) in entries(f, &rows) {
                let x = same[0];
                let sub = if truthy(&x["type"]) { field(x, "type") } else { json!(f) };
                let mut card = json!({"file": f, "name": name, "sub": sub, "in": title, "imageName": x["imageName"],
                    "wikiaThumbnail": x["wikiaThumbnail"], "category": x["category"], "group": group(f, x), "version": weapon_version(f, x),
                    "mr": x["masteryReq"], "vaulted": x["vaulted"], "changed": changes.contains_key(&format!("{f}|{name}"))});
                if let Some(o) = card.as_object_mut() { o.retain(|_, v| !v.is_null()); }
                out.push(card);
            }
        }
    }
    out.sort_by(|a, b| text(a, "name").cmp(text(b, "name")));
    Ok(Value::Array(out))
}

fn names_by_id(store: &Store) -> std::sync::Arc<HashMap<String, String>> {
    let stamp: Vec<_> = EXTRA_FILES.iter().map(|f| store.modified(f)).collect();
    let mut cache = store.names.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((s, m)) = cache.as_ref() { if *s == stamp { return m.clone(); } }
    let mut out = HashMap::new();
    for (_, _, files) in CATEGORIES {
        for f in files { for x in list(&store.load(f)) { out.insert(text(x, "uniqueName").to_string(), text(x, "name").to_string()); } }
    }
    for x in list(&store.load("Components")) { out.entry(text(x, "uniqueName").to_string()).or_insert_with(|| text(x, "name").to_string()); }
    let m = std::sync::Arc::new(out);
    *cache = Some((stamp, m.clone()));
    m
}

fn pretty(id: &str, names: &HashMap<String, String>) -> String {
    if let Some(n) = names.get(id) { return n.clone(); }
    let mut out = String::new();
    let mut low = false;
    for c in id.rsplit('/').next().unwrap_or(id).chars() {
        if low && c.is_ascii_uppercase() { out.push(' '); }
        low = c.is_ascii_lowercase();
        out.push(c);
    }
    out
}

fn drop_rows<'a>(rows: impl Iterator<Item = &'a Value>) -> Vec<Value> {
    let mut out: Vec<(f64, Value)> = Vec::new();
    let mut done = HashSet::new();
    for d in rows {
        let c = &d["chance"];
        let chance = c.as_f64().or_else(|| c.as_str().and_then(|s| s.trim().parse().ok()));
        let place = ["location", "place", "type"].iter().map(|k| field(d, k)).find(truthy).unwrap_or(Value::Null);
        let row = json!([place, chance, field(d, "rarity")]);
        if done.insert(row.to_string()) { out.push((chance.unwrap_or(0.0), row)); }
    }
    out.sort_by(|a, b| b.0.total_cmp(&a.0));
    out.into_iter().map(|r| r.1).collect()
}

fn table_rows(table: &Value, key: &str) -> Vec<Value> {
    list(&table[key]).iter().map(|r| json!({"place": r[0], "chance": r[1], "rarity": r[2]})).collect()
}

fn recipe(id: &str, recipes: &Value, names: &HashMap<String, String>) -> Value {
    match recipes.get(id) {
        Some(r) => json!({"credits": r["credits"], "time": r["time"],
            "ing": list(&r["ing"]).iter().map(|i| json!([pretty(i[0].as_str().unwrap_or(""), names), i[1]])).collect::<Vec<_>>()}),
        None => Value::Null,
    }
}

fn relic_prefix(row: &str) -> Option<&str> {
    let word = |w: &str| !w.is_empty() && w.chars().all(|c| c.is_alphanumeric() || c == '_');
    let mut it = row.splitn(3, ' ');
    let (a, b, rest) = (it.next()?, it.next()?, it.next()?);
    (word(a) && word(b) && rest.starts_with("Relic")).then(|| &row[..a.len() + 1 + b.len()])
}

pub fn entry(store: &Store, file: &str, name: &str) -> Res<Value> {
    if !CATEGORIES.iter().any(|c| c.2.contains(&file)) { return Err("unknown page".into()); }
    let rows = rows(store, file, 320);
    let group = entries(file, &rows).into_iter().find(|e| e.0 == name).ok_or("no such page")?.1;
    let mut x = group[0].as_object().cloned().ok_or("no such page")?;
    x.insert("name".into(), name.into());
    let names = names_by_id(store);
    let (recipes, table, comp_rows) = (store.load("recipes"), store.load("drops"), store.load("Components"));
    let components = components_by_id(&comp_rows);
    let mut parts = Vec::new();
    for p in list(&x.shift_remove("components").unwrap_or(Value::Null)) {
        let id = text(p, "uniqueName");
        let empty = Value::Null;
        let c = components.get(id).copied().unwrap_or(&empty);
        let label = if text(c, "name").is_empty() { pretty(id, &names) } else { text(c, "name").to_string() };
        let full = if label.starts_with(name) { label.clone() } else { format!("{name} {label}") };
        let is_part = id.contains("/Recipes/");
        let mut drops = if is_part { drop_rows(list(&c["drops"]).iter()) } else { Vec::new() };
        if drops.is_empty() && is_part {
            for key in [format!("{full} Blueprint"), full.clone()] {
                if table.get(&key).is_some() { drops = drop_rows(table_rows(&table, &key).iter()); break; }
            }
        }
        let count = p.get("itemCount").cloned().unwrap_or(json!(1));
        let more = drops.len().saturating_sub(60);
        drops.truncate(60);
        let made = if label == "Blueprint" || !is_part { Value::Null } else { recipe(id, &recipes, &names) };
        parts.push(json!({"name": label, "count": count, "drops": drops, "more": more, "recipe": made}));
    }
    let own = recipe(x.get("uniqueName").and_then(Value::as_str).unwrap_or(""), &recipes, &names);
    x.insert("recipe".into(), own);
    let mut drops = x.shift_remove("drops").unwrap_or(Value::Null);
    if !truthy(&drops) {
        let key = if file == "Relics" { format!("{name} Relic") } else { name.to_string() };
        drops = Value::Array(table_rows(&table, &key));
    }
    let mut rows_out = drop_rows(list(&drops).iter());
    let more = rows_out.len().saturating_sub(80);
    rows_out.truncate(80);
    let relics = store.load("Relics");
    let vaulted: HashSet<String> = list(&relics).iter().filter(|r| truthy(&r["vaulted"])).map(|r| entry_name("Relics", r)).collect();
    for row in rows_out.iter_mut().chain(parts.iter_mut().flat_map(|p| p["drops"].as_array_mut().into_iter().flatten())) {
        let place = row[0].as_str().unwrap_or("").to_string();
        if relic_prefix(&place).is_some_and(|r| vaulted.contains(r)) { row[0] = format!("{place} \u{b7} vaulted").into(); }
    }
    x.insert("drops".into(), Value::Array(rows_out));
    x.insert("dropsMore".into(), more.into());
    x.insert("parts".into(), Value::Array(parts));
    if file == "Relics" {
        let mut rewards: Map<String, Value> = Map::new();
        for g in &group {
            let r_name = refinement(text(g, "name"));
            for r in list(&g["rewards"]) {
                let row = rewards.entry(text(&r["item"], "name").to_string()).or_insert_with(|| json!({"rarity": field(r, "rarity"), "chance": {}}));
                row["chance"][r_name] = field(r, "chance");
            }
        }
        x.insert("rewards".into(), Value::Object(rewards));
        x.insert("vaulted".into(), group.iter().any(|g| truthy(&g["vaulted"])).into());
    }
    for k in ["patchlogs", "marketInfo", "locations"] { x.shift_remove(k); }
    let patches = store.load("patches").get(name).cloned().unwrap_or(json!([]));
    x.insert("patches".into(), patches);
    let key = format!("{file}|{name}");
    x.insert("changes".into(), load_changes(store).get(&key).cloned().unwrap_or(Value::Null));
    x.insert("extra".into(), store.extras().get(&key).cloned().unwrap_or(Value::Null));
    Ok(Value::Object(x))
}

/// Two things the data has no picture of: the blueprint for a quest, and Baro's own mystery box.
const PINNED: [(&str, &str, &str); 2] = [
    ("/Lotus/Types/Keys/MummyQuestKeyBlueprint", "imageName", "MummyQuestKeyChain.png"),
    ("/Lotus/Types/BoosterPacks/BaroTreasureBox", "art", "https://wiki.warframe.com/images/VoidSurplus.png?8331f"),
];

/// A small index of what a trader can sell: item id to [name, picture, data file, type].
pub fn pictures<'a>(files: impl Iterator<Item = (&'a str, &'a Value)>) -> Value {
    let mut out = Map::new();
    for (file, rows) in files.filter(|f| !matches!(f.0, "Enemy" | "Components")) {
        for x in list(rows) {
            let (id, image) = (text(x, "uniqueName"), text(x, "imageName"));
            if id.is_empty() || image.is_empty() || out.contains_key(id) { continue; }
            out.insert(id.into(), json!([entry_name(file, x), image, file, text(x, "type")]));
        }
    }
    Value::Object(out)
}

/// The groups his stock is shown under.
fn shelf(file: &str, kind: &str) -> &'static str {
    match file {
        "Mods" => "Mods",
        "Arcanes" => "Arcanes",
        "Primary" | "Secondary" | "Melee" | "Arch-Gun" | "Arch-Melee" | "SentinelWeapons" => "Weapons",
        "Relics" => "Relics",
        "Skins" if matches!(kind, "Ship Decoration" | "Themes" | "Theme Background" | "Note Packs") => "Decorations",
        "Skins" | "Glyphs" | "Sigils" => "Cosmetics",
        _ => "Other",
    }
}

pub struct Stock { when: Option<std::time::SystemTime>, ids: Vec<String>, found: Vec<Map<String, Value>> }

/// Add picture, group and codex page to a trader's stock. `index` is only read when the stock or the data changed.
pub fn picture(trader: &mut Value, memo: &mut Option<Stock>, when: Option<std::time::SystemTime>, index: impl FnOnce() -> Value) {
    let Some(stock) = trader.get_mut("inventory").and_then(Value::as_array_mut).filter(|s| !s.is_empty()) else { return };
    let ids: Vec<String> = stock.iter().map(|i| crate::world::goods(text(i, "uniqueName"))).collect();
    if !memo.as_ref().is_some_and(|m| m.when == when && m.ids == ids) {
        let index = index();
        let found = ids.iter().map(|id| {
            let mut o = Map::new();
            let x = &index[id.as_str()];
            let at = |i: usize| x[i].as_str().unwrap_or("");
            let file = at(2);
            o.insert("group".into(), shelf(file, at(3)).into());
            if x.is_array() {
                o.insert("imageName".into(), x[1].clone());
                o.insert("kind".into(), x[3].clone());
                if file == "Relics" { o.insert("item".into(), format!("{} Relic", at(0)).into()); }
                else if !crate::world::has_name(id) { o.insert("item".into(), x[0].clone()); }
                if CATEGORIES.iter().any(|c| c.2.contains(&file)) {
                    o.insert("page".into(), json!({"file": file, "name": x[0]}));
                }
            }
            if let Some((_, field, url)) = PINNED.iter().find(|p| p.0 == id) { o.insert((*field).into(), (*url).into()); }
            o
        }).collect();
        *memo = Some(Stock { when, ids, found });
    }
    for (item, more) in stock.iter_mut().zip(memo.iter().flat_map(|m| &m.found)) {
        if let Some(o) = item.as_object_mut() { o.extend(more.clone()); }
    }
}

#[cfg(test)]
mod tests {
    use super::{companion_fits, entries, group, picture, pictures, list, stances, text, unreleased, with_wiki, ENEMIES, FACTIONS};
    use serde_json::json;

    #[test]
    fn never_released_items_are_left_out() {
        let liquid = json!({"name": "Arcane Liquid", "codexSecret": true, "levelStats": [{"stats": ["+17%"]}]});
        let hidden_but_real = json!({"name": "Primed Flow", "codexSecret": true, "wikiAvailable": true, "levelStats": [{"stats": ["+1%"]}]});
        let old_event = json!({"name": "Primed Chamber", "codexSecret": true, "wikiAvailable": true, "levelStats": [{"stats": ["+1%"]}]});
        assert!(unreleased("Arcanes", &liquid) && unreleased("Mods", &json!({"name": "Primed Streamline", "wikiAvailable": true})));
        assert!(!unreleased("Mods", &hidden_but_real) && !unreleased("Mods", &old_event) && !unreleased("Resources", &liquid));
        assert_eq!(entries("Arcanes", &json!([liquid, hidden_but_real])).len(), 1);
    }

    #[test]
    fn enemies_get_a_faction_and_art() {
        let wiki: serde_json::Value = serde_json::from_str(ENEMIES).unwrap();
        assert!(list(&wiki).iter().all(|e| FACTIONS.iter().any(|f| f.0 == text(e, "f"))));
        let rows = with_wiki(json!([{"name": "Lancer", "type": "Rifle", "imageName": "lancer.png", "health": 1}, {"name": "Not On The Wiki", "type": "Grineer"}]), 200);
        let find = |n: &str| list(&rows).iter().find(|x| x["name"] == n).unwrap();
        assert_eq!((text(find("Lancer"), "type"), &find("Lancer")["health"]), ("Grineer", &json!(1)));
        assert!(text(find("Lancer"), "wikiaThumbnail").starts_with("https://wiki.warframe.com/images/") && find("Lancer")["imageName"].is_null());
        assert_eq!(text(find("Not On The Wiki"), "type"), "Grineer");
        assert_eq!((&find("Lancer")["versions"][0]["k"], find("Not On The Wiki").get("versions")), (&json!("Grineer"), None));
        let drowner = find("Drowner Aerofolis"); // a whole enemy from the wiki, with its drops
        assert_eq!((&drowner["versions"][0]["h"], &drowner["drops"][0]["location"]), (&json!(325), &json!("15 Endo")));
        assert_eq!(group("Enemy", find("Scaldra Eradicator")), "Scaldra"); // a faction the download does not have
        assert_eq!(list(&rows).iter().filter(|x| x["name"] == "Lancer").count(), 1);
    }

    #[test]
    fn baros_stock_gets_pictures() {
        let mods = json!([{"uniqueName": "/Lotus/Upgrades/Mods/Reach", "name": "Primed Reach", "imageName": "reach.jpg", "type": "Melee Mod"}]);
        let relics = json!([{"uniqueName": "/Lotus/Types/A2", "name": "Axi A2 Intact", "imageName": "axi.png", "type": "Relic"}]);
        let skins = json!([{"uniqueName": "/Lotus/Types/Floof", "name": "Test Floof", "imageName": "floof.png", "type": "Ship Decoration"}]);
        let index = pictures([("Mods", &mods), ("Relics", &relics), ("Skins", &skins)].into_iter());
        let fresh = || json!({"inventory": [{"uniqueName": "/Lotus/StoreItems/Upgrades/Mods/Reach", "item": "Reach"}, {"uniqueName": "/Lotus/Types/A2", "item": "A2"},
            {"uniqueName": "/Lotus/Types/Floof", "item": "Floof"}, {"uniqueName": "/Lotus/Types/BrandNew", "item": "Brand New"}, {"item": "No id"}]});
        let (mut memo, mut t) = (None, fresh());
        picture(&mut t, &mut memo, None, || index.clone());
        let got = |i: usize, k: &str| t["inventory"][i][k].as_str().unwrap_or("").to_string();
        assert_eq!((got(0, "imageName"), got(0, "group")), ("reach.jpg".into(), "Mods".into()));
        assert_eq!((got(1, "item"), t["inventory"][1]["page"]["name"].as_str()), ("Axi A2 Relic".into(), Some("Axi A2")));
        assert_eq!((got(2, "group"), got(2, "item"), t["inventory"][2]["page"].is_null()), ("Decorations".into(), "Test Floof".into(), true));
        assert_eq!((got(3, "item"), got(3, "group")), ("Brand New".into(), "Other".into())); // newer than our data: still listed
        let mut again = fresh();
        picture(&mut again, &mut memo, None, || panic!("the index is read once per visit"));
        assert_eq!(again, t);
        // some items really do live in a folder called StoreItems: only the shop's own prefix comes off, however often it is asked
        assert_eq!(crate::world::goods(&crate::world::goods("/Lotus/StoreItems/Types/StoreItems/Glyph")), "/Lotus/Types/StoreItems/Glyph");
        let mut away = json!({"inventory": []});
        picture(&mut away, &mut None, None, || panic!("nothing to look up"));
    }

    #[test]
    fn filter_buttons_for_relics_and_arcanes() {
        assert_eq!(group("Relics", &json!({"name": "Axi A1 Intact"})), "Axi");
        assert_eq!(group("Relics", &json!({"name": "Void Relic"})), "Other");
        assert_eq!(group("Arcanes", &json!({"name": "Shotgun Vendetta", "type": "Shotgun Arcane"})), "Primary");
        assert_eq!(group("Mods", &json!({"name": "Rifle Riven Mod", "type": "Rifle Riven Mod"})), "Rivens");
        assert_eq!(group("Mods", &json!({"name": "Hell's Chamber", "type": "Shotgun Mod"})), "Primary");
        assert_eq!(group("Mods", &json!({"name": "Abating Link", "type": "Warframe Mod", "compatName": "Trinity"})), "Warframe augments");
        assert_eq!(group("Misc", &json!({"name": "Forma", "type": "Equipment Adapter"})), "Forma & adapters");
        for (name, v) in [("Excalibur Umbra", "Umbra"), ("Ash Prime", "Prime"), ("Ash", "Base"), ("Kuva Bramma", "Kuva"), ("Vaykor Hek", "Syndicate"), ("Mk1-Braton", "Special")] {
            assert_eq!(group("Warframes", &json!({"name": name, "type": "Warframe"})), v);
        }
        assert_eq!(entries("Warframes", &json!([{"name": "Helminth"}, {"name": "Ash"}])).len(), 1);
        assert_eq!(group("Arcanes", &json!({"name": "Arcane Energize", "type": "Warframe Arcane"})), "Warframe");
    }

    #[test]
    fn stances_follow_the_games_own_tags() {
        let got = stances(&json!({"/Syam": {"compatibilityTags": ["NIKANAS_STANCE", "OTHER"]}, "/Gun": {"compatibilityTags": ["AOE"]}}),
            &json!({"/Blind": {"type": "STANCE", "compatibilityTags": ["NIKANAS_STANCE"]}, "/Mod": {"type": "MELEE", "compatibilityTags": ["AOE"]}}));
        assert_eq!(got, json!({"/Blind": ["NIKANAS_STANCE"], "/Syam": ["NIKANAS_STANCE"]}));
    }

    #[test]
    fn companion_weapons_take_mods_by_class_and_tag() {
        let weapons = json!({"/Helstrum": {"productCategory": "SentinelWeapons", "parentName": "/Assault", "compatibilityTags": ["AOE"]},
            "/Assault": {"parentName": "/Rifle"}, "/Braton": {"productCategory": "LongGuns", "parentName": "/Assault"}});
        let mods = json!({"/HunterTrack": {"compat": "/Rifle"}, "/Serration": {"compat": "/Assault", "incompatibilityTags": ["AOE"]},
            "/Pistol": {"compat": "/Pistols"}, "/Stance": {"type": "STANCE", "compat": "/Rifle"}});
        let got = companion_fits(&weapons, &mods, &json!({"/Rifle": {"parentName": "/Gun"}, "/Gun": {}}));
        assert_eq!(got, json!({"weapons": {"/Helstrum": {"up": ["/Helstrum", "/Assault", "/Rifle", "/Gun"], "tags": ["AOE"]}},
            "mods": {"/HunterTrack": ["/Rifle", [], []], "/Serration": ["/Assault", [], ["AOE"]]}}));
    }
}
