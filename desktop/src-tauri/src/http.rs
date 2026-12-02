//! A tiny HTTP/1.1 client for the Life Stats server on 127.0.0.1.
//!
//! The app only ever talks to its own server on this computer (health, shutdown, import), with small JSON
//! bodies, so a few lines over a TcpStream do the job without an HTTP crate (ADR 0009). The server answers
//! with HTTP/1.0 and closes the connection, so a response is everything read until the connection ends.

use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::time::{Duration, Instant};

/// A response: its status code and its body as text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Response {
    pub status: u16,
    pub body: String,
}

/// The bytes of one request. The Host header names 127.0.0.1 and the port, as the server requires.
pub fn format_request(port: u16, method: &str, path: &str, body: Option<&str>) -> Vec<u8> {
    let mut head = format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n");
    if let Some(body) = body {
        head.push_str("Content-Type: application/json\r\n");
        head.push_str(&format!("Content-Length: {}\r\n", body.len()));
    }
    head.push_str("\r\n");
    let mut bytes = head.into_bytes();
    if let Some(body) = body {
        bytes.extend_from_slice(body.as_bytes());
    }
    bytes
}

/// Reads the status code and body out of a whole response.
pub fn parse_response(raw: &[u8]) -> io::Result<Response> {
    let bad = |what: &str| io::Error::new(io::ErrorKind::InvalidData, format!("not an HTTP response: {what}"));
    let split = raw.windows(4).position(|w| w == b"\r\n\r\n").ok_or_else(|| bad("no end of headers"))?;
    let head = String::from_utf8_lossy(&raw[..split]);
    let status_line = head.lines().next().ok_or_else(|| bad("empty"))?;
    let mut parts = status_line.split_whitespace();
    if !parts.next().is_some_and(|v| v.starts_with("HTTP/")) {
        return Err(bad("no status line"));
    }
    let status = parts.next().and_then(|s| s.parse::<u16>().ok()).ok_or_else(|| bad("no status code"))?;
    let mut body = &raw[split + 4..];
    let length = head.lines().skip(1).find_map(|line| {
        let (name, value) = line.split_once(':')?;
        name.trim().eq_ignore_ascii_case("content-length").then(|| value.trim().parse::<usize>().ok()).flatten()
    });
    if let Some(length) = length {
        body = &body[..length.min(body.len())];
    }
    Ok(Response { status, body: String::from_utf8_lossy(body).into_owned() })
}

/// Sends one request to 127.0.0.1:`port` and waits at most `timeout` in all for the whole answer.
pub fn request(port: u16, method: &str, path: &str, body: Option<&str>, timeout: Duration) -> io::Result<Response> {
    let deadline = Instant::now() + timeout;
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let mut stream = TcpStream::connect_timeout(&address, timeout)?;
    stream.set_write_timeout(Some(timeout))?;
    stream.write_all(&format_request(port, method, path, body))?;
    let mut raw = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err(io::Error::new(io::ErrorKind::TimedOut, "the server didn't finish its answer in time"));
        }
        stream.set_read_timeout(Some(left))?;
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => raw.extend_from_slice(&chunk[..n]),
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        }
    }
    parse_response(&raw)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn a_request_names_the_host_and_sends_json() {
        let text = String::from_utf8(format_request(4321, "POST", "/api/shutdown", Some("{}"))).unwrap();
        assert!(text.starts_with("POST /api/shutdown HTTP/1.1\r\n"));
        assert!(text.contains("Host: 127.0.0.1:4321\r\n"));
        assert!(text.contains("Content-Type: application/json\r\n"));
        assert!(text.contains("Content-Length: 2\r\n"));
        assert!(text.ends_with("\r\n\r\n{}"));
        let get = String::from_utf8(format_request(1, "GET", "/api/health", None)).unwrap();
        assert!(!get.contains("Content-Type"));
    }

    #[test]
    fn a_response_gives_its_status_and_body() {
        let raw = b"HTTP/1.0 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\n\r\n{\"ok\":true}";
        assert_eq!(parse_response(raw).unwrap(), Response { status: 200, body: "{\"ok\":true}".into() });
        let raw = b"HTTP/1.0 409 Conflict\r\n\r\n{\"error\":\"x\"}";
        assert_eq!(parse_response(raw).unwrap().status, 409);
        assert!(parse_response(b"hello").is_err());
        assert!(parse_response(b"SSH-2.0\r\n\r\n").is_err());
    }

    #[test]
    fn a_round_trip_to_a_server() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = thread::spawn(move || {
            let (mut conn, _) = listener.accept().unwrap();
            let mut buf = [0u8; 1024];
            let n = conn.read(&mut buf).unwrap();
            conn.write_all(b"HTTP/1.0 200 OK\r\n\r\npong").unwrap();
            String::from_utf8_lossy(&buf[..n]).into_owned()
        });
        let res = request(port, "GET", "/ping", None, Duration::from_secs(5)).unwrap();
        assert_eq!((res.status, res.body.as_str()), (200, "pong"));
        assert!(server.join().unwrap().starts_with("GET /ping HTTP/1.1"));
    }

    #[test]
    fn a_server_that_never_answers_times_out() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let _hold = thread::spawn(move || {
            let (conn, _) = listener.accept().unwrap();
            thread::sleep(Duration::from_secs(5));
            drop(conn);
        });
        let started = Instant::now();
        let err = request(port, "GET", "/api/health", None, Duration::from_millis(300)).unwrap_err();
        assert!(matches!(err.kind(), io::ErrorKind::TimedOut | io::ErrorKind::WouldBlock), "{err:?}");
        assert!(started.elapsed() < Duration::from_secs(2));
    }
}
