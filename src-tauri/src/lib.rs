use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::{Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Track {
    id: String,
    title: String,
    duration: u32,
    rating: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Album {
    id: String,
    title: String,
    artist: String,
    year: i32,
    #[serde(default)]
    genres: Vec<String>,
    format: String,
    label: String,
    cover: String,
    accent: String,
    rating: f64,
    notes: String,
    added_at: String,
    tracks: Vec<Track>,
}

struct Db(Mutex<Connection>);

fn open_database(app: &tauri::AppHandle) -> Result<Connection, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Could not resolve the app data directory: {error}"))?;

    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create the app data directory: {error}"))?;

    let connection = Connection::open(directory.join("wax.sqlite3"))
        .map_err(|error| format!("Could not open the local library: {error}"))?;

    connection
        .execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             CREATE TABLE IF NOT EXISTS albums (
                 id TEXT PRIMARY KEY NOT NULL,
                 payload TEXT NOT NULL,
                 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
             );",
        )
        .map_err(|error| format!("Could not prepare the local library: {error}"))?;

    Ok(connection)
}

#[tauri::command]
fn get_albums(db: State<'_, Db>) -> Result<Vec<Album>, String> {
    let connection = db
        .0
        .lock()
        .map_err(|_| "The local library is locked.".to_string())?;

    let mut statement = connection
        .prepare("SELECT payload FROM albums")
        .map_err(|error| format!("Could not read the library: {error}"))?;

    let rows = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| format!("Could not query the library: {error}"))?;

    let mut albums = Vec::new();
    for row in rows {
        let payload = row.map_err(|error| format!("Could not read an album: {error}"))?;
        let mut album: Album = serde_json::from_str(&payload)
            .map_err(|error| format!("An album record is damaged: {error}"))?;
        if album.genres.is_empty() {
            if let Ok(legacy) = serde_json::from_str::<serde_json::Value>(&payload) {
                if let Some(genre) = legacy.get("genre").and_then(|value| value.as_str()) {
                    album.genres = normalize_genres([genre.to_string()]);
                }
            }
        }
        albums.push(album);
    }

    albums.sort_by(|a, b| b.added_at.cmp(&a.added_at));
    Ok(albums)
}

#[tauri::command]
fn save_album(db: State<'_, Db>, album: Album) -> Result<(), String> {
    let payload = serde_json::to_string(&album)
        .map_err(|error| format!("Could not prepare that album: {error}"))?;

    let connection = db
        .0
        .lock()
        .map_err(|_| "The local library is locked.".to_string())?;

    connection
        .execute(
            "INSERT INTO albums (id, payload, updated_at)
             VALUES (?1, ?2, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
                 payload = excluded.payload,
                 updated_at = datetime('now')",
            params![album.id, payload],
        )
        .map_err(|error| format!("Could not save that album: {error}"))?;

    Ok(())
}

#[tauri::command]
fn delete_album(db: State<'_, Db>, album_id: String) -> Result<(), String> {
    let connection = db
        .0
        .lock()
        .map_err(|_| "The local library is locked.".to_string())?;

    connection
        .execute("DELETE FROM albums WHERE id = ?1", params![album_id])
        .map_err(|error| format!("Could not delete that album: {error}"))?;

    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpotifyTrack {
    title: String,
    duration: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpotifyAlbum {
    title: String,
    artist: String,
    year: i32,
    genres: Vec<String>,
    cover: String,
    accent: String,
    tracks: Vec<SpotifyTrack>,
}

fn spotify_agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .build()
        .into()
}

fn fetch_spotify_page(url: &str, user_agent: &str) -> Result<String, String> {
    let response = spotify_agent()
        .get(url)
        .header("User-Agent", user_agent)
        .call()
        .map_err(|error| format!("Could not reach Spotify: {error}"))?;

    response
        .into_body()
        .read_to_string()
        .map_err(|error| format!("Could not read the Spotify response: {error}"))
}

fn tidy_genre(value: &str) -> String {
    if value != value.to_lowercase() {
        return value.to_string();
    }

    let mut result = String::with_capacity(value.len());
    let mut capitalize = true;
    for character in value.chars() {
        if capitalize && character.is_ascii_alphabetic() {
            result.push(character.to_ascii_uppercase());
        } else {
            result.push(character);
        }
        capitalize = character == '&';
    }
    result
}

fn normalize_genres<I>(values: I) -> Vec<String>
where
    I: IntoIterator<Item = String>,
{
    let mut seen = HashSet::new();
    let mut genres = Vec::new();
    for value in values {
        let genre = value.trim();
        if genre.is_empty() {
            continue;
        }
        if seen.insert(genre.to_lowercase()) {
            genres.push(tidy_genre(genre));
        }
    }
    genres
}

fn spotify_next_data(body: &str) -> Result<serde_json::Value, String> {
    let marker = "__NEXT_DATA__";
    let start = body
        .find(marker)
        .ok_or_else(|| "Spotify did not return album data.".to_string())?;
    let open = body[start..]
        .find('>')
        .map(|index| start + index + 1)
        .ok_or_else(|| "Spotify returned an unreadable album page.".to_string())?;
    let end = body[open..]
        .find("</script>")
        .map(|index| open + index)
        .ok_or_else(|| "Spotify returned an incomplete album page.".to_string())?;

    serde_json::from_str(&body[open..end])
        .map_err(|error| format!("Could not decode the Spotify album data: {error}"))
}

fn spotify_entity_from_data(data: &serde_json::Value) -> Result<serde_json::Value, String> {
    data.get("props")
        .and_then(|value| value.get("pageProps"))
        .and_then(|value| value.get("state"))
        .and_then(|value| value.get("data"))
        .and_then(|value| value.get("entity"))
        .cloned()
        .ok_or_else(|| "Could not find the album on Spotify.".to_string())
}

fn spotify_access_token(data: &serde_json::Value) -> String {
    data.get("props")
        .and_then(|value| value.get("pageProps"))
        .and_then(|value| value.get("state"))
        .and_then(|value| value.get("settings"))
        .and_then(|value| value.get("session"))
        .and_then(|value| value.get("accessToken"))
        .and_then(|value| value.as_str())
        .unwrap_or_default()
        .to_string()
}

fn spotify_api_json(path: &str, access_token: &str) -> Option<serde_json::Value> {
    if access_token.is_empty() {
        return None;
    }

    let url = format!("https://api.spotify.com{path}");
    let response = spotify_agent()
        .get(&url)
        .header("Authorization", &format!("Bearer {access_token}"))
        .header(
            "User-Agent",
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        )
        .call()
        .ok()?;
    let body = response.into_body().read_to_string().ok()?;
    serde_json::from_str(&body).ok()
}

fn string_list(value: Option<&serde_json::Value>) -> Vec<String> {
    value
        .and_then(|value| value.as_array())
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default()
}

fn spotify_api_genres(album_id: &str, access_token: &str) -> Vec<String> {
    let Some(album) = spotify_api_json(&format!("/v1/albums/{album_id}"), access_token) else {
        return Vec::new();
    };

    let mut genres = normalize_genres(string_list(album.get("genres")));

    let artist_ids: Vec<String> = album
        .get("artists")
        .and_then(|value| value.as_array())
        .map(|artists| {
            artists
                .iter()
                .take(2)
                .filter_map(|artist| artist.get("id")?.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();

    for artist_id in artist_ids {
        if let Some(artist) = spotify_api_json(&format!("/v1/artists/{artist_id}"), access_token) {
            genres.extend(normalize_genres(string_list(artist.get("genres"))));
        }
    }

    normalize_genres(genres)
}

fn deezer_json(url: &str, query: Option<&str>) -> Option<serde_json::Value> {
    let mut request = spotify_agent()
        .get(url)
        .header("User-Agent", "Wax/0.1.0 (https://github.com/wax)");
    if let Some(query) = query {
        request = request.query("q", query);
    }
    let response = request.call().ok()?;
    if !response.status().is_success() {
        return None;
    }
    let body = response.into_body().read_to_string().ok()?;
    serde_json::from_str(&body).ok()
}

fn deezer_genres(title: &str, artist: &str) -> Vec<String> {
    if title.trim().is_empty() || artist.trim().is_empty() {
        return Vec::new();
    }

    let escape = |value: &str| value.replace('\\', "\\\\").replace('"', "\\\"");
    let query = format!(
        "artist:\"{}\" album:\"{}\"",
        escape(artist),
        escape(title)
    );

    let Some(search) = deezer_json("https://api.deezer.com/search/album", Some(&query)) else {
        return Vec::new();
    };
    let wanted_title = title.trim().to_lowercase();
    let Some(album_id) = search
        .get("data")
        .and_then(|value| value.as_array())
        .and_then(|albums| {
            albums.iter().find(|album| {
                album
                    .get("title")
                    .and_then(|value| value.as_str())
                    .map(|title| title.trim().to_lowercase() == wanted_title)
                    .unwrap_or(false)
            })
        })
        .and_then(|album| album.get("id"))
        .and_then(|value| value.as_u64())
    else {
        return Vec::new();
    };

    let Some(album) = deezer_json(&format!("https://api.deezer.com/album/{album_id}"), None) else {
        return Vec::new();
    };
    let names = album
        .get("genres")
        .and_then(|value| value.get("data"))
        .and_then(|value| value.as_array())
        .map(|genres| {
            genres
                .iter()
                .filter_map(|genre| genre.get("name")?.as_str().map(str::to_string))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    normalize_genres(names)
}

fn musicbrainz_search(kind: &str, query: &str, limit: u32) -> Option<serde_json::Value> {
    let url = format!("https://musicbrainz.org/ws/2/{kind}/");
    for attempt in 0..3 {
        let request = spotify_agent()
            .get(&url)
            .header("User-Agent", "Wax/0.1.0 (https://github.com/wax)")
            .query("query", query)
            .query("limit", limit.to_string())
            .query("fmt", "json");
        if let Ok(response) = request.call() {
            if let Ok(body) = response.into_body().read_to_string() {
                if let Ok(value) = serde_json::from_str(&body) {
                    return Some(value);
                }
            }
            return None;
        }
        if attempt < 2 {
            std::thread::sleep(Duration::from_millis(900 * (attempt as u64 + 1)));
        }
    }
    None
}

fn normalize_words(value: &str) -> Vec<String> {
    let mut normalized = value.to_string();
    for (from, to) in [
        ('Ⅰ', "I"),
        ('Ⅱ', "II"),
        ('Ⅲ', "III"),
        ('Ⅳ', "IV"),
        ('Ⅴ', "V"),
        ('Ⅵ', "VI"),
        ('Ⅶ', "VII"),
        ('Ⅷ', "VIII"),
        ('Ⅸ', "IX"),
        ('Ⅹ', "X"),
    ] {
        normalized = normalized.replace(from, to);
    }

    normalized
        .to_lowercase()
        .chars()
        .map(|character| {
            if character.is_alphanumeric() {
                character
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .map(str::to_string)
        .collect()
}

fn title_overlap(candidate: &str, wanted: &str) -> f64 {
    let have: HashSet<String> = normalize_words(candidate).into_iter().collect();
    let wanted = normalize_words(wanted);
    if wanted.is_empty() {
        return 0.0;
    }
    let hits = wanted
        .iter()
        .filter(|word| have.contains(*word))
        .count();
    hits as f64 / wanted.len() as f64
}

fn search_text(value: &str) -> String {
    value
        .chars()
        .map(|character| {
            if "+-&|!(){}[]^\"~*?:\\/".contains(character) {
                ' '
            } else {
                character
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn tag_names(
    tags: Option<&serde_json::Value>,
    title_words: &HashSet<String>,
    skip_title_words: bool,
) -> Vec<String> {
    let mut scored: Vec<(String, u64)> = tags
        .and_then(|value| value.as_array())
        .map(|tags| {
            tags.iter()
                .filter_map(|tag| {
                    Some((
                        tag.get("name")?.as_str()?.to_string(),
                        tag.get("count").and_then(|count| count.as_u64()).unwrap_or(0),
                    ))
                })
                .collect()
        })
        .unwrap_or_default();
    scored.sort_by(|a, b| b.1.cmp(&a.1));

    let names = scored
        .into_iter()
        .map(|(name, _)| name)
        .filter(|name| {
            if !skip_title_words {
                return true;
            }
            let words = normalize_words(name);
            !(!words.is_empty()
                && words.len() <= 3
                && words.iter().all(|word| title_words.contains(word)))
        });

    normalize_genres(names)
}

fn musicbrainz_genres(title: &str, artist: &str) -> Vec<String> {
    if title.trim().is_empty() {
        return Vec::new();
    }

    let title_words: HashSet<String> = normalize_words(title).into_iter().collect();
    let mut queries = Vec::new();
    if !artist.trim().is_empty() {
        queries.push(search_text(&format!("{title} {artist}")));
    }
    queries.push(search_text(title));
    queries.retain(|query| !query.is_empty());

    let mut release_tags: Vec<String> = Vec::new();
    let last = queries.len().saturating_sub(1);
    for (index, query) in queries.iter().enumerate() {
        if let Some(search) = musicbrainz_search("release-group", query, 8) {
            if let Some(groups) = search.get("release-groups").and_then(|value| value.as_array()) {
                let mut best: Option<(&serde_json::Value, f64)> = None;
                for group in groups {
                    let score = group
                        .get("score")
                        .and_then(|value| value.as_u64())
                        .unwrap_or(0) as f64;
                    if score < 90.0 {
                        continue;
                    }
                    let overlap = title_overlap(
                        group
                            .get("title")
                            .and_then(|value| value.as_str())
                            .unwrap_or(""),
                        title,
                    );
                    if overlap < 0.6 {
                        continue;
                    }
                    let rank = overlap * 1000.0 + score;
                    if best.as_ref().map(|(_, best_rank)| rank > *best_rank).unwrap_or(true) {
                        best = Some((group, rank));
                    }
                }

                if let Some((group, _)) = best {
                    release_tags = tag_names(group.get("tags"), &title_words, true);
                    if release_tags.len() >= 2 {
                        break;
                    }
                }
            }
        }
        if index < last {
            std::thread::sleep(Duration::from_millis(1100));
        }
    }

    if release_tags.len() >= 2 || artist.trim().is_empty() {
        release_tags.truncate(6);
        return release_tags;
    }

    let artist_match = musicbrainz_search("artist", &search_text(artist), 5).and_then(|search| {
        search
            .get("artists")
            .and_then(|value| value.as_array())
            .and_then(|artists| {
                artists
                    .iter()
                    .find(|artist| {
                        artist
                            .get("score")
                            .and_then(|value| value.as_u64())
                            .unwrap_or(0)
                            >= 90
                    })
                    .cloned()
            })
    });
    let artist_tags = artist_match
        .as_ref()
        .map(|artist| tag_names(artist.get("tags"), &HashSet::new(), false))
        .unwrap_or_default();

    let mut genres = release_tags;
    genres.extend(artist_tags);
    let mut genres = normalize_genres(genres);
    genres.truncate(6);
    genres
}

fn spotify_release_year(album_id: &str) -> Option<i32> {
    let url = format!("https://open.spotify.com/album/{album_id}");
    let body = fetch_spotify_page(
        &url,
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    )
    .ok()?;

    let marker = "\"datePublished\":\"";
    let start = body.find(marker)? + marker.len();
    let year = body[start..].get(0..4)?.parse::<i32>().ok()?;
    if (1900..=2100).contains(&year) {
        Some(year)
    } else {
        None
    }
}

fn fetch_spotify_album(album_id: &str) -> Result<SpotifyAlbum, String> {
    let body = fetch_spotify_page(
        &format!("https://open.spotify.com/embed/album/{album_id}"),
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    )?;

    let data = spotify_next_data(&body)?;
    let entity = spotify_entity_from_data(&data)?;

    if entity.get("type").and_then(|value| value.as_str()) != Some("album") {
        return Err("That Spotify link is not an album.".to_string());
    }

    let access_token = spotify_access_token(&data);

    let title = entity
        .get("name")
        .and_then(|value| value.as_str())
        .unwrap_or_default()
        .to_string();
    let artist = entity
        .get("subtitle")
        .and_then(|value| value.as_str())
        .unwrap_or_default()
        .to_string();

    let visual = entity.get("visualIdentity");
    let cover = visual
        .and_then(|value| value.get("image"))
        .and_then(|value| value.as_array())
        .and_then(|images| {
            images
                .iter()
                .filter_map(|image| {
                    Some((
                        image.get("maxWidth")?.as_u64()?,
                        image.get("url")?.as_str()?.to_string(),
                    ))
                })
                .max_by_key(|(width, _)| *width)
                .map(|(_, url)| url)
        })
        .unwrap_or_default();

    let accent = visual
        .and_then(|value| value.get("backgroundBase"))
        .and_then(|value| {
            Some(format!(
                "#{:02x}{:02x}{:02x}",
                value.get("red")?.as_u64()?,
                value.get("green")?.as_u64()?,
                value.get("blue")?.as_u64()?
            ))
        })
        .unwrap_or_else(|| "#f2a878".to_string());

    let tracks = entity
        .get("trackList")
        .and_then(|value| value.as_array())
        .map(|tracks| {
            tracks
                .iter()
                .filter_map(|track| {
                    Some(SpotifyTrack {
                        title: track.get("title")?.as_str()?.to_string(),
                        duration: (track.get("duration")?.as_u64()? / 1000) as u32,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let mut genres = musicbrainz_genres(&title, &artist);
    genres.extend(deezer_genres(&title, &artist));
    genres.extend(spotify_api_genres(album_id, &access_token));
    let genres = normalize_genres(genres)
        .into_iter()
        .take(6)
        .collect::<Vec<_>>();

    Ok(SpotifyAlbum {
        title,
        artist,
        year: spotify_release_year(album_id).unwrap_or(0),
        genres,
        cover,
        accent,
        tracks,
    })
}

#[tauri::command]
async fn import_spotify_album(album_id: String) -> Result<SpotifyAlbum, String> {
    tauri::async_runtime::spawn_blocking(move || fetch_spotify_album(&album_id))
        .await
        .map_err(|error| format!("Spotify import failed: {error}"))?
}

#[cfg(test)]
mod spotify_tests {
    use super::*;

    const ALBUM_ID: &str = "3sy3jRg8KrsGYNAuHPQnqk";

    #[test]
    fn parses_entity_from_embed_html() {
        let html = r#"<html><head><script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"type":"album","name":"Ethereality","subtitle":"Pastel Ghost","trackList":[]}}}}}}</script></head></html>"#;
        let data = spotify_next_data(html).expect("data");
        let entity = spotify_entity_from_data(&data).expect("entity");
        assert_eq!(entity["name"], "Ethereality");
    }

    #[test]
    #[ignore = "hits the live Spotify website"]
    fn fetches_live_album() {
        let album = fetch_spotify_album(ALBUM_ID).expect("live album");
        println!(
            "{} by {} ({}) — {} tracks, genres {:?}, cover {}",
            album.title,
            album.artist,
            album.year,
            album.tracks.len(),
            album.genres,
            album.cover
        );
        assert_eq!(album.title, "Ethereality");
        assert_eq!(album.artist, "Pastel Ghost");
        assert_eq!(album.year, 2018);
        assert_eq!(album.tracks.len(), 10);
        assert!(album.cover.starts_with("https://"));
    }
}

#[tauri::command]
fn export_library(app: tauri::AppHandle, contents: String) -> Result<String, String> {
    let directory = app
        .path()
        .download_dir()
        .map_err(|error| format!("Could not resolve the downloads directory: {error}"))?;

    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create the downloads directory: {error}"))?;

    let path = Path::new(&directory).join("wax-library.json");
    fs::write(&path, contents)
        .map_err(|error| format!("Could not write the export: {error}"))?;

    Ok(path.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let connection = open_database(app.handle())
                .map_err(|error| format!("Wax could not start: {error}"))?;
            app.manage(Db(Mutex::new(connection)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_albums,
            save_album,
            delete_album,
            import_spotify_album,
            export_library
        ])
        .run(tauri::generate_context!())
        .expect("error while running Wax");
}