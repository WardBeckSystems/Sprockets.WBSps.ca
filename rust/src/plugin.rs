// Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
//! SPROCKETS plugs in /api/sprockets.

use wbs_plugin::reply::loads_obj;
use wbs_plugin::{json_reply, Plugin, RouteResult};

struct SprocketsPlugin;

impl Plugin for SprocketsPlugin {
    wbs_plugin::endpoints!();
    fn name(&self) -> &'static str {
        "sprockets"
    }

    fn devices(&self) -> Vec<wbs_plugin::Device> {
        crate::devices()
    }

    fn get(&self, path: &str, _query: &str) -> Option<RouteResult> {
        match path {
            "/api/sprockets" => Some(Ok(json_reply(&crate::status()))),
            _ => None,
        }
    }

    fn post(&self, path: &str, body: &str) -> Option<RouteResult> {
        match path {
            "/api/sprockets" => Some(loads_obj(body).and_then(|d| crate::post(&d)).map(|v| json_reply(&v))),
            _ => None,
        }
    }
}

/// Plug the M411 tracks into the host.
pub fn plug() {
    wbs_plugin::register(&SprocketsPlugin);
    wbs_plugin::path::provide(hop);
    wbs_plugin::params::declare(params());
    // the M411 tracks receive again once the MXL engine is up
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_secs(3));
        crate::start();
    });
}

/// The signal path of the SPROCKETS' heads (wbs_plugin::path): each M411 track's input and its settings, then the
/// record or the play head.
fn hop(flow: &str) -> Option<wbs_plugin::path::Hop> {
    use wbs_plugin::path::Hop;
    let play = match flow {
        crate::FLOW => false,
        crate::FILM_FLOW => true,
        _ => return None,
    };
    let st = crate::status();
    let mut h = Hop::new();
    let mut tracks = Vec::new();
    for (k, t) in st["tracks"].as_array().into_iter().flatten().enumerate() {
        let f = t["flow"].as_str().unwrap_or("");
        if f.is_empty() {
            continue;
        }
        h = h.flow(f);
        let mut s = format!("M411 track {} (channel {}): gain {:+.1} dB", k + 1, t["ch"].as_u64().unwrap_or(0), t["gain_db"].as_f64().unwrap_or(0.0));
        for (key, name) in [("lo_db", "LF"), ("hi_db", "HF")] {
            let v = t[key].as_f64().unwrap_or(0.0);
            if v != 0.0 {
                s.push_str(&format!(", {name} {v:+.1} dB"));
            }
        }
        if t["scratch"].as_bool().unwrap_or(false) {
            s.push_str(", SCRATCH filter in");
        }
        if t["arm"].as_bool().unwrap_or(false) {
            s.push_str(", armed");
        }
        tracks.push(s);
    }
    if !tracks.is_empty() {
        h = h.step(tracks.join("; "));
    }
    Some(if play {
        h.step("Recorded to the mag film (BWF files, time-stamped with house timecode), played back off the play head")
    } else {
        h.step("SPROCKETS record head: the M411 tracks, one channel each")
    })
}

/// The SPROCKETS' parameters, for the registry (wbs_plugin::params: IS-07, IS-12, the API card, LOGIC): CAPTURE, the
/// frame rate, IN and OUT, and the first eight M411 tracks (sprockets/<n>/…; a machine grown past eight keeps the rest
/// on /api/sprockets).
pub fn params() -> Vec<wbs_plugin::params::Param> {
    use wbs_plugin::params::Param;
    const M: &str = "sprockets";
    const A: &str = "/api/sprockets";
    let mut v = vec![
        Param::boolean(M, "sprockets/capture", "SPROCKETS · CAPTURE").read(A, "/capture").write(A, r#"{"capture": $v}"#),
        Param::options(M, "sprockets/fps", "SPROCKETS · FPS", &crate::FPS).read(A, "/fps").write(A, r#"{"fps": $v}"#),
        Param::text(M, "sprockets/in", "SPROCKETS · IN").read(A, "/in").write(A, r#"{"in": $v}"#),
        Param::text(M, "sprockets/out", "SPROCKETS · OUT").read(A, "/out").write(A, r#"{"out": $v}"#),
    ];
    for n in 1..=crate::TRACKS {
        let (p, l, r) = (format!("sprockets/{n}"), format!("M411 TRACK {n}"), format!("/tracks/{}", n - 1));
        let b = |k: &str| format!(r#"{{"track": {{"n": {n}, "{k}": $v}}}}"#);
        v.push(Param::number(M, format!("{p}/gain"), format!("{l} · GAIN"), -20.0, 20.0, "dB", 0.5).read(A, format!("{r}/gain_db")).write(A, b("gain_db")));
        v.push(Param::boolean(M, format!("{p}/arm"), format!("{l} · ARM")).read(A, format!("{r}/arm")).write(A, b("arm")));
        v.push(Param::boolean(M, format!("{p}/scratch"), format!("{l} · SCRATCH")).read(A, format!("{r}/scratch")).write(A, b("scratch")));
        v.push(Param::text(M, format!("{p}/input"), format!("{l} · INPUT")).read(A, format!("{r}/flow")).write(A, b("flow")));
    }
    v
}

#[cfg(test)]
mod tests {
    #[test]
    fn every_parameter_reads_a_value_and_its_body_parses() {
        let st = crate::status();
        let tracks = st["tracks"].as_array().map(|a| a.len()).unwrap_or(0);
        for p in super::params() {
            let (_, ptr) = p.get.as_ref().unwrap();
            // a machine with fewer tracks than eight reads nothing for the rest
            let beyond = ptr.strip_prefix("/tracks/").and_then(|r| r.split('/').next()).and_then(|i| i.parse::<usize>().ok()).is_some_and(|i| i >= tracks);
            assert!(beyond || st.pointer(ptr).is_some(), "{} reads nothing at {ptr}", p.path);
            let probe = match &p.kind {
                wbs_plugin::params::Kind::Enum(o) => serde_json::json!(o[0]),
                wbs_plugin::params::Kind::Text => serde_json::json!(""),
                _ => serde_json::json!(0),
            };
            p.body(&probe).unwrap_or_else(|e| panic!("{e}"));
        }
    }
}
