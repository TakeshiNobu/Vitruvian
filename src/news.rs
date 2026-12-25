//! News: headlines from DE's world-state feed, and patch notes from warframe.com's public pages.
//! Patch notes are reduced to plain text blocks, so no markup from the site ever reaches the app's window.
use crate::codex::text;
use serde_json::{json, Value};

pub const INDEX: &str = "https://www.warframe.com/en/patch-notes/pc";
const MAX_NOTES: usize = 60;
const MAX_BLOCKS: usize = 4000; // a major update runs to about a thousand lines

/// Only https links are passed on. Tracking tags are removed, since they would label us as the game's own launcher.
fn link(raw: &str) -> Option<String> {
    let url = raw.trim();
    let url = match url.strip_prefix("http://") { Some(rest) => format!("https://{rest}"), None => url.to_string() };
    if !url.starts_with("https://") || url.contains(|c: char| c.is_whitespace() || c.is_control()) { return None; }
    let (url, hash) = match url.split_once('#') { Some((u, h)) => (u.to_string(), format!("#{h}")), None => (url, String::new()) };
    let Some((base, query)) = url.split_once('?') else { return Some(url + &hash) };
    let query = query.replace("?utm_", "&utm_"); // some of DE's own links carry a second question mark
    let kept: Vec<&str> = query.split('&').filter(|p| !p.starts_with("utm_")).collect();
    Some(if kept.is_empty() { format!("{base}{hash}") } else { format!("{base}?{}{hash}", kept.join("&")) })
}

/// English, dated headlines, newest first. Same shape as warframestat.us so either source works.
pub fn headlines(raw: &Value, now: i64) -> Vec<Value> {
    use crate::world::{iso_ms, millis};
    let mut found: Vec<(i64, Value)> = raw["Events"].as_array().into_iter().flatten().filter_map(|e| {
        let at = millis(&e["Date"])?;
        if at > now || e["MobileOnly"] == true || millis(&e["EventEndDate"]).is_some_and(|end| end <= now) { return None; }
        let message = e["Messages"].as_array()?.iter().find(|m| m["LanguageCode"] == "en")?["Message"].as_str()?.trim();
        if message.is_empty() || message.starts_with("/Lotus/") { return None; }
        let url = link(text(e, "Prop"))
            .or_else(|| e["Links"].as_array()?.iter().find(|l| l["LanguageCode"] == "en").and_then(|l| link(text(l, "Link"))));
        let id = e["_id"]["$oid"].as_str().or(e["_id"].as_str()).unwrap_or(message);
        Some((at, json!({"id": id, "message": message, "link": url, "imageLink": link(text(e, "ImageUrl")),
            "priority": e["Priority"] == true, "date": iso_ms(at)})))
    }).collect();
    found.sort_by_key(|f| std::cmp::Reverse(f.0));
    found.into_iter().map(|f| f.1).collect()
}

/// "2026.12.18.12.51/X8qw..." -> "2026.12.18.12.51"
pub fn build(raw: &Value) -> Option<&str> { raw["BuildLabel"].as_str()?.split('/').next().filter(|b| !b.is_empty()) }

fn entity(name: &str) -> Option<char> {
    if let Some(n) = name.strip_prefix('#') {
        let code = match n.strip_prefix(['x', 'X']) { Some(h) => u32::from_str_radix(h, 16).ok()?, None => n.parse().ok()? };
        return char::from_u32(code).filter(|c| !c.is_control());
    }
    Some(match name {
        "amp" => '&', "lt" => '<', "gt" => '>', "quot" => '"', "apos" => '\'', "nbsp" => ' ', "rsquo" => '’', "lsquo" => '‘',
        "ldquo" => '“', "rdquo" => '”', "ndash" => '–', "mdash" => '—', "hellip" => '…', "bull" => '•', "times" => '×',
        "eacute" => 'é', "deg" => '°', "trade" => '™', "reg" => '®', "copy" => '©', "frac12" => '½', _ => return None,
    })
}
fn unescape(s: &str) -> String {
    let (mut out, mut rest) = (String::with_capacity(s.len()), s);
    while let Some(at) = rest.find('&') {
        out.push_str(&rest[..at]);
        rest = &rest[at..];
        match rest.find(';').filter(|e| *e < 12).and_then(|e| Some((e, entity(&rest[1..e])?))) {
            Some((end, c)) => { out.push(c); rest = &rest[end + 1..]; }
            None => { out.push('&'); rest = &rest[1..]; }
        }
    }
    out + rest
}

/// Byte length of a tag that starts at the beginning of `s`, minding quoted attributes.
fn tag_len(s: &str) -> usize {
    let mut quote = None;
    for (i, c) in s.bytes().enumerate() {
        match (quote, c) {
            (Some(q), _) if q == c => quote = None,
            (None, b'"' | b'\'') => quote = Some(c),
            (None, b'>') => return i + 1,
            _ => {}
        }
    }
    s.len()
}

#[derive(Default)]
struct Blocks { out: Vec<Value>, line: String, plain: bool, heading: bool, bullet: bool, depth: usize, bold: usize }
impl Blocks {
    fn push(&mut self, raw: &str) {
        let t = unescape(raw);
        if self.bold == 0 && t.chars().any(char::is_alphanumeric) { self.plain = true; }
        self.line.push_str(&t);
    }
    /// End the current line. A line that is entirely bold is how patch notes write their section titles.
    fn flush(&mut self) {
        let line = self.line.split_whitespace().collect::<Vec<_>>().join(" ");
        self.line.clear();
        if line.chars().any(char::is_alphanumeric) && self.out.len() < MAX_BLOCKS {
            let kind = if self.bullet { "li" } else if self.heading || (!self.plain && line.chars().count() < 90) { "h" } else { "p" };
            self.out.push(if kind == "li" { json!([kind, line, self.depth.clamp(1, 4)]) } else { json!([kind, line]) });
            self.bullet = false; // text after a line break inside a bullet reads as a paragraph under it
        }
        self.plain = false;
    }
}

/// Patch notes HTML to [kind, text] blocks: "h" heading, "p" paragraph, "li" bullet with its depth.
fn blocks(html: &str) -> Vec<Value> {
    let (mut b, mut rest) = (Blocks::default(), html);
    while let Some(at) = rest.find('<') {
        b.push(&rest[..at]);
        rest = &rest[at..];
        if rest.starts_with("<!--") { rest = rest.find("-->").map(|e| &rest[e + 3..]).unwrap_or(""); continue; }
        if !rest[1..].starts_with(|c: char| c.is_ascii_alphabetic() || c == '/') { b.push("<"); rest = &rest[1..]; continue; }
        let len = tag_len(rest);
        let inner = rest[1..len].trim_end_matches('>');
        rest = &rest[len..];
        let end = inner.starts_with('/');
        let name = inner.trim_start_matches('/').split(|c: char| !c.is_ascii_alphanumeric()).next().unwrap_or("").to_ascii_lowercase();
        match name.as_str() {
            "script" | "style" | "iframe" if !end => {
                let lower = rest.to_ascii_lowercase();
                rest = lower.find(&format!("</{name}")).map(|e| &rest[e..]).unwrap_or("");
            }
            "strong" | "b" => b.bold = if end { b.bold.saturating_sub(1) } else { b.bold + 1 },
            "h1" | "h2" | "h3" | "h4" | "h5" | "h6" => { b.flush(); b.heading = !end; }
            "ul" | "ol" => { b.flush(); b.depth = if end { b.depth.saturating_sub(1) } else { b.depth + 1 }; }
            "li" => { b.flush(); b.bullet = !end; }
            "p" | "div" | "br" | "hr" | "tr" | "table" | "blockquote" | "section" | "summary" | "details" => b.flush(),
            "td" | "th" => b.push(" "),
            _ => {}
        }
    }
    b.push(rest);
    b.flush();
    b.out
}

/// A page's version part, such as "45-0-5", as used in patch notes addresses.
pub fn is_version(id: &str) -> bool { !id.is_empty() && id.len() < 20 && id.bytes().all(|c| c.is_ascii_digit() || c == b'-') }

fn between<'a>(s: &'a str, open: &str, close: &str) -> Option<&'a str> {
    let start = s.find(open)? + open.len();
    Some(&s[start..start + s[start..].find(close)?])
}
/// The words on the last line of a small piece of markup.
fn label(html: &str) -> Option<String> { blocks(html).last().and_then(|b| b[1].as_str()).map(String::from) }
fn date(html: &str) -> Value {
    let found = html.find("<date").and_then(|i| between(&html[i..], ">", "</date>")).and_then(|d| chrono::NaiveDate::parse_from_str(d.trim(), "%b %d, %Y").ok());
    found.map(|d| json!(d.format("%Y-%m-%d").to_string())).unwrap_or(Value::Null)
}

/// The index page: every update with its hotfixes, newest first. None if the page is not laid out as expected.
pub fn index(html: &str) -> Option<Vec<Value>> {
    let mut found: Vec<(Vec<u32>, Value)> = Vec::new();
    let mut add = |id: &str, title: String, date: Value| {
        if !is_version(id) || found.iter().any(|f| f.1["id"] == id) { return; }
        found.push((id.split('-').filter_map(|n| n.parse().ok()).collect(), json!({"id": id, "title": title, "date": date, "link": format!("{INDEX}/{id}")})));
    };
    for record in html.split("<div class=\"record\">").skip(1) {
        let id = between(record, "/patch-notes/pc/", "\"").unwrap_or("");
        if let Some(title) = between(record, "<h3 class=\"title\">", "</h3>").and_then(label) { add(id, title, date(record)); }
        for a in record.split("/patch-notes/pc/").skip(1) {
            let Some((id, rest)) = a.split_once('"') else { continue };
            if let Some(title) = between(rest, ">", "</a>").filter(|t| !t.trim_start().starts_with('<')).and_then(label) { add(id, title, Value::Null); }
        }
    }
    if found.is_empty() { return None; }
    found.sort_by(|a, b| b.0.cmp(&a.0));
    found.truncate(MAX_NOTES);
    Some(found.into_iter().map(|f| f.1).collect())
}

/// One patch notes page, as (date, text blocks).
pub fn page(html: &str) -> Option<(Value, Vec<Value>)> {
    let detail = &html[html.find("id=\"detail\"")?..];
    let body = detail[detail.find("<div class=\"content\">")?..].split("detail-navigation").next()?;
    let text = blocks(body.rfind("<div").map(|end| &body[..end]).filter(|b| !b.is_empty()).unwrap_or(body));
    if text.is_empty() { None } else { Some((date(detail), text)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_headlines() {
        let now = 1_797_000_000_000i64;
        let date = |ms: i64| json!({"$date": {"$numberLong": ms.to_string()}});
        let en = |m: &str| json!([{"LanguageCode": "pt", "Message": "x"}, {"LanguageCode": "en", "Message": m}]);
        let raw = json!({"BuildLabel": "2026.12.18.12.51/abc", "Events": [
            {"_id": {"$oid": "a"}, "Messages": en("Older"), "Prop": "http://bit.ly/x?utm_source=in-game&a=1#top", "Date": date(now - 9)},
            {"_id": {"$oid": "b"}, "Messages": en(" Tau: Hotfix 45.0.5"), "Prop": "javascript:alert(1)", "Date": date(now - 5), "Priority": true},
            {"_id": {"$oid": "c"}, "Messages": en("Ended"), "Prop": "https://a.b", "Date": date(now - 5), "EventEndDate": date(now - 1)},
            {"_id": {"$oid": "d"}, "Messages": en("Undated"), "Prop": "https://a.b"},
            {"_id": {"$oid": "e"}, "Messages": en("/Lotus/Language/X"), "Prop": "https://a.b", "Date": date(now - 5)},
            {"_id": {"$oid": "f"}, "Messages": [{"LanguageCode": "pt", "Message": "x"}], "Prop": "https://a.b", "Date": date(now - 5)}]});
        let out = headlines(&raw, now);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0]["message"], "Tau: Hotfix 45.0.5");
        assert_eq!(out[0]["priority"], true);
        assert!(out[0]["link"].is_null());
        assert_eq!(out[1]["link"], "https://bit.ly/x?a=1#top");
        assert_eq!(build(&raw), Some("2026.12.18.12.51"));
    }

    #[test]
    fn removes_only_tracking_tags() {
        for (from, to) in [("https://a.b/?utm_x=1", "https://a.b/"), ("https://a.b/?v=1?utm_x=1", "https://a.b/?v=1"),
            ("https://a.b/?v=1&utm_x=1&w=2", "https://a.b/?v=1&w=2"), ("https://a.b/?utm_x=1&w=2#c", "https://a.b/?w=2#c"), ("https://a.b/c&d", "https://a.b/c&d")] {
            assert_eq!(link(from).as_deref(), Some(to));
        }
        assert_eq!(link("file:///c:/x"), None);
    }

    #[test]
    fn reads_the_patch_notes_index() {
        let html = r#"<a href="/patch-notes/pc/1-0-0">menu</a><div class="record"><a href="/patch-notes/pc/45-0-0"><figure></figure></a>
<h3 class="title"><div class="tag pc"><span>pc</span></div> Update 45: Tau </h3><date>Dec 9, 2026</date><a href="/patch-notes/pc/45-0-0"><span>Read Patch Notes</span></a>
<ul><li><a href="https://www.warframe.com/en/patch-notes/pc/45-0-10">Tau: Hotfix 45.0.10 &amp; more</a></li><li><a href="/patch-notes/pc/45-0-9" class="">Tau: Hotfix 45.0.9</a></li>
<li><a href="/patch-notes/pc/../../x">Bad</a></li></ul></div>"#;
        let out = index(html).unwrap();
        assert_eq!(out.iter().map(|n| n["title"].as_str().unwrap()).collect::<Vec<_>>(), ["Tau: Hotfix 45.0.10 & more", "Tau: Hotfix 45.0.9", "Update 45: Tau"]);
        assert_eq!(out[2]["date"], "2026-12-09");
        assert_eq!(out[0]["link"], "https://www.warframe.com/en/patch-notes/pc/45-0-10");
        assert!(index("<html>blocked</html>").is_none());
    }

    #[test]
    fn reads_patch_notes_as_plain_text() {
        let html = r#"<div class="content">menu</div><section id="detail"><h2>Update 45</h2><date class="date">Dec 17, 2026</date><div class="content">
<p><img alt="a > b" src="x"><span style="font-size:20px"><strong>Changes</strong></span></p>
<ul><li>First &amp; <b>best</b> &lt;script&gt;<ul><li>Nested&nbsp;one</li></ul></li></ul>
<!-- <p>hidden</p> --><script>alert("no")</script><iframe src="y">z</iframe><p><b>Note:</b> costs 1 < 2</p></div>
<div class="ButtonGroup detail-navigation"><a>Discuss</a></div></section>"#;
        let (day, text) = page(html).unwrap();
        assert_eq!(day, "2026-12-17");
        assert_eq!(json!(text), json!([["h", "Changes"], ["li", "First & best <script>", 1], ["li", "Nested one", 2], ["p", "Note: costs 1 < 2"]]));
        assert!(page("<html>blocked</html>").is_none());
    }

    #[test]
    fn survives_broken_markup() {
        for s in ["<", "<p", "&", "&#xD800;", "<p>é<", "</", "<a href=\"", "<script>é", "<!--"] { blocks(s); }
    }
}
