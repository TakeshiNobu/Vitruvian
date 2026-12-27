//! Reads Digital Extremes' public world-state feed. Anonymous and read-only: no login, nothing sent.
//! The result has the same shape as warframestat.us, so the screens work with either source.
use serde_json::{json, Value};
use std::sync::OnceLock;

pub const FEED: &str = "https://api.warframe.com/cdn/worldState.php";

fn names() -> &'static Value {
    static NAMES: OnceLock<Value> = OnceLock::new();
    NAMES.get_or_init(|| serde_json::from_str(include_str!("world.json")).unwrap_or(Value::Null))
}

fn list(v: &Value) -> &[Value] { v.as_array().map(Vec::as_slice).unwrap_or(&[]) }
fn text(v: &Value) -> &str { v.as_str().unwrap_or("") }

/// DE writes dates as {"$date":{"$numberLong":"ms"}}.
pub(crate) fn millis(v: &Value) -> Option<i64> { v["$date"]["$numberLong"].as_str()?.parse().ok() }
pub(crate) fn iso_ms(ms: i64) -> Value {
    chrono::DateTime::from_timestamp_millis(ms).map(|d| json!(d.to_rfc3339())).unwrap_or(Value::Null)
}
fn iso(v: &Value) -> Value { millis(v).map(iso_ms).unwrap_or(Value::Null) }

/// Last part of a game path or tag, split into words, for things newer than our name list.
fn words(path: &str) -> String {
    let last = path.rsplit('/').next().unwrap_or(path);
    let mut out = String::new();
    let mut lower = false;
    for c in last.chars() {
        if c == '_' { out.push(' '); lower = false; continue; }
        if c.is_uppercase() && lower { out.push(' '); }
        lower = c.is_lowercase();
        out.push(c);
    }
    out
}

fn named(table: &str, key: &str) -> String {
    names()[table][key].as_str().map(String::from).unwrap_or_else(|| words(key))
}
/// The shop's name for an item, turned into the item's own: "/Lotus/StoreItems/Upgrades/..." is "/Lotus/Upgrades/...".
pub(crate) fn goods(path: &str) -> String { path.replacen("/Lotus/StoreItems/", "/Lotus/", 1) }
pub(crate) fn has_name(id: &str) -> bool { names()["items"][id].is_string() }
fn item(path: &str) -> String { named("items", &goods(path)) }
fn mission(key: &str) -> String { named("missions", key) }
fn node(key: &str) -> (String, String, String) {
    let n = &names()["nodes"][key];
    match n[0].as_str() {
        Some(place) if place != key => (place.into(), text(&n[1]).into(), text(&n[2]).into()),
        // Newer than our list: say so in words, never the game's own code for it.
        _ => (if key.starts_with("Tau") { "New place (Tau)" } else { "New place" }.into(), text(&n[1]).into(), text(&n[2]).into()),
    }
}
fn faction(key: &str) -> String { named("factions", key) }

fn reward(r: &Value) -> Value {
    json!({
        "items": list(&r["items"]).iter().map(|i| item(text(i))).collect::<Vec<_>>(),
        "countedItems": list(&r["countedItems"]).iter().map(|c| json!({"count": c["ItemCount"], "type": item(text(&c["ItemType"]))})).collect::<Vec<_>>(),
        "credits": r["credits"],
    })
}

fn fissure(f: &Value, storm: bool) -> Value {
    let (place, kind, enemy) = node(text(&f["Node"]));
    let code = text(if storm { &f["ActiveMissionTier"] } else { &f["Modifier"] });
    let num: usize = code.strip_prefix("VoidT").and_then(|n| n.parse().ok()).unwrap_or(0);
    let tier = ["Lith", "Meso", "Neo", "Axi", "Requiem", "Omnia"].get(num.wrapping_sub(1)).map(|s| s.to_string()).unwrap_or_else(|| words(code));
    let kind = f["MissionType"].as_str().map(mission).unwrap_or(kind);
    json!({"tier": tier, "tierNum": num, "missionType": kind, "node": place, "enemy": enemy,
           "expiry": iso(&f["Expiry"]), "isHard": f["Hard"].as_bool().unwrap_or(false), "isStorm": storm})
}

fn job(j: &Value) -> Value {
    let kind = if j["isVault"].as_bool().unwrap_or(false) {
        format!("Isolation Vault {}", words(text(&j["locationTag"])))
    } else {
        j["jobType"].as_str().map(|p| named("jobs", p)).unwrap_or_else(|| "Bounty".into())
    };
    json!({"type": kind, "enemyLevels": [j["minEnemyLevel"], j["maxEnemyLevel"]], "standingStages": j["xpAmounts"],
           "rewardPool": names()["decks"][text(&j["rewards"])].as_array().cloned().unwrap_or_default()})
}

/// Turn a raw feed into what the screens read. `now` is in milliseconds.
pub fn read(raw: &Value, now: i64) -> Option<Value> {
    let time = raw["Time"].as_i64()?;
    let fissures: Vec<Value> = list(&raw["ActiveMissions"]).iter().map(|f| fissure(f, false))
        .chain(list(&raw["VoidStorms"]).iter().map(|f| fissure(f, true))).collect();

    let alerts: Vec<Value> = list(&raw["Alerts"]).iter().map(|a| {
        let m = &a["MissionInfo"];
        json!({"expiry": iso(&a["Expiry"]), "mission": {"type": mission(text(&m["missionType"])), "node": node(text(&m["location"])).0,
               "faction": faction(text(&m["faction"])), "reward": reward(&m["missionReward"])}})
    }).collect();

    let boss = |s: &Value, i: usize| names()["bosses"][text(&s["Boss"])][i].as_str().map(String::from).unwrap_or_else(|| words(text(&s["Boss"])));
    let sortie = list(&raw["Sorties"]).first().map(|s| json!({"boss": boss(s, 0), "faction": boss(s, 1), "expiry": iso(&s["Expiry"]),
        "variants": list(&s["Variants"]).iter().map(|v| json!({"missionType": mission(text(&v["missionType"])), "node": node(text(&v["node"])).0,
            "modifier": named("modifiers", text(&v["modifierType"]))})).collect::<Vec<_>>()}));
    let archon = list(&raw["LiteSorties"]).first().map(|s| json!({"boss": boss(s, 0), "expiry": iso(&s["Expiry"]),
        "missions": list(&s["Missions"]).iter().map(|m| json!({"type": mission(text(&m["missionType"])), "node": node(text(&m["node"])).0})).collect::<Vec<_>>()}));

    let traders: Vec<Value> = list(&raw["VoidTraders"]).iter().map(|t| json!({
        "character": text(&t["Character"]).replace("Baro'Ki Teel", "Baro Ki'Teer"), "location": node(text(&t["Node"])).0,
        "activation": iso(&t["Activation"]), "expiry": iso(&t["Expiry"]),
        "inventory": list(&t["Manifest"]).iter().map(|i| json!({"uniqueName": goods(text(&i["ItemType"])), "limit": i["Limit"], "item": item(text(&i["ItemType"])), "ducats": i["PrimePrice"], "credits": i["RegularPrice"]})).collect::<Vec<_>>()})).collect();

    // Every syndicate that has jobs is passed on, so new ones (such as Tau) appear without an app update.
    let bounties: Vec<Value> = list(&raw["SyndicateMissions"]).iter().filter(|s| !list(&s["Jobs"]).is_empty()).map(|s| {
        let tag = text(&s["Tag"]);
        let name = names()["syndicates"][tag].as_str().map(String::from).unwrap_or_else(|| words(tag.trim_end_matches("Syndicate")));
        json!({"syndicate": name, "expiry": iso(&s["Expiry"]), "jobs": list(&s["Jobs"]).iter().map(job).collect::<Vec<_>>()})
    }).collect();

    let invasions: Vec<Value> = list(&raw["Invasions"]).iter().filter(|i| !i["Completed"].as_bool().unwrap_or(false)).map(|i| {
        let side = |info: &str, pay: &str| {
            let r = reward(&i[pay]);
            let prize: Vec<String> = list(&r["countedItems"]).iter().map(|c| match c["count"].as_i64() {
                Some(n) if n > 1 => format!("{n}x {}", text(&c["type"])),
                _ => text(&c["type"]).into(),
            }).collect();
            json!({"faction": faction(text(&i[info]["faction"])), "reward": prize.join(", ")})
        };
        // Each side's mission info names the faction you fight when you help the other one.
        json!({"node": node(text(&i["Node"])).0, "attacker": side("DefenderMissionInfo", "AttackerReward"),
               "defender": side("AttackerMissionInfo", "DefenderReward"), "count": i["Count"], "goal": i["Goal"]})
    }).collect();

    let season = &raw["SeasonInfo"];
    let nightwave = season.is_object().then(|| json!({"expiry": iso(&season["Expiry"]),
        "acts": list(&season["ActiveChallenges"]).iter().map(|c| {
            let path = text(&c["Challenge"]);
            json!({"title": named("challenges", path), "daily": c["Daily"].as_bool().unwrap_or(false), "expiry": iso(&c["Expiry"])})
        }).collect::<Vec<_>>()}));

    let deals: Vec<Value> = list(&raw["DailyDeals"]).iter().map(|d| json!({"item": item(text(&d["StoreItem"])), "price": d["SalePrice"],
        "was": d["OriginalPrice"], "left": d["AmountTotal"].as_i64().unwrap_or(0) - d["AmountSold"].as_i64().unwrap_or(0), "expiry": iso(&d["Expiry"])})).collect();

    let mut out = json!({
        "timestamp": iso_ms(time * 1000), "fissures": fissures, "alerts": alerts, "sortie": sortie, "archonHunt": archon,
        "voidTraders": traders, "syndicateMissions": bounties, "invasions": invasions, "nightwave": nightwave, "dailyDeals": deals,
        "news": crate::news::headlines(raw, now), "build": crate::news::build(raw),
    });
    cycles(raw, now, &mut out);
    Some(out)
}

/// Open-world cycles are not listed in the feed; they follow from the clock and the Cetus bounty timer.
fn cycles(raw: &Value, now: i64, out: &mut Value) {
    let state = |name: &str, end: i64| json!({"state": name, "expiry": iso_ms(end)});
    let cetus_end = list(&raw["SyndicateMissions"]).iter().find(|s| s["Tag"] == "CetusSyndicate").and_then(|s| millis(&s["Expiry"]));
    if let Some(end) = cetus_end { // the last 50 minutes of each Cetus bounty set are night
        let day = end - now > 3_000_000;
        let turn = if day { end - 3_000_000 } else { end };
        out["cetusCycle"] = state(if day { "day" } else { "night" }, turn);
        out["cambionCycle"] = state(if day { "fass" } else { "vome" }, turn);
        let corpus = (end - 5_000 - 1_655_182_800_000).rem_euclid(18_000_000) < 9_000_000;
        out["zarimanCycle"] = state(if corpus { "corpus" } else { "grineer" }, end);
    }
    let vallis = (now - 1_770_234_408_000).rem_euclid(1_600_000); // warm began 2026-02-04 19:46:48 UTC
    out["vallisCycle"] = if vallis < 400_000 { state("warm", now + 400_000 - vallis) } else { state("cold", now + 1_600_000 - vallis) };
    let duviri = (now / 1000 - 52).rem_euclid(36_000);
    let mood = ["sorrow", "fear", "joy", "anger", "envy"][(duviri / 7200) as usize];
    out["duviriCycle"] = state(mood, now + (7200 - duviri % 7200) * 1000);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn date(ms: i64) -> Value { json!({"$date": {"$numberLong": ms.to_string()}}) }

    #[test]
    fn reads_a_feed() {
        let now = 1_798_000_000_000i64;
        let later = date(now + 6_000_000);
        let raw = json!({"Time": now / 1000,
            "ActiveMissions": [{"Node": "SolNode1", "MissionType": "MT_CAPTURE", "Modifier": "VoidT1", "Expiry": later}],
            "VoidStorms": [{"Node": "CrewBattleNode501", "ActiveMissionTier": "VoidT4", "Expiry": later}],
            "SyndicateMissions": [{"Tag": "CetusSyndicate", "Expiry": later, "Jobs": []},
                {"Tag": "NewTauSyndicate", "Expiry": later, "Jobs": [{"jobType": "/Lotus/Jobs/BrandNewBounty", "minEnemyLevel": 5, "maxEnemyLevel": 15, "xpAmounts": [10, 20]}]}]});
        let out = read(&raw, now).unwrap();
        assert_eq!(out["fissures"][0]["tier"], "Lith");
        assert_eq!(out["fissures"][0]["node"], "Galatea (Neptune)");
        assert_eq!(out["fissures"][1]["isStorm"], true);
        assert_eq!(out["syndicateMissions"][0]["syndicate"], "New Tau");
        assert_eq!(out["syndicateMissions"][0]["jobs"][0]["type"], "Brand New Bounty");
        assert_eq!(out["cetusCycle"]["state"], "day");
        assert_eq!(item("/Lotus/StoreItems/Types/Game/Projections/T4VoidProjectionTitaniaPrimeDBronze"), "Axi A10 Relic");
        for (deck, rewards) in names()["decks"].as_object().unwrap() { // no internal codes in the bounty rewards
            for r in list(rewards) { assert!(!["Projection", "Table A"].iter().any(|c| text(r).contains(c)), "{deck}: {r}"); }
        }
        assert_eq!(node("TauNode151").0, "Olivine (Perita)");
        assert_eq!(node("TauNode999").0, "New place (Tau)");
        assert_eq!(item("/Lotus/StoreItems/Types/Gameplay/TauPerita/Resources/TauPeritaResourceUncommon"), "Distilled Lashali");
        assert!(read(&json!({"nothing": 1}), now).is_none());
    }
}
