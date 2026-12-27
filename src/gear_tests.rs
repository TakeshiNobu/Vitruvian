use crate::Store;
use serde_json::{json, Value};
use std::path::PathBuf;

struct T { s: Store, root: PathBuf }
impl Drop for T { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.root); } }
impl T {
    fn new(n: &str) -> T {
        let root = std::env::temp_dir().join(format!("vitruvian-gear-{n}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("builds")).unwrap();
        std::fs::create_dir_all(root.join("data")).unwrap();
        std::fs::write(root.join("data/Primary.json"), json!([{"name": "Boltor", "polarities": ["madurai"]}, {"name": "Kuva Bramma", "polarities": []}]).to_string()).unwrap();
        T { s: Store::new(root.clone()), root }
    }
    fn file(&self, name: &str) -> PathBuf { self.root.join("builds").join(format!("{name}.json")) }
    /// A loadout as an older version wrote it.
    fn old(&self, name: &str, items: Value) { std::fs::write(self.file(name), json!({"name": name, "focus": "", "items": items}).to_string()).unwrap(); }
    fn get(&self, name: &str) -> Value { self.s.builds().as_array().unwrap().iter().find(|b| b["name"] == name).unwrap().clone() }
    fn gun(&self, name: &str) -> Value { self.get(name)["items"]["primary"].clone() }
    fn disk(&self, name: &str) -> Value { serde_json::from_slice(&std::fs::read(self.file(name)).unwrap()).unwrap() }
    fn post(&self, path: &str, v: &Value) { let r = self.s.handle("POST", path, "", true, v.to_string().as_bytes()); assert_eq!(r.code, 200, "{}", String::from_utf8_lossy(&r.body)); }
    fn all_files(&self) -> Vec<(PathBuf, Vec<u8>)> {
        fn walk(d: PathBuf, out: &mut Vec<(PathBuf, Vec<u8>)>) { for e in std::fs::read_dir(d).unwrap() { let p = e.unwrap().path(); if p.is_dir() { walk(p, out) } else { out.push((p.clone(), std::fs::read(&p).unwrap())) } } }
        let mut out = vec![]; walk(self.root.join("builds"), &mut out); out.sort(); out
    }
}
/// A config: mods by letter, "." for an empty slot. The Boltor comes with one madurai slot.
fn cfg(mods: &str) -> Value { cfg_p(mods, &["madurai"]) }
fn cfg_p(mods: &str, pols: &[&str]) -> Value {
    let m: Vec<char> = mods.chars().collect();
    let slots: Vec<Value> = (0..8).map(|i| { let id = m.get(i).filter(|c| **c != '.'); json!({"kind": "Mod", "id": id.map(|c| format!("/m/{c}")), "rank": if id.is_some() { 5 } else { 0 }, "pol": pols.get(i).unwrap_or(&"")}) }).collect();
    json!({"cat": "Primary", "item": "Boltor", "notes": "", "custom": "", "attack": 0, "slots": slots})
}
fn gun(active: usize, configs: Vec<Value>) -> Value { json!({"primary": {"active": active, "names": [], "configs": configs}}) }
/// The mods of one config, as letters.
fn m(c: &Value) -> String {
    let s: String = c["slots"].as_array().unwrap().iter().map(|s| s["id"].as_str().map_or('.', |x| x.chars().last().unwrap())).collect();
    s.trim_end_matches('.').into()
}
fn sel(e: &Value) -> String { m(&e["configs"][e["active"].as_u64().unwrap() as usize]) }
fn every(e: &Value) -> Vec<String> { e["configs"].as_array().unwrap().iter().map(m).collect() }

#[test]
fn identical_copies_become_one() {
    let t = T::new("same");
    for n in ["Nova", "Volt", "Mag"] { t.old(n, gun(0, vec![cfg("ab"), cfg(""), cfg("")])); }
    for n in ["Nova", "Volt", "Mag"] { assert_eq!(every(&t.gun(n)), ["ab", "", ""]); assert_eq!(sel(&t.gun(n)), "ab"); }
}

#[test]
fn different_copies_are_all_kept_and_each_loadout_shows_its_own() {
    let t = T::new("differ");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg("abc"), cfg("")]));
    t.old("Volt", gun(1, vec![cfg("x"), cfg("xy"), cfg("ab")]));
    t.old("Mag", gun(0, vec![cfg("z"), cfg(""), cfg("")]));
    t.old("New", gun(0, vec![cfg(""), cfg(""), cfg("")])); // never modded there
    let e = t.gun("Nova");
    let mut all = every(&e); all.sort(); all.dedup();
    for x in ["ab", "abc", "x", "xy", "z"] { assert_eq!(all.iter().filter(|a| *a == x).count(), 1, "{x} in {all:?}"); }
    assert_eq!((sel(&t.gun("Nova")), sel(&t.gun("Volt")), sel(&t.gun("Mag"))), ("ab".into(), "xy".into(), "z".into()));
    assert!(!sel(&t.gun("New")).is_empty()); // it gets a build instead of an empty config
    let at = every(&e).iter().position(|x| x == "z").unwrap();
    assert_eq!(e["names"][at], "Mag"); // says where it came from
}

#[test]
fn the_folder_is_backed_up_first_and_a_second_run_changes_nothing() {
    let t = T::new("twice");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg(""), cfg("")]));
    t.old("Volt", gun(0, vec![cfg("cd"), cfg(""), cfg("")]));
    std::fs::create_dir_all(t.root.join("builds/rivens")).unwrap();
    std::fs::write(t.root.join("builds/rivens/r1.json"), "{\"id\":\"r1\"}").unwrap();
    let before = std::fs::read(t.file("Nova")).unwrap();
    t.s.builds();
    let dir = std::fs::read_dir(t.root.join("builds/history")).unwrap().next().unwrap().unwrap().path();
    assert_eq!(std::fs::read(dir.join("Nova.json")).unwrap(), before);
    assert!(dir.join("Volt.json").is_file() && dir.join("rivens/r1.json").is_file());
    let after = t.all_files();
    t.s.builds(); t.s.sets();
    Store::new(t.root.clone()).builds();
    assert!(after == t.all_files());
}

#[test]
fn a_stopped_upgrade_is_finished_the_next_time() {
    let t = T::new("stopped");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg(""), cfg("")]));
    t.old("Volt", gun(0, vec![cfg("cd"), cfg(""), cfg("")]));
    let (a, b) = (std::fs::read(t.file("Nova")).unwrap(), std::fs::read(t.file("Volt")).unwrap());
    let done = t.gun("Volt");
    std::fs::write(t.file("Nova"), a).unwrap(); // the weapon was written, these two were not
    std::fs::write(t.file("Volt"), b).unwrap();
    assert_eq!(every(&t.gun("Nova")), every(&done));
    assert_eq!(sel(&t.gun("Volt")), "cd");
    std::fs::remove_dir_all(t.root.join("builds/weapons")).unwrap(); // the weapons are lost: the copies bring them back
    assert_eq!(every(&t.gun("Nova")).len(), 3);
    assert_eq!(sel(&t.gun("Volt")), "cd");
}

#[test]
fn names_rivens_polarities_and_valence() {
    let t = T::new("facts");
    let named = |names: Value, c: Vec<Value>, forma: u64| json!({"primary": {"active": 0, "names": names, "configs": c, "forma": forma}});
    t.old("A", named(json!(["Boss"]), vec![cfg("ab")], 0));
    t.old("B", named(json!(["Trash"]), vec![cfg("ab")], 0)); // named differently on purpose
    t.old("C", named(json!([]), vec![cfg("ab")], 0)); // no name says nothing
    assert_eq!(t.gun("A")["configs"].as_array().unwrap().len(), 2);
    let e = t.gun("B"); assert_eq!(e["names"][e["active"].as_u64().unwrap() as usize], "Trash");

    let t = T::new("facts2");
    let forma = cfg_p("ab", &["naramon", "vazarin"]);
    t.old("Plain", named(json!([]), vec![cfg("ab")], 0));
    t.old("Forma", named(json!([]), vec![forma.clone()], 2));
    let e = t.gun("Plain"); // the same mods: the one with forma stays
    assert_eq!((every(&e), &e["forma"], &e["configs"][0]["slots"][0]["pol"]), (vec!["ab".to_string()], &json!(2), &json!("naramon")));
    t.old("Other", named(json!([]), vec![cfg_p("ab", &["zenurik"])], 1)); // two sets of forma that disagree: both stay
    assert_eq!(every(&t.gun("Other")), ["ab", "ab"]);
    assert_eq!(sel(&t.gun("Other")), "ab");
    let o = t.gun("Other"); assert_eq!(o["configs"][o["active"].as_u64().unwrap() as usize]["slots"][0]["pol"], "zenurik");

    let t = T::new("facts3");
    let with = |mods: &str, pct: Option<u64>| { let mut c = cfg(mods); c["valence"] = pct.map_or(Value::Null, |p| json!({"type": "heat", "pct": p})); c };
    t.old("A", gun(0, vec![with("ab", None)])); t.old("B", gun(0, vec![with("ab", Some(40))])); t.old("C", gun(0, vec![with("ab", Some(60))]));
    t.old("D", gun(0, vec![with("", Some(55)), with("", Some(55))])); // no mods, but a bonus nobody else has
    let e = t.gun("A");
    let mut pct: Vec<u64> = e["configs"].as_array().unwrap().iter().filter_map(|c| c["valence"]["pct"].as_u64()).collect(); pct.sort();
    assert_eq!(pct, [40, 55, 60]);

    let t = T::new("facts4");
    let mut r = cfg("ab"); r["slots"][0]["id"] = "riven:r1".into();
    let mut q = cfg("ab"); q["slots"][0]["id"] = "riven:r2".into();
    t.old("A", gun(0, vec![r])); t.old("B", gun(0, vec![q]));
    assert_eq!(t.gun("A")["configs"].as_array().unwrap().len(), 2);
}

#[test]
fn an_edit_shows_everywhere_and_each_loadout_keeps_its_pick() {
    let t = T::new("edit");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg("cd"), cfg("")]));
    t.old("Volt", gun(1, vec![cfg("ab"), cfg("cd"), cfg("")]));
    let mut n = t.get("Nova");
    n["items"]["primary"]["configs"][1]["slots"][2] = json!({"kind": "Mod", "id": "/m/e", "rank": 1, "pol": ""});
    t.post("/api/save", &n);
    assert_eq!(sel(&t.gun("Volt")), "cde");
    let mut n = t.get("Nova"); // delete the first one: Volt still has the same config selected
    n["items"]["primary"]["configs"].as_array_mut().unwrap().remove(0);
    t.post("/api/save", &n);
    assert_eq!((every(&t.gun("Volt")), sel(&t.gun("Volt"))), (vec!["cde".to_string(), "".into()], "cde".into()));
    let mut n = t.get("Nova"); // a copy in front does not take the original's place
    let copy = n["items"]["primary"]["configs"][0].clone();
    n["items"]["primary"]["configs"].as_array_mut().unwrap().push(copy);
    n["items"]["primary"]["active"] = 2.into();
    t.post("/api/save", &n);
    assert_eq!((t.gun("Volt")["active"].as_u64(), t.gun("Nova")["active"].as_u64()), (Some(0), Some(2)));
    t.post("/api/delete", &json!({"name": "Nova"})); // the weapon keeps its builds
    t.post("/api/delete", &json!({"name": "Volt"}));
    assert_eq!(every(&t.s.sets()["sets"][0]), ["cde", "", "cde"]);
}

#[test]
fn an_outdated_window_does_not_wipe_newer_configs() {
    let t = T::new("stale");
    t.old("Nova", gun(0, vec![cfg("ab")]));
    let stale = t.get("Nova");
    let mut now = stale.clone();
    now["items"]["primary"]["configs"].as_array_mut().unwrap().push(cfg("new"));
    t.post("/api/save", &now);
    let mut late = stale.clone();
    late["items"]["primary"]["configs"][0] = cfg("late");
    t.post("/api/save", &late);
    let all = every(&t.gun("Nova"));
    for x in ["ab", "new", "late"] { assert!(all.iter().any(|a| a == x), "{x} in {all:?}"); }
    assert_eq!(sel(&t.gun("Nova")), "late");
}

#[test]
fn an_older_version_can_use_the_folder_in_between() {
    let t = T::new("older");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg(""), cfg("")]));
    t.old("Volt", gun(0, vec![cfg("cd"), cfg(""), cfg("")]));
    t.s.builds();
    let mut d = t.disk("Volt"); // what it reads: a complete loadout
    assert_eq!(sel(&d["items"]["primary"]), "cd");
    assert!(d["items"]["primary"]["configs"].as_array().unwrap().iter().all(|c| c["cat"] == "Primary"));
    d.as_object_mut().unwrap().shift_remove("gear"); // saved there without a change
    t.old("Volt", d["items"].clone());
    let mut all = every(&t.gun("Nova")); all.sort();
    assert_eq!(all, ["", "ab", "cd"]); // still two builds, nothing doubled
    let at = d["items"]["primary"]["active"].as_u64().unwrap() as usize; // and with one
    d["items"]["primary"]["configs"][at] = cfg("cdz");
    t.old("Volt", d["items"].clone());
    let all = every(&t.gun("Nova"));
    for x in ["ab", "cd", "cdz"] { assert!(all.iter().any(|a| a == x), "{x} in {all:?}"); }
    assert_eq!((sel(&t.gun("Volt")), sel(&t.gun("Nova"))), ("cdz".into(), "ab".into()));
    let mut d = t.disk("Nova"); // changed while the note stayed in the file, as Duplicate in 1.27 does
    d["items"]["primary"]["configs"][0] = cfg("dup");
    std::fs::write(t.file("Nova"), d.to_string()).unwrap();
    assert!(every(&t.gun("Volt")).contains(&"dup".to_string()));
}

#[test]
fn more_than_twenty_configs() {
    let t = T::new("many");
    let many = |a: char| (0..15u8).map(|i| cfg(&format!("{a}{}", (b'a' + i) as char))).collect::<Vec<_>>();
    t.old("A", gun(14, many('p'))); t.old("B", gun(14, many('q')));
    assert_eq!(every(&t.gun("A")).len(), 30);
    assert_eq!((sel(&t.gun("A")), sel(&t.gun("B"))), ("po".into(), "qo".into()));
    for n in ["A", "B"] { let e = t.disk(n)["items"]["primary"].clone(); assert_eq!(every(&e).len(), 20); assert_eq!(sel(&e), sel(&t.gun(n))); }
    let before = t.all_files(); t.s.builds(); assert!(before == t.all_files());
}

#[test]
fn builds_from_others_stay_apart_until_you_save_your_own() {
    let t = T::new("shared");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg(""), cfg("")]));
    t.post("/api/add", &json!({"name": "Friend", "shared": true, "items": gun(0, vec![cfg("ff")])}));
    assert_eq!((every(&t.gun("Nova")).len(), every(&t.gun("Friend"))), (3, vec!["ff".to_string()]));
    let mut mine = t.get("Friend"); mine.as_object_mut().unwrap().shift_remove("shared"); mine["name"] = "Mine".into();
    t.post("/api/save", &mine);
    assert_eq!((every(&t.gun("Nova")), sel(&t.gun("Mine"))), (vec!["ab".to_string(), "ff".into(), "".into()], "ff".into()));
}

#[test]
fn putting_back_an_old_file_brings_its_builds_back() {
    let t = T::new("back");
    t.old("Nova", gun(0, vec![cfg("ab")]));
    let mut n = t.get("Nova"); n["items"]["primary"]["configs"][0] = cfg("zz");
    t.post("/api/save", &n);
    t.post("/api/delete", &json!({"name": "Nova"}));
    let old = std::fs::read_dir(t.root.join("builds/history")).unwrap().filter_map(|f| f.ok().map(|f| f.path()))
        .find(|p| p.file_name().unwrap().to_string_lossy().starts_with("Nova 2")).unwrap();
    std::fs::copy(old, t.file("Nova")).unwrap();
    assert_eq!(sel(&t.gun("Nova")), "ab");
    assert!(every(&t.gun("Nova")).contains(&"zz".to_string()));
}

#[test]
fn odd_files_are_left_as_they_are() {
    let t = T::new("odd");
    let single = cfg("ab"); // one build, from the first version
    std::fs::write(t.file("single"), single.to_string()).unwrap();
    std::fs::write(t.file("broken"), "{\"name\": \"bro").unwrap();
    let bad = json!({"primary": {"active": 7, "configs": [cfg("ab")]}, "melee": {"configs": "x"}, "secondary": null,
        "frame": {"active": 0, "names": [], "configs": [{"cat": "Warframes", "item": "Nova", "slots": []}], "shards": [1]}});
    t.old("Bad", bad.clone());
    t.old("Ok", json!({"mechgun": {"active": 0, "names": [], "configs": [cfg("m")]}, "archgun": {"active": 0, "names": [], "configs": [cfg("a")]}}));
    let b = t.s.builds();
    assert_eq!(b.as_array().unwrap().len(), 3);
    assert_eq!(t.get("Bad")["items"], bad);
    assert_eq!(std::fs::read_to_string(t.file("single")).unwrap(), single.to_string());
    let ok = t.get("Ok"); // the same gun in two places of one loadout
    assert_eq!((sel(&ok["items"]["mechgun"]), sel(&ok["items"]["archgun"])), ("m".into(), "a".into()));
    assert_eq!(every(&ok["items"]["mechgun"]), ["m"]);
}

#[test]
fn a_damaged_weapon_file_is_rebuilt_from_the_loadouts() {
    let t = T::new("damaged");
    t.old("Nova", gun(0, vec![cfg("ab"), cfg("cd")]));
    t.s.builds();
    std::fs::write(t.root.join("builds/weapons/Boltor.json"), "{oops").unwrap();
    assert_eq!(every(&t.gun("Nova")), ["ab", "cd"]);
    assert_eq!(std::fs::read_dir(t.root.join("builds/weapons")).unwrap().count(), 1);
}

#[test]
fn a_weapon_saved_without_a_loadout_and_one_taken_off_again() {
    let t = T::new("also");
    t.old("Nova", gun(0, vec![cfg("ab")]));
    let mut e = t.gun("Nova"); e["configs"][0] = cfg("cd");
    t.post("/api/gear", &json!({"role": "primary", "entry": e}));
    assert_eq!(sel(&t.gun("Nova")), "cd");
    let mut e = t.gun("Nova"); e["configs"][0] = cfg("ef");
    t.post("/api/save", &json!({"name": "Empty", "items": {}, "also": [{"role": "primary", "entry": e}]}));
    assert_eq!(sel(&t.gun("Nova")), "ef");
    assert!(t.disk("Empty").get("also").is_none());
}

/// Many made-up folders: no build is lost or doubled, every loadout still shows what it showed, and nothing changes the second time.
#[test]
fn made_up_folders_lose_nothing() {
    let mut seed = 7u64;
    let mut roll = move |n: u64| { seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407); (seed >> 33) % n };
    for round in 0..120 {
        let t = T::new(&format!("random{round}"));
        let mut wrote: Vec<(String, Value)> = vec![];
        for l in 0..1 + roll(6) {
            let mut names = vec![];
            let configs: Vec<Value> = (0..1 + roll(6)).map(|_| {
                names.push(if roll(5) == 0 { ["Boss", "Fast"][roll(2) as usize] } else { "" });
                let mut c = cfg_p(["", "", "a", "ab", "abc", "b.a"][roll(6) as usize], [&["madurai"][..], &["madurai"], &["naramon", "umbra"], &["omni"]][roll(4) as usize]);
                if roll(4) == 0 { c["valence"] = json!({"type": "heat", "pct": 30 + roll(3)}); }
                if roll(6) == 0 { c["custom"] = "+10% Damage".into(); }
                if roll(6) == 0 { c["notes"] = "mine".into(); }
                c
            }).collect();
            let e = json!({"active": roll(configs.len() as u64), "names": names, "configs": configs, "forma": roll(4)});
            wrote.push((format!("L{l}"), e.clone()));
            t.old(&format!("L{l}"), json!({"primary": e}));
        }
        let kept = |have: &Value, c: &Value, own: &str| have["configs"].as_array().unwrap().iter().enumerate().any(|(i, y)| t.s.covers((y, super::name(have, i)), (c, own)));
        for (n, e) in &wrote {
            let now = t.gun(n);
            for (i, c) in e["configs"].as_array().unwrap().iter().enumerate() {
                if super::has_build(c, super::name(e, i)) { assert!(kept(&now, c, super::name(e, i)), "round {round}, {n} lost {c}"); }
            }
            let c = &e["configs"][e["active"].as_u64().unwrap() as usize];
            if super::has_build(c, "") { assert_eq!(super::mods(&now["configs"][now["active"].as_u64().unwrap() as usize]), super::mods(c), "round {round}, {n}"); }
            assert!(now["forma"].as_u64().unwrap_or(0) >= e["forma"].as_u64().unwrap());
        }
        let after = t.all_files();
        t.s.builds();
        assert!(after == t.all_files(), "round {round}");
    }
}

#[test]
fn without_a_backup_nothing_is_touched() {
    let t = T::new("nobackup");
    t.old("Nova", gun(0, vec![cfg("ab")]));
    std::fs::write(t.root.join("builds/history"), "in the way").unwrap(); // no folder can be made here
    let before = t.all_files();
    assert_eq!(sel(&t.gun("Nova")), "ab"); // still there to look at
    assert!(t.s.sets()["problem"].is_string());
    let r = t.s.handle("POST", "/api/save", "", true, json!({"name": "New", "items": gun(0, vec![cfg("cd")])}).to_string().as_bytes());
    assert_eq!(r.code, 400);
    assert!(before == t.all_files());
}
