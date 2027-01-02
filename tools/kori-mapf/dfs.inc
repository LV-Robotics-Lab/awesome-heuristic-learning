    // The original recursive Map::dfs traverses warehouse corridors too deep
    // for a browser's call stack. Keep the same neighbors and postorder.
    void dfs(int first,int p){
        struct Frame {int x; size_t next;};
        vector<Frame> work;
        auto enter=[&](int x,int prev){
            tin[x]=lo[x]=++tick;parent[x]=prev;
            work.push_back({x,0});
        };
        enter(first,p);
        while(!work.empty()){
            int x=work.back().x;
            if(work.back().next==nb[x].size()){
                tout[x]=tick;
                work.pop_back();
                if(!work.empty())lo[parent[x]]=min(lo[parent[x]],lo[x]);
                continue;
            }
            int u=nb[x][work.back().next++];
            if(u==parent[x])continue;
            if(!tin[u])enter(u,x);
            else lo[x]=min(lo[x],tin[u]);
        }
    }
