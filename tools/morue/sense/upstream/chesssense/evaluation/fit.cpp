// Fits all tables at once: a weighted ridge regression, one linear system. It is too large for a direct solution,
// so it is solved by preconditioned conjugate gradients. The solution is unique; the iteration only approaches it
// and must reach a relative residual of 1e-3, otherwise no table is written.
// Weights depend only on the target score: where one side is far ahead, an error of a few points does not matter.
//
// build/fit OUT.bin [--ridge name=value,...] [--mix 0.3] [--knee 500] [--noisy weight] [--init OLD.bin] [--dense 2500] RECORDS...
// A negative ridge value switches that group of features off. FIT_THREADS sets the number of threads.
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>

#include "coarse.h"
#include "model.h"

using Vec = std::vector<float>;
constexpr double RESULT_SCALE = 600, CLIP = 3000, SIG = 400;

constexpr size_t NONE = -1;
constexpr uint32_t END = -1;
std::vector<uint32_t> store;  // index * 2 + sign, each list closed by END
struct Row {
  Pos p;
  float y, w;
  size_t cache = NONE;  // where the feature list starts in store
};
std::vector<Row> train, held;
const std::vector<PairRef> pairs = make_pairs();
const int THREADS = std::getenv("FIT_THREADS") ? std::atoi(std::getenv("FIT_THREADS")) : int(std::max(1u, std::thread::hardware_concurrency()));
bool use_feat = false;
constexpr size_t N = DENSE;  // cells, two phases each

template <class F>
void parallel(size_t n, F f) {
  std::vector<std::thread> ts;
  for (int t = 0; t < THREADS; ++t) ts.emplace_back([=] { f(t, n * t / THREADS, n * (t + 1) / THREADS); });
  for (auto& t : ts) t.join();
}
template <class F>
double psum(size_t n, F f) {
  std::vector<double> s(THREADS);
  parallel(n, [&](int t, size_t lo, size_t hi) {
    double v = 0;
    for (size_t i = lo; i < hi; ++i) v += f(i);
    s[t] = v;
  });
  double r = 0;
  for (double v : s) r += v;
  return r;
}
double dot(const Vec& a, const Vec& b) {
  return psum(a.size(), [&](size_t i) { return double(a[i]) * b[i]; });
}

inline int cell(int a, int b) { return (a * PIECES + b) * 2; }
constexpr int CELLS = PIECES * PIECES * 2;

Vec expand(const Vec& w) {  // the two-piece table as a square matrix, so lookups need no index conversion
  Vec e(CELLS);
  for (int k = 0; k < 2; ++k) {
    for (int a = 0; a < PST_PARAMS; ++a) {
      e[cell(a, a) + k] = w[a * 2 + k];
      e[cell(flip_piece(a), flip_piece(a)) + k] = -w[a * 2 + k];
    }
    for (int i = 0; i < PAIR_PARAMS; ++i) {
      const float v = w[(PST_PARAMS + i) * 2 + k];
      e[cell(pairs[i].a, pairs[i].b) + k] = v;
      e[cell(pairs[i].fa, pairs[i].fb) + k] = -v;
    }
  }
  return e;
}

// The cells of one position
struct Lists {
  int16_t pc[32];
  int n = 0, nf = 0;
  int feat[512];
  int8_t sign[512];
  float mg, eg;
  int side;
  void load(const Row& r) {
    const Pos& p = r.p;
    CSPosition q;
    n = p.unpack(q, pc);
    mg = game_phase(q) / 24.0f, eg = 1 - mg;
    side = q.stm ? -1 : 1;
    nf = 0;
    if (r.cache != NONE) {
      for (const uint32_t* x = store.data() + r.cache; *x != END; ++x) feat[nf] = (*x >> 1) * 2, sign[nf++] = *x & 1 ? -1 : 1;
    } else if (use_feat) {
      features(q, [&](int i, int s) { feat[nf] = (FEAT0 + i) * 2, sign[nf++] = s; });
    }
  }
  float predict(const Vec& e, const Vec& w) const {
    float m = 0, g = 0;
    for (int i = 0; i < n; ++i) {
      const float* row = e.data() + cell(pc[i], 0);
      for (int j = i; j < n; ++j) m += row[2 * pc[j]], g += row[2 * pc[j] + 1];
    }
    for (int i = 0; i < nf; ++i) m += sign[i] * w[feat[i]], g += sign[i] * w[feat[i] + 1];
    return m * mg + g * eg;
  }
  // square: cm and ce are squared phases, signs are ignored
  void scatter(float* e, float* w, float cm, float ce, bool square) const {
    for (int i = 0; i < n; ++i) {
      float* row = e + cell(pc[i], 0);
      for (int j = i; j < n; ++j) row[2 * pc[j]] += cm, row[2 * pc[j] + 1] += ce;
    }
    for (int i = 0; i < nf; ++i) {
      const int s = square ? 1 : sign[i];
      w[feat[i]] += s * cm, w[feat[i] + 1] += s * ce;
    }
  }
};

std::vector<Vec> ge(THREADS), gw(THREADS);
// Returns A^T W c with c = f(row, lists)
template <class F>
Vec transpose(F f, bool square = false) {
  parallel(train.size(), [&](int t, size_t lo, size_t hi) {
    ge[t].assign(CELLS, 0);
    gw[t].assign(N * 2, 0);
    Lists l;
    for (size_t i = lo; i < hi; ++i) {
      l.load(train[i]);
      const float c = f(train[i], l) * train[i].w;
      l.scatter(ge[t].data(), gw[t].data(), square ? c * l.mg * l.mg : c * l.mg, square ? c * l.eg * l.eg : c * l.eg, square);
    }
  });
  Vec g(N * 2), e(CELLS);
  parallel(N * 2, [&](int, size_t lo, size_t hi) {
    for (int t = 0; t < THREADS; ++t)
      for (size_t i = lo; i < hi; ++i) g[i] += gw[t][i];
  });
  parallel(CELLS, [&](int, size_t lo, size_t hi) {
    for (int t = 0; t < THREADS; ++t)
      for (size_t i = lo; i < hi; ++i) e[i] += ge[t][i];
  });
  const float s = square ? 1 : -1;
  for (int k = 0; k < 2; ++k) {
    for (int a = 0; a < PST_PARAMS; ++a) g[a * 2 + k] = e[cell(a, a) + k] + s * e[cell(flip_piece(a), flip_piece(a)) + k];
    for (int i = 0; i < PAIR_PARAMS; ++i)
      g[(PST_PARAMS + i) * 2 + k] = e[cell(pairs[i].a, pairs[i].b) + k] + s * e[cell(pairs[i].fa, pairs[i].fb) + k];
  }
  return g;
}

double sigmoid(double v) { return 1 / (1 + std::exp(-v / SIG)); }

void report(const char* name, const std::vector<Row>& d, const Vec& w) {
  const Vec e = expand(w);
  std::vector<double> s(THREADS * 8), k(THREADS * 8);
  double a = 0, b = 0, c = 0;
  std::vector<double> sa(THREADS), sb(THREADS), sc(THREADS);
  parallel(d.size(), [&](int t, size_t lo, size_t hi) {
    Lists l;
    for (size_t i = lo; i < hi; ++i) {
      l.load(d[i]);
      const double v = l.predict(e, w), base = d[i].p.y - d[i].y, r = d[i].y - v;
      sa[t] += d[i].w * r * r, sb[t] += d[i].w;
      const double q = sigmoid(v + base) - sigmoid(d[i].p.y);
      sc[t] += q * q;
      const int z = t * 8 + std::min(7, (l.n - 1) / 4);
      s[z] += q * q, k[z] += 1;
    }
  });
  for (int t = 0; t < THREADS; ++t) a += sa[t], b += sb[t], c += sc[t];
  std::printf("%-8s weighted error %.2f, win chance error %.3f%%; by number of pieces", name, std::sqrt(a / b), 100 * std::sqrt(c / d.size()));
  for (int z = 0; z < 8; ++z) {
    double x = 0, y = 0;
    for (int t = 0; t < THREADS; ++t) x += s[t * 8 + z], y += k[t * 8 + z];
    std::printf(" %.2f", y ? 100 * std::sqrt(x / y) : 0);
  }
  std::printf("\n");
}

int main(int argc, char** argv) {
  if (argc < 3) return std::fprintf(stderr, "usage: fit OUT.bin [options] RECORDS...\n"), 2;
  const std::string out = argv[1];
  int dense = 2500;
  double keep = 1, mix = 0, knee = 500, noisy = 0, tol = 1e-3;
  std::string init;
  std::vector<double> ridge(2 + sizeof(BLOCKS) / sizeof(Block), 300);
  const int NB = sizeof(BLOCKS) / sizeof(Block);
  ridge[0] = 100, ridge[1] = 3000;
  auto set = [&](std::string s) {
    for (size_t i = 0; i < s.size();) {
      size_t j = s.find(',', i);
      if (j == std::string::npos) j = s.size();
      const std::string kv = s.substr(i, j - i), k = kv.substr(0, kv.find('='));
      const double v = std::atof(kv.c_str() + kv.find('=') + 1);
      bool ok = k == "all";
      if (k == "pst") ridge[0] = v, ok = true;
      if (k == "pair") ridge[1] = v, ok = true;
      for (int b = 0; b < NB; ++b)
        if (k == "all" || k == BLOCKS[b].name) ridge[2 + b] = v, ok = true;
      if (!ok) std::fprintf(stderr, "no such group: %s\n", k.c_str()), std::exit(2);
      i = j + 1;
    }
  };
  std::vector<std::string> files;
  for (int i = 2; i < argc; ++i) {
    const std::string a = argv[i];
    if (a == "--ridge") set(argv[++i]);
    else if (a == "--mix") mix = std::atof(argv[++i]);
    else if (a == "--knee") knee = std::atof(argv[++i]);
    else if (a == "--noisy") noisy = std::atof(argv[++i]);
    else if (a == "--tol") tol = std::min(1e-3, std::atof(argv[++i]));
    else if (a == "--keep") keep = std::atof(argv[++i]);  // use only this share of the games
    else if (a == "--dense") dense = std::atoi(argv[++i]);
    else if (a == "--init") init = argv[++i];
    else files.push_back(a);
  }
  for (int b = 0; b < NB; ++b) use_feat |= ridge[2 + b] >= 0;
  for (const auto& f : files) {
    FILE* fp = std::fopen(f.c_str(), "rb");
    if (!fp) return std::perror(f.c_str()), 1;
    std::vector<Pos> buf(1 << 16);
    for (size_t got; (got = std::fread(buf.data(), sizeof(Pos), buf.size(), fp));)
      for (size_t i = 0; i < got; ++i) {
        const Pos& r = buf[i];
        if (std::abs(r.y) >= CLIP || (r.noisy() && noisy <= 0)) continue;
        double base = TEMPO * (r.stm() ? -1 : 1);
        for (int c = 0, n = 0; c < 1; ++c)
          for (u64 b = r.side[0] | r.side[1]; b; b &= b - 1, ++n) {
            const int v = r.pc[n / 2] >> (n % 2 * 4) & 15;
            base += (v < 6 ? 1 : -1) * MATERIAL[v % 6];
          }
        const double y = (1 - mix) * r.y + mix * RESULT_SCALE * (r.result2() - 1);
        const Row row{r, float(y - base), float((r.noisy() ? noisy : 1) / (1 + (r.y / knee) * (r.y / knee))), NONE};
        if (r.game % 1000 >= keep * 1000) continue;
        (r.game % 10 == 0 && !r.noisy() ? held : r.game % 10 ? train : held).push_back(row);  // one game in ten is held out
      }
    std::fclose(fp);
  }
  std::printf("training %zu positions, held out %zu, parameters %zu\n", train.size(), held.size(), N * 2);
  if (use_feat && train.size() < 12000000) {  // about 0.5 KB per position
    std::vector<std::vector<uint32_t>> part(THREADS);
    std::vector<size_t> at(THREADS + 1);
    parallel(train.size(), [&](int t, size_t lo, size_t hi) {
      Lists l;
      for (size_t i = lo; i < hi; ++i) {
        l.load(train[i]);
        train[i].cache = part[t].size();  // position inside the part for now
        for (int j = 0; j < l.nf; ++j) part[t].push_back(uint32_t(l.feat[j]) | (l.sign[j] < 0));
        part[t].push_back(END);
      }
    });
    for (int t = 0; t < THREADS; ++t) at[t + 1] = at[t] + part[t].size();
    store.resize(at[THREADS]);
    parallel(train.size(), [&](int t, size_t lo, size_t hi) {
      std::copy(part[t].begin(), part[t].end(), store.begin() + at[t]);
      part[t] = {};
      for (size_t i = lo; i < hi; ++i) train[i].cache += at[t];
    });
  }
  Vec w(N * 2), lam(N * 2);
  auto fill = [&](size_t off, size_t size, double v) { std::fill(lam.begin() + 2 * off, lam.begin() + 2 * (off + size), v); };
  fill(0, PST_PARAMS, ridge[0]), fill(PST_PARAMS, PAIR_PARAMS, ridge[1]);
  for (int b = 0; b < NB; ++b) fill(FEAT0 + BLOCKS[b].offset, BLOCKS[b].size, ridge[2 + b]);
  if (!init.empty()) {  // only a start value, the solution does not depend on it
    FILE* fp = std::fopen(init.c_str(), "rb");
    int head[2];
    std::vector<int16_t> t(DENSE * 2);
    if (!fp || std::fread(head, 4, 2, fp) != 2 || head[0] != MAGIC || std::fread(t.data(), 2, t.size(), fp) != t.size())
      return std::fprintf(stderr, "cannot read %s\n", init.c_str()), 1;
    for (size_t i = 0; i < t.size(); ++i) w[i] = lam[i] < 0 ? 0 : t[i] / float(UNIT);
    std::fclose(fp);
  }
  report("start", held, w);
  const size_t M = N * 2;
  const Vec rhs = transpose([](const Row& r, const Lists&) { return r.y; });
  Vec inv = transpose([](const Row&, const Lists&) { return 1.0f; }, true);
  for (size_t i = 0; i < M; ++i) inv[i] = lam[i] < 0 ? 0 : 1 / (inv[i] + lam[i]);
  Coarse co;
  {
    const int K = std::min<size_t>(dense, N);
    std::vector<int> order(DENSE);
    for (int i = 0; i < DENSE; ++i) order[i] = i;
    auto freq = [&](int i) { return lam[2 * i] < 0 ? -1 : 1 / inv[2 * i] + 1 / inv[2 * i + 1]; };
    std::partial_sort(order.begin(), order.begin() + K, order.end(), [&](int a, int b) { return freq(a) > freq(b); });
    std::vector<int> slot(DENSE, -1);
    for (int i = 0; i < K && freq(order[i]) > 0; ++i) {
      slot[order[i]] = i;
      co.id.push_back(2 * order[i]), co.id.push_back(2 * order[i] + 1);
    }
    co.n = co.id.size();
    co.a.assign(size_t(co.n) * co.n, 0);
    std::vector<int> where(PIECES * PIECES);  // (cell index + 1) * sign
    for (int a = 0; a < PST_PARAMS; ++a) where[a * PIECES + a] = a + 1, where[flip_piece(a) * (PIECES + 1)] = -a - 1;
    for (int i = 0; i < PAIR_PARAMS; ++i) {
      const PairRef& r = pairs[i];
      where[r.a * PIECES + r.b] = PST_PARAMS + i + 1, where[r.fa * PIECES + r.fb] = -(PST_PARAMS + i) - 1;
    }
    const size_t S = std::min<size_t>(train.size(), 250000), step = train.size() / S;
    std::vector<std::vector<std::pair<int, float>>> act(S);
    std::vector<float> mgs(S), ws(S);
    parallel(S, [&](int, size_t lo, size_t hi) {
      Lists l;
      for (size_t i = lo; i < hi; ++i) {
        l.load(train[i * step]);
        mgs[i] = l.mg, ws[i] = train[i * step].w * (double(train.size()) / S);
        auto put = [&](int g, int s) { if (slot[g] >= 0) act[i].push_back({slot[g], float(s)}); };
        for (int a = 0; a < l.n; ++a)
          for (int b = a; b < l.n; ++b)
            if (const int v = where[std::min(l.pc[a], l.pc[b]) * PIECES + std::max(l.pc[a], l.pc[b])]) put(std::abs(v) - 1, v < 0 ? -1 : 1);
        for (int j = 0; j < l.nf; ++j) put(l.feat[j] / 2, l.sign[j]);
      }
    });
    parallel(THREADS, [&](int t, size_t, size_t) {
      for (size_t i = 0; i < S; ++i) {
        const double m = mgs[i], e = 1 - m;
        for (const auto& x : act[i]) {
          if (x.first % THREADS != t) continue;
          const double wm = ws[i] * x.second * m, we = ws[i] * x.second * e;
          double *rm = &co.at(2 * x.first, 0), *re = &co.at(2 * x.first + 1, 0);
          for (const auto& y : act[i]) {
            const double ym = y.second * m, ye = y.second * e;
            rm[2 * y.first] += wm * ym, rm[2 * y.first + 1] += wm * ye;
            re[2 * y.first] += we * ym, re[2 * y.first + 1] += we * ye;
          }
        }
      }
    });
    for (int i = 0; i < co.n; ++i) co.at(i, i) = co.at(i, i) * 1.01 + lam[co.id[i]];
    if (!co.factor([](size_t n, auto f) { parallel(n, f); })) return std::fprintf(stderr, "factorization failed\n"), 1;
  }
  auto precond = [&](const Vec& r, Vec& z) {
    parallel(M, [&](int, size_t lo, size_t hi) {
      for (size_t i = lo; i < hi; ++i) z[i] = r[i] * inv[i];
    });
    std::vector<double> x(co.n);
    for (int i = 0; i < co.n; ++i) x[i] = r[co.id[i]];
    co.solve(x);
    for (int i = 0; i < co.n; ++i) z[co.id[i]] = x[i];
  };
  auto apply = [&](const Vec& v) {
    const Vec e = expand(v);
    Vec q = transpose([&](const Row&, const Lists& l) { return l.predict(e, v); });
    parallel(M, [&](int, size_t lo, size_t hi) {
      for (size_t i = lo; i < hi; ++i) q[i] = lam[i] < 0 ? 0 : q[i] + lam[i] * v[i];
    });
    return q;
  };
  Vec r = apply(w), p(M), z(M);
  double bb = 0, rz = 0;
  for (size_t i = 0; i < M; ++i) {
    const double b = lam[i] < 0 ? 0 : rhs[i];
    r[i] = b - r[i], bb += b * b;
  }
  int it = 0;
  double res = std::sqrt(dot(r, r) / bb);
  for (; it < 1000 && res > tol; ++it) {
    precond(r, z);
    const double next = dot(r, z), beta = it ? next / rz : 0;
    rz = next;
    parallel(M, [&](int, size_t lo, size_t hi) {
      for (size_t i = lo; i < hi; ++i) p[i] = z[i] + beta * p[i];
    });
    const Vec q = apply(p);
    const float alpha = rz / dot(p, q);
    parallel(M, [&](int, size_t lo, size_t hi) {
      for (size_t i = lo; i < hi; ++i) w[i] += alpha * p[i], r[i] -= alpha * q[i];
    });
    res = std::sqrt(dot(r, r) / bb);
    if (it % 50 == 49) std::printf("  iteration %d, residual %.1e\n", it + 1, res), std::fflush(stdout);
  }
  if (!(res <= 1e-3)) return std::fprintf(stderr, "not converged\n"), 1;
  std::printf("%d iterations, residual %.1e\n", it, res);
  report("training", train, w);
  report("held out", held, w);

  int clipped = 0;
  auto quant = [&](double v, int lim) {
    v = std::nearbyint(v);
    clipped += std::fabs(v) > lim;
    return std::max<double>(-lim, std::min<double>(lim, v));
  };
  std::vector<int16_t> t(DENSE * 2);
  for (size_t i = 0; i < t.size(); ++i) t[i] = quant(w[i] * UNIT, 32000);
  const int head[2] = {MAGIC, 0};
  FILE* fp = std::fopen(out.c_str(), "wb");
  if (!fp || std::fwrite(head, 4, 2, fp) != 2 || std::fwrite(t.data(), 2, t.size(), fp) != t.size() || std::fclose(fp))
    return std::perror(out.c_str()), 1;
  std::printf("%d values clipped -> %s\n", clipped, out.c_str());
}
