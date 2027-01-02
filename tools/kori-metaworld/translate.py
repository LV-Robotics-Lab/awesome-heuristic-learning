"""Translate the finite subset of Python used in the pinned policies.

Keep the branch structure, array precision and source line at every stop.
Unknown nodes or API extensions stop the build.
"""
import ast,json,sys
from native import pkg,lab,filename
src=lab/'source'
q=json.dumps
class Policy:
    def __init__(self,file,ns):
        self.file=file
        self.ns=ns
        text=(src/(file+'.txt')).read_text()
        tree=ast.parse(text)
        self.output=[]
        self.entries=[]
        for node in tree.body:
            if isinstance(node,ast.ClassDef):
                for method in node.body:
                    if isinstance(method,ast.FunctionDef) and method.name!='__init__':self.func(method)
            elif isinstance(node,ast.FunctionDef):self.func(node)
    def expr(self,n):
        e=self.expr
        if isinstance(n,ast.Constant):return q(n.value)
        if isinstance(n,ast.Name):return n.id
        if isinstance(n,ast.Attribute):return e(n.value)+'.'+n.attr
        if isinstance(n,ast.Starred):return '...'+e(n.value)
        if isinstance(n,(ast.Tuple,ast.List)):return '['+','.join(map(e,n.elts))+']'
        if isinstance(n,ast.Dict):return '{'+','.join(e(k)+':'+e(v) for k,v in zip(n.keys,n.values))+'}'
        if isinstance(n,ast.Subscript):
            a,b=n.value,n.slice
            if ast.unparse(a)=='np.r_':return '[...'+e(b.elts[0])+','+e(b.elts[1])+']'
            if isinstance(b,ast.Slice):
                assert b.step is None
                return e(a)+'.slice('+(e(b.lower) if b.lower else '0')+(','+e(b.upper) if b.upper else '')+')'
            if isinstance(b,ast.UnaryOp):return e(a)+'.at('+e(b)+')'
            return e(a)+'['+e(b)+']'
        if isinstance(n,ast.BoolOp):
            op='&&' if isinstance(n.op,ast.And) else '||'
            return '('+op.join(map(e,n.values))+')'
        if isinstance(n,ast.Compare):
            a,b=e(n.left),e(n.comparators[0])
            if len(n.ops)>1:return '('+'&&'.join(e(ast.Compare(left=left,ops=[op],comparators=[right])) for left,op,right in zip([n.left]+n.comparators,n.ops,n.comparators))+')'
            if isinstance(n.ops[0],ast.In):return b+'.includes('+a+')'
            op={ast.Eq:'===',ast.NotEq:'!==',ast.Lt:'<',ast.LtE:'<=',ast.Gt:'>',ast.GtE:'>='}[type(n.ops[0])]
            return '('+a+op+b+')'
        if isinstance(n,ast.IfExp):return '('+e(n.test)+'?'+e(n.body)+':'+e(n.orelse)+')'
        if isinstance(n,ast.UnaryOp):return '('+{ast.Not:'!',ast.USub:'-',ast.UAdd:'+'}[type(n.op)]+e(n.operand)+')'
        if isinstance(n,ast.BinOp):
            op={ast.Add:'add',ast.Sub:'sub',ast.Mult:'mul',ast.MatMult:'dot'}[type(n.op)]
            return op+'('+e(n.left)+','+e(n.right)+')'
        if isinstance(n,ast.Call):
            name=ast.unparse(n.func)
            args=list(map(e,n.args))
            kw={k.arg:e(k.value) for k in n.keywords}
            if name in ('o.copy','h.copy'):return name[0]+'.slice()'
            if name=='np.array':return 'f32('+args[0]+')' if len(args)==2 else args[0]
            if name=='hasattr':return 'Object.hasOwn(self,'+args[1]+')'
            if name=='self.teacher.get_action':return 'self.expert(self,o,trace)'
            if name=='super().get_action':return 'fast_get_action(self,o,trace)'
            if name in ['Slow.get_action','First.get_action']:return 'first_get_action(self,o,trace)'
            if name=='workpoint':return self.ns+'_workpoint('+','.join(args)+',trace)'
            if name=='self.switch':return 'self.switch(self,'+args[0]+',trace)'
            if name=='self.go':
                a=args[0];b=args[1] if len(args)>1 else '0.7'
                assert len(args)<=2 and set(kw)=={'phase'}
                return f'skill_go(self,{a},{b},16,{kw["phase"]},2.3,trace)'
            if name=='move':
                if 'to_xyz' in kw:return 'mul('+kw['p']+',sub('+kw['to_xyz']+','+args[0]+'))'
                args+=['1']*(2-len(args))
                return 'move('+','.join(args)+','+kw.get('speed','1')+',30,trace)'
            if name.startswith('self._'):return self.ns+'_'+name[5:]+'('+args[0]+',trace)'
            if name=='Action':return '{}'
            if name=='np.empty':return 'Array(4)'
            fn={'np.arange':'Array','np.clip':'clip','np.linalg.norm':'norm','norm':'norm','np.sign':'Math.sign','np.abs':'Math.abs','abs':'Math.abs','max':'Math.max','min':'Math.min'}[name]
            return fn+'('+','.join(args)+')'
        raise ValueError(ast.dump(n))
    def line(self,s):self.output.append('  '*self.level+s)
    def func(self,fn,sub=False):
        if not sub:self.level=0
        name=fn.name if sub else self.ns+'_'+fn.name
        args=[a.arg for a in fn.args.args]
        self.line(('' if sub else 'export ')+'function '+name+'('+','.join(args+['trace'])+'){')
        self.level+=1
        self.line('const t=enter(trace,'+q(self.file)+','+q(fn.name)+');')
        assigned={a.id for a in ast.walk(fn) if isinstance(a,ast.Name) and isinstance(a.ctx,ast.Store)}
        names=sorted(assigned-set(args))
        if names:self.line('let '+','.join(names)+';')
        self.stmts(fn.body,fn.name)
        if not isinstance(fn.body[-1],ast.Return):self.line('t.end();')
        self.level-=1
        self.line('}')
    def stmts(self,items,func):
        e=self.expr
        for node in items:
            l=node.lineno
            if isinstance(node,ast.ImportFrom):continue
            if isinstance(node,ast.FunctionDef):
                self.func(node,True)
                continue
            if isinstance(node,ast.Expr) and isinstance(node.value,ast.Constant):continue
            self.entries.append([l,node.test.end_lineno if isinstance(node,ast.If) else node.end_lineno,func])
            if isinstance(node,ast.If):
                self.line(f'if(t({l},{e(node.test)}))'+'{')
                self.level+=1;self.stmts(node.body,func);self.level-=1
                if node.orelse:
                    self.line('}else{')
                    self.level+=1;self.stmts(node.orelse,func);self.level-=1
                self.line('}');continue
            if isinstance(node,ast.Assign):
                a=e(node.targets[0]);b=e(node.value)
                if a=='a.slice(0,3)':self.line(f'a.splice(0,3,...t({l},{b}));');continue
                for other in node.targets[1:]:b=e(other)+'='+b
                self.line(f'{a}=t({l},{b});');continue
            if isinstance(node,ast.AugAssign):
                a=e(node.target);b=e(node.value)
                assert isinstance(node.op,ast.Add)
                self.line(f'{a}=t({l},add({a},{b}));');continue
            if isinstance(node,ast.Return):
                v=e(node.value)
                if v=='action.array':v='f32([...action.delta_pos,action.grab_pow??action.grab_effort])'
                self.line(f'return t.end(t({l},{v}));');continue
            if isinstance(node,ast.Expr):
                self.line(f'{e(node.value)};t({l},self.stage);');continue
            raise ValueError(ast.dump(node))

def build():
    files={'skills.py':'skill','first.py':'first','controller.py':'fast','sideways.py':'side'}
    for k in 'stick-push stick-pull shelf-place pick-place-wall box-close peg-insert-side assembly disassemble'.split():
        key=filename(k)
        (src/(key+'.txt')).write_bytes((pkg/'policies'/key).read_bytes())
        files[key]=k.replace('-','_')
    index={}
    js=['// Generated by tools/kori-metaworld/translate.py from the accompanying MIT sources.',
        "import {enter,add,sub,mul,dot,clip,norm,f32} from './math.js';"]
    for key,ns in files.items():
        p=Policy(key,ns)
        js.extend(p.output)
        index[key]=sorted(p.entries)
    js.append('export const lines='+json.dumps(index,separators=(',',':'))+';')
    (lab/'translated.js').write_text('\n'.join(js)+'\n')
if __name__=='__main__':build()
