# make fetch        download the Stockfish 12 source (GPL v3)
# make fetch-net    also download its first official network (only to compare with it)
# make              build everything
# make test         run both pipelines on a tiny sample made on the spot, about a minute
SF    := build/sf12/src
CXX   := g++
ARCH  := -mavx2 -mbmi2 -mpopcnt -msse4.1 -DUSE_AVX2 -DUSE_SSE41 -DUSE_SSSE3 -DUSE_SSE2 -DUSE_POPCNT -DUSE_PEXT
FLAGS := -std=c++17 -O3 -DNDEBUG -DIS_64BIT -DUSE_PTHREADS -DNNUE_EMBEDDING_OFF -pthread $(ARCH) -w
OURS  := -std=c++17 -O3 -DNDEBUG -march=haswell -Wall -Wextra -Iengine

SEARCH    := benchmark bitboard misc movegen movepick position search thread timeman tt uci ucioption tune tbprobe
REFERENCE := bitbase endgame material pawns psqt main evaluate_nnue half_kp ref_evaluate
HEADERS   := engine/api.h $(wildcard evaluation/*.h)

VPATH := $(SF):$(SF)/syzygy:$(SF)/nnue:$(SF)/nnue/features:engine

all: build/engine build/fit build/check build/probe build/reference build/facts.so

fetch:
	engine/fetch.sh

fetch-net:
	engine/fetch.sh net

build/obj/%.o: %.cpp
	@mkdir -p build/obj
	$(CXX) $(FLAGS) -I$(SF) -Iengine -c $< -o $@

build/obj/hook.o: engine/api.h

# One line is added at the start of Eval::evaluate, the rest is unchanged.
build/obj/ref_evaluate.cpp: $(SF)/evaluate.cpp referee/ref_eval.h
	@mkdir -p build/obj
	sed 's|^Value Eval::evaluate(const Position& pos) {$$|#include "ref_eval.h"\n&\n  if (refMode) return ref_simple(pos);|' $< > $@
	test $$(grep -c 'if (refMode)' $@) = 1

build/obj/ref_evaluate.o: build/obj/ref_evaluate.cpp
	$(CXX) $(FLAGS) -I$(SF) -Ireferee -c $< -o $@

build/libsearch.a: $(SEARCH:%=build/obj/%.o) build/obj/hook.o
	rm -f $@ && ar rcs $@ $^

build/engine: evaluation/eval.cpp $(HEADERS) build/libsearch.a
	$(CXX) $(OURS) $< -Wl,--whole-archive build/libsearch.a -Wl,--no-whole-archive -pthread -o $@

build/fit: evaluation/fit.cpp $(HEADERS)
	$(CXX) $(OURS) -ffast-math $< -pthread -o $@

build/check: evaluation/check.cpp evaluation/eval.cpp $(HEADERS)
	$(CXX) $(OURS) -DLAZY=1000000 -DSCALE=100 $< -o $@

build/probe: evaluation/probe.cpp evaluation/eval.cpp $(HEADERS)
	$(CXX) $(OURS) -fopenmp -DLAZY=1000000 -DSCALE=100 $< -o $@

build/reference: $(SEARCH:%=build/obj/%.o) $(REFERENCE:%=build/obj/%.o)
	$(CXX) -pthread $^ -o $@

build/facts.so: rules/facts.cpp $(HEADERS)
	$(CXX) $(OURS) -Ievaluation -fPIC -shared $< -o $@

test: all
	./test.sh

.PHONY: all fetch fetch-net test
