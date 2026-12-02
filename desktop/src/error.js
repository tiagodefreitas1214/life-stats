// Fills the error page from its address: ?reason=…&log=… (set by the app; see show_error in main.rs).
const params = new URLSearchParams(location.search);
const reason = params.get("reason");
const log = params.get("log");
if (reason) document.getElementById("reason").textContent = reason;
if (log) document.getElementById("log").textContent = log;
else document.getElementById("log-step").hidden = true;
