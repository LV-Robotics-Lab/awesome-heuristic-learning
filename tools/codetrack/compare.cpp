// Build locally with the verified upstream headers. This test program only
// supplies observations to the original public API and measures discrepancies.
// Its input is an in-memory stream. It never writes any motion data.
#include "Rules.h"
#include <iostream>
#include <iomanip>

template<class T> void receive(T &data) {
  if(!std::cin.read(reinterpret_cast<char *>(data.data()), data.size()*sizeof(double)))
    throw std::runtime_error("Incomplete test stream");
}

int main(int argc, char **argv) {
  if(argc != 3) return 2;
  const auto rows=ct::read(argv[1]);
  if(rows.size()!=3721) return 3;
  std::ifstream cfg(argv[2]);
  std::array<double,64> params;
  for(double &x:params) if(!(cfg >> x)) return 4;
  rules::Law policy;
  receive(policy.start);
  policy.cmd=policy.start;
  ct::Obs obs;
  ct::Cmd expected;
  std::array<double,4> maxima{};
  for(size_t t=0; t<rows.size(); ++t) {
    receive(obs);
    receive(expected);
    const auto result=policy.step(obs,ct::V{0,0,9.81},rows.data(),int(rows.size()),params.data());
    if(result!=ct::active) {
      std::cerr << "Unexpected C++ stop at row " << t << " / result " << int(result) << "\n";
      return 5;
    }
    for(size_t i=0; i<expected.size(); ++i) {
      double diff=std::abs(expected[i]-policy.cmd[i]);
      if(!std::isfinite(diff))return 6;
      maxima[i/29]=std::max(maxima[i/29],diff);
    }
  }
  if(std::cin.peek()!=std::char_traits<char>::eof())return 7;
  for(double x:maxima)std::cout << std::setprecision(17) << x << " ";
  std::cout << "\n";
}
