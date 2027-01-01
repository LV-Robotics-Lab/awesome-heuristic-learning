// Preconditioner: for the K most frequent cells (two phases, 2K unknowns) a dense matrix from sampled positions is factorized exactly; the rest uses the diagonal.
// It changes only the speed of convergence, not the solution.
#pragma once
#include <cmath>
#include <vector>

struct Coarse {
  int n = 0;
  std::vector<int> id;     // dense index -> index of the unknown
  std::vector<double> a;   // lower triangular factor
  double& at(int i, int j) { return a[size_t(i) * n + j]; }

  template <class Par>
  bool factor(Par parallel) {
    constexpr int B = 128;
    for (int k = 0; k < n; k += B) {
      const int e = std::min(n, k + B);
      for (int i = k; i < e; ++i)
        for (int j = k; j <= i; ++j) {
          double s = at(i, j);
          for (int q = k; q < j; ++q) s -= at(i, q) * at(j, q);
          if (i == j) {
            if (s <= 0) return false;
            at(i, i) = std::sqrt(s);
          } else {
            at(i, j) = s / at(j, j);
          }
        }
      parallel(n - e, [&](int, size_t lo, size_t hi) {
        for (int i = e + lo; i < int(e + hi); ++i)
          for (int j = k; j < e; ++j) {
            double s = at(i, j);
            for (int q = k; q < j; ++q) s -= at(i, q) * at(j, q);
            at(i, j) = s / at(j, j);
          }
      });
      std::atomic<int> next{e};
      parallel(64, [&](int, size_t lo, size_t hi) {
        if (lo == hi) return;
        for (int i0; (i0 = next.fetch_add(32)) < n;)
          for (int i = i0; i < std::min(n, i0 + 32); ++i)
            for (int j = e; j <= i; ++j) {
              double s = 0;
              const double *x = &at(i, k), *y = &at(j, k);
              for (int q = 0; q < e - k; ++q) s += x[q] * y[q];
              at(i, j) -= s;
            }
      });
    }
    return true;
  }
  void solve(std::vector<double>& x) {
    for (int i = 0; i < n; ++i) {
      double s = x[i];
      const double* r = &at(i, 0);
      for (int j = 0; j < i; ++j) s -= r[j] * x[j];
      x[i] = s / r[i];
    }
    for (int i = n - 1; i >= 0; --i) {
      const double v = x[i] /= at(i, i);
      const double* r = &at(i, 0);
      for (int j = 0; j < i; ++j) x[j] -= r[j] * v;
    }
  }
};
