fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("icon.ico");
        res.set("ProductName", "Vitruvian").set("FileDescription", "Vitruvian - A Warframe Companion");
        if cfg!(not(windows)) { res.set_windres_path("x86_64-w64-mingw32-windres").set_ar_path("x86_64-w64-mingw32-ar"); }
        res.compile().expect("icon");
    }
}
