//! Reads the words in a picture with the text reader that is part of Windows (Windows.Media.Ocr).
//! It works offline and nothing is kept: the picture goes in, words and their places come out.
use crate::Res;
use serde_json::Value;

/// `{"lines": [{"text", "words": [[text, x, y, width, height]]}]}`, or `{"max": pixels}` when a side is longer than this Windows can read.
#[cfg(windows)]
pub fn read(png: &[u8]) -> Res<Value> {
    use serde_json::json;
    use windows::{
        core::HSTRING,
        Globalization::Language,
        Graphics::Imaging::{BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat},
        Media::Ocr::OcrEngine,
        Storage::Streams::{DataWriter, InMemoryRandomAccessStream},
    };
    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream)?;
    writer.WriteBytes(png)?;
    writer.StoreAsync()?.get()?;
    writer.DetachStream()?;
    stream.Seek(0)?;
    let picture = BitmapDecoder::CreateAsync(&stream)?.get()?;
    let max = OcrEngine::MaxImageDimension()?;
    if picture.PixelWidth()?.max(picture.PixelHeight()?) > max { return Ok(json!({"max": max})); }
    let bitmap = picture.GetSoftwareBitmapConvertedAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Premultiplied)?.get()?;
    // the game's names are matched in English, so English first, then whatever this Windows can read
    let engine = Language::CreateLanguage(&HSTRING::from("en-US")).and_then(|l| OcrEngine::TryCreateFromLanguage(&l))
        .or_else(|_| OcrEngine::TryCreateFromUserProfileLanguages())
        .map_err(|_| "Windows has no text reader installed. In Windows Settings, open Time & language, then Language & region, add English (United States) and try again.")?;
    let mut lines = Vec::new();
    for line in engine.RecognizeAsync(&bitmap)?.get()?.Lines()? {
        let mut words = Vec::new();
        for word in line.Words()? {
            let r = word.BoundingRect()?;
            words.push(json!([word.Text()?.to_string(), r.X, r.Y, r.Width, r.Height]));
        }
        lines.push(json!({"text": line.Text()?.to_string(), "words": words}));
    }
    Ok(json!({"lines": lines}))
}

#[cfg(not(windows))]
pub fn read(_: &[u8]) -> Res<Value> { Err("Reading a picture needs Windows.".into()) }

#[cfg(all(test, windows))]
mod tests {
    #[test]
    fn reads_a_mod_name() {
        let png = include_bytes!("ocr-test.png");
        let got = match super::read(png) {
            Err(e) if e.to_string().contains("no text reader") => return, // this Windows came without one
            r => r.unwrap(),
        };
        assert_eq!(got["lines"][0]["text"], "Primed Flow");
        let first = &got["lines"][0]["words"][0]; // [text, x, y, width, height]
        assert!(first[1].as_f64().unwrap() > 20.0 && first[4].as_f64().unwrap() > 15.0);
        assert!(super::read(b"not a picture").is_err());
    }
}
