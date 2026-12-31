#include <algorithm>
#include <atomic>
#include <cmath>
#include <thread>
#include <vector>
using namespace std;
constexpr int N = 88, B = 12, Width = 68;
struct Pt {
  float x, y, h[5][B], ori[6], attr[10];
};
struct Mat {
  float v[N][N];
};
float sq(float x) { return x * x; }
float delta(const float *a, const float *b) {
  float t = 0;
  for (int k = 0; k < B; k++)
    t += sq(a[k] - b[k]);
  return t;
}
float measure(const Mat &d, float *out) {
  float x[N], y[N];
  fill_n(y, N, 1e6f);
  for (int i = 0; i < N; i++) {
    float v = 1e6f;
    for (int j = 0; j < N; j++) {
      float f = d.v[i][j];
      v = min(v, f);
      y[j] = min(y[j], f);
    }
    x[i] = v;
  }
  float a = 0, b = 0, c = 0;
  for (int i = 0; i < N; i++) {
    a += x[i];
    b += y[i];
    c += sqrt(x[i]) + sqrt(y[i]);
  }
  out[0] = (a + b) / (2 * N);
  out[1] = max(a, b) / N;
  out[2] = c / (2 * N);
  return out[0];
}
struct XY {
  float x, y;
};
void smooth(const Pt *a, const XY *offset, XY *u, float r) {
  for (int i = 0; i < N; i++) {
    float x = 0, y = 0, s = 0;
    for (int j = 0; j < N; j++) {
      float p = 1 + (sq(a[i].x - a[j].x) + sq(a[i].y - a[j].y)) / (r * r);
      float w = 1 / (p * p * p);
      x += w * offset[j].x;
      y += w * offset[j].y;
      s += w;
    }
    u[i] = {x / s, y / s};
  }
}
// Alternate nearest matches and spatially smoothed displacement voting.
// No loss derivatives or gradient steps are used.
void warp(const Pt *a, const Pt *b, const Mat &geo, const Mat &pos, float *f,
          float radius, float weight) {
  Mat d;
  XY u[N] = {}, v[N] = {};
  for (int t = 0; t <= 4; t++) {
    XY du[N], dv[N] = {};
    float col[N];
    fill_n(col, N, 1e6f);
    for (int i = 0; i < N; i++) {
      float m = 1e6f;
      int k = 0;
      for (int j = 0; j < N; j++) {
        float x = b[j].x - a[i].x, y = b[j].y - a[i].y;
        float cost = (sq(x - u[i].x) + sq(y - u[i].y) + sq(x + v[j].x) +
                      sq(y + v[j].y)) *
                         .5f +
                     weight * geo.v[i][j] + .08f * pos.v[i][j];
        d.v[i][j] = cost;
        if (cost < m) {
          m = cost;
          k = j;
        }
        if (cost < col[j]) {
          col[j] = cost;
          dv[j] = {-x, -y};
        }
      }
      du[i] = {b[k].x - a[i].x, b[k].y - a[i].y};
    }
    if (t == 0 || t == 2 || t == 4) {
      measure(d, f);
      f += 3;
    }
    smooth(a, du, u, radius * (1 - .12f * t));
    smooth(b, dv, v, radius * (1 - .12f * t));
  }
}

// Basis for smooth displacement, with a stronger penalty on bends than affine
// change.
constexpr int R = 10;
struct Basis {
  float phi[N][R];
  Basis(const Pt *a) {
    for (int i = 0; i < N; i++) {
      float x = a[i].x * 2, y = a[i].y * 2;
      float z[R] = {1,
                    x,
                    y,
                    x * y,
                    x * x - .35f,
                    y * y - .35f,
                    x * (y * y - .35f),
                    y * (x * x - .35f),
                    x * (x * x - .7f),
                    y * (y * y - .7f)};
      for (int k = 0; k < R; k++)
        phi[i][k] = z[k];
    }
  }
  float fit(const XY *off, const float *mass, XY *u, float lambda) const {
    float p[R][R + 2] = {};
    for (int i = 0; i < N; i++) {
      for (int j = 0; j < R; j++) {
        float w = phi[i][j] * mass[i];
        for (int k = 0; k < R; k++)
          p[j][k] += w * phi[i][k];
        p[j][R] += w * off[i].x;
        p[j][R + 1] += w * off[i].y;
      }
    }
    float r[R] = {3, 1, 1, 2, 2, 2, 3, 3, 3, 3};
    for (int i = 0; i < R; i++) {
      p[i][i] += r[i] * lambda;
      float s = 1 / p[i][i];
      for (int j = i; j < R + 2; j++)
        p[i][j] *= s;
      for (int k = 0; k < R; k++)
        if (k != i) {
          float m = p[k][i];
          for (int j = i; j < R + 2; j++)
            p[k][j] -= m * p[i][j];
        }
    }
    float e = 0;
    for (int i = 0; i < R; i++)
      e += lambda * r[i] * (sq(p[i][R]) + sq(p[i][R + 1]));
    for (int i = 0; i < N; i++) {
      float x = 0, y = 0;
      for (int j = 0; j < R; j++) {
        x += phi[i][j] * p[j][R];
        y += phi[i][j] * p[j][R + 1];
      }
      u[i] = {x, y};
    }
    return e / N;
  }
};
// Symmetric soft correspondences followed by regularized least squares.
// Solve the two 10x10 systems directly after each correspondence update.
void align2(const Pt *a, const Pt *b, const Mat &geo, const Mat &pos, float *f,
            float lambda, float weight) {
  Basis src(a), tgt(b);
  Mat d;
  XY u[N] = {}, v[N] = {};
  float reg = 0;
  for (int t = 0; t <= 6; t++) {
    XY du[N] = {}, dv[N] = {};
    float row[N] = {}, col[N] = {};
    float relax = 1.f / (t + 1);
    float scale = weight * (.15f + relax), eps = .018f * relax;
    for (int i = 0; i < N; i++) {
      for (int j = 0; j < N; j++) {
        float x = b[j].x - a[i].x, y = b[j].y - a[i].y;
        float cost = (sq(x - u[i].x) + sq(y - u[i].y) + sq(x + v[j].x) +
                      sq(y + v[j].y)) *
                         .5f +
                     scale * geo.v[i][j] + .012f * pos.v[i][j];
        d.v[i][j] = cost;
        float g = eps / (eps + cost);
        float w = sq(sq(g));
        du[i].x += w * x;
        du[i].y += w * y;
        row[i] += w;
        dv[j].x -= w * x;
        dv[j].y -= w * y;
        col[j] += w;
      }
    }
    if (t == 3 || t == 6) {
      measure(d, f);
      f += 3;
      *f++ = reg;
    }
    if (t == 6)
      break;
    for (int i = 0; i < N; i++) {
      float ra = 1 / (row[i] + 1e-14f), rb = 1 / (col[i] + 1e-14f);
      du[i].x *= ra;
      du[i].y *= ra;
      dv[i].x *= rb;
      dv[i].y *= rb;
      row[i] = .12f + .88f * row[i] / (.006f + row[i]);
      col[i] = .12f + .88f * col[i] / (.006f + col[i]);
    }
    reg = .5f * (src.fit(du, row, u, lambda) + tgt.fit(dv, col, v, lambda));
  }
}
void compare_glyphs(const Pt *a, const Pt *b, float *f) {
  Mat pos, geo, ang, flow, side, ray, tan, d;
  for (int k = 0; k < 10; k++)
    *f++ = fabs(a->attr[k] - b->attr[k]);
  for (int i = 0; i < N; i++)
    for (int j = 0; j < N; j++) {
      pos.v[i][j] = sq(a[i].x - b[j].x) + sq(a[i].y - b[j].y);
      float l = delta(a[i].h[0], b[j].h[0]), m = delta(a[i].h[1], b[j].h[1]),
            r = delta(a[i].h[2], b[j].h[2]);
      geo.v[i][j] = l + .35f * m + .10f * r;
      ang.v[i][j] = l + m + r;
      side.v[i][j] = delta(a[i].h[4], b[j].h[4]);
      ray.v[i][j] = delta(a[i].h[3], b[j].h[3]);
      float t = 0;
      for (int k = 0; k < 6; k++)
        t += sq(a[i].ori[k] - b[j].ori[k]);
      tan.v[i][j] = t;
      flow.v[i][j] = l + .45f * m + .18f * r + .7f * t + .78f * side.v[i][j] +
                     .085f * ray.v[i][j];
    }
  for (int z = 0; z < 8; z++) {
    for (int i = 0; i < N; i++)
      for (int j = 0; j < N; j++) {
        auto score = [&]() {
          switch (z) {
          case 0:
            return .0f;
          case 1:
            return .14f * ang.v[i][j];
          case 2:
            return .08f * geo.v[i][j];
          case 3:
            return .08f * tan.v[i][j];
          case 4:
            return .30f * side.v[i][j];
          case 5:
            return .045f * ray.v[i][j];
          case 6:
            return .10f * flow.v[i][j];
          default:
            return .35f * flow.v[i][j];
          }
        };
        d.v[i][j] = pos.v[i][j] + score();
      }
    measure(d, f);
    f += 3;
  }
  warp(a, b, geo, pos, f, .44f, .016f);
  f += 9;
  warp(a, b, flow, pos, f, .44f, .034f);
  f += 9;

  align2(a, b, geo, pos, f, .6f, .030f);
  f += 8;
  align2(a, b, tan, pos, f, .3f, .021f);
  f += 8;
}

static_assert(sizeof(Pt) == 78 * sizeof(float), "Unexpected glyph layout");
extern "C" int batch(const Pt *query, const Pt *gallery, float *f, int sets,
                     int nq, int ng, int threads) {
  std::atomic<int> idx{0};
  auto worker = [&]() {
    while (true) {
      int i = idx++;
      if (i >= sets * nq * ng)
        return;
      compare_glyphs(query + (i / ng) * N,
                     gallery + (i / (ng * nq) * ng + i % ng) * N,
                     f + i * Width);
    }
  };
  if (threads <= 1) {
    worker();
    return 0;
  }
  vector<thread> pool;
  try {
    pool.reserve(threads);
    for (int i = 0; i < threads; i++)
      pool.emplace_back(worker);
  } catch (...) {
    for (auto &t : pool)
      t.join();
    return -1;
  }
  for (auto &t : pool)
    t.join();
  return 0;
}
