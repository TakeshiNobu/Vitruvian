//! App self-update from this project's GitHub releases. The page checks for a newer version by itself; installing waits for a click.
use crate::{Res, Store};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::Path;

const LATEST: &str = "https://api.github.com/repos/TakeshiNobu/Vitruvian/releases/latest";
const DOWNLOADS: &str = "https://github.com/TakeshiNobu/Vitruvian/releases/download/";

struct Release { version: String, exe: String, sum: String }

fn number(v: &str) -> Option<(u32, u32, u32)> {
    let mut p = v.trim_start_matches('v').split('.').map(|x| x.parse().ok());
    Some((p.next()??, p.next()??, p.next()??))
}

/// The release to install, or None when `current` is already the newest.
fn newer(release: &Value, current: &str) -> Res<Option<Release>> {
    let tag = release["tag_name"].as_str().ok_or("GitHub sent no release")?;
    if number(tag).ok_or("unreadable release number")? <= number(current).ok_or("unreadable app version")? { return Ok(None); }
    let asset = |name: &str| release["assets"].as_array().into_iter().flatten()
        .find(|a| a["name"] == name).and_then(|a| a["browser_download_url"].as_str())
        .filter(|u| u.starts_with(DOWNLOADS)).map(String::from);
    Ok(Some(Release {
        version: tag.trim_start_matches('v').into(),
        exe: asset("vitruvian.exe").ok_or("that release is still being built; try again in a few minutes")?,
        sum: asset("vitruvian.exe.sha256").ok_or("that release is still being built; try again in a few minutes")?,
    }))
}

/// Check the download, then swap it in. The running exe is renamed, never overwritten.
fn install(bytes: &[u8], sum: &str, exe: &Path) -> Res<()> {
    let actual: String = Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect();
    if !sum.split_whitespace().next().is_some_and(|s| s.eq_ignore_ascii_case(&actual)) {
        return Err("download failed its integrity check; nothing was changed".into());
    }
    let (new, old) = (exe.with_extension("new.exe"), exe.with_extension("old.exe"));
    std::fs::write(&new, bytes)?;
    if old.exists() { std::fs::remove_file(&old)?; }
    std::fs::rename(exe, &old)?;
    if let Err(e) = std::fs::rename(&new, exe) {
        std::fs::rename(&old, exe)?;
        return Err(e.into());
    }
    Ok(())
}

impl Store {
    fn latest(&self) -> Res<Option<Release>> {
        let body = self.get_within(LATEST, 20).map_err(|e| format!("could not reach GitHub releases ({e})"))?;
        newer(&serde_json::from_slice(&body)?, env!("CARGO_PKG_VERSION"))
    }

    pub fn app_check(&self) -> Res<Value> {
        Ok(json!({"latest": self.latest()?.map(|r| r.version)}))
    }

    pub fn app_install(&self) -> Res<Value> {
        if !cfg!(windows) { return Err("updating only works in the Windows app".into()); }
        let release = self.latest()?.ok_or("already the newest version")?;
        let sum = String::from_utf8(self.get_within(&release.sum, 30)?)?;
        let bytes = self.get_within(&release.exe, 180)?;
        install(&bytes, &sum, &std::env::current_exe()?)?;
        Ok(json!({"installed": release.version}))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, url: &str) -> Value {
        json!({"tag_name": tag, "assets": [
            {"name": "vitruvian.exe", "browser_download_url": format!("{url}{tag}/vitruvian.exe")},
            {"name": "vitruvian.exe.sha256", "browser_download_url": format!("{url}{tag}/vitruvian.exe.sha256")}]})
    }

    #[test]
    fn only_newer_releases_from_our_repo() {
        assert!(newer(&release("v1.4.0", DOWNLOADS), "1.4.0").unwrap().is_none());
        assert!(newer(&release("v1.3.9", DOWNLOADS), "1.4.0").unwrap().is_none());
        assert_eq!(newer(&release("v1.10.0", DOWNLOADS), "1.9.0").unwrap().unwrap().version, "1.10.0");
        assert!(newer(&release("v2.0.0", "https://example.com/"), "1.4.0").is_err());
    }

    #[test]
    fn swaps_only_a_matching_download() {
        let dir = std::env::temp_dir().join(format!("vit-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("vitruvian.exe");
        std::fs::write(&exe, b"old").unwrap();
        assert!(install(b"new", "00  vitruvian.exe", &exe).is_err());
        assert_eq!(std::fs::read(&exe).unwrap(), b"old");
        let sum: String = Sha256::digest(b"new").iter().map(|b| format!("{b:02x}")).collect();
        install(b"new", &format!("{sum}  vitruvian.exe"), &exe).unwrap();
        assert_eq!(std::fs::read(&exe).unwrap(), b"new");
        assert_eq!(std::fs::read(dir.join("vitruvian.old.exe")).unwrap(), b"old");
        std::fs::remove_dir_all(dir).unwrap();
    }
}
