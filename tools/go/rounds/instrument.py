"""Add read-only snapshots to actual executed statements. Leave the author lines intact."""
import re


def observe(src, series):
    lines = src.splitlines(keepends=True)
    searches = [i for i,l in enumerate(lines) if 'int search(' in l]
    if not searches:
        raise ValueError('search')
    marks = {'call': searches[-1]+1}
    output = list(lines)

    def find(pattern,start=0):
        hits = [i for i,l in enumerate(lines) if i>=start and re.search(pattern,l)]
        if len(hits)!=1:
            raise ValueError([pattern,len(hits)])
        return hits[0]

    def after(i, code):
        output[i] += '        '+code+'\n'

    def guard(i, code):
        if not lines[i].rstrip().endswith('{'):
            raise ValueError(lines[i])
        after(i,'auto ah_exit=ah_view::after([&](){'+code+'});')

    if series=='6.3':
        origin = find(r'Node\* root=(tree|expand\()')
        after(origin,f'ah_view::tree(1,{origin+1},root);')
        loop = find(r'for\(int iter=0;iter<simulations;iter\+\+\)')
        guard(loop,f'ah_view::tree(2,{loop+1},root);')
        marks.update(prior=origin+1, loop=loop+1)
    elif 'void simulate(const SimBoard& start' in src:
        origin = find(r'if \(nodes\[root\].children.empty\(\)\) expand')
        end=origin
        if lines[origin+1].lstrip().startswith('else'):
            end=next(i for i in range(origin+2,len(lines)) if lines[i].rstrip()=='        }')
        after(end,f'ah_view::children(1,{origin+1},nodes[root].children);')
        loop = find(r'void simulate\(const SimBoard& start')
        guard(loop,f'ah_view::children(2,{loop+1},nodes[root].children);')
        marks.update(prior=origin+1,loop=loop+1,base=searches[0]+1)
        if len(searches)>1:
            start = find(r'int fresh=base\.search\(')
            after(start,f'ah_view::scores(8,{start+1},out);')
            update = find(r'out\[option\.p\]=')
            after(update,f'ah_view::scores(5,{update+1},out,go19::index(option.p));')
            marks.update(nested=start+1,update=update+1)
    elif 'task::Counts choices{};' in src:
        score = find(r'choices\[p\] = std::max',searches[-1])
        after(score,f'ah_view::scores(3,{score+1},choices,i);')
        marks.update(static=score+1)
    else:
        assign = find(r'out\[moves\[j\].move\]=',searches[-1])
        after(assign,f'ah_view::scores(4,{assign+1},out,go19::index(moves[j].move));')
        marks.update(mass=assign+1)
    return ''.join(output),marks
