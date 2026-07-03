const h=require("http"),f=require("fs"),p=require("path");
const M={".html":"text/html;charset=utf-8",".js":"application/javascript;charset=utf-8",".css":"text/css;charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".ogg":"audio/ogg",".wasm":"application/wasm",".mjs":"application/javascript"};
const ROOT = "e:/superquestioner/SuperQuestioner";
h.createServer((q,r)=>{
  let u=q.url.split("?")[0];
  if(u==="/")u="/index.html";
  let fp=p.join(ROOT,u);
  f.readFile(fp,(e,d)=>{
    if(e){r.writeHead(404);r.end("Not Found: "+u)}
    else{r.writeHead(200,{"Content-Type":M[p.extname(fp).toLowerCase()]||"application/octet-stream","Access-Control-Allow-Origin":"*"});r.end(d)}
  });
}).listen(9090,()=>console.log("Test server: http://localhost:9090"));
