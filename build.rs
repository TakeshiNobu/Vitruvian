use std::{env, fs, path::Path};

/// Puts every release-notes/<version>.md inside the app, so patch notes open without the internet.
fn patch_notes() {
    println!("cargo:rerun-if-changed=release-notes");
    println!("cargo:rerun-if-changed=icon.ico");
    let mut rows = String::new();
    for file in fs::read_dir(Path::new(&env::var("CARGO_MANIFEST_DIR").expect("folder")).join("release-notes")).expect("release-notes").flatten() {
        let path = file.path();
        if path.extension().is_none_or(|x| x != "md") { continue; }
        let version = path.file_stem().expect("name").to_string_lossy().into_owned();
        rows += &format!("({version:?}, include_str!({:?})),\n", path.display().to_string());
    }
    let out = Path::new(&env::var("OUT_DIR").expect("OUT_DIR")).join("patch_notes.rs");
    fs::write(out, format!("&[{rows}]")).expect("patch notes");
}

fn main() {
    patch_notes();
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("icon.ico");
        res.set("ProductName", "Vitruvian").set("FileDescription", "Vitruvian - A Warframe Companion");
        if cfg!(not(windows)) { res.set_windres_path("x86_64-w64-mingw32-windres").set_ar_path("x86_64-w64-mingw32-ar"); }
        res.compile().expect("icon");
    }
}
