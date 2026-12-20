// The two commands the page may call (ADR 0012) are declared here, so Tauri makes their permissions
// (allow-db-query, allow-db-batch); capabilities/default.json grants them to the main window, and nothing else is
// reachable from the page.
fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["db_query", "db_batch"])),
    )
    .expect("the build script couldn't prepare the app");
}
