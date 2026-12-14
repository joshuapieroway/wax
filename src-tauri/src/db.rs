use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub id: String,
    pub title: String,
    pub duration: u32,
    pub rating: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Album {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub year: i32,
    #[serde(default)]
    pub genres: Vec<String>,
    pub format: String,
    pub label: String,
    pub cover: String,
    pub accent: String,
    pub rating: f64,
    pub notes: String,
    pub added_at: String,
    /// Wall-clock stamp of the last write; drives last-write-wins merge.
    #[serde(default)]
    pub updated_at: String,
    pub tracks: Vec<Track>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tombstone {
    pub id: String,
    pub deleted_at: String,
}

pub fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Could not resolve the app data directory: {error}"))?;
    Ok(directory.join("wax.sqlite3"))
}

pub fn open_path(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create the app data directory: {error}"))?;
    }

    let connection = Connection::open(path)
        .map_err(|error| format!("Could not open the local library: {error}"))?;

    initialise(&connection)?;
    Ok(connection)
}

fn initialise(connection: &Connection) -> Result<(), String> {
    // The UI and the sync server each hold their own connection; wait for the
    // other writer instead of failing with SQLITE_BUSY.
    connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| format!("Could not prepare the local library: {error}"))?;
    connection
        .execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             CREATE TABLE IF NOT EXISTS albums (
                 id TEXT PRIMARY KEY NOT NULL,
                 payload TEXT NOT NULL,
                 updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                 dirty INTEGER NOT NULL DEFAULT 1,
                 seq INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE IF NOT EXISTS tombstones (
                 id TEXT PRIMARY KEY NOT NULL,
                 deleted_at TEXT NOT NULL,
                 seq INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE IF NOT EXISTS meta (
                 key TEXT PRIMARY KEY NOT NULL,
                 value TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS sync_peers (
                 token TEXT PRIMARY KEY NOT NULL,
                 name TEXT NOT NULL,
                 paired_at TEXT NOT NULL,
                 last_seq INTEGER NOT NULL DEFAULT 0
             );
             INSERT OR IGNORE INTO meta (key, value) VALUES ('change_seq', '0');",
        )
        .map_err(|error| format!("Could not prepare the local library: {error}"))?;

    migrate(connection)?;
    Ok(())
}

fn has_column(connection: &Connection, table: &str, column: &str) -> Result<bool, String> {
    let mut statement = connection
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(|error| format!("Could not inspect the library: {error}"))?;
    let names = statement
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|error| format!("Could not inspect the library: {error}"))?;
    for name in names {
        if name.map_err(|error| format!("Could not inspect the library: {error}"))? == column {
            return Ok(true);
        }
    }
    Ok(false)
}

fn migrate(connection: &Connection) -> Result<(), String> {
    if !has_column(connection, "albums", "dirty")? {
        connection
            .execute(
                "ALTER TABLE albums ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1",
                [],
            )
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
    }
    if !has_column(connection, "albums", "seq")? {
        connection
            .execute(
                "ALTER TABLE albums ADD COLUMN seq INTEGER NOT NULL DEFAULT 0",
                [],
            )
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
    }

    // Existing rows stored stamps as `datetime('now')` ("YYYY-MM-DD HH:MM:SS").
    // Rewrite them in the ISO shape used by the merge, so string comparison
    // stays chronological.
    connection
        .execute(
            "UPDATE albums
             SET updated_at = COALESCE(strftime('%Y-%m-%dT%H:%M:%fZ', updated_at), updated_at)
             WHERE updated_at NOT LIKE '%T%'",
            [],
        )
        .map_err(|error| format!("Could not upgrade the library: {error}"))?;

    // Give pre-sync records a sequence number so peers can pull them.
    let ids: Vec<String> = {
        let mut statement = connection
            .prepare("SELECT id FROM albums WHERE seq = 0")
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
        let rows = statement
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("Could not upgrade the library: {error}"))?
    };
    for id in ids {
        let seq = next_seq(connection)?;
        connection
            .execute("UPDATE albums SET seq = ?1 WHERE id = ?2", params![seq, id])
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
    }

    // Existing payloads predate `updatedAt`; backfill from the row timestamp.
    let missing: Vec<(String, String)> = {
        let mut statement = connection
            .prepare("SELECT id, updated_at FROM albums")
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("Could not upgrade the library: {error}"))?
    };
    for (id, stamp) in missing {
        let payload: String = connection
            .query_row("SELECT payload FROM albums WHERE id = ?1", params![id], |row| {
                row.get(0)
            })
            .map_err(|error| format!("Could not upgrade the library: {error}"))?;
        let mut value: serde_json::Value = match serde_json::from_str(&payload) {
            Ok(value) => value,
            Err(_) => continue,
        };
        let already = value
            .get("updatedAt")
            .and_then(|stamp| stamp.as_str())
            .is_some_and(|stamp| stamp.contains('T'));
        if already {
            continue;
        }
        if let Some(object) = value.as_object_mut() {
            object.insert(
                "updatedAt".to_string(),
                serde_json::Value::String(stamp.clone()),
            );
            let rewritten = serde_json::to_string(&value)
                .map_err(|error| format!("Could not upgrade the library: {error}"))?;
            connection
                .execute(
                    "UPDATE albums SET payload = ?1 WHERE id = ?2",
                    params![rewritten, id],
                )
                .map_err(|error| format!("Could not upgrade the library: {error}"))?;
        }
    }

    Ok(())
}

pub fn now(connection: &Connection) -> Result<String, String> {
    connection
        .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", [], |row| {
            row.get::<_, String>(0)
        })
        .map_err(|error| format!("Could not read the clock: {error}"))
}

fn next_seq(connection: &Connection) -> Result<i64, String> {
    let current: String = connection
        .query_row("SELECT value FROM meta WHERE key = 'change_seq'", [], |row| {
            row.get(0)
        })
        .map_err(|error| format!("Could not update the change log: {error}"))?;
    let next = current.parse::<i64>().unwrap_or(0) + 1;
    connection
        .execute(
            "UPDATE meta SET value = ?1 WHERE key = 'change_seq'",
            params![next.to_string()],
        )
        .map_err(|error| format!("Could not update the change log: {error}"))?;
    Ok(next)
}

pub fn current_seq(connection: &Connection) -> Result<i64, String> {
    connection
        .query_row("SELECT value FROM meta WHERE key = 'change_seq'", [], |row| {
            row.get::<_, String>(0)
        })
        .map(|value| value.parse::<i64>().unwrap_or(0))
        .map_err(|error| format!("Could not read the change log: {error}"))
}

pub fn get_meta(connection: &Connection, key: &str) -> Result<Option<String>, String> {
    connection
        .query_row("SELECT value FROM meta WHERE key = ?1", params![key], |row| {
            row.get::<_, String>(0)
        })
        .optional()
        .map_err(|error| format!("Could not read the library settings: {error}"))
}

pub fn set_meta(connection: &Connection, key: &str, value: &str) -> Result<(), String> {
    connection
        .execute(
            "INSERT INTO meta (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|error| format!("Could not save the library settings: {error}"))?;
    Ok(())
}

pub fn get_albums(connection: &Connection) -> Result<Vec<Album>, String> {
    let mut statement = connection
        .prepare("SELECT payload, updated_at FROM albums")
        .map_err(|error| format!("Could not read the library: {error}"))?;

    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| format!("Could not query the library: {error}"))?;

    let mut albums = Vec::new();
    for row in rows {
        let (payload, stamp) = row.map_err(|error| format!("Could not read an album: {error}"))?;
        let mut album: Album = serde_json::from_str(&payload)
            .map_err(|error| format!("An album record is damaged: {error}"))?;
        if album.updated_at.is_empty() {
            album.updated_at = stamp;
        }
        if album.genres.is_empty() {
            if let Ok(legacy) = serde_json::from_str::<serde_json::Value>(&payload) {
                if let Some(genre) = legacy.get("genre").and_then(|value| value.as_str()) {
                    album.genres = crate::normalize_genres([genre.to_string()]);
                }
            }
        }
        albums.push(album);
    }

    albums.sort_by(|a, b| b.added_at.cmp(&a.added_at));
    Ok(albums)
}

/// The stored copy of one album, if it is still in the library.
pub fn get_album(connection: &Connection, id: &str) -> Result<Option<Album>, String> {
    let row: Option<(String, String)> = connection
        .query_row(
            "SELECT payload, updated_at FROM albums WHERE id = ?1",
            params![id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|error| format!("Could not read that album: {error}"))?;
    let Some((payload, stamp)) = row else {
        return Ok(None);
    };
    let mut album: Album = serde_json::from_str(&payload)
        .map_err(|error| format!("An album record is damaged: {error}"))?;
    if album.updated_at.is_empty() {
        album.updated_at = stamp;
    }
    Ok(Some(album))
}

/// A local edit always wins over what is stored here: it is stamped now,
/// queued for the next sync, and clears any tombstone for the same id.
pub fn save_album(connection: &Connection, mut album: Album) -> Result<Album, String> {
    album.updated_at = now(connection)?;
    write_album(connection, &album, true)?;
    connection
        .execute("DELETE FROM tombstones WHERE id = ?1", params![album.id])
        .map_err(|error| format!("Could not save that album: {error}"))?;
    Ok(album)
}

fn write_album(connection: &Connection, album: &Album, dirty: bool) -> Result<i64, String> {
    let payload = serde_json::to_string(album)
        .map_err(|error| format!("Could not prepare that album: {error}"))?;
    let seq = next_seq(connection)?;
    connection
        .execute(
            "INSERT INTO albums (id, payload, updated_at, dirty, seq)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
                 payload = excluded.payload,
                 updated_at = excluded.updated_at,
                 dirty = excluded.dirty,
                 seq = excluded.seq",
            params![album.id, payload, album.updated_at, dirty as i64, seq],
        )
        .map_err(|error| format!("Could not save that album: {error}"))?;
    Ok(seq)
}

pub fn delete_album(connection: &Connection, album_id: &str) -> Result<(), String> {
    let stamp = now(connection)?;
    let seq = next_seq(connection)?;
    connection
        .execute("DELETE FROM albums WHERE id = ?1", params![album_id])
        .map_err(|error| format!("Could not delete that album: {error}"))?;
    connection
        .execute(
            "INSERT INTO tombstones (id, deleted_at, seq) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET
                 deleted_at = excluded.deleted_at,
                 seq = excluded.seq",
            params![album_id, stamp, seq],
        )
        .map_err(|error| format!("Could not delete that album: {error}"))?;
    Ok(())
}

fn payload_hash(payload: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    payload.hash(&mut hasher);
    hasher.finish()
}

fn album_payload(album: &Album) -> Result<String, String> {
    serde_json::to_string(album).map_err(|error| format!("Could not prepare that album: {error}"))
}

pub fn payload_of(album: &Album) -> Result<String, String> {
    album_payload(album)
}

/// Merge a remote album with last-write-wins semantics. Equal stamps fall back
/// to the payload hash so both sides always pick the same record.
pub fn apply_album(connection: &Connection, album: Album, local: bool) -> Result<bool, String> {
    let incoming = album_payload(&album)?;

    let deleted_at: Option<String> = connection
        .query_row(
            "SELECT deleted_at FROM tombstones WHERE id = ?1",
            params![album.id],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("Could not merge that album: {error}"))?;
    if let Some(deleted) = deleted_at {
        if deleted.as_str() > album.updated_at.as_str() {
            return Ok(false);
        }
        connection
            .execute("DELETE FROM tombstones WHERE id = ?1", params![album.id])
            .map_err(|error| format!("Could not merge that album: {error}"))?;
    }

    let existing: Option<(String, String)> = connection
        .query_row(
            "SELECT payload, updated_at FROM albums WHERE id = ?1",
            params![album.id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|error| format!("Could not merge that album: {error}"))?;

    if let Some((payload, stamp)) = existing {
        if album.updated_at.as_str() < stamp.as_str() {
            return Ok(false);
        }
        if album.updated_at == stamp
            && payload_hash(&incoming) <= payload_hash(&payload)
        {
            if !local {
                connection
                    .execute(
                        "UPDATE albums SET dirty = 0 WHERE id = ?1",
                        params![album.id],
                    )
                    .map_err(|error| format!("Could not merge that album: {error}"))?;
            }
            return Ok(false);
        }
    }

    write_album(connection, &album, local)?;
    Ok(true)
}

pub fn apply_tombstone(
    connection: &Connection,
    tombstone: Tombstone,
    local: bool,
) -> Result<bool, String> {
    let album_stamp: Option<String> = connection
        .query_row(
            "SELECT updated_at FROM albums WHERE id = ?1",
            params![tombstone.id],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("Could not merge that deletion: {error}"))?;

    if let Some(stamp) = album_stamp {
        if stamp.as_str() > tombstone.deleted_at.as_str() {
            return Ok(false);
        }
    }

    let existing: Option<String> = connection
        .query_row(
            "SELECT deleted_at FROM tombstones WHERE id = ?1",
            params![tombstone.id],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("Could not merge that deletion: {error}"))?;

    if let Some(stamp) = existing {
        if stamp.as_str() >= tombstone.deleted_at.as_str() {
            return Ok(false);
        }
    }

    connection
        .execute("DELETE FROM albums WHERE id = ?1", params![tombstone.id])
        .map_err(|error| format!("Could not merge that deletion: {error}"))?;
    let seq = next_seq(connection)?;
    connection
        .execute(
            "INSERT INTO tombstones (id, deleted_at, seq) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET
                 deleted_at = excluded.deleted_at,
                 seq = excluded.seq",
            params![tombstone.id, tombstone.deleted_at, seq],
        )
        .map_err(|error| format!("Could not merge that deletion: {error}"))?;

    let _ = local;
    Ok(true)
}

pub fn dirty_albums(connection: &Connection) -> Result<Vec<Album>, String> {
    let mut statement = connection
        .prepare("SELECT payload, updated_at FROM albums WHERE dirty = 1 ORDER BY seq")
        .map_err(|error| format!("Could not read unsynced albums: {error}"))?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| format!("Could not read unsynced albums: {error}"))?;

    let mut albums = Vec::new();
    for row in rows {
        let (payload, stamp) = row.map_err(|error| format!("Could not read an album: {error}"))?;
        let mut album: Album = serde_json::from_str(&payload)
            .map_err(|error| format!("An album record is damaged: {error}"))?;
        if album.updated_at.is_empty() {
            album.updated_at = stamp;
        }
        albums.push(album);
    }
    Ok(albums)
}

pub fn all_tombstones(connection: &Connection) -> Result<Vec<Tombstone>, String> {
    let mut statement = connection
        .prepare("SELECT id, deleted_at FROM tombstones ORDER BY seq")
        .map_err(|error| format!("Could not read pending deletions: {error}"))?;
    let rows = statement
        .query_map([], |row| {
            Ok(Tombstone {
                id: row.get(0)?,
                deleted_at: row.get(1)?,
            })
        })
        .map_err(|error| format!("Could not read pending deletions: {error}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("Could not read pending deletions: {error}"))
}

pub fn clear_dirty(connection: &Connection, album_id: &str, stamp: &str) -> Result<(), String> {
    connection
        .execute(
            "UPDATE albums SET dirty = 0 WHERE id = ?1 AND updated_at = ?2",
            params![album_id, stamp],
        )
        .map_err(|error| format!("Could not finish syncing: {error}"))?;
    Ok(())
}

pub fn changes_since(
    connection: &Connection,
    after: i64,
) -> Result<(Vec<Album>, Vec<Tombstone>, i64), String> {
    let cursor = current_seq(connection)?;

    let albums = {
        let mut statement = connection
            .prepare(
                "SELECT payload, updated_at FROM albums
                 WHERE seq > ?1 AND seq <= ?2 ORDER BY seq",
            )
            .map_err(|error| format!("Could not read changes: {error}"))?;
        let rows = statement
            .query_map(params![after, cursor], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|error| format!("Could not read changes: {error}"))?;
        let mut albums = Vec::new();
        for row in rows {
            let (payload, stamp) = row.map_err(|error| format!("Could not read an album: {error}"))?;
            let mut album: Album = serde_json::from_str(&payload)
                .map_err(|error| format!("An album record is damaged: {error}"))?;
            if album.updated_at.is_empty() {
                album.updated_at = stamp;
            }
            albums.push(album);
        }
        albums
    };

    let tombstones = {
        let mut statement = connection
            .prepare(
                "SELECT id, deleted_at FROM tombstones
                 WHERE seq > ?1 AND seq <= ?2 ORDER BY seq",
            )
            .map_err(|error| format!("Could not read changes: {error}"))?;
        let rows = statement
            .query_map(params![after, cursor], |row| {
                Ok(Tombstone {
                    id: row.get(0)?,
                    deleted_at: row.get(1)?,
                })
            })
            .map_err(|error| format!("Could not read changes: {error}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("Could not read changes: {error}"))?
    };

    Ok((albums, tombstones, cursor))
}

/// Merge an imported JSON library, keeping whatever is newer on this device.
pub fn import_library(connection: &Connection, albums: Vec<Album>) -> Result<Vec<Album>, String> {
    let stamp = now(connection)?;
    for mut album in albums {
        if album.updated_at.is_empty() {
            album.updated_at = stamp.clone();
        }
        apply_album(connection, album, true)?;
    }
    get_albums(connection)
}

pub fn add_peer(connection: &Connection, token: &str, name: &str) -> Result<(), String> {
    let stamp = now(connection)?;
    connection
        .execute(
            "INSERT INTO sync_peers (token, name, paired_at, last_seq) VALUES (?1, ?2, ?3, 0)
             ON CONFLICT(token) DO UPDATE SET name = excluded.name",
            params![token, name, stamp],
        )
        .map_err(|error| format!("Could not save the paired device: {error}"))?;
    Ok(())
}

pub fn peer_last_seq(connection: &Connection, token: &str) -> Result<Option<i64>, String> {
    connection
        .query_row(
            "SELECT last_seq FROM sync_peers WHERE token = ?1",
            params![token],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("Could not read the paired device: {error}"))
}

pub fn set_peer_seq(connection: &Connection, token: &str, seq: i64) -> Result<(), String> {
    connection
        .execute(
            "UPDATE sync_peers SET last_seq = ?1 WHERE token = ?2",
            params![seq, token],
        )
        .map_err(|error| format!("Could not update the paired device: {error}"))?;
    Ok(())
}

pub fn peer_count(connection: &Connection) -> Result<i64, String> {
    connection
        .query_row("SELECT COUNT(*) FROM sync_peers", [], |row| row.get(0))
        .map_err(|error| format!("Could not read paired devices: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory() -> Connection {
        let connection = Connection::open_in_memory().expect("memory db");
        initialise(&connection).expect("schema");
        connection
    }

    fn album(id: &str, stamp: &str, title: &str) -> Album {
        Album {
            id: id.to_string(),
            title: title.to_string(),
            artist: "Artist".to_string(),
            year: 2024,
            genres: vec!["Ambient".to_string()],
            format: "Vinyl".to_string(),
            label: String::new(),
            cover: String::new(),
            accent: "#ffffff".to_string(),
            rating: 0.0,
            notes: String::new(),
            added_at: "2026-01-01T00:00:00.000Z".to_string(),
            updated_at: stamp.to_string(),
            tracks: vec![Track {
                id: "t1".to_string(),
                title: "Track".to_string(),
                duration: 200,
                rating: 0.0,
            }],
        }
    }

    fn stored(connection: &Connection, id: &str) -> Option<Album> {
        get_albums(connection)
            .expect("albums")
            .into_iter()
            .find(|entry| entry.id == id)
    }

    #[test]
    fn newer_album_wins() {
        let connection = memory();
        assert!(apply_album(&connection, album("a", "2026-12-13T10:00:00.000Z", "New"), false).unwrap());
        assert!(!apply_album(&connection, album("a", "2026-12-13T09:00:00.000Z", "Old"), false).unwrap());
        assert_eq!(stored(&connection, "a").unwrap().title, "New");
    }

    #[test]
    fn equal_stamps_converge_on_one_record() {
        let first = memory();
        let second = memory();
        let one = album("a", "2026-12-13T10:00:00.000Z", "One");
        let two = album("a", "2026-12-13T10:00:00.000Z", "Two");

        apply_album(&first, one.clone(), false).unwrap();
        apply_album(&first, two.clone(), false).unwrap();
        apply_album(&second, two, false).unwrap();
        apply_album(&second, one, false).unwrap();

        assert_eq!(
            stored(&first, "a").unwrap().title,
            stored(&second, "a").unwrap().title
        );
    }

    #[test]
    fn tombstone_deletes_older_album_only() {
        let connection = memory();
        apply_album(&connection, album("a", "2026-12-13T10:00:00.000Z", "Live"), false).unwrap();
        apply_tombstone(
            &connection,
            Tombstone { id: "a".to_string(), deleted_at: "2026-12-13T09:00:00.000Z".to_string() },
            false,
        )
        .unwrap();
        assert!(stored(&connection, "a").is_some());

        apply_tombstone(
            &connection,
            Tombstone { id: "a".to_string(), deleted_at: "2026-12-13T11:00:00.000Z".to_string() },
            false,
        )
        .unwrap();
        assert!(stored(&connection, "a").is_none());
    }

    #[test]
    fn newer_album_resurrects_after_delete() {
        let connection = memory();
        apply_tombstone(
            &connection,
            Tombstone { id: "a".to_string(), deleted_at: "2026-12-13T10:00:00.000Z".to_string() },
            false,
        )
        .unwrap();
        apply_album(&connection, album("a", "2026-12-13T11:00:00.000Z", "Back"), false).unwrap();
        assert_eq!(stored(&connection, "a").unwrap().title, "Back");
        assert!(all_tombstones(&connection).unwrap().is_empty());
    }

    #[test]
    fn local_save_clears_tombstone_and_marks_dirty() {
        let connection = memory();
        delete_album(&connection, "a").unwrap();
        assert_eq!(all_tombstones(&connection).unwrap().len(), 1);
        let saved = save_album(&connection, album("a", "", "Fresh")).unwrap();
        assert!(!saved.updated_at.is_empty());
        assert_eq!(all_tombstones(&connection).unwrap().len(), 0);
        assert_eq!(dirty_albums(&connection).unwrap().len(), 1);
    }

    #[test]
    fn import_keeps_newer_local_record() {
        let connection = memory();
        apply_album(&connection, album("a", "2026-12-13T11:00:00.000Z", "Local"), true).unwrap();
        let merged = import_library(
            &connection,
            vec![album("a", "2026-12-13T09:00:00.000Z", "Backup")],
        )
        .unwrap();
        assert_eq!(merged.len(), 1);
        assert_eq!(merged[0].title, "Local");
    }

    #[test]
    fn upgrades_a_pre_sync_library() {
        let connection = Connection::open_in_memory().expect("memory db");
        connection
            .execute_batch(
                "CREATE TABLE albums (
                     id TEXT PRIMARY KEY NOT NULL,
                     payload TEXT NOT NULL,
                     updated_at TEXT NOT NULL
                 );",
            )
            .expect("legacy schema");
        let payload = r#"{"id":"a","title":"Old","artist":"","year":2020,"genres":[],"format":"Vinyl","label":"","cover":"","accent":"","rating":0,"notes":"","addedAt":"2020-01-01T00:00:00Z","tracks":[]}"#;
        connection
            .execute(
                "INSERT INTO albums (id, payload, updated_at)
                 VALUES ('a', ?1, '2026-12-06 22:52:46')",
                params![payload],
            )
            .expect("legacy row");

        initialise(&connection).expect("upgrade");

        let album = get_album(&connection, "a").expect("read").expect("album");
        assert_eq!(album.updated_at, "2026-12-06T22:52:46.000Z");
        let (dirty, seq): (i64, i64) = connection
            .query_row(
                "SELECT dirty, seq FROM albums WHERE id = 'a'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .expect("row state");
        assert_eq!(dirty, 1, "a pre-sync record is queued for the first sync");
        assert_eq!(seq, 1, "and it can be pulled by a peer");
    }

    #[test]
    fn changes_since_returns_only_new_rows() {
        let connection = memory();
        apply_album(&connection, album("a", "2026-12-13T10:00:00.000Z", "A"), false).unwrap();
        let cursor = current_seq(&connection).unwrap();
        apply_album(&connection, album("b", "2026-12-13T10:00:01.000Z", "B"), false).unwrap();
        apply_tombstone(
            &connection,
            Tombstone { id: "a".to_string(), deleted_at: "2026-12-13T10:00:02.000Z".to_string() },
            false,
        )
        .unwrap();

        let (albums, tombstones, next) = changes_since(&connection, cursor).unwrap();
        assert_eq!(albums.len(), 1);
        assert_eq!(albums[0].id, "b");
        assert_eq!(tombstones.len(), 1);
        assert!(next > cursor);
    }
}
