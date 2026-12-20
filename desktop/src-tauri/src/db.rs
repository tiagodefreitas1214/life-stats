// The page's database on the desktop (ADR 0012): one SQLite file (rusqlite, SQLite compiled in), one connection behind
// a lock, reached only through two commands. A read runs outside any transaction; a batch runs whole in one
// BEGIN IMMEDIATE transaction, or not at all. The page can't reach any other file: ATTACH, VACUUM INTO, extensions
// and pragmas are refused, and no transaction stays open between two calls.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rusqlite::hooks::{AuthAction, AuthContext, Authorization};
use rusqlite::limits::Limit;
use rusqlite::types::{Assign, ValueRef};
use rusqlite::{params_from_iter, Connection, ErrorCode, ToSql};
use serde::de::Error as _;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Number, Value};

use crate::place::FILE;

/// How long a second app waits for the file before it is told Life Stats is already open: long enough for a window
/// that is closing to let go of it.
const WAIT_FOR_FILE: Duration = Duration::from_millis(2000);

/// What went wrong, for the page: `kind` says what it can do about it (`taken`: another Life Stats has the file;
/// `place`: the folder can't be used; `refused`: the page asked for something it may not; `sql`: SQLite's error).
#[derive(Debug, Serialize, PartialEq)]
pub struct DbError {
    pub kind: &'static str,
    pub message: String,
}

impl DbError {
    fn new(kind: &'static str, message: impl Into<String>) -> Self {
        DbError {
            kind,
            message: message.into(),
        }
    }
}

impl From<rusqlite::Error> for DbError {
    fn from(e: rusqlite::Error) -> Self {
        if matches!(
            e.sqlite_error_code(),
            Some(ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked)
        ) {
            DbError::new(
                "taken",
                "Life Stats is already open in another window: close it, then open this one again.",
            )
        } else {
            DbError::new("sql", e.to_string())
        }
    }
}

/// One parameter: text, an integer, a real or null. Lists, objects and yes/no are refused (the page stores yes/no as
/// 1/0, ADR 0012).
#[derive(Debug, Clone, PartialEq)]
pub enum Param {
    Null,
    Integer(i64),
    Real(f64),
    Text(String),
}

impl<'de> Deserialize<'de> for Param {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        match Value::deserialize(d)? {
            Value::Null => Ok(Param::Null),
            Value::String(s) => Ok(Param::Text(s)),
            Value::Number(n) => match (n.as_i64(), n.as_f64()) {
                (Some(i), _) => Ok(Param::Integer(i)),
                (None, Some(f)) => Ok(Param::Real(f)),
                _ => Err(D::Error::custom(format!(
                    "{n} is a number SQLite can't hold"
                ))),
            },
            other => Err(D::Error::custom(format!(
                "a parameter is text, a number or null, not {other}"
            ))),
        }
    }
}

impl ToSql for Param {
    fn to_sql(&self, a: Assign) -> rusqlite::Result<()> {
        match self {
            Param::Null => a.assign_null(),
            Param::Integer(i) => a.assign_int(*i),
            Param::Real(f) => a.assign_real(*f),
            Param::Text(s) => a.assign_transient_text(s),
        }
    }
}

/// One statement of a batch, with its parameters (`?` placeholders, in order).
#[derive(Debug, Deserialize)]
pub struct Statement {
    pub sql: String,
    #[serde(default)]
    pub params: Vec<Param>,
}

/// The connection, opened on the first command, and the folder it lives in (or why there is none).
pub struct Database {
    folder: Result<PathBuf, String>,
    open: Mutex<Option<Open>>,
}

struct Open {
    conn: Connection,
    gate: Gate,
}

impl Database {
    pub fn new(folder: Result<PathBuf, String>) -> Self {
        Database {
            folder,
            open: Mutex::new(None),
        }
    }

    /// A read: the rows as objects keyed by column name.
    pub fn query(&self, sql: &str, params: &[Param]) -> Result<Vec<Map<String, Value>>, DbError> {
        self.with(|open| query(open, sql, params))
    }

    /// Every statement in one transaction: committed whole, or rolled back whole on the first error.
    pub fn batch(&self, statements: &[Statement]) -> Result<(), DbError> {
        self.with(|open| batch(open, statements))
    }

    /// Close the file, so its write-ahead log is folded back into it.
    pub fn close(&self) {
        if let Ok(mut open) = self.open.lock() {
            open.take();
        }
    }

    fn with<T>(&self, work: impl FnOnce(&mut Open) -> Result<T, DbError>) -> Result<T, DbError> {
        let mut open = self.open.lock().map_err(|_| {
            DbError::new(
                "sql",
                "The database stopped after an error: close Life Stats and open it again.",
            )
        })?;
        if open.is_none() {
            let folder = self
                .folder
                .as_ref()
                .map_err(|reason| DbError::new("place", reason.clone()))?;
            *open = Some(open_file(folder)?);
        }
        work(open.as_mut().expect("opened just above"))
    }
}

/// Lets the app's own BEGIN, COMMIT and ROLLBACK through the authorizer, which refuses the page's.
#[derive(Clone, Default)]
struct Gate(Arc<AtomicBool>);

impl Gate {
    fn own<T>(&self, work: impl FnOnce() -> rusqlite::Result<T>) -> rusqlite::Result<T> {
        self.0.store(true, Ordering::SeqCst);
        let result = work();
        self.0.store(false, Ordering::SeqCst);
        result
    }
}

/// Opens (or makes) the folder's database and takes the file for this app alone.
fn open_file(folder: &Path) -> Result<Open, DbError> {
    std::fs::create_dir_all(folder).map_err(|e| {
        DbError::new(
            "place",
            format!(
                "Life Stats couldn't make its folder {}: {e}",
                folder.display()
            ),
        )
    })?;
    let mut conn = Connection::open(folder.join(FILE))?;
    conn.busy_timeout(WAIT_FOR_FILE)?;
    // One writer: the file stays locked while this connection is open, so a second app on the same folder (a
    // release build next to a debug one, say) is told the app is open, and never writes.
    conn.pragma_update(None, "locking_mode", "EXCLUSIVE")?;
    let mode: String = conn.query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))?;
    if !mode.eq_ignore_ascii_case("wal") {
        return Err(DbError::new(
            "sql",
            format!("SQLite kept the journal mode {mode} instead of WAL"),
        ));
    }
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.execute_batch("BEGIN EXCLUSIVE; COMMIT;")?;
    // No other file: no database can be attached (VACUUM INTO attaches its target), and the authorizer refuses the
    // rest. Extensions are never enabled: rusqlite is built without them.
    conn.set_limit(Limit::SQLITE_LIMIT_ATTACHED, 0)?;
    let gate = Gate::default();
    let own = gate.0.clone();
    conn.authorizer(Some(move |ctx: AuthContext<'_>| {
        authorize(&ctx.action, own.load(Ordering::SeqCst))
    }))?;
    Ok(Open { conn, gate })
}

/// What the page's SQL may do: anything on this database's tables, but no other file, no pragma, no extension, and
/// no transaction of its own.
fn authorize(action: &AuthAction<'_>, own: bool) -> Authorization {
    match action {
        AuthAction::Attach { .. } | AuthAction::Detach { .. } | AuthAction::Pragma { .. } => {
            Authorization::Deny
        }
        AuthAction::Function { function_name }
            if function_name.eq_ignore_ascii_case("load_extension") =>
        {
            Authorization::Deny
        }
        AuthAction::Transaction { .. } | AuthAction::Savepoint { .. } if !own => {
            Authorization::Deny
        }
        _ => Authorization::Allow,
    }
}

fn query(open: &mut Open, sql: &str, params: &[Param]) -> Result<Vec<Map<String, Value>>, DbError> {
    let conn = &open.conn;
    let mut stmt = conn.prepare(sql)?;
    if !stmt.readonly() {
        return Err(DbError::new(
            "refused",
            "db_query only reads: send changes with db_batch, in one transaction.",
        ));
    }
    let names: Vec<String> = stmt.column_names().map(String::from).collect();
    let mut rows = stmt.query(params_from_iter(params))?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let mut object = Map::new();
        for (i, name) in names.iter().enumerate() {
            object.insert(name.clone(), json(row.get_ref(i)?)?);
        }
        out.push(object);
    }
    Ok(out)
}

fn batch(open: &mut Open, statements: &[Statement]) -> Result<(), DbError> {
    let Open { conn, gate } = open;
    gate.own(|| conn.execute_batch("BEGIN IMMEDIATE"))?;
    let done = statements.iter().enumerate().try_for_each(|(i, s)| {
        let run = || -> rusqlite::Result<()> {
            let mut stmt = conn.prepare_cached(&s.sql)?;
            let mut rows = stmt.query(params_from_iter(&s.params))?;
            while rows.next()?.is_some() {}
            Ok(())
        };
        run().map_err(|e| {
            let mut error = DbError::from(e);
            error.message = format!(
                "statement {} of {}: {}",
                i + 1,
                statements.len(),
                error.message
            );
            error
        })
    });
    match done {
        Ok(()) => Ok(gate.own(|| conn.execute_batch("COMMIT"))?),
        Err(e) => {
            let _ = gate.own(|| conn.execute_batch("ROLLBACK"));
            Err(e)
        }
    }
}

/// A column's value as JSON: text, a number or null. The data model holds no blobs.
fn json(value: ValueRef<'_>) -> Result<Value, DbError> {
    Ok(match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => Value::from(i),
        ValueRef::Real(f) => Number::from_f64(f)
            .map(Value::Number)
            .unwrap_or(Value::Null),
        ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(_) => {
            return Err(DbError::new(
                "refused",
                "A column holds a blob, which the data model never stores.",
            ))
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A new folder for one test's database, deleted when the test ends.
    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Self {
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            Temp(std::env::temp_dir().join(format!(
                "lifestats-db-{name}-{}-{nanos}",
                std::process::id()
            )))
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn statement(sql: &str, params: Vec<Param>) -> Statement {
        Statement {
            sql: sql.into(),
            params,
        }
    }

    fn with_table(name: &str) -> (Temp, Database) {
        let place = Temp::new(name);
        let db = Database::new(Ok(place.0.clone()));
        db.batch(&[statement(
            "CREATE TABLE t (id TEXT PRIMARY KEY, n INTEGER, r REAL, s TEXT)",
            vec![],
        )])
        .unwrap();
        (place, db)
    }

    fn count(db: &Database) -> Value {
        db.query("SELECT COUNT(*) AS n FROM t", &[]).unwrap()[0]["n"].clone()
    }

    #[test]
    fn rows_come_back_as_objects_with_their_types() {
        let (_place, db) = with_table("types");
        let p = |id: &str, n: Param, r: Param, s: Param| vec![Param::Text(id.into()), n, r, s];
        db.batch(&[
            statement(
                "INSERT INTO t VALUES (?, ?, ?, ?)",
                p(
                    "a",
                    Param::Integer(7),
                    Param::Real(2.5),
                    Param::Text("Ã©".into()),
                ),
            ),
            statement(
                "INSERT INTO t VALUES (?, ?, ?, ?)",
                p("b", Param::Null, Param::Null, Param::Null),
            ),
        ])
        .unwrap();
        let rows = db
            .query(
                "SELECT * FROM t WHERE id >= ? ORDER BY id",
                &[Param::Text("a".into())],
            )
            .unwrap();
        assert_eq!(
            Value::from(rows[0].clone()),
            json!({ "id": "a", "n": 7, "r": 2.5, "s": "Ã©" })
        );
        assert_eq!(
            Value::from(rows[1].clone()),
            json!({ "id": "b", "n": null, "r": null, "s": null })
        );
        assert!(place_has_only_the_database(&_place.0));
    }

    fn place_has_only_the_database(folder: &Path) -> bool {
        // lifestats.sqlite, and in WAL mode its -wal (and no -shm: the exclusive lock keeps the index in memory).
        std::fs::read_dir(folder)
            .unwrap()
            .all(|f| f.unwrap().file_name().to_string_lossy().starts_with(FILE))
    }

    #[test]
    fn a_batch_is_all_or_nothing_and_leaves_no_transaction_open() {
        let (_place, db) = with_table("rollback");
        let failed = db.batch(&[
            statement("INSERT INTO t (id) VALUES ('a')", vec![]),
            statement("INSERT INTO t (id) VALUES ('b')", vec![]),
            statement("INSERT INTO t (id) VALUES ('a')", vec![]), // the primary key is taken
        ]);
        let error = failed.unwrap_err();
        assert_eq!(error.kind, "sql");
        assert!(
            error.message.starts_with("statement 3 of 3:"),
            "{}",
            error.message
        );
        assert_eq!(count(&db), json!(0), "nothing of the batch was kept");
        db.batch(&[statement("INSERT INTO t (id) VALUES ('c')", vec![])])
            .unwrap();
        assert_eq!(
            count(&db),
            json!(1),
            "the next batch runs in a transaction of its own"
        );
    }

    #[test]
    fn a_read_only_reads() {
        let (_place, db) = with_table("reads");
        for sql in [
            "INSERT INTO t (id) VALUES ('a')",
            "DELETE FROM t",
            "CREATE TABLE u (x)",
        ] {
            assert_eq!(db.query(sql, &[]).unwrap_err().kind, "refused", "{sql}");
        }
        assert_eq!(count(&db), json!(0));
        let two = db.query("SELECT 1; SELECT 2", &[]).unwrap_err();
        assert_eq!(two.kind, "sql", "one statement per call: {}", two.message);
    }

    #[test]
    fn the_page_never_holds_a_transaction() {
        let (_place, db) = with_table("transactions");
        for sql in [
            "BEGIN",
            "BEGIN IMMEDIATE",
            "COMMIT",
            "SAVEPOINT s",
            "RELEASE s",
        ] {
            assert!(db.query(sql, &[]).is_err(), "db_query ran {sql}");
            let refused = db.batch(&[
                statement("INSERT INTO t (id) VALUES ('a')", vec![]),
                statement(sql, vec![]),
            ]);
            assert!(refused.is_err(), "db_batch ran {sql}");
        }
        assert_eq!(count(&db), json!(0));
        db.batch(&[statement("INSERT INTO t (id) VALUES ('a')", vec![])])
            .unwrap();
        assert_eq!(count(&db), json!(1));
    }

    #[test]
    fn no_other_file_no_pragma_and_no_extension() {
        let (place, db) = with_table("files");
        let elsewhere = place.0.join("copy.sqlite");
        let path = elsewhere.to_string_lossy().replace('\'', "''");
        for sql in [
            format!("ATTACH '{path}' AS other"),
            "DETACH main".to_string(),
            format!("VACUUM INTO '{path}'"),
            "SELECT load_extension('anything')".to_string(),
            "PRAGMA locking_mode = NORMAL".to_string(),
            "PRAGMA journal_mode".to_string(),
        ] {
            assert!(db.query(&sql, &[]).is_err(), "db_query ran {sql}");
            assert!(
                db.batch(&[statement(&sql, vec![])]).is_err(),
                "db_batch ran {sql}"
            );
        }
        assert!(
            !elsewhere.exists(),
            "no file was written next to the database"
        );
    }

    #[test]
    fn a_second_app_on_the_same_folder_is_told_it_is_taken() {
        let place = Temp::new("taken");
        let first = Database::new(Ok(place.0.clone()));
        first
            .batch(&[statement("CREATE TABLE t (id TEXT PRIMARY KEY)", vec![])])
            .unwrap();
        let second = Database::new(Ok(place.0.clone()));
        assert_eq!(second.query("SELECT 1", &[]).unwrap_err().kind, "taken");
        first.close();
        // Once the first lets go (and on a file that already exists), the second opens it and takes it in turn.
        assert_eq!(
            second
                .query("SELECT COUNT(*) AS n FROM t", &[])
                .unwrap()
                .len(),
            1
        );
        let third = Database::new(Ok(place.0.clone()));
        assert_eq!(third.query("SELECT 1", &[]).unwrap_err().kind, "taken");
    }

    #[test]
    fn a_refused_folder_is_said_on_every_call() {
        let db = Database::new(Err("Life Stats won't use that folder.".into()));
        let error = db.query("SELECT 1", &[]).unwrap_err();
        assert_eq!(
            error,
            DbError::new("place", "Life Stats won't use that folder.")
        );
    }

    #[test]
    fn parameters_are_text_numbers_or_null() {
        let read = |text: &str| serde_json::from_str::<Param>(text);
        assert_eq!(read("null").unwrap(), Param::Null);
        assert_eq!(read("3").unwrap(), Param::Integer(3));
        assert_eq!(read("2.5").unwrap(), Param::Real(2.5));
        assert_eq!(read("\"x\"").unwrap(), Param::Text("x".into()));
        for refused in ["true", "[1]", "{\"a\":1}"] {
            assert!(read(refused).is_err(), "{refused} was accepted");
        }
        let batch: Vec<Statement> =
            serde_json::from_str(r#"[{"sql":"SELECT 1"},{"sql":"SELECT ?","params":[1]}]"#)
                .unwrap();
        assert_eq!(batch[0].params, vec![]);
    }
}
