#!/bin/bash
set -e
cd /home/claude/gh
OUT=/home/claude/fightcamp/boxbeat
/opt/npm-tools/node_modules/esbuild/bin/esbuild app.jsx --bundle --format=iife --alias:three=./vendor/three/three.module.js --jsx=transform --jsx-factory=React.createElement --jsx-fragment=React.Fragment --target=es2019 --minify --legal-comments=none --outfile=app.js --log-level=warning
node twb.mjs
python3 - <<'PY'
css=open('/home/claude/gh/tw.css').read()
react=open('/home/claude/pwa/react.js').read().replace('</script','<\\/script')
app=open('/home/claude/gh/app.js').read().replace('</script','<\\/script')
head='''<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<title>BoxBeat 3D</title>
<meta name="theme-color" content="#141414">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="BoxBeat">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,700;0,800;0,900;1,800;1,900&display=swap" rel="stylesheet">
<style>'''
tail='''
html,body{background:#141414;color:#fff;font-family:Inter,-apple-system,system-ui,sans-serif;-webkit-tap-highlight-color:transparent;overscroll-behavior-y:none;-webkit-user-select:none;user-select:none}
input{font-size:16px;-webkit-user-select:text;user-select:text}
::-webkit-scrollbar{display:none}
</style>
</head>
<body>
<div id="root"></div>
'''
html=head+css+tail+'<script>'+react+'</script>\n<script>'+app+'</script>\n<script>if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){});});}</script>\n</body>\n</html>\n'
open('/home/claude/fightcamp/boxbeat/index.html','w').write(html)
open('/home/claude/gh/test.html','w').write(head+css+tail+'<script>window.__errs=[];window.addEventListener("error",e=>window.__errs.push(String(e.message)));</script><script>'+react+'</script>\n<script>'+app+'</script></body></html>')
PY
v=$(grep -o "boxbeat-v[0-9]*" $OUT/sw.js 2>/dev/null | grep -o "[0-9]*$" || echo 0); n=$((v+1))
sed -i "s/const CACHE = 'boxbeat-v[0-9]*'/const CACHE = 'boxbeat-v$n'/" $OUT/sw.js
mkdir -p /home/claude/fightcamp/src/boxbeat3d && cp app.jsx engine.js data.js audio.js build.sh twb.mjs /home/claude/fightcamp/src/boxbeat3d/
ls -la $OUT/index.html | awk '{print $5}'
echo "built boxbeat-v$n"
