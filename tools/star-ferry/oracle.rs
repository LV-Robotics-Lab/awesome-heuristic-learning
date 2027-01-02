// Compile against the author's unchanged library. See README.md.
use std::io::{self, Write};
use std::path::Path;
use star_pilots::{arena::{Episode, Pilot, shield, next_lane}, rules::Program, routes, net::Net};

fn main() -> io::Result<()> {
    let rules = Program::load(Path::new("models/heuristic.bin"))?;
    let net = Net::load(Path::new("models/neural.bin"))?;
    let mut out = io::BufWriter::new(io::stdout().lock());
    out.write_all(&rules.bytes())?;
    for seed in routes::test() {
        out.write_all(&seed.to_le_bytes())?;
        let mut ep = Episode::new(seed);
        let mut nn = Episode::new(seed);
        for _ in 0..30 {
            assert!(ep.active() && nn.active());
            let obs = ep.view();
            let rival = nn.view();
            assert_eq!(obs.rows, rival.rows);
            let raw = rules.propose(&obs);
            let applied = shield(&obs, raw);
            let other = shield(&rival, net.propose(&rival));
            ep.step(applied);
            nn.step(other);
            let r = ep.result();
            let n = nn.result();
            out.write_all(&[obs.lane, obs.rows[0].star, obs.rows[0].rocks,
                next_lane(obs.lane, raw), r.lane, r.hull, n.lane, n.hull])?;
            for v in rules.values(&obs) {out.write_all(&v.to_le_bytes())?;}
            out.write_all(&r.score.to_le_bytes())?;
            out.write_all(&n.score.to_le_bytes())?;
        }
    }
    out.flush()
}
